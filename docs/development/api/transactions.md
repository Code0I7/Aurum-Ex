## Transactions

To record a return, PATCH the original expense with the cumulative `refunded_amount` alone.
The expense is reduced in the original purchase period. A full refund excludes the original row.
For a partial refund on a split purchase, supply updated splits totalling the remaining expense.
When sending both `amount` and `refunded_amount`, use the remaining expense for `amount`,
or the original amount with `is_excluded: true` for a full refund.

The transaction list exposes `funding_rate` for foreign currency purchases funded by transfers from
the base currency. The rate divides the sum paid by the sum received for earlier top-ups of that account.
Quick templates are saved in PostgreSQL and included in backup exports and restores. GET /transaction-templates lists drafts, POST accepts an array of undated drafts with stable IDs, and DELETE /transaction-templates/{id} removes one. Applying a template keeps the selected date.
The expense form adds the virtual card’s `default_tx_fee` to a new purchase before submitting its total.

The core resource.

**`TransactionType`:**

| Value | Meaning |
|---|---|
| `income` | Money earned. |
| `expense` | Money spent. |
| `transfer` | Between two of your own accounts. Neither income nor expense. |
| `external_in` | Money received from a person: a gift, a loan taken, a repayment, money passing through you. |
| `external_out` | Money handed to a person, the same four ways round. |

The last two exist because a bank statement cannot tell a spouse handing over grocery money from a
friend borrowing until payday, and the two mean opposite things. What separates them is
`settlement_kind`:

**`SettlementKind`** (only on `external_in` / `external_out`):

| Value | Meaning |
|---|---|
| `gift` | Not coming back. Never enters "who owes whom". |
| `loan_out` | You lent — you are owed. |
| `loan_in` | You borrowed — you owe. |
| `repayment` | Settling a debt that already existed. |
| `transit` | Money passed through you: received from one person, handed to another. Creates no debt, like a gift, but means something different — a whip-round for a shared present was never income and never generosity. |

