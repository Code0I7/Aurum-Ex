"""Personalized, read-only financial advice — a curated set of insights
computed from data that already exists (transactions, budgets, category
totals). Unlike insights_service.py's proactive alerts (urgent, shown as a
banner on every page), these are advisory notes shown only on the dedicated
Advice page — a mix of positive, neutral, and cautionary tone, not just
warnings, and not something the user needs to act on immediately.
"""
import calendar
from collections import defaultdict
from datetime import date
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.category import Category
from app.models.enums import GoalStatus, TransactionType
from app.models.transaction import Transaction
from app.services.budget_service import get_budget_status
from app.services.transaction_service import converted_only, counted_only
from app.schemas.advice import AdviceItem, AdviceResponse
from app.schemas.dashboard import DashboardSummary
from app.services.dashboard_service import get_dashboard_summary
from app.models.goal import Goal, GoalContribution
from app.schemas.budget import BudgetStatusResponse
from app.services.category_rollup import monthly_amounts_by_category
from app.services.category_tree import load_category_tree

GOAL_REMINDER_DAYS = 14
UNCATEGORIZED_MIN_COUNT = 3
TRAILING_MONTHS = 3
RISING_CATEGORY_THRESHOLD_PERCENT = 25
# В скольких из прошлых месяцев категория должна встречаться, чтобы среднее
# по ней что-то значило. Два из трёх: требовать все три значило бы молчать
# про сезонные траты, требовать один — сравнивать с числом, выдуманным из
# единственной покупки.
MIN_TRAILING_MONTHS = 2
# Насколько траты должны вырасти в рублях, а не только в процентах.
RISING_CATEGORY_MIN_DIFFERENCE = Decimal("500")
SAVINGS_RATE_TREND_THRESHOLD_POINTS = 5


def _month_bounds(year: int, month: int) -> tuple[date, date]:
    last_day = calendar.monthrange(year, month)[1]
    return date(year, month, 1), date(year, month, last_day)


def _previous_month(year: int, month: int) -> tuple[int, int]:
    return (year - 1, 12) if month == 1 else (year, month - 1)


async def _category_expense_totals(session: AsyncSession, year: int, month: int) -> dict[int, Decimal]:
    start, end = _month_bounds(year, month)
    totals = await monthly_amounts_by_category(
        session, transaction_type=TransactionType.EXPENSE, start_date=start, end_date=end,
    )
    return {category: total for (_, _, category), total in totals.items()}


async def _rising_category_advice(session: AsyncSession, year: int, month: int) -> AdviceItem | None:
    """The expense category furthest above its own trailing-3-month average,
    if that's at least RISING_CATEGORY_THRESHOLD_PERCENT higher."""
    current_totals = await _category_expense_totals(session, year, month)
    if not current_totals:
        return None

    trailing_totals: dict[int, Decimal] = defaultdict(Decimal)
    # Сколько из прошлых месяцев в категории вообще что-то было. Среднее по
    # трём месяцам у категории, потраченной один раз, — это не среднее.
    months_seen: dict[int, int] = defaultdict(int)
    y, m = year, month
    for _ in range(TRAILING_MONTHS):
        y, m = _previous_month(y, m)
        for cat_id, amount in (await _category_expense_totals(session, y, m)).items():
            trailing_totals[cat_id] += amount
            months_seen[cat_id] += 1

    best: tuple[float, int, Decimal, Decimal] | None = None
    for cat_id, current in current_totals.items():
        seen = months_seen.get(cat_id, 0)
        # Нужна хотя бы пара месяцев подряд, иначе «выросли» сказать не о
        # чем. Раньше сумма делилась на три всегда: одна покупка на 56 ₽
        # три месяца назад давала «среднее» 18,67 ₽, и любая нормальная
        # трата после неё выглядела ростом на полторы тысячи процентов.
        # Совет при этом вытеснял настоящие изменения — он же самый
        # большой по проценту.
        if seen < MIN_TRAILING_MONTHS:
            continue
        # Делим на месяцы, в которых траты были, а не на длину окна:
        # пропущенный месяц означает «не покупали», а не «потратили ноль».
        average = trailing_totals[cat_id] / seen
        if average <= 0:
            continue
        difference = current - average
        # Абсолютный порог рядом с процентным. Рост со 120 ₽ до 200 ₽ — это
        # 67%, но говорить о нём не стоит: восемьдесят рублей не меняют
        # ни одного решения, а место в советах занимают.
        if difference < RISING_CATEGORY_MIN_DIFFERENCE:
            continue
        increase_percent = float(difference / average * 100)
        if increase_percent >= RISING_CATEGORY_THRESHOLD_PERCENT and (best is None or increase_percent > best[0]):
            best = (increase_percent, cat_id, current, average)

    if best is None:
        return None

    increase_percent, cat_id, current, average = best
    category = await session.get(Category, cat_id)
    if category is None:
        return None

    return AdviceItem(
        key="rising_category",
        tone="warning",
        params={
            "category": category.name,
            "percent": round(increase_percent),
            "current": float(current),
            "average": float(average),
        },
    )


async def _unbudgeted_top_category_advice(session: AsyncSession, year: int, month: int, status: BudgetStatusResponse) -> AdviceItem | None:
    """This month's highest-spending expense category that has no budget.

    Лимит у категории может быть не только своим: категория с планом
    получает строку бюджета, выведенную из него (см. budget_service). Совет
    смотрел только в таблицу бюджетов и продолжал требовать завести бюджет
    там, где план уже был, — то есть просил завести вторую запись про ту же
    цифру.
    """
    current_totals = await _category_expense_totals(session, year, month)
    if not current_totals:
        return None

    tree = await load_category_tree(session)
    budgeted_ids = {item.category_id for item in status.items}
    for item in status.items:
        budgeted_ids.update(tree.descendants_of(item.category_id))

    for cat_id, amount in sorted(current_totals.items(), key=lambda item: item[1], reverse=True):
        if cat_id in budgeted_ids:
            continue
        category = await session.get(Category, cat_id)
        if category is None:
            continue
        return AdviceItem(
            key="unbudgeted_top_category",
            tone="neutral",
            params={"category": category.name, "amount": float(amount)},
        )

    return None


