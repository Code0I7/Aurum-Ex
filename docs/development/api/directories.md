## Accounts & Banks

Virtual cards participate in net worth and are excluded from liquid funds.
Optional fields are `default_tx_fee` in the account currency and `next_charge_date` (YYYY-MM-DD).
The dashboard shows a reminder when the charge is due within seven days.

An account is a place money lives — a bank account, a card, a cash wallet, a credit line. Every
transaction belongs to exactly one account (transfers touch two). Balances are **derived** from the
opening balance plus every transaction on the account, not stored — there's no "set balance" endpoint.

**`AccountKind`:** `checking` · `savings` · `credit_card` · `virtual_card` · `cash` · `investment` · `crypto` ·
`loan` (an instalment plan or a cash loan, no plastic) · `other`

**`AccountNature`:** `asset` · `liability`. Derived from `kind` when you don't send it: a credit card
or a loan is a liability, everything else an asset. A liability's minus means debt, not a typo, which
is why `allow_negative` also defaults from it.

| Method | Path | Description |
|---|---|---|
| `GET` | `/accounts` | List accounts with live balance. `?include_archived=true` to include archived ones (excluded by default). |
| `POST` | `/accounts` | Create an account. |
| `PATCH` | `/accounts/{id}` | Update an account (partial). Set `is_archived: true` to archive instead of deleting. |
| `DELETE` | `/accounts/{id}` | Delete an account **and every transaction on it** — irreversible. |
| `GET` | `/banks` | List banks, for grouping accounts. |
| `POST` | `/banks` | Create a bank: `{"name": "…", "color": "#…", "sort_order": 0}`. |
| `PATCH` | `/banks/{id}` | Rename/recolor/reorder a bank. |

**Create/update body:**

```json
{
  "name": "Checking",
  "kind": "checking",
  "nature": null,
  "bank_id": 2,
  "currency": "USD",
  "opening_balance": 1200.00,
  "opening_date": "2022-01-01",
  "allow_negative": null,
  "color": "#4f46e5"
}
```

