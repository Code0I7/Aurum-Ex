## Settings

App-wide configuration: the install's currency, its language, display preferences and every alert
threshold. Single row, created automatically on first run — there's nothing to create, only to
read/update.

| Method | Path | Description |
|---|---|---|
| `GET` | `/settings` | Read current settings. |
| `PATCH` | `/settings` | Update settings (partial). |

```json
{
  "currency": "RUB",
  "language": "ru",
  "negative_cash_flow_threshold_months": 2,
  "net_worth_decline_threshold_months": 2,
  "risky_allocation_threshold_percent": 20,
  "idle_cash_threshold_amount": "1000.00",
  "idle_cash_threshold_days": 60,
  "default_dashboard_range": "year",
  "default_account_id": null,
  "show_cents": true,
  "lending_is_spending": true,
  "default_page_size": 50,
  "group_repeats_by_default": true,
  "day_dividers_by_default": true
}
```

- `currency`: 3-letter uppercase code — the currency totals are computed in. Not a display label:
  every transaction's `amount_base` is converted into it.
- `language`: `ru` or `en`.
- `negative_cash_flow_threshold_months` / `net_worth_decline_threshold_months`: consecutive months
  before the corresponding alert fires (`1`–`24`).
- `risky_allocation_threshold_percent`: max % of total capital allowed in medium/high risk tiers
  before `risky_allocation_exceeded` fires (`1`–`100`).
- `idle_cash_threshold_amount` / `idle_cash_threshold_days`: balance + days of no activity a
  depository account needs to hit before `idle_cash` fires.
- `default_dashboard_range`: which period the dashboard opens on — `month`, `year` or `all`.
- `default_account_id`: preselected account in the new-transaction form.
- `show_cents`: show exact figures rather than rounded ones. The savings rate follows it too.
- **`lending_is_spending`:** whether money lent to a person counts as spending. There is no right
  answer, and that is exactly why it's a setting: the money left the account, so it's spending; it
  will come back, so it isn't. Both answers are honest and the choice belongs to whoever owns the
  money. On (the default), the period's result matches the money, and a month in which more left the
  accounts than came in doesn't look like saving. Off, lending leaves the expense figure and
  `lent_net` says where it went instead — the gap is named either way, never left a mystery.
- `default_page_size` (`10`–`500`), `group_repeats_by_default`, `day_dividers_by_default`: list
  display defaults.

## Spreadsheet Import

A one-shot migration for a hand-made ledger kept in Google Sheets or Excel: it brings over
categories, accounts, participants, plans and the whole history at once. The format and how to adapt
the parser to your own sheet are in [docs/spreadsheet-import.md](../../spreadsheet-import.md).

| Method | Path | Description |
|---|---|---|
| `POST` | `/import/spreadsheet/preview` | Parse and report what *would* happen. Writes nothing. |
| `POST` | `/import/spreadsheet/apply` | Write everything, in one database transaction. |

Both take `multipart/form-data` with a `transactions` file (the operations sheet as UTF-8 CSV) and an
optional `settings` file:

```bash
curl -b /tmp/aurum.jar -X POST http://localhost:3000/api/import/spreadsheet/preview \
  -F "transactions=@operations.csv"
```

The preview counts incomes, expenses, transfers, goal contributions and excluded rows, lists the
accounts and opening balances it would create, and returns an `issues` array for every row it
couldn't make sense of. `can_apply` is `false` when the install already holds transactions:
**the import only runs on an empty ledger**, because a second pass would double the history and no
one could later tell which of two identical bus rides was the spare.

Apply is all-or-nothing. Half a history is worse than none — you can't tell from it what's missing.

## Backup & Restore

A full snapshot of every table as one JSON document — the same mechanism the in-app Settings →
Backup & Restore uses. Good for scripted off-site backups, or for migrating data programmatically.

| Method | Path | Description |
|---|---|---|
| `GET` | `/backup/export` | Download a full backup as JSON. |
| `POST` | `/backup/import` | Restore from a backup file — **replaces existing data**, all-or-nothing. |

```bash
# Export
curl -b /tmp/aurum.jar http://localhost:3000/api/backup/export -o aurum-ex-backup.json

# Restore
curl -b /tmp/aurum.jar -X POST http://localhost:3000/api/backup/import \
  -H "Content-Type: application/json" \
  -d @aurum-ex-backup.json
```

The payload includes an `aurum_backup_version` field checked on import — a file from an incompatible
future format is rejected outright rather than partially applied. Every table is covered, and a test
counts every row before export and after restore to keep that true. Treat `/backup/import` as
destructive: back up your current data first if you're experimenting.
