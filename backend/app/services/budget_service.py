"""Monthly category budgets: CRUD for the limits themselves, plus
get_budget_status(), which compares each limit against actual spend for a
given month — the data behind the Budget page's progress bars and the
budget_exceeded proactive alert (services/insights_service.py).

Лимит месяца берётся из двух источников, и между ними действует правило
старшинства: **свой бюджет главнее плана**.

Бюджет и планирование описывали одно и то же разными словами. «По плану 5к
на еду в декабре» и «лимит на еду 5к» — одна и та же цифра, заведённая
дважды, и советы при этом продолжали требовать завести бюджет у категории,
у которой план уже был.

Поэтому категория с планом и без своего бюджета получает строку, выведенную
из плана. Она даже точнее обычного бюджета: у того один потолок на все
месяцы, а плановая сумма считается на каждый месяц отдельно — февраль у
ежедневного плана короче, разовая покупка стоит только в своём месяце.

Заводить бюджет поверх плана не запрещено: свой бюджет просто вытесняет
плановую строку. Отсюда и отсутствие режимов и предупреждений о
столкновении — столкновения нет по построению, есть старшинство.
"""
import calendar
from collections import defaultdict
from dataclasses import dataclass
from datetime import date, timedelta
from decimal import Decimal

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.budget import Budget
from app.models.category import Category
from app.models.enums import CategoryKind, PlanFrequency, TransactionType
from app.models.transaction import Transaction, TransactionSplit
from app.models.plan import Plan
from app.services.category_tree import load_category_tree
from app.services.plan_service import monthly_parts, workdays_by_month
from app.services.transaction_service import converted_only, counted_only, split_base_amount
from app.schemas.budget import BudgetCreate, BudgetStatus, BudgetStatusResponse, BudgetUpdate

_EAGER = (selectinload(Budget.category),)


def _month_bounds(year: int, month: int) -> tuple[date, date]:
    last_day = calendar.monthrange(year, month)[1]
    return date(year, month, 1), date(year, month, last_day)


async def list_budgets(session: AsyncSession) -> list[Budget]:
    result = await session.execute(select(Budget).options(*_EAGER).join(Category).order_by(Category.sort_order))
    return list(result.scalars().all())


async def create_budget(session: AsyncSession, payload: BudgetCreate) -> Budget:
    category = await session.get(Category, payload.category_id)
    if category is None:
        raise HTTPException(status_code=400, detail="Category not found")
    if category.kind != CategoryKind.EXPENSE:
        raise HTTPException(status_code=400, detail="Budgets can only be set on expense categories")

    existing = await session.execute(select(Budget).where(Budget.category_id == payload.category_id))
    if existing.scalar_one_or_none() is not None:
        raise HTTPException(status_code=400, detail=f"'{category.name}' already has a budget")

    budget = Budget(category_id=payload.category_id, monthly_limit=payload.monthly_limit)
    session.add(budget)
    await session.commit()
    refreshed = await session.execute(select(Budget).options(*_EAGER).where(Budget.id == budget.id))
    return refreshed.scalar_one()


async def update_budget(session: AsyncSession, budget_id: int, payload: BudgetUpdate) -> Budget:
    budget = await session.get(Budget, budget_id)
    if budget is None:
        raise HTTPException(status_code=404, detail="Budget not found")
    budget.monthly_limit = payload.monthly_limit
    await session.commit()
    refreshed = await session.execute(select(Budget).options(*_EAGER).where(Budget.id == budget_id))
    return refreshed.scalar_one()


async def delete_budget(session: AsyncSession, budget_id: int) -> None:
    budget = await session.get(Budget, budget_id)
    if budget is None:
        raise HTTPException(status_code=404, detail="Budget not found")
    await session.delete(budget)
    await session.commit()


@dataclass
class _Line:
    """Одна строка бюджета: откуда лимит и чей он."""

    category: Category
    monthly_limit: Decimal
    # None — строка выведена из плана, своей записи в бюджетах нет.
    budget_id: int | None
    windows: list[tuple[date, date]] | None = None
    daily_limit: Decimal | None = None
    daily_kind: str | None = None


async def _plan_lines(
    session: AsyncSession, year: int, month: int
) -> list[_Line]:
    """Строки, выведенные из планов на этот месяц.

    Берутся только расходные категории: план на зарплату — это ожидание
    дохода, а не потолок траты, и полоса «истрачено 96%» для него означала
    бы обратное тому, что происходит.

    Свой бюджет заменяет месячный лимит. Дневная ставка остаётся ориентиром.

    Несколько планов на одну категорию складываются — «связь 700» и
    «интернет 500» это две записи, а строка одна. Так же они складываются и
    в самом «Планировании».
    """
    plans = (
        (
            await session.execute(
                # Отрезки подгружаются сразу: сумма плана живёт в них, а
                # ленивая загрузка в асинхронной сессии падает.
                select(Plan)
                .options(selectinload(Plan.periods))
                .where(Plan.category_id.is_not(None), Plan.is_active.is_(True))
            )
        )
        .scalars()
        .all()
    )
    if not plans:
        return []

    workdays = (await workdays_by_month(session, year)).get((year, month))
    today = date.today()
    active_on = today if (year, month) == (today.year, today.month) else None
    limits: dict[int, Decimal] = defaultdict(Decimal)
    windows: dict[int, list[tuple[date, date]]] = defaultdict(list)
    rates: dict[int, list[tuple[str | None, Decimal]]] = defaultdict(list)
    for plan in plans:
        for start, end, amount, rate in monthly_parts(plan, year, month, workdays, active_on):
            if not amount:
                continue
            category_id = plan.category_id
            limits[category_id] += amount
            windows[category_id].append((start, end))
            kind = None
            if plan.kind is PlanFrequency.DAY and plan.repeat_every == 1:
                kind = "workday" if plan.workdays_only else "weekday" if plan.skip_weekends else "day"
            rates[category_id].append((kind, rate))
    if not limits:
        return []

    categories = (
        (await session.execute(select(Category).where(Category.id.in_(limits)))).scalars().all()
    )
    result = []
    for category in categories:
        if category.kind is not CategoryKind.EXPENSE:
            continue
        cid = category.id
        line = _Line(category, limits[cid], None, windows[cid])
        # Не складываем дневные ставки за разные сроки или разные графики.
        kinds = {kind for kind, _ in rates[cid]}
        if len(kinds) == 1 and None not in kinds and len(set(windows[cid])) == 1:
            line.daily_kind = kinds.pop()
            line.daily_limit = sum(rate for _, rate in rates[cid])
        result.append(line)
    return result