async def _savings_rate_trend_advice(session: AsyncSession, year: int, month: int, current: DashboardSummary) -> AdviceItem | None:
    """This month's savings rate (net / real_income) vs. last month's, when
    the swing is large enough to be worth mentioning."""
    prev_year, prev_month = _previous_month(year, month)
    previous = await get_dashboard_summary(session, prev_year, prev_month)

    if current.real_income <= 0 or previous.real_income <= 0:
        return None

    current_rate = float(current.net / current.real_income * 100)
    previous_rate = float(previous.net / previous.real_income * 100)
    diff = current_rate - previous_rate

    if abs(diff) < SAVINGS_RATE_TREND_THRESHOLD_POINTS:
        return None

    return AdviceItem(
        key="savings_rate_trend",
        tone="positive" if diff > 0 else "warning",
        params={"rate": round(current_rate), "diff": round(diff)},
    )


def _daily_pressure_advice(status: BudgetStatusResponse) -> AdviceItem | None:
    item = max(status.items, key=lambda row: row.high_days, default=None)
    if not item or item.high_days < 3 or not item.daily_limit:
        return None
    return AdviceItem(
        key="daily_pressure", tone="warning",
        params={"category": item.category_name, "amount": float(item.daily_limit), "days": item.high_days},
    )


def _budget_pressure_advice(status: BudgetStatusResponse) -> AdviceItem | None:
    item = max(status.items, key=lambda row: row.percent, default=None)
    if item is None or item.percent < 80:
        return None

    return AdviceItem(
        key="budget_over_limit" if item.is_over_budget else "budget_near_limit",
        tone="warning" if item.is_over_budget else "neutral",
        params={"category": item.category_name, "amount": float(abs(item.remaining))},
    )


async def _goal_advice(session: AsyncSession, cutoff: date) -> list[AdviceItem]:
    # Дата закрытия известна, предыдущие редакции срока и цели не хранятся.
    saved = func.coalesce(func.sum(GoalContribution.amount), 0)
    goals = await session.execute(
        select(Goal, saved)
        .outerjoin(GoalContribution, (GoalContribution.goal_id == Goal.id) & (GoalContribution.date <= cutoff))
        .group_by(Goal.id)
        .order_by(Goal.planned_on.asc().nulls_last(), Goal.id)
    )
    items: dict[str, AdviceItem] = {}
    for goal, balance in goals:
        if goal.status != GoalStatus.ACTIVE and (goal.closed_at is None or goal.closed_at <= cutoff):
            continue
        if (goal.started_on or goal.created_at.date()) > cutoff:
            continue
        remaining = goal.target_amount - balance
        if remaining <= 0:
            key, tone = "goal_reached", "positive"
        elif not goal.planned_on or (goal.planned_on - cutoff).days > GOAL_REMINDER_DAYS:
            continue
        elif goal.planned_on < cutoff:
            key, tone = "goal_overdue", "warning"
        else:
            key, tone = "goal_due_soon", "neutral"
        if key not in items:
            items[key] = AdviceItem(
                key=key, tone=tone,
                params={
                    "goal": goal.name,
                    "amount": float(goal.target_amount if remaining <= 0 else remaining),
                    "date": goal.planned_on.isoformat() if goal.planned_on else "",
                },
            )
    return list(items.values())


async def _uncategorized_advice(session: AsyncSession, year: int, month: int) -> AdviceItem | None:
    start, end = _month_bounds(year, month)
    count, total = (await session.execute(
        select(func.count(Transaction.id), func.sum(Transaction.amount_base)).where(
            Transaction.type == TransactionType.EXPENSE,
            Transaction.date.between(start, end),
            Transaction.category_id.is_(None),
            ~Transaction.splits.any(),  # У разбитого чека категории хранятся на позициях.
            counted_only(),
            converted_only(),
        )
    )).one()
    if count < UNCATEGORIZED_MIN_COUNT:
        return None
    return AdviceItem(
        key="uncategorized_purchases", tone="neutral",
        params={"count": count, "amount": float(total)},
    )


def _repayments_advice(summary: DashboardSummary) -> AdviceItem | None:
    if summary.spent >= 0 or summary.to_people >= 0:
        return None
    return AdviceItem(
        key="repayments_above_purchases", tone="neutral",
        params={"returned": float(-summary.to_people), "purchases": float(summary.spent - summary.to_people)},
    )


async def get_advice(session: AsyncSession, year: int | None = None, month: int | None = None) -> AdviceResponse:
    today = date.today()
    year, month = year or today.year, month or today.month
    cutoff = min(today, _month_bounds(year, month)[1])
    status = await get_budget_status(session, year, month)
    current = await get_dashboard_summary(session, year, month)
    candidates = [
        await _rising_category_advice(session, year, month),
        await _unbudgeted_top_category_advice(session, year, month, status),
        await _savings_rate_trend_advice(session, year, month, current),
        _daily_pressure_advice(status),
        _budget_pressure_advice(status),
        _repayments_advice(current),
        await _uncategorized_advice(session, year, month),
    ]
    items = [item for item in candidates if item is not None]
    items.extend(await _goal_advice(session, cutoff))
    return AdviceResponse(items=items)
