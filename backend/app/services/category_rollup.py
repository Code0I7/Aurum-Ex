"""Spend/income per top-level category, split-aware — shared by
dashboard_service's breakdown and reports_service's category ranking, the
two places that both roll a subcategory's amount up into its parent
(coalesce(parent_id, id)) and now also need a category's share of a split
transaction counted the same way a plain transaction's is.

A split transaction has Transaction.category_id=NULL (see
models/transaction.py's TransactionSplit) — a query that only joins on that
column would silently drop its spending from every category it actually
touches. This walks both sources (a transaction's own category_id, and its
splits' category_ids) and combines them before rolling up, so a category
funded partly by plain transactions and partly by split lines still shows
one correct total.
"""
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import date as date_
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.category import Category
from app.models.enums import TransactionType
from app.models.transaction import Transaction, TransactionSplit
from app.services.category_tree import load_category_tree
from app.services.transaction_service import converted_only, counted_only, split_base_amount


@dataclass
class CategoryRollupChildItem:
    """One leaf category's share of its parent's total — a real
    subcategory, or the parent category itself when some of the spend was
    filed directly under it with no more specific subcategory (category_id
    equals the enclosing CategoryRollupItem.category_id in that case)."""

    category_id: int
    name: str
    color: str
    icon: str | None
    amount: Decimal
    transaction_count: int


@dataclass
class CategoryRollupItem:
    category_id: int
    name: str
    color: str
    icon: str | None
    sort_order: int
    amount: Decimal
    # Distinct transactions contributing to this category — a split
    # transaction counts once per top-level category it touches, same as a
    # plain one counts once for its own category.
    transaction_count: int
    # Populated only when more than one distinct category actually fed this
    # total (a subcategory, or a direct-to-parent line, or several of
    # either) — e.g. a receipt split between "Sweets" and "Alcohol" under
    # "Groceries". A single-source category (the common case, no splitting
    # or subcategories involved) leaves this empty rather than showing a
    # redundant one-item breakdown of itself.
    children: list[CategoryRollupChildItem] = field(default_factory=list)


async def _raw_category_contributions(
    session: AsyncSession,
    *,
    transaction_type: TransactionType,
    start_date: date_ | None,
    end_date: date_ | None,
) -> list[tuple[int, int, Decimal]]:
    """(transaction_id, category_id, amount) for every category a
    transaction of this type/date-range contributed to. A plain transaction
    contributes one row (its own category); a split one contributes one row
    per split line — never both for the same transaction, since a
    transaction is either plain (category_id set, no splits) or split
    (category_id NULL, 2+ splits), enforced at write time."""
    # Суммы в валюте установки: разбивка складывает операции всех счетов
    # (см. transaction_service.converted_only).
    plain_stmt = select(Transaction.id, Transaction.category_id, Transaction.amount_base).where(
        Transaction.type == transaction_type,
        Transaction.category_id.is_not(None),
        counted_only(),
        converted_only(),
    )
    split_stmt = (
        select(
            TransactionSplit.transaction_id,
            TransactionSplit.category_id,
            split_base_amount(TransactionSplit.amount),
        )
        .join(Transaction, Transaction.id == TransactionSplit.transaction_id)
        .where(
            Transaction.type == transaction_type,
            TransactionSplit.category_id.is_not(None),
            counted_only(),
            converted_only(),
        )
    )
    if start_date is not None:
        plain_stmt = plain_stmt.where(Transaction.date >= start_date)
        split_stmt = split_stmt.where(Transaction.date >= start_date)
    if end_date is not None:
        plain_stmt = plain_stmt.where(Transaction.date <= end_date)
        split_stmt = split_stmt.where(Transaction.date <= end_date)

    plain_rows = (await session.execute(plain_stmt)).all()
    split_rows = (await session.execute(split_stmt)).all()
    return [(r[0], r[1], r[2]) for r in plain_rows] + [(r[0], r[1], r[2]) for r in split_rows]


