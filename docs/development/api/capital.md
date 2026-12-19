## Assets & Net Worth

Assets are manually tracked, non-cash capital — property, a car, things, anything whose worth you
want counted. Cash is **not** an asset; it's derived automatically from account balances and shows up
in the net worth summary alongside assets, not as an `Asset` row.

Each asset has a value **history** (`AssetValuation` rows, one per date) rather than a single
number — creating an asset seeds its first valuation, and you add more over time to track
appreciation and depreciation.

**`AssetClass`:** `investments` · `crypto` · `real_estate` · `vehicles` · `precious_metals` · `other`
**`CapitalRole`** (how it behaves month to month — user-tagged, not inferred): `income` (e.g. a
rented-out flat) · `neutral` (e.g. a laptop used for work) · `drain` (e.g. a car that wants servicing
and insurance)
**`RiskLevel`** (risk of loss — user-tagged): `low` · `medium` · `high`

| Method | Path | Description |
|---|---|---|
| `GET` | `/assets` | List assets, each with its current (latest) value. |
| `POST` | `/assets` | Create an asset, seeding its first valuation. |
| `PATCH` | `/assets/{id}` | Update asset metadata (not its value — use the valuations endpoints). |
| `DELETE` | `/assets/{id}` | Delete an asset and its whole valuation history. |
| `GET` | `/assets/{id}/valuations` | Full value history, oldest first. |
| `POST` | `/assets/{id}/valuations` | Record a value as of a date. Re-posting the same date **updates** that day's value (upsert) instead of erroring. |
| `PATCH` | `/assets/{id}/valuations/{valuation_id}` | Correct a recorded valuation — its `value`, its `as_of_date`, or both. `409` if that date already has one. |
| `DELETE` | `/assets/{id}/valuations/{valuation_id}` | Remove one valuation. |
| `GET` | `/net-worth/summary` | Aggregated capital: timeline, breakdown by class, by capital role, by risk level. |

**Create asset body:**

```json
{
  "name": "Flat",
  "asset_class": "real_estate",
  "currency": null,
  "notes": null,
  "capital_role": "neutral",
  "monthly_cash_flow": null,
  "risk_level": "low",
  "is_personal_use": true,
  "value": 10000000,
  "as_of_date": "2026-08-29"
}
```

- `currency`: omit it and the install's currency is used.
- `is_personal_use`: the home you live in, the car you drive. It counts towards capital but not
  towards liquid money — which is the whole point of the flag. Without it, somebody who saved five
  million and bought a car would appear to have lost everything.

**Add valuation:** `{"value": 9500000, "as_of_date": "2026-08-30"}`. **Correct one:** the same two
fields, both optional. Moving a valuation onto a day that already has one is refused with `409`
rather than silently overwriting the other: two prices for one day aren't a second valuation, they're
a lost first one.

**`GET /net-worth/summary`** — `?range=` one of `30d`, `90d`, `1y`, `5y`, `all`, or `custom` with
`?start_date=&end_date=` (default `30d`). `?currency=` picks which currency to look at.

**Capital is computed per currency and never converted.** A rouble view shows rouble accounts and
rouble assets, a dollar view shows dollar ones; `other_base` and `total_base` say what the rest comes
to in the install's currency, so nothing is hidden, but the headline figure is never a sum of
different money.

```json
{
  "range": "30d",
  "currency": "RUB",
  "currencies": ["RUB", "USD"],
  "current": "48250.00",
  "other_base": "1500.00",
  "total_base": "49750.00",
  "liquid": "5250.00",
  "personal_use": "10000000.00",
  "liabilities": "81614.10",
  "change_amount": "1200.00",
  "change_percent": 2.55,
  "series": [ { "date": "2026-08-01", "value": "47050.00" } ],
  "breakdown": [
    { "key": "cash", "name": "Cash", "color": "#…", "icon": "wallet", "amount": "5250.00", "percent": 10.88 }
  ],
  "capital_roles": [
    { "role": "income", "label": "Income", "color": "#…", "total_value": "25000.00", "monthly_cash_flow": "0.00", "count": 1 }
  ],
  "risk_levels": [
    {
      "risk_level": "low", "label": "Low", "color": "#…",
      "total_value": "5250.00", "percent": 10.88,
      "items": [ { "key": "cash", "name": "Cash", "amount": "5250.00", "percent": 100.0 } ]
    }
  ]
}
```