Whether an `external_out` counts as **spending** is answered in [Settings](administration.md#settings): money given
away for good always does, money lent does when `lending_is_spending` is on (the default). Neither is
ever income.

| Method | Path | Description |
|---|---|---|
| `GET` | `/transactions` | Paginated, filterable list. See query params below. |
| `GET` | `/transactions/years` | Every year with data (plus the current year), for a year picker. Returns `[2024, 2025, 2026]`. |
| `GET` | `/transactions/similar` | `?date=&type=&amount=&description=` — is this already recorded today? For a duplicate warning while typing. |
| `POST` | `/transactions` | Create one transaction. |
| `POST` | `/transactions/bulk` | Create up to 5000 transactions in one all-or-nothing batch (CSV import). |
| `PATCH` | `/transactions/{id}` | Update a transaction (partial). |
| `DELETE` | `/transactions/{id}` | Delete a transaction. |
| `POST` | `/transactions/{id}/reorder` | Move it to `{"position": n}` within its day. |
| `POST` | `/transactions/reorder-block` | Move a whole group of same-day rows: `{"ids": [...], "position": n}`. |

`/transactions/similar` is a question asked **before** writing, not a refusal at write time:
refusing would also have to refuse the spreadsheet import, recurring posting and any script using
this API, where repeats are legitimate and expected. Only a human typing benefits from being asked.

### `GET /transactions` query params

| Param | Type | Notes |
|---|---|---|
| `year` | int | `2000`–`2100` |
| `month` | int | `1`–`12` |
| `start_date` / `end_date` | date | Inclusive range, combinable with `year`/`month` |
| `account_id` | int | Matches **both** sides of a transfer, so a per-account statement shows money that arrived as well as money that left |
| `bank_id` | int | Every account of one bank at once — handy when a bank has both a card and an instalment plan |
| `category_id` | int | Includes the whole branch below it, and split lines that point into it |
| `tag_id` | int | |
| `type` | `TransactionType` | |
| `participant_id` | int | |
| `no_participant` | bool | Default `false`. Rows where the participant was forgotten. A separate flag, not a magic id: `0` or `-1` would one day collide with a real one |
| `store_id` | int | |
| `counterparty_id` | int | |
| `include_excluded` | bool | Default `true` — excluded rows exist precisely to stay visible |
| `search` | string | Case-insensitive substring over description and merchant |
| `sort` | `date_desc`\|`date_asc`\|`amount_desc`\|`amount_asc` | Default `date_desc` |
| `page` | int | Default `1` |
| `page_size` | int | Default `20`, max `200` |

**Response** (`TransactionPage`):

```json
{
  "items": [ /* TransactionRead[] */ ],
  "total": 143,
  "page": 1,
  "page_size": 20
}
```

### Create body (`TransactionCreate`)

```json
{
  "account_id": 1,
  "category_id": 4,
  "transfer_account_id": null,
  "type": "expense",
  "amount": 42.50,
  "currency": null,
  "description": "Groceries",
  "merchant": "Corner shop",
  "date": "2026-08-29",
  "participant_id": 2,
  "store_id": 5,
  "counterparty_id": null,
  "transit_party_id": null,
  "settlement_kind": null,
  "is_excluded": false,
  "day_order": 0,
  "tag_ids": [3, 7],
  "splits": null,
  "counterparty_splits": null,
  "items": null
}
```

Field rules, enforced server-side:

- `account_id`: required, the account the money moves through.
- `type`: required. Drives which other fields are valid:
  - `income` / `expense`: `category_id` optional but **must** point at a category of the matching
    `kind` if given (an `income` transaction can't use an `expense` category). `transfer_account_id`
    must be omitted.
  - `transfer`: `transfer_account_id` is **required** and must differ from `account_id`.
    `category_id` must be omitted — transfers aren't categorized. `splits` aren't valid either. When
    the two accounts hold different currencies, `transfer_amount` is **required**: that is what
    arrived on the other side, and the difference after conversion is what the transfer cost.
  - `external_in` / `external_out`: `settlement_kind` says whether it comes back;
    `counterparty_id` (or `counterparty_splits`) says who it was with. `transit_party_id` records
    who money in transit was ultimately meant for.
- `amount`: required, `> 0` (direction comes from `type`, never from a minus sign), up to 18 digits,
  2 decimal places.
- `currency`: optional 3-letter code. Omitted, the account's currency is used. `exchange_rate` and
  `amount_base` are then derived from the rate on `date` — see [Conventions](overview.md#conventions).
- `description`: optional, up to 255 chars. Auto-capitalized server-side (first letter uppercased),
  so a mixed-case history reads evenly.
- `merchant`: optional, up to 150 chars.
- `date`: required.
- `is_excluded`: keeps the row in history and out of every total — for a mistaken transfer or a
  duplicated line. Deleting such a row would be wrong (it happened); counting it would be wrong too.
- `day_order`: position within the day, assigned automatically when omitted.
- `tag_ids`: optional list of existing tag IDs. Unknown IDs return `400`.
- `splits`, `counterparty_splits`, `items`: see below.

**Update** (`TransactionUpdate`) accepts the same fields, all optional, with the same
type/category/transfer/split consistency rules applied to the *effective* (merged) values. `tag_ids`:
omit to leave tags untouched; send (even `[]`) to replace the full set. Same for `splits`,
`counterparty_splits` and `items` — send `[]` with a `category_id` to turn a split transaction back
into a normal single-category one.

**Response** (`TransactionRead`): the input fields plus `id`, `uuid`, `amount_base`,
`exchange_rate`, `transfer_currency`, `transfer_amount_base`, the nested `account` / `transfer_account`
(`AccountRead`), `category` (`CategoryRead` or `null`), `tags`, `splits`, `counterparty_splits`,
`items`, and `balance_after` — the account's running balance after this row, computed over the
account's whole history rather than the visible page, because a balance shown on a filtered list
where earlier rows are hidden is a wrong number.

### Splitting a transaction across categories

One purchase covering several categories is one transaction divided between them, not several
transactions:

```json
{
  "account_id": 1,
  "type": "expense",
  "amount": 84.20,
  "description": "Grocery run",
  "date": "2026-08-29",
  "splits": [
    { "category_id": 12, "amount": 60.00, "note": "Sweets" },
    { "category_id": 13, "amount": 24.20, "note": "Household" }
  ]
}
```

Rules, enforced on create and on update (against the row as it would look *after* the change):

- `category_id` on the transaction itself **must be omitted** — the split entries carry the
  categories instead.
- Not valid on a `transfer`.
- At least 2 entries — a single split is `category_id` with extra steps.
- Each entry needs a `category_id` of the transaction's own kind and an `amount` (`> 0`, up to 14
  digits/2 decimals); `note` is optional, up to 200 chars.
- The amounts **must sum exactly** to the transaction's `amount`, or the request is rejected
  with `400`.
- The categories may come from **any branches**. There used to be a shared-root requirement, and it
  described a convenient half of life rather than life: one receipt holds things from different
  branches routinely, and the rule forced either a lie about the category or two transactions for one
  purchase. Reports don't suffer — each share is still counted in its own category and still rolls up
  into its own root; a transaction simply may now touch more than one root.

Aggregation endpoints are split-aware: `/dashboard/summary`'s `spending_by_category` and
`/reports/category-ranking` count a split transaction under every category it actually touches.

### Splitting between people

The second, independent axis: three people repaid a debt with one transfer. In the bank statement
that's one operation, and three rows in the app would stop matching the statement.

```json
{
  "account_id": 1, "type": "external_in", "settlement_kind": "repayment",
  "amount": 3000, "date": "2026-08-29",
  "counterparty_splits": [
    { "counterparty_id": 4, "amount": 1000 },
    { "counterparty_id": 5, "amount": 2000 }
  ]
}
```

Only valid on `external_in` / `external_out`; replaces `counterparty_id` rather than supplementing
it; at least two entries; amounts must sum exactly to `amount`.

### Receipt lines

`items` is "what was in the bag". They sit alongside `splits` and are a different thing: a split
divides the money between categories and must add up to the total, a line describes a purchase and
has to add up to nothing. An empty `items` list is a perfectly normal receipt.

```json
{
  "items": [
    { "product_id": 8, "name": "Milk", "quantity": 1, "unit_id": 3,
      "pack_size": 950, "pack_unit_id": 2, "price": 89.90, "amount": 89.90, "note": null }
  ]
}
```

`pack_size`/`pack_unit_id` are for goods sold by the pack — one bottle of 950 ml — so the price
curve can compare it with a litre. `price` is per unit, `amount` the line total; both optional, since
a line is often worth recording even when only one of them is known.

### Bulk create (`POST /transactions/bulk`)

Used by the CSV import wizard, but callable directly for any bulk load (e.g. syncing from a bank
export tool). All rows are validated **before** any is inserted — one bad row fails the whole
request with no partial import.

```json
{ "items": [ /* 1–5000 TransactionCreate objects */ ] }
```

Response: `{"created": 250}`.

## Settlements with People

Read-only views over `external_in` / `external_out` transactions. Nothing is created here: a
settlement is a transaction, and these endpoints only add up what the transactions say.

| Method | Path | Description |
|---|---|---|
| `GET` | `/settlements` | Per person: `received`, `given`, `owed_to_me`, `owed_by_me`, `balance`, `operations`, `last_date`. |
| `GET` | `/settlements/summary` | Totals: `owed_to_me`, `owed_by_me`. |
| `GET` | `/settlements/transit` | Money that passed through you: `passed_through` and `held` (received and not yet handed on). |
| `GET` | `/settlements/transit-by-person` | The same, per person. `?year=&month=` to narrow. |

**Turnover and debt are different things**, and the response keeps them apart on purpose. Somebody
may have handed over half a million for groceries across four years and owe nothing: `received` is
turnover, while `owed_to_me` / `owed_by_me` count only what was marked `loan_out` / `loan_in` and
hasn't been repaid.

Amounts come back as **strings** here, already rounded for display, and `mixed_currencies` warns when
a person's rows span currencies — in which case the one total is a sum of unlike things and the UI
says so rather than quietly adding them.

## Transfer Matching

A statement imported from two cards contains the same transfer twice: once as money leaving, once as
money arriving. These endpoints find such pairs and merge them into one transfer.

| Method | Path | Description |
|---|---|---|
| `GET` | `/transactions/transfer-matches` | Pairs that look like two halves of one transfer, each as `keep` + `drop`. |
| `GET` | `/transactions/transfer-matches/check` | `?type=&account_id=&amount=&date=` (plus optional `transfer_account_id`, `transfer_amount`) — would the row being typed pair with an existing one? |
| `POST` | `/transactions/transfer-matches/merge` | `{"first_id", "second_id"}` — turn the pair into one transfer. |
| `POST` | `/transactions/transfer-matches/dismiss` | `{"first_id", "second_id"}` — "these two are not a pair", remembered so it stops being offered. |

As with duplicate detection, `check` is a question before writing rather than a refusal while
writing: two legitimate transfers of the same amount on the same day do happen.

## Recurring Transactions

Templates for bills/income that repeat on a schedule. **Nothing posts automatically in the
background** — a transaction is only created when you call the `/post` endpoint (or click "Post" in
the UI). This is deliberate: a missed week never silently back-fills a pile of transactions that
might never have happened.

**`RecurringFrequency`:** `weekly` · `monthly` · `yearly`

| Method | Path | Description |
|---|---|---|
| `GET` | `/recurring` | List all recurring templates, with computed due-date info. |
| `POST` | `/recurring` | Create a template. |
| `PATCH` | `/recurring/{id}` | Update a template (partial). Set `is_active: false` to pause. |
| `DELETE` | `/recurring/{id}` | Delete a template (does not touch already-posted transactions). |
| `POST` | `/recurring/{id}/post` | Create a real transaction from the template, dated today, and advance the schedule. |

**Create body:**

```json
{
  "account_id": 1,
  "category_id": 4,
  "type": "expense",
  "amount": 15.99,
  "description": "Streaming",
  "notes": null,
  "frequency": "monthly",
  "anchor_date": "2026-01-05"
}
```

`notes` is a note on the template itself and does not travel to the posted transaction — a
transaction has no notes field of its own, its `description` took that role.

`anchor_date` is the first due date; each `/post` call advances `last_posted_date` and recomputes
`next_due_date` (monthly clamps to the shortest month, e.g. day 31 → day 28/29/30; yearly Feb 29
falls back to Feb 28 in non-leap years).

**Response** (`RecurringTransactionRead`) adds computed fields: `next_due_date`, `is_due` (boolean),
`days_until_due` (negative if overdue), plus denormalized `account_name`/`category_name`/etc. for
display without extra lookups.