async def get_budget_status(session: AsyncSession, year: int, month: int) -> BudgetStatusResponse:
    start, end = _month_bounds(year, month)

    budgets = await list_budgets(session)
    lines = [
        _Line(category=budget.category, monthly_limit=budget.monthly_limit, budget_id=budget.id)
        for budget in budgets
    ]
    manual = {line.category.id: line for line in lines}
    for planned in await _plan_lines(session, year, month):
        existing = manual.get(planned.category.id)
        if existing is None:
            lines.append(planned)
        elif planned.daily_limit:
            existing.daily_limit = planned.daily_limit
            existing.daily_kind = planned.daily_kind
            existing.windows = planned.windows
    if not lines:
        return BudgetStatusResponse(year=year, month=month, items=[])

    # A budget on a top-level category covers its subcategories too — the
    # same rollup the Dashboard breakdown and the category report already do
    # (coalesce(parent_id, id) in dashboard_service/reports_service).
    # Counting only exact category_id matches meant a month could read as 900
    # spent on the Dashboard and 0 against its own budget. A subcategory that
    # has a budget of its own still tracks its own spending: both bars move,
    # each against its own limit.
    # Ветка берётся целиком, на любую глубину: бюджет на «Продуктах» обязан
    # видеть сыр, лежащий двумя уровнями ниже, иначе месяц читался бы как
    # 900 потрачено на дашборде и 0 против собственного бюджета.
    tree = await load_category_tree(session)
    budget_category_ids = [line.category.id for line in lines]
    children_by_parent: dict[int, list[int]] = defaultdict(list)
    for parent_id in budget_category_ids:
        children_by_parent[parent_id] = tree.descendants_of(parent_id)

    counted_ids = set(budget_category_ids).union(
        child_id for children in children_by_parent.values() for child_id in children
    )
    # A split transaction has category_id=NULL on its own row — its spend
    # lives on its split lines instead (see category_rollup.py), so a plain
    # sum on Transaction.category_id alone would silently under-count a
    # budget funded partly by split purchases.
    #
    # Лимит бюджета задан в валюте установки, и сравнивать с ним можно
    # только траты в ней же.
    plain_stmt = (
        select(Transaction.date, Transaction.category_id, func.coalesce(func.sum(Transaction.amount_base), 0))
        .where(
            Transaction.category_id.in_(counted_ids),
            Transaction.type == TransactionType.EXPENSE,
            counted_only(),
            converted_only(),
            Transaction.date >= start,
            Transaction.date <= end,
        )
        .group_by(Transaction.date, Transaction.category_id)
    )
    split_stmt = (
        select(
            Transaction.date, TransactionSplit.category_id,
            func.coalesce(func.sum(split_base_amount(TransactionSplit.amount)), 0),
        )
        .join(Transaction, Transaction.id == TransactionSplit.transaction_id)
        .where(
            TransactionSplit.category_id.in_(counted_ids),
            Transaction.type == TransactionType.EXPENSE,
            counted_only(),
            converted_only(),
            Transaction.date >= start,
            Transaction.date <= end,
        )
        .group_by(Transaction.date, TransactionSplit.category_id)
    )
    by_category = defaultdict(list)
    for stmt in (plain_stmt, split_stmt):
        for day, category_id, amount in await session.execute(stmt):
            by_category[category_id].append((day, amount))

    items = []
    cutoff = min(date.today(), end)
    for line in lines:
        daily = defaultdict(Decimal)
        for cid in [line.category.id, *children_by_parent[line.category.id]]:
            for day, amount in by_category[cid]:
                if line.budget_id is not None or any(lo <= day <= hi for lo, hi in line.windows or []):
                    daily[day] += amount
        spent = sum(daily.values(), Decimal("0"))
        high_days = 0
        if line.daily_limit:
            high_days = sum(
                cutoff - timedelta(days=6) <= day <= cutoff
                and any(lo <= day <= hi for lo, hi in line.windows or [])
                and (line.daily_kind != "weekday" or day.weekday() < 5)
                and value >= line.daily_limit * Decimal("1.5")
                for day, value in daily.items()
            )
        percent = float(spent / line.monthly_limit * 100) if line.monthly_limit else 0.0
        items.append(
            BudgetStatus(
                budget_id=line.budget_id,
                source="budget" if line.budget_id is not None else "plan",
                category_id=line.category.id,
                category_name=line.category.name,
                category_color=line.category.color,
                category_icon=line.category.icon,
                daily_limit=line.daily_limit,
                daily_kind=line.daily_kind,
                high_days=high_days,
                monthly_limit=line.monthly_limit,
                spent=spent,
                remaining=line.monthly_limit - spent,
                percent=percent,
                is_over_budget=spent > line.monthly_limit,
            )
        )

    return BudgetStatusResponse(year=year, month=month, items=items)