The `series` never starts earlier than the first record you actually have: a flat zero line before
that is a claim the data doesn't support.

## Investments

Stocks, bonds, funds and metals, held in portfolios, with a trade log per holding. Position size and
cost are **derived** from the trades, never sent directly.

**Disposals use FIFO** — the oldest lot is sold first. That's how a broker's report and the tax
authority compute it, so the figures here match the broker's app; average cost would quietly
understate a loss.

**`InvestmentKind`:** `stock` · `bond` · `fund`, and the rest of the list in `models/enums.py`.
**`TradeSide`:** `buy` · `sell`.

| Method | Path | Description |
|---|---|---|
| `GET` | `/investments/portfolios` | Portfolios with holding count, value and cost basis. `?include_archived=true`. |
| `POST` | `/investments/portfolios` | Create a portfolio: `{"name", "color"}`. |
| `PATCH` | `/investments/portfolios/{id}` | Update (partial), `is_archived` included. |
| `DELETE` | `/investments/portfolios/{id}` | Delete a portfolio. |
| `GET` | `/investments/holdings` | Holdings with quantity, average cost, value, realised and unrealised P&L. `?portfolio_id=`. |
| `GET` | `/investments/holdings/{id}` | One holding plus `open_lots` (what's still held, at what cost) and `disposals` (which lots each sale consumed). |
| `POST` | `/investments/holdings` | Create a holding inside a portfolio. |
| `PATCH` | `/investments/holdings/{id}` | Update (partial). This is where `last_price` is set: there is no price feed for securities. |
| `DELETE` | `/investments/holdings/{id}` | Delete a holding and its trades. |
| `GET` | `/investments/holdings/{id}/trades` | The trade log for one holding. |
| `POST` | `/investments/holdings/{id}/trades` | Add a trade. |
| `PATCH` | `/investments/trades/{id}` | Correct one trade; everything downstream is recomputed. |
| `DELETE` | `/investments/trades/{id}` | Remove one trade; same recomputation. |

**Trade body:** `{"side": "buy", "quantity": 10, "price_per_unit": 250.40, "fee": 1.50,
"trade_date": "2026-08-29", "account_id": 1, "note": null}`.

`oversold` on a holding is the quantity sold beyond what the log says was ever bought — it isn't
silently clamped to zero, because the honest answer to an inconsistent log is to show the
inconsistency.

## Crypto

Live-priced crypto holdings with a full buy/sell history, kept current against
[CoinGecko](https://www.coingecko.com/en/api/pricing)'s Demo API. Under the hood each holding **is**
an Asset (`asset_class=crypto`, see [Assets & Net Worth](capital.md#assets--net-worth)) — deleting one is
`DELETE /assets/{asset_id}`, not a separate endpoint, and it shows up in `/net-worth/summary` like any
other asset automatically.

**Quantity and average buy price are never sent directly — they're derived** from the log of buy/sell
transactions, using the weighted-average-cost method: a buy blends into the running average cost; a
sell reduces quantity but leaves the average cost of what's still held unchanged. (Securities use
FIFO instead — a broker's report does, and these figures have nobody to match.)

Requires `AURUM_COINGECKO_API_KEY` in `.env` (a free Demo key, no card required). Endpoints that need
CoinGecko (`/crypto/holdings` on creation, `/crypto/refresh`, `/crypto/search`) return `400` with a
message telling you so if it's unset — adding a transaction to an existing holding never needs it at
all.

Prices are **never** fetched in the background — there's no scheduler in this stack. Two triggers
only: `POST /crypto/refresh` (a manual "refresh now"), and a lazy check on every `GET
/crypto/holdings` that only actually calls CoinGecko once 24h have passed since the last successful
sync. If CoinGecko is unreachable, existing values are left untouched and `error_key` is set instead
of the whole request failing.

| Method | Path | Description |
|---|---|---|
| `GET` | `/crypto/portfolios` | Portfolios, for grouping holdings. `?include_archived=true`. |
| `POST` | `/crypto/portfolios` | Create one: `{"name"}`. |
| `PATCH` | `/crypto/portfolios/{id}` | Rename it, or set `is_archived`. |
| `DELETE` | `/crypto/portfolios/{id}` | Delete it; the holdings themselves stay. |
| `GET` | `/crypto/holdings` | Holdings with live price and computed quantity/avg buy price/P&L. `?portfolio_id=`. Also runs the lazy once-a-day auto-refresh. |
| `POST` | `/crypto/refresh` | Force a price refresh right now, bypassing the 24h window. `?portfolio_id=`. |
| `POST` | `/crypto/holdings` | Add a new holding — its first buy transaction, inline. Fetches today's price immediately so it isn't `null` until the next sync. |
| `GET` | `/crypto/holdings/{asset_id}/transactions` | Full buy/sell history for one holding, newest first. |
| `POST` | `/crypto/holdings/{asset_id}/transactions` | Buy more of, or sell some of, a coin already tracked. Never calls CoinGecko. `400` if a sell would exceed what's currently held. |
| `PATCH` | `/crypto/transactions/{id}` | Edit one transaction (partial). `400` if the change would oversell. |
| `DELETE` | `/crypto/transactions/{id}` | Remove one transaction; quantity/avg buy price/value are recomputed from what's left. |
| `GET` | `/crypto/search` | `?q=` — search CoinGecko for a coin to add (name/ticker, returns its `coingecko_id` + logo). |
| `GET` | `/crypto/history` | `?range=7d\|30d\|90d\|all` (default `30d`) — total crypto value over time. No `24h`: the resolution is only as dense as the sync cadence above. |
| `GET` | `/crypto/performance/90d` | 90-day price change per holding, as a percentage. `?portfolio_id=`. |

**Create body** (`POST /crypto/holdings`):

```json
{
  "portfolio_id": 1,
  "coingecko_id": "bitcoin",
  "symbol": "btc",
  "name": "Bitcoin",
  "thumb_url": "https://…",
  "quantity": "0.05",
  "price_per_unit": "55000",
  "date": "2026-08-01",
  "note": null
}
```

`coingecko_id` is CoinGecko's own stable id (not the ticker — tickers collide across unrelated
coins) — get it from `/crypto/search` rather than guessing. `quantity`/`price_per_unit` support up to
18 decimal places (wei-level token amounts). `price_per_unit` is what you actually paid, in the app's
display currency — it's stored as-is, never re-derived from market data later.

**Add a transaction:** `{"type": "sell", "quantity": "0.02", "price_per_unit": "61000",
"date": "2026-08-30", "note": null}`. `type` is `"buy"` or `"sell"`.

**`GET /crypto/holdings` / `POST /crypto/refresh` response:**

```json
{
  "synced": true,
  "last_synced_at": "2026-08-30T12:00:00Z",
  "error_key": null,
  "source_configured": true,
  "holdings": [
    {
      "asset_id": 7, "portfolio_id": 1,
      "coingecko_id": "bitcoin", "symbol": "BTC", "name": "Bitcoin", "thumb_url": "https://…",
      "quantity": "0.05", "avg_buy_price": "55000.00", "current_price": "61000.00",
      "value": "3050.00", "cost_basis": "2750.00",
      "profit_loss": "300.00", "profit_loss_percent": 10.91
    }
  ]
}
```

`current_price`/`value` are `null` only for a holding whose very first price fetch failed (CoinGecko
was down right when it was added) — distinct from a real `0`. `avg_buy_price`/`cost_basis`/
`profit_loss`/`profit_loss_percent` are `null` once a holding's quantity has been fully sold down to
zero (nothing left to have a cost basis). `error_key` is `"unreachable"` when a sync attempt couldn't
reach CoinGecko (existing values are kept as-is), or `null` otherwise.

**`GET /crypto/history` response:**

```json
{
  "range": "30d",
  "current": "9727.68",
  "change_amount": "1240.16",
  "change_percent": 14.6,
  "series": [ { "date": "2026-08-01", "value": "8487.52" } ]
}
```

One point per calendar day, forward-filled from whatever `AssetValuation` snapshots actually exist
(same technique as `/net-worth/summary`'s own `series`, just scoped to crypto-class assets) — a day
with no sync simply repeats the last known total rather than leaving a gap.
