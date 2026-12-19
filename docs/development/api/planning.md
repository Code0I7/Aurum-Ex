## Budgets

One monthly spending limit per **expense** category (income categories can't be budgeted; each
category can have at most one budget). A budget on a branch sees its subcategories too.

| Method | Path | Description |
|---|---|---|
| `GET` | `/budgets` | List all budgets. |
| `GET` | `/budgets/status` | Budgets vs. actual spend for a month. `?year=&month=` (default: current month). |
| `POST` | `/budgets` | Create a budget. `400` if the category already has one, or isn't an expense category. |
| `PATCH` | `/budgets/{id}` | Update `monthly_limit`. |
| `DELETE` | `/budgets/{id}` | Delete a budget. |

**Create body:** `{"category_id": 4, "monthly_limit": 500}`.

**`GET /budgets/status` response:**

```json
{
  "year": 2026,
  "month": 8,
  "items": [
    {
      "budget_id": 1,
      "source": "budget",
      "category_id": 4,
      "category_name": "Groceries",
      "category_color": "#22c55e",
      "category_icon": "shopping-cart",
      "monthly_limit": "500.00",
      "spent": "612.30",
      "remaining": "-112.30",
      "percent": 122.46,
      "is_over_budget": true
    }
  ]
}
```

`percent` can exceed `100` on purpose — clamp it client-side if you're rendering a progress bar.
`source` is `"budget"` for a real budget row and `"plan"` for a ceiling implied by a
[plan](planning.md#plans--work-periods), whose `budget_id` is then `null`.

## Plans & Work Periods

A plan describes what the year is supposed to look like. It's written once and expands itself: a
monthly line, a daily line times the days in the month, a one-off in its own month. Each plan carries
`periods` — the amount and the date it starts applying from — because prices change in jumps, and the
correct record is "it became this much from this month", not a retroactively rewritten past.

**`PlanFrequency`:** `one_off` · `day` · `week` · `month` · `year`
**`PlanMonthDay`** (for monthly plans): `day_of_month` · `nth_weekday` · `last_day` ·
`first_workday` · `last_workday`

| Method | Path | Description |
|---|---|---|
| `GET` | `/plans` | List plans with their periods. |
| `POST` | `/plans` | Create a plan. `periods` is required and needs at least one entry. |
| `PATCH` | `/plans/{id}` | Update (partial). Sending `periods` replaces the whole list. |
| `DELETE` | `/plans/{id}` | Delete a plan. |
| `GET` | `/plans/overview` | `?year=` — plan vs. actual per category per month, with income/expense/free totals. |
| `GET` | `/plans/watchlist` | `?year=` — the categories flagged `is_watched`, month by month, beside last year's total. |

`workdays_only` on a daily plan counts working days from the work periods below instead of calendar
days, so February recalculates itself. A plan is stopped with an end date on its period, not by
deletion — otherwise last year's plan-vs-actual comparison stops being true.

**Work periods** record hours actually worked per month, which is where the hourly rate comes from —
the one used for "what did this purchase cost in working time".

| Method | Path | Description |
|---|---|---|
| `GET` | `/work-periods` | `?year=` — hours and workdays per month. |
| `PUT` | `/work-periods` | Upsert one month: `{"year", "month", "hours", "workdays", "participant_id"}`. |
| `DELETE` | `/work-periods/{id}` | Remove one month. |
| `GET` | `/work-periods/hourly-rates` | Earned per hour, per month and overall. |

There is deliberately no built-in working calendar: everybody's schedule differs, and the number you
entered yourself is always right.

## Goals

Savings goals with a running contribution log. `current_amount` is always the sum of every logged
contribution — there's no separate "set balance" call. Linking a goal to an account makes that
account report `reserved` and `available`: the money hasn't moved anywhere, part of it is promised.

**`GoalStatus`:** `active` · `achieved` (saved up and spent as intended) · `cancelled` (changed your
mind, the reservation is released)

| Method | Path | Description |
|---|---|---|
| `GET` | `/goals` | List goals with computed progress. |
| `GET` | `/goals/reservations` | Per account: which goals reserve how much of it. |
| `POST` | `/goals` | Create a goal. |
| `PATCH` | `/goals/{id}` | Update `name`, `target_amount`, `started_on`, `planned_on`, `account_id`, `status`, `closed_at`. |
| `DELETE` | `/goals/{id}` | Delete a goal and its contribution log. |
| `GET` | `/goals/{id}/contributions` | The log, oldest first, each with a `running_total`. |
| `POST` | `/goals/{id}/contributions` | Log a contribution (or a withdrawal). |
| `PATCH` | `/goals/{id}/contributions/{contribution_id}` | Correct one entry. |
| `DELETE` | `/goals/{id}/contributions/{contribution_id}` | Remove one entry. |

**Create body:** `{"name": "Emergency fund", "target_amount": 10000, "started_on": "2026-01-01",
"planned_on": "2027-01-01", "account_id": 2}` — everything but `name` and `target_amount` optional.

**Add contribution:** `{"amount": 250, "date": "2026-08-29", "note": "Bonus", "account_id": 2}`.
`amount` may be negative (a withdrawal against the goal) but not zero.

**Response** (`GoalRead`):

```json
{
  "id": 1, "name": "Emergency fund", "target_amount": "10000.00",
  "started_on": "2026-01-01", "planned_on": "2027-01-01",
  "account_id": 2, "status": "active", "closed_at": null,
  "created_at": "2026-01-01T10:00:00Z",
  "current_amount": "3250.00", "deposited": "3250.00",
  "remaining": "6750.00", "percent": 32.5, "is_reached": false,
  "by_account": [ { "account_id": 2, "account_name": "Savings", "amount": "3250.00" } ],
  "days_saving": 241, "days_to_plan": 125, "days_taken": null
}
```