async def rollup_spending_by_top_level_category(
    session: AsyncSession,
    *,
    transaction_type: TransactionType,
    start_date: date_ | None = None,
    end_date: date_ | None = None,
) -> list[CategoryRollupItem]:
    """Every top-level category's total for the period, sorted by amount
    desc (category sort_order as tiebreak — same order the SQL-only version
    used to produce)."""
    contributions = await _raw_category_contributions(
        session, transaction_type=transaction_type, start_date=start_date, end_date=end_date
    )
    if not contributions:
        return []

    categories_by_id = {c.id: c for c in (await session.execute(select(Category))).scalars().all()}
    # Подъём до корня ветки, а не на один шаг: у «Продукты → Молочное → Сыр»
    # родитель не корень, и сыр попал бы в молочное вместо продуктов.
    tree = await load_category_tree(session)

    amount_by_effective: dict[int, Decimal] = defaultdict(Decimal)
    txn_ids_by_leaf: dict[int, set[int]] = defaultdict(set)
    txn_ids_by_effective: dict[int, set[int]] = defaultdict(set)
    # effective (top-level) category id -> {actual leaf category_id: amount}
    # — the leaf is the same as the effective id when a contribution was
    # filed directly on the parent, and a genuine child id otherwise.
    amount_by_leaf: dict[int, dict[int, Decimal]] = defaultdict(lambda: defaultdict(Decimal))
    for transaction_id, category_id, amount in contributions:
        effective_id = tree.top_level_of(category_id) if category_id in categories_by_id else category_id
        amount_by_effective[effective_id] += amount
        amount_by_leaf[effective_id][category_id] += amount
        txn_ids_by_leaf[category_id].add(transaction_id)
        txn_ids_by_effective[effective_id].add(transaction_id)

    items: list[CategoryRollupItem] = []
    for effective_id, amount in amount_by_effective.items():
        category = categories_by_id.get(effective_id)
        leaf_amounts = amount_by_leaf[effective_id]
        children: list[CategoryRollupChildItem] = []
        if len(leaf_amounts) > 1:
            for leaf_id, leaf_amount in sorted(leaf_amounts.items(), key=lambda pair: -pair[1]):
                leaf_category = categories_by_id.get(leaf_id)
                children.append(
                    CategoryRollupChildItem(
                        category_id=leaf_id,
                        name=leaf_category.name if leaf_category else "?",
                        color=leaf_category.color if leaf_category else "#898781",
                        icon=leaf_category.icon if leaf_category else None,
                        amount=leaf_amount,
                        transaction_count=len(txn_ids_by_leaf[leaf_id]),
                    )
                )
        items.append(
            CategoryRollupItem(
                category_id=effective_id,
                name=category.name if category else "?",
                color=category.color if category else "#898781",
                icon=category.icon if category else None,
                sort_order=category.sort_order if category else 0,
                amount=amount,
                transaction_count=len(txn_ids_by_effective[effective_id]),
                children=children,
            )
        )
    items.sort(key=lambda item: (-item.amount, item.sort_order))
    return items


async def monthly_amounts_by_category(
    session: AsyncSession,
    *,
    transaction_type: TransactionType,
    start_date: date_,
    end_date: date_,
) -> dict[tuple[int, int, int], Decimal]:
    """Факт по месяцам и категориям: (год, месяц, категория) → сумма.

    Отдельная функция, а не аргумент к сводке по категориям: там нужен один
    период целиком, здесь — двенадцать подряд, и склеивать это в один вызов
    значило бы усложнить оба.

    Категория остаётся той, что указана в записи, БЕЗ подъёма к родителю:
    план может стоять и на подкатегории, и на ветке целиком, и решать, что
    с чем сравнивать, — дело плана, а не этой функции.
    """
    # В валюте установки — как и сводка выше: план сравнивается с фактом
    # всех счетов сразу.
    plain_stmt = select(
        Transaction.date, Transaction.category_id, Transaction.amount_base
    ).where(
        Transaction.type == transaction_type,
        Transaction.category_id.is_not(None),
        Transaction.date >= start_date,
        Transaction.date <= end_date,
        counted_only(),
        converted_only(),
    )
    split_stmt = (
        select(Transaction.date, TransactionSplit.category_id, split_base_amount(TransactionSplit.amount))
        .join(Transaction, Transaction.id == TransactionSplit.transaction_id)
        .where(
            Transaction.type == transaction_type,
            TransactionSplit.category_id.is_not(None),
            Transaction.date >= start_date,
            Transaction.date <= end_date,
            counted_only(),
            converted_only(),
        )
    )

    totals: dict[tuple[int, int, int], Decimal] = defaultdict(Decimal)
    for stmt in (plain_stmt, split_stmt):
        for tx_date, category_id, amount in (await session.execute(stmt)).all():
            totals[(tx_date.year, tx_date.month, category_id)] += amount
    return totals
