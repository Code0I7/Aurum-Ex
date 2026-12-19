## Dashboard, Cash Flow & Reports

Read-only aggregation endpoints — the numbers behind the charts. Useful for pulling summary data into
an external dashboard without recomputing it yourself.

| Method | Path | Description |
|---|---|---|
| `GET` | `/dashboard/summary` | Headline numbers for a period. `?year=&month=&range=month\|year\|all` (default: this month). |
| `GET` | `/cash-flow` | Income against expense, month by month, opening balances included. `?start_date=&end_date=` (default: all history). |
| `GET` | `/reports/category-spending` | One category's spend over time. `?category_id=` (required) `&start_date=&end_date=`. |
| `GET` | `/reports/category-ranking` | Categories ranked by total over a period. `?kind=expense\|income` (default `expense`) `&start_date=&end_date=`. |

**`GET /dashboard/summary` response:**

```json
{
  "year": 2026, "month": 8, "start_date": "2026-08-01", "end_date": "2026-08-31",
  "real_income": "5200.00",
  "spent": "3120.45",
  "to_people": "400.00",
  "lent_net": "150.00",
  "net": "2079.55",
  "transferred_out": "500.00",
  "hours_worked": "160.00",
  "earned_per_hour": "32.50",
  "spending_by_category": [
    { "category_id": 4, "name": "Groceries", "color": "#22c55e", "icon": "shopping-cart",
      "amount": "612.30", "percent": 19.6, "children": [] }
  ],
  "income_by_category": [],
  "accounts": [
    { "account_id": 1, "name": "Checking", "balance": "1523.40", "currency": "USD",
      "balance_base": "1523.40", "reserved": "300.00", "available": "1223.40", "nature": "asset" }
  ],
  "largest_expenses": [],
  "monthly": [ { "year": 2026, "month": 7, "income": "5200.00", "expense": "3400.00", "net": "1800.00" } ],
  "daily": [ { "date": "2026-08-01", "income": "0.00", "expense": "42.50", "net": "-42.50" } ]
}
```

- `real_income` is earnings only: money received from people is never income, whichever
  `settlement_kind` it carried.
- `spent` includes what was given to people for good, and what was lent when
  `lending_is_spending` is on. `to_people` is how much of `spent` went to people rather than into
  purchases; `lent_net` is lending minus repayments received, reported either way so the gap between
  the period's result and the money that actually moved is always named on screen.
- `accounts` balances are **as of today** and don't depend on the period: "how much do I have right
  now" has nothing to do with which months you're looking at.
- `daily` is only filled in when `range=month` — a day-resolution series over five years is a chart
  nobody can read.

**`GET /cash-flow` response:**

```json
{
  "start_date": null, "end_date": null,
  "points": [ { "year": 2026, "month": 7, "income": "5200.00", "expense": "3400.00",
                "net": "1800.00", "opening": "0.00" } ],
  "total_income": "62400.00", "total_expense": "40800.00",
  "total_net": "21600.00", "total_opening": "7354.71"
}
```

Transfers between your own accounts are excluded — they are neither income nor expense. Accounts'
opening balances **are** included: they were earned too, just before the ledger starts, and without
them the result doesn't match what's on the cards.

## Insights & Advice

Rules-based, computed on read — no ML, no background jobs. Both read from the same transaction /
account / asset data as everything else; thresholds are configurable via [Settings](administration.md#settings).

| Method | Path | Description |
|---|---|---|
| `GET` | `/insights/alerts` | Active alerts (negative cash flow streak, declining capital, over-budget category, risky allocation, idle cash). |
| `GET` | `/advice` | Current-month spending, savings, budget pressure, net repayments, uncategorized purchases (3+), and active goals (target met, overdue, or due within 14 days). At most one observation per type. |

Both return a `key` + machine-readable `params` per item rather than pre-rendered text — the
frontend interpolates a localized message client-side, so build your own message from `key`/`params`
if you're consuming this programmatically rather than trying to parse rendered strings.

```json
// GET /insights/alerts
{ "alerts": [ { "key": "idle_cash", "severity": "warning", "params": { "account_id": 2, "days": 75 } } ] }

// GET /advice
{ "items": [ { "key": "rising_category", "tone": "warning", "params": { "category": "Dining", "percent": 34.2 } } ] }
```