- `name`: required, 1–100 chars.
- `kind`: optional, defaults to `checking`.
- `nature` / `allow_negative`: optional — derived from `kind` when omitted (see above).
- `bank_id`: optional. Grouping only; an account needs no bank.
- `currency`: optional 3-letter code. **Omit it and the install's own currency is used** — not a
  hardcoded dollar. Used for real conversion, see [Conventions](overview.md#conventions).
- `opening_balance` / `opening_date`: what was on the account before the ledger starts, and when.
  This is the reason a migrated history doesn't have to book its starting money as income. An account
  with no `opening_date` is left out of day-resolution cash-flow series: a month "before records
  began" has no day of its own, and pinning the balance to the 1st would invent an event.
- `color`: optional hex color.
- `is_archived` (update only): archive/unarchive without deleting. An archived account is hidden
  from the default account list but its transactions and balance remain intact.

**Response** (`AccountWithBalance`):

```json
{
  "id": 1, "name": "Checking", "kind": "checking", "nature": "asset",
  "bank_id": 2, "bank": { "id": 2, "name": "…", "color": "#…", "sort_order": 0 },
  "currency": "USD", "opening_balance": "1200.00", "opening_date": "2022-01-01",
  "allow_negative": false, "color": "#4f46e5", "is_archived": false,
  "balance": "1523.40", "balance_base": "1523.40",
  "reserved": "300.00", "available": "1223.40", "transaction_count": 412
}
```

`balance` is in the account's own currency, `balance_base` in the install's. `reserved` is what goals
linked to this account have claimed — the money hasn't moved anywhere, part of it is just promised —
and `available` is the balance minus that.

## Credit Terms

A card or an instalment plan has terms a plain account doesn't: a rate, a limit, a grace period, a
payment day. They live beside the account rather than on it, because most accounts have none.

| Method | Path | Description |
|---|---|---|
| `GET` | `/credits` | Terms for every account that has them, with computed debt and headroom. |
| `GET` | `/credits/summary` | Total debt and estimated monthly interest across all of them. |
| `GET` | `/accounts/{id}/credit-terms` | One account's terms. `404` if it has none. |
| `PUT` | `/accounts/{id}/credit-terms` | Create or replace one account's terms (including its whole `rates` list). |
| `DELETE` | `/accounts/{id}/credit-terms` | Drop the terms; the account itself stays. |
| `POST` | `/credits/plan` | Pay-off calculator — see below. Pure arithmetic, writes nothing. |

**Write body** (`PUT`): `annual_rate_percent`, `credit_limit`, `grace_days`, `payment_day` (1–31),
`minimum_payment`, `minimum_payment_percent`, `opened_on`, `closes_on`, `notes`, and `rates` — a list
of `{"name", "percent", "condition"}` for cards whose rate depends on what you bought (purchases,
cash withdrawal, instalments).

**Read** adds `account_name`, `account_currency`, `debt`, `available`, `used_percent`,
`estimated_monthly_interest` and `minimum_payment_due`. Interest is an **estimate**, and the UI marks
it with "≈": banks compute it in ways no single formula reproduces, and pretending otherwise would be
worse than admitting it. Interest actually charged is entered as a normal transaction.

**`POST /credits/plan`** takes `{"amount", "annual_rate_percent", "minimum_percent",
"minimum_floor", "fixed_payment", "target_months", "fee_percent", "fee_fixed"}` and answers three
questions at once: paying the minimum, paying a recommended amount, and paying a fixed sum. Each
outcome carries `payment`, `months`, `total_paid`, `total_interest`, a month-by-month `schedule`, and
`never_closes` — because a minimum payment below the interest accrued genuinely never closes the
debt, and saying so is the point of the endpoint.

## Currencies & Exchange Rates

The install has one base currency (Settings → `currency`). Everything else is a watched currency with
a daily rate, fetched from the Russian Central Bank's published rates. Rates are per date and
immutable once published, which is what makes `amount_base` reproducible.

| Method | Path | Description |
|---|---|---|
| `GET` | `/currencies` | Watched currencies with their latest rate. |
| `POST` | `/currencies` | Start watching one: `{"code": "EUR"}`. |
| `DELETE` | `/currencies/{code}` | Stop watching it. `400` if accounts or transactions still use it. |
| `GET` | `/currencies/rates` | Latest rate per currency, with the previous one for comparison and `in_use`. |
| `POST` | `/currencies/rates/sync` | Fetch rates for one day. `?on_date=` (default today). |
| `POST` | `/currencies/rates/backfill` | Fill in rates for the dates your own transactions need, and recompute the `amount_base` of the ones that were missing it. Reports `remaining` so you can call it again. |
| `GET` | `/currencies/{code}/history` | Rate series. `?start_date=` and `?end_date=` required, `?monthly=true` for month steps. Missing days are fetched on the way. |

`source_unavailable` in a history response means the Central Bank couldn't be reached — what's stored
is still returned, rather than failing the whole request.

## Categories

Categories classify transactions as income or expense, and nest to **any depth** — "Groceries →
Dairy → Cheese" is the ordinary case, not an edge one. A parent and its children always share a
`kind`. A handful of default categories are seeded on first run and can't be deleted while anything
points at them (`is_default: true`), though they can be renamed, recolored and reordered.

**`CategoryKind`:** `income` · `expense`

| Method | Path | Description |
|---|---|---|
| `GET` | `/categories` | List categories, sorted by `sort_order`. `?kind=income` or `?kind=expense` to filter. |
| `GET` | `/categories/totals` | Amount and transaction count per category — its own, and including descendants. `?start_date=&end_date=` (default: all time). |
| `GET` | `/categories/{id}/usage` | What deleting it would touch: `transactions`, `children`, `descendants`, `descendant_transactions`. |
| `POST` | `/categories` | Create a category (or subcategory, via `parent_id`). |
| `PATCH` | `/categories/{id}` | Update a category (partial). |
| `DELETE` | `/categories/{id}` | Delete a category. For a default (`is_default: true`) one, fails with `400` if any transaction or split still points at it. |

**Create body:**

```json
{
  "name": "Groceries",
  "kind": "expense",
  "icon": "shopping-cart",
  "color": "#22c55e",
  "sort_order": 0,
  "parent_id": null,
  "is_watched": false
}
```

- `name`: required, 1–100 chars.
- `kind`: required, `income` or `expense`. Fixed at creation — there's no way to flip a category's
  kind afterward (create a new one instead), and it is the one field `PATCH` doesn't accept.
- `icon`: optional, free-form string (the frontend maps these to an icon set).
- `color`: required hex color.
- `sort_order`: optional int controlling display order, defaults to `0`.
- `parent_id`: optional, any existing category of the same `kind`. The server rejects a cycle (a
  category can't become its own descendant).
- `is_watched`: puts the category on the [watchlist](planning.md#plans--work-periods).

**Update** accepts the same fields except `kind`, all optional, plus `apply_style_to_children`:
send it with a new `color`/`icon` to push the same style down the whole branch in one call. To turn a
subcategory back into a top-level category, send `"parent_id": null` explicitly — omitting the field
leaves the existing parent as-is.

**Response** (`CategoryRead`): the create fields plus `id` and `is_default`.

Totals and reports **roll up** a branch: a category's figure includes its descendants, and the
difference between "own" and "with descendants" is how much was dropped in the parent without
picking a subcategory.

## Tags

Free-form labels a transaction can carry any number of. Case-insensitive dedup on creation: posting
`"Georgia"` when `"georgia"` already exists returns the existing tag instead of making a duplicate.

| Method | Path | Description |
|---|---|---|
| `GET` | `/tags` | List all tags, alphabetically. |
| `POST` | `/tags` | Create a tag (or return the existing one, case-insensitive match). |
| `PATCH` | `/tags/{id}` | Rename a tag with `{"name":"Sample"}`. Existing links are preserved. |
| `PUT` | `/tags/{id}/archive` | Set `is_archived` to true or false. Archived tags remain on historical transactions. |
| `DELETE` | `/tags/{id}` | Delete a tag — removes it from every transaction that had it. |

**Create body:** `{"name": "Vacation"}` (1–50 chars).

**Response** (`TagRead`): `{"id": 1, "name": "Vacation"}`.

## Participants, Stores, Counterparties, Units

Four small directories that give a transaction its other dimensions. All four are filled in as you
go rather than set up in advance, and all four answer a different question.

| Directory | Question it answers |
|---|---|
| **Participants** | Who was this income or expense *for*? Family members, and pets. |
| **Stores** | Where was it bought? |
| **Counterparties** | Which person or organisation was on the other side of a settlement? |
| **Units** | How is a product measured, and how does that compare? |

All four take the same four calls:

| Method | Path | Description |
|---|---|---|
| `GET` | `/participants` | List participants. `?include_archived=true`. |
| `POST` | `/participants` | Create one: `{"name", "kind", "color"}`. |
| `PATCH` | `/participants/{id}` | Update (partial), `is_archived` included. |
| `DELETE` | `/participants/{id}` | Delete. `400` while transactions still point at it. |
| `GET` | `/stores` | List stores. `?include_archived=true`. |
| `POST` | `/stores` | Create one: `{"name", "location", "group_name", "notes"}`. |
| `PATCH` | `/stores/{id}` | Update (partial), `is_archived` included. |
| `DELETE` | `/stores/{id}` | Delete. `400` while transactions still point at it. |
| `GET` | `/counterparties` | List counterparties. `?include_archived=true`. |
| `POST` | `/counterparties` | Create one: `{"name", "group_name", "notes"}`. |
| `PATCH` | `/counterparties/{id}` | Update (partial), `is_archived` included. |
| `DELETE` | `/counterparties/{id}` | Delete. `400` while settlements still point at it. |
| `GET` | `/units` | List units of measure. |
| `POST` | `/units` | Create one — see `factor` below. |
| `PATCH` | `/units/{id}` | Update (partial). |
| `DELETE` | `/units/{id}` | Delete. `400` while products or receipt lines still use it. |

**`ParticipantKind`:** `person` · `pet`.
**`UnitKind`:** `mass` (base: gram) · `volume` (base: millilitre) · `count` (base: piece) ·
`length` (base: metre) · `service` (unmeasured, quantity is always 1).

`GET /participants`, `/stores` and `/counterparties` take `?include_archived=true`; each read carries
a `usage` count, and a store also carries `spent_total` / `spent_year`. Archiving is the normal way
to retire an entry — `DELETE` is refused with `400` while anything still points at it.

**A unit needs its `factor`** — how many base units it is worth — and it must be greater than zero:
"a jar" compares to nothing on its own, "a jar = 400 g" lines up beside kilograms. Zero would turn
price-per-base-unit into a division by zero, so it's rejected.

```json
// POST /units
{ "name": "jar", "kind": "mass", "factor": 400, "sort_order": 0 }
```

## Products & Receipt Lines

A product is "what was bought", as opposed to a category's "where the money went". Ten receipts with
the word "bread" are ten unrelated strings; ten lines pointing at one product are a price curve, and
that curve is the whole reason the directory exists.

| Method | Path | Description |
|---|---|---|
| `GET` | `/products` | List products with purchase stats. `?include_archived=true`. |
| `GET` | `/products/suggest` | `?q=` — type-ahead while filling in a receipt line. |
| `GET` | `/products/{id}/prices` | Price history, converted to the base unit. |
| `POST` | `/products` | Create a product: `{"name", "unit_id", "barcode", "notes"}`. |
| `PATCH` | `/products/{id}` | Update (partial). `is_archived` to retire it. |
| `DELETE` | `/products/{id}` | Delete. `400` while receipt lines still reference it. |

**Products deliberately have no category.** It used to be copied onto every receipt line, where no
report ever read it: money is counted by the transaction's category and its splits. "What was bought"
and "where the money went" are different questions, and one receipt is divided between categories
with splits.

`ProductRead` carries `last_quantity`, `last_unit_id`, `last_pack_size`, `last_pack_unit_id` — the
shape of the previous purchase, so the next receipt line can prefill itself. Bread is bought by the
piece, milk by the litre, and retyping that every time is pointless.

**`GET /products/{id}/prices` response** groups the series by unit kind, each point carrying
`price_per_base_unit` alongside the raw `quantity`/`amount`, the store, and the transaction it came
from. `unmeasured` counts the purchases that had no unit and therefore can't join a curve.

Receipt lines themselves are written as part of a transaction — see `items` in
[Transactions](transactions.md#transactions).
