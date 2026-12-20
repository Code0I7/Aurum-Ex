"""Shape of a full-database backup file (see services/backup_service.py)."""
from datetime import date as date_
from datetime import datetime
from decimal import Decimal
from typing import Annotated
from uuid import UUID

from app.schemas.account import CardScheme
from app.schemas.transaction_template import TransactionTemplateData as TransactionTemplateBackup
from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.models.enums import (
    AccountKind,
    AccountNature,
    AssetClass,
    CapitalRole,
    CategoryKind,
    CryptoTransactionType,
    GoalStatus,
    InvestmentKind,
    ParticipantKind,
    PlanFrequency,
    PlanMonthDay,
    RecurringFrequency,
    RiskLevel,
    SettlementKind,
    TradeSide,
    TransactionType,
    UnitKind,
)


class AccountBackup(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    # Переименовано вместе с моделью: type -> kind (см. models/enums.py).
    kind: AccountKind
    currency: str
    color: str | None
    is_archived: bool

    # Поля Aurum-Ex со значениями по умолчанию — бэкап, снятый до их
    # появления, восстанавливается без правки файла.
    nature: AccountNature = AccountNature.ASSET
    card_scheme: CardScheme | None = None
    card_brand: str | None = Field(default=None, max_length=50)
    card_last4: str | None = Field(default=None, pattern=r"^[0-9]{4}$")
    bank_id: int | None = None
    opening_balance: Decimal = Decimal("0")
    default_tx_fee: Decimal | None = Field(default=None, ge=0, decimal_places=2, max_digits=18)
    next_charge_date: date_ | None = None
    opening_date: date_ | None = None
    allow_negative: bool = False


class CategoryBackup(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    kind: CategoryKind
    icon: str | None
    color: str
    sort_order: int
    is_default: bool
    # Defaulted so a backup exported before subcategories existed still
    # imports cleanly under the same format version.
    parent_id: int | None = None
    # То же и здесь: копия, снятая до появления списка наблюдения,
    # восстанавливается с пустым списком, а не падает.
    is_watched: bool = False


class TagBackup(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    is_archived: bool = False


class TransactionBackup(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    # Публичный идентификатор записи. Переносится, чтобы ссылка на операцию,
    # выписанная вне приложения, пережила восстановление; новый в этом
    # случае означал бы, что все прежние ссылки указывают в никуда.
    uuid: UUID | None = None
    account_id: int
    category_id: int | None
    transfer_account_id: int | None
    type: TransactionType
    amount: Decimal
    description: str | None = None
    merchant: str | None
    date: date_

    # Поля Aurum-Ex. У всех есть значение по умолчанию, поэтому бэкап,
    # снятый до их появления, восстанавливается без правки файла: валюта
    # берётся базовой, курс — единичным, сумма в базовой валюте равна
    # исходной. Ровно тот случай, ради которого в файл пишется версия
    # приложения (см. APP_VERSION в core/config.py).
    currency: str = "RUB"
    exchange_rate: Decimal | None = Decimal("1")
    amount_base: Decimal | None = None
    # Вторая сторона перевода между валютами. Пусто в бэкапе, снятом до их
    # появления, — и это верно: тогда перевод между разными валютами
    # записать было нельзя.
    transfer_amount: Decimal | None = None
    transfer_currency: str | None = None
    transfer_amount_base: Decimal | None = None
    participant_id: int | None = None
    store_id: int | None = None
    counterparty_id: int | None = None
    transit_party_id: int | None = None
    settlement_kind: SettlementKind | None = None
    refunded_amount: Decimal = Decimal("0")
    is_excluded: bool = False
    day_order: int = 0

    @model_validator(mode="after")
    def _fill_amount_base(self) -> "TransactionBackup":
        # Старый бэкап не знает о сумме в базовой валюте — для однвалютной
        # установки она совпадает с самой суммой.
        #
        # Отсутствующее поле и пустое теперь разные вещи: пустое означает
        # «курс на дату не загружен», и подставить туда сумму значило бы
        # придумать курс один к одному. Отличаем по тому, было ли поле в
        # файле вообще.
        if self.amount_base is None and "amount_base" not in self.model_fields_set:
            self.amount_base = self.amount
        return self

    # Defaulted so a backup exported before tags existed still imports
    # cleanly under the same format version. Not a plain column — populated
    # explicitly in build_backup() from the `tags` relationship, since
    # from_attributes can't map a `tags` relationship to a `tag_ids` field.
    tag_ids: list[int] = Field(default_factory=list)


class TransactionSplitBackup(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    transaction_id: int
    category_id: int | None
    amount: Decimal
    note: str | None


class TransactionCounterpartySplitBackup(BaseModel):
    """Доля человека в операции, разделённой между несколькими."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    transaction_id: int
    counterparty_id: int | None
    amount: Decimal
    note: str | None


class TransferMatchDismissalBackup(BaseModel):
    """Ответ «это разные операции» по паре, похожей на один перевод.

    В копии, потому что это решение человека, а не вычисление: без него
    после восстановления все отклонённые пары вернулись бы в список."""

    model_config = ConfigDict(from_attributes=True)

    first_id: int
    second_id: int


class AssetBackup(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    asset_class: AssetClass
    currency: str
    notes: str | None
    # Defaulted so a backup exported before capital_role/monthly_cash_flow
    # existed still imports cleanly under the same format version.
    capital_role: CapitalRole = CapitalRole.NEUTRAL
    monthly_cash_flow: Decimal | None = None
    # Defaulted so a backup exported before risk_level existed still
    # imports cleanly under the same format version.
    risk_level: RiskLevel = RiskLevel.MEDIUM
    # Квартира, в которой живут, и машина, на которой ездят. По умолчанию
    # не входят в главную цифру капитала: шесть миллионов, из которых 5,8
    # — жильё, которое не продадут, — число, на которое нельзя опереться.
    is_personal_use: bool = False

class AssetValuationBackup(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    asset_id: int
    value: Decimal
    as_of_date: date_


class CryptoPortfolioBackup(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    color: str | None
    is_archived: bool


class CryptoHoldingBackup(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    # asset_id doubles as this row's own primary key (see
    # models/crypto.py's CryptoHolding) — there's no separate `id`. No
    # quantity here — it's derived from crypto_transactions below, not
    # stored.
    asset_id: int
    # Defaulted so a backup exported before crypto portfolios existed still
    # imports cleanly under the same format version — restore_backup()
    # resolves a missing/unknown portfolio_id to an auto-created fallback
    # portfolio (see services/backup_service.py).
    portfolio_id: int | None = None
    network: str | None = Field(default=None, max_length=64)
    coingecko_id: str
    symbol: str
    name: str
    thumb_url: str | None
    last_price: Decimal | None = None
    price_change_1h: Decimal | None = None
    price_change_24h: Decimal | None = None
    price_change_7d: Decimal | None = None
    # Defaulted so a backup exported before 30d/1y existed still imports
    # cleanly under the same format version.
    price_change_30d: Decimal | None = None
    price_change_1y: Decimal | None = None


class CryptoTransactionBackup(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    asset_id: int
    type: CryptoTransactionType
    quantity: Decimal
    price_per_unit: Decimal
    date: date_
    note: str | None


class BudgetBackup(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    category_id: int
    monthly_limit: Decimal


class GoalBackup(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    target_amount: Decimal
    # Три даты цели: начало накопления, планируемое завершение и
    # фактическое. Первая раньше называлась target_date и показывалась как
    # срок — заполняли её началом (см. миграцию 0021). У копии, снятой до
    # переименования, поля started_on нет, и цель восстановится без даты
    # начала: подставить туда старое значение можно, но это было бы
    # угадыванием за человека.
    started_on: date_ | None = None
    planned_on: date_ | None = None
    # Счёт, на котором лежит отложенное, и чем цель закончилась. Ничего из
    # этого в копию не попадало: восстановленная установка возвращала все
    # цели активными и без привязки к счетам, то есть заново резервировала
    # деньги под то, что давно куплено.
    account_id: int | None = None
    status: GoalStatus = GoalStatus.ACTIVE
    closed_at: date_ | None = None


class GoalContributionBackup(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    goal_id: int
    amount: Decimal
    date: date_
    note: str | None
    # С какого счёта отложено. Без этого поля восстановление теряет
    # разбивку резерва по счетам, и цель, накопленная с двух карт,
    # возвращается как накопленная ниоткуда.
    account_id: int | None = None
    # Трата, которой цель была реализована.
    transaction_id: int | None = None


class RecurringTransactionBackup(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    account_id: int
    category_id: int | None
    transfer_account_id: int | None
    type: TransactionType
    amount: Decimal
    description: str
    merchant: str | None
    notes: str | None
    frequency: RecurringFrequency
    anchor_date: date_
    last_posted_date: date_ | None
    is_active: bool


class AppSettingsBackup(BaseModel):
    planning_years: dict[Annotated[str, Field(pattern=r"^(197[0-9]|19[89][0-9]|2[01][0-9]{2}|2200)$")], bool] = Field(default_factory=dict)
    model_config = ConfigDict(from_attributes=True)

    currency: str
    # Defaulted so a backup exported before these thresholds existed still
    # imports cleanly under the same format version.
    negative_cash_flow_threshold_months: int = 2
    net_worth_decline_threshold_months: int = 2
    # Defaulted so a backup exported before this threshold existed still
    # imports cleanly under the same format version.
    risky_allocation_threshold_percent: int = 20
    # Defaulted so a backup exported before idle-cash thresholds existed
    # still imports cleanly under the same format version.
    idle_cash_threshold_amount: Decimal = Decimal("1000")
    idle_cash_threshold_days: int = 60
    # С какой даты данным можно доверять. Проставляется при переносе
    # таблицы и отсекает советы по неполной истории.
    reliable_from: date_ | None = None
    # Настройки вида. Их не было в копии вовсе — колонки добавились
    # миграциями после первой версии формата, а сюда их дописать забыли, и
    # восстановление молча возвращало значения по умолчанию. Заметить это
    # можно было бы только по тому, что список операций после
    # восстановления снова открывается на двадцати строках.
    default_dashboard_range: str = "year"
    default_page_size: int = 50
    group_repeats_by_default: bool = True
    day_dividers_by_default: bool = True
    default_account_id: int | None = None
    show_cents: bool = True
    # Считать ли данное в долг тратой. Со значением по умолчанию, как и
    # всё, что появилось после первой версии формата.
    lending_is_spending: bool = True
    # Считать ли личные вещи в разрезе по риску. Со значением по умолчанию,
    # как и всё, что появилось после первой версии формата.
    risk_counts_personal_use: bool = True
    # Язык установки. Со значением по умолчанию, как и всё, что появилось
    # после первой версии формата: копия, снятая раньше, восстанавливается
    # без правки файла.
    language: str = "ru"


# --- Справочники и разделы Aurum-Ex ---
#
# Всё ниже добавлено после первой версии формата и объявлено со значением по
# умолчанию (пустой список). Бэкап, снятый раньше, восстанавливается без
# правки файла и без смены номера формата — ровно та же схема, что уже
# применялась к тегам, разбивкам, бюджетам и целям.
#
# Копия, молча теряющая половину данных, хуже отсутствия копии: она обещает
# безопасность, которой не даёт. Поэтому каждая таблица, появившаяся в
# Aurum-Ex, попадает сюда в том же выпуске, что и сама таблица.


class BankBackup(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    color: str | None = None
    sort_order: int = 0


class CurrencyBackup(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    code: str
    symbol: str | None = None
    name: str | None = None
    cbr_nominal: int = 1
    # Внутренний код валюты у источника курсов. Пусто в копии, снятой до его
    # появления: он и так заполнится при первой загрузке курсов.
    cbr_code: str | None = None
    is_active: bool = True


class ExchangeRateBackup(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    code: str
    rate_date: date_
    rate: Decimal
    published_for: date_ | None = None


class UnitBackup(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    kind: UnitKind
    factor: Decimal = Decimal("1")
    is_base: bool = False
    sort_order: int = 0


class ParticipantBackup(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    kind: ParticipantKind
    color: str | None = None
    is_archived: bool = False


class StoreBackup(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    location: str | None = None
    group_name: str | None = None
    notes: str | None = None
    is_archived: bool = False


class CounterpartyBackup(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    group_name: str | None = None
    notes: str | None = None
    is_archived: bool = False


class ProductBackup(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    unit_id: int | None = None
    barcode: str | None = None
    notes: str | None = None
    is_archived: bool = False


class TransactionItemBackup(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    transaction_id: int
    product_id: int | None = None
    name: str
    quantity: Decimal | None = None
    unit_id: int | None = None
    pack_size: Decimal | None = None
    pack_unit_id: int | None = None
    price: Decimal | None = None
    amount: Decimal | None = None
    note: str | None = None
    position: int = 0


class CreditTermsBackup(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    account_id: int
    annual_rate_percent: Decimal | None = None
    credit_limit: Decimal | None = None
    grace_days: int | None = None
    payment_day: int | None = None
    minimum_payment: Decimal | None = None
    # Со значением по умолчанию, как и всё, что появилось после первой
    # версии формата: копия, снятая раньше, восстанавливается без правки.
    minimum_payment_percent: Decimal | None = None
    opened_on: date_ | None = None
    closes_on: date_ | None = None
    notes: str | None = None


class CreditRateBackup(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    account_id: int
    name: str
    percent: Decimal
    condition: str | None = None
    sort_order: int = 0


class PlanBackup(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    category_id: int | None = None
    participant_id: int | None = None
    kind: PlanFrequency
    repeat_every: int = 1
    weekdays: list[int] | None = None
    month_day_mode: PlanMonthDay | None = None
    month_days: list[int] | None = None
    nth_weekday: int | None = None
    months: list[int] | None = None
    skip_weekends: bool = False
    currency: str = "RUB"
    workdays_only: bool = False
    note: str | None = None
    is_active: bool = True

    @model_validator(mode="before")
    @classmethod
    def accept_old_plans(cls, data):
        """Выгрузки до версии 0016 знали три вида плана и галочку «будни».

        Отказать им — значит сказать человеку, что его собственная копия
        больше не читается, и это худшее, что может сделать восстановление.
        Виды переименованы один в один, а «будни» стали «пропускать
        выходные» и означают ровно то же самое.
        """
        if not isinstance(data, dict):
            return data

        renamed = {"monthly": "month", "daily": "day", "MONTHLY": "MONTH", "DAILY": "DAY"}
        if data.get("kind") in renamed:
            data = {**data, "kind": renamed[data["kind"]]}
        if "weekdays_only" in data:
            data = {**data, "skip_weekends": bool(data.get("skip_weekends") or data["weekdays_only"])}
            data.pop("weekdays_only", None)
        return data


class PlanPeriodBackup(BaseModel):
    """Отрезок плана. Отдельной таблицей с версии 0011: у плана их может
    быть несколько, и в одну строку они не помещаются."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    plan_id: int
    amount: Decimal
    valid_from: date_
    valid_to: date_ | None = None
    note: str | None = None
    is_archived: bool = False


class WorkPeriodBackup(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    participant_id: int | None = None
    year: int
    month: int
    hours: Decimal = Decimal("0")
    workdays: int | None = None


class InvestmentPortfolioBackup(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    color: str | None = None
    is_archived: bool = False


class InvestmentHoldingBackup(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    portfolio_id: int
    name: str
    ticker: str | None = None
    kind: InvestmentKind
    currency: str = "RUB"
    external_id: str | None = None
    last_price: Decimal | None = None
    last_price_at: datetime | None = None
    risk_level: RiskLevel = RiskLevel.MEDIUM
    notes: str | None = None
    is_archived: bool = False


class TradeLinkBackup(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    trade_id: int
    transaction_id: int


class InvestmentTradeBackup(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    holding_id: int
    side: TradeSide
    quantity: Decimal
    price_per_unit: Decimal
    fee: Decimal = Decimal("0")
    trade_date: date_
    day_order: int = 0
    account_id: int | None = None
    note: str | None = None


class WidgetBackup(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    widget_type: str
    title: str | None = None
    period: str = "current_month"
    row: int = 0
    column: int = 0
    width: int = 1
    config: dict = Field(default_factory=dict)
    is_visible: bool = True


class BackupPayload(BaseModel):
    """A full, portable snapshot of every table. `aurum_backup_version` is
    checked on import so an incompatible/future file is rejected cleanly
    instead of half-applied."""

    checksum: str | None = None
    aurum_backup_version: int
    exported_at: datetime
    app_version: str
    accounts: list[AccountBackup]
    categories: list[CategoryBackup]
    # Defaulted so a backup exported before tags existed still imports
    # cleanly under the same format version.
    transaction_templates: list[TransactionTemplateBackup] = Field(default_factory=list)
    tags: list[TagBackup] = Field(default_factory=list)
    transactions: list[TransactionBackup]
    # Defaulted so a backup exported before transaction splitting existed
    # still imports cleanly under the same format version.
    transaction_splits: list[TransactionSplitBackup] = Field(default_factory=list)
    # Разбивка между людьми. Пусто в копии, снятой до её появления, — и это
    # верно: тогда разделить операцию между людьми было нельзя.
    transaction_counterparty_splits: list[TransactionCounterpartySplitBackup] = Field(
        default_factory=list
    )
    # Пусто в копии, снятой до появления поиска повторов переводов.
    transfer_match_dismissals: list[TransferMatchDismissalBackup] = Field(default_factory=list)
    assets: list[AssetBackup]
    asset_valuations: list[AssetValuationBackup]
    # Defaulted so a backup exported before crypto holdings/portfolios
    # existed still imports cleanly under the same format version.
    crypto_portfolios: list[CryptoPortfolioBackup] = Field(default_factory=list)
    crypto_holdings: list[CryptoHoldingBackup] = Field(default_factory=list)
    crypto_transactions: list[CryptoTransactionBackup] = Field(default_factory=list)
    # Defaulted so a backup exported before budgets existed still imports
    # cleanly under the same format version.
    budgets: list[BudgetBackup] = Field(default_factory=list)
    # Defaulted so a backup exported before goals existed still imports
    # cleanly under the same format version.
    goals: list[GoalBackup] = Field(default_factory=list)
    goal_contributions: list[GoalContributionBackup] = Field(default_factory=list)
    # Defaulted so a backup exported before recurring transactions existed
    # still imports cleanly under the same format version.
    recurring_transactions: list[RecurringTransactionBackup] = Field(default_factory=list)
    # Defaulted so a backup exported before the currency setting existed
    # still imports cleanly under the same format version.
    # Справочники и разделы Aurum-Ex. Все со значением по умолчанию: бэкап,
    # снятый до их появления, восстанавливается без правки файла.
    banks: list[BankBackup] = Field(default_factory=list)
    currencies: list[CurrencyBackup] = Field(default_factory=list)
    exchange_rates: list[ExchangeRateBackup] = Field(default_factory=list)
    units: list[UnitBackup] = Field(default_factory=list)
    participants: list[ParticipantBackup] = Field(default_factory=list)
    stores: list[StoreBackup] = Field(default_factory=list)
    counterparties: list[CounterpartyBackup] = Field(default_factory=list)
    products: list[ProductBackup] = Field(default_factory=list)
    transaction_items: list[TransactionItemBackup] = Field(default_factory=list)
    credit_terms: list[CreditTermsBackup] = Field(default_factory=list)
    credit_rates: list[CreditRateBackup] = Field(default_factory=list)
    plans: list[PlanBackup] = Field(default_factory=list)
    plan_periods: list[PlanPeriodBackup] = Field(default_factory=list)
    work_periods: list[WorkPeriodBackup] = Field(default_factory=list)
    investment_portfolios: list[InvestmentPortfolioBackup] = Field(default_factory=list)
    investment_holdings: list[InvestmentHoldingBackup] = Field(default_factory=list)
    trade_links: list[TradeLinkBackup] = Field(default_factory=list)
    investment_trades: list[InvestmentTradeBackup] = Field(default_factory=list)
    widgets: list[WidgetBackup] = Field(default_factory=list)
    app_settings: AppSettingsBackup = Field(default_factory=lambda: AppSettingsBackup(currency="USD"))
