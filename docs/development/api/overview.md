## Base URL & Authentication

Aurum-Ex ships as three containers (Postgres, FastAPI backend, nginx-served frontend). The frontend
container reverse-proxies `/api/*` straight through to the backend, so **the API and the web UI share
the same host and port** — whatever you set `AURUM_WEB_PORT` to in `.env` (default `3000`):

```
http://<host>:<port>/api
```

For example, on a local install: `http://localhost:3000/api`. All endpoints below are relative to
this base URL — e.g. `GET /transactions` means `GET http://localhost:3000/api/transactions`.

### Auth

Unlike base Aurum, **Aurum-Ex has a login of its own**, and the API goes through it. One account per
household: everybody signs in as the same administrator and sees the same data, told apart by the
participant on a transaction rather than by a user row. There is no per-endpoint permission model and
no API keys — whoever can sign in can read, create, update and delete everything.

Signing in returns an **HttpOnly session cookie** named `aurum_session`; every request after that
carries it. With `curl`, that means a cookie jar:

```bash
# 1. Sign in once, keeping the session cookie in a file
curl -c /tmp/aurum.jar -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username": "admin", "password": "your-password"}'

# 2. Every later call sends the jar back
curl -b /tmp/aurum.jar http://localhost:3000/api/accounts
```

The session lives `AURUM_SESSION_TTL_HOURS` hours (two weeks by default) and is stored server-side,
so `POST /auth/logout` really ends it rather than just dropping the cookie.

| Method | Path | Description |
|---|---|---|
| `GET` | `/auth/state` | Who you are and what state the install is in. Open to anyone — the login screen itself needs it. |
| `POST` | `/auth/setup` | First-run only: create the single account and sign in. `201`. `400` once setup is done. |
| `POST` | `/auth/login` | Sign in, setting the session cookie. `401` on a wrong password, `429` while locked out. |
| `POST` | `/auth/logout` | End the current session server-side and clear the cookie. `204`. |
| `POST` | `/auth/password` | Change the password; requires `current_password`. `204`. |
| `POST` | `/auth/username` | Change the login name; requires `current_password`. `204`. |
| `POST` | `/auth/recover` | Reset a forgotten password with `AURUM_RECOVERY_KEY`. `204`. `400` if no key is configured. |
| `GET` | `/auth/suggest-username` | A random pronounceable name, for people who would rather not reuse `admin`. |

**`GET /auth/state` response:**

```json
{ "setup_complete": true, "authenticated": false, "username": null, "recovery_available": true }
```

**Bodies:** `/auth/setup` takes `{"username": "admin", "password": "…", "language": "en",
"currency": "USD"}` (`username` defaults to `admin`; `language`/`currency` are optional and seed the
new install's settings). `/auth/login` takes `{"username", "password"}`. `/auth/password` takes
`{"current_password", "new_password"}`, `/auth/username` takes `{"current_password", "new_username"}`,
`/auth/recover` takes `{"recovery_key", "new_password"}`. A password is at least 8 characters.

**Brute-force protection:** after `AURUM_MAX_FAILED_LOGINS` failures in a row, login is refused for
`AURUM_LOCKOUT_MINUTES` minutes. A script that retries a wrong password in a loop will lock the
household out of its own ledger, so handle `429` by stopping rather than by waiting a second.

`GET /api/health` is the only endpoint outside this entirely — it exists for Docker healthchecks and
uptime monitors, and never touches your data.

### The optional second layer

`AURUM_BASIC_AUTH_USER` / `AURUM_BASIC_AUTH_PASSWORD` put HTTP Basic Auth on nginx in *front* of the
whole app, UI and API alike. It is an extra barrier, not the app's login: with it configured, a
request needs both the Basic credentials (`-u user:password`) and the session cookie. `/api/health`
stays open through it.

## Conventions

- **Format:** all request and response bodies are JSON (`Content-Type: application/json`). The only
  exception is [Spreadsheet Import](administration.md#spreadsheet-import), which takes `multipart/form-data`.
- **IDs:** integer, auto-incrementing, assigned by the server. Transactions also carry a `uuid`,
  stable across backup/restore.
- **Money fields** (`amount`, `monthly_limit`, `value`, …): decimal numbers as JSON numbers or
  strings, generally up to 14–18 digits with 2 decimal places. Quantities and crypto amounts allow
  more decimals, noted where they do.
- **Currency and conversion.** Every account, asset and holding has its own currency. A transaction's
  `amount` is in its own `currency`, and the server derives two read-only companions: `exchange_rate`,
  the central-bank rate for that currency **on the transaction's own date**, and `amount_base`, the
  amount in the install's currency. Totals are summed over `amount_base`, never over `amount` — one
  €100 purchase must not enter a rouble total as 100.
  If no rate is known for that date, both come back `null` and the transaction is **left out of
  totals** rather than counted at 1:1. It is still stored and still shown: losing the record is worse
  than not knowing its rate, and a rate for a past day never changes, so fetching it later and
  recomputing is recording history for the first time rather than rewriting it.
- **Dates:** `YYYY-MM-DD` (ISO 8601 date, no time component). Timestamps (e.g. backup `exported_at`)
  are full ISO 8601 datetimes.
- **Order within a day:** transactions carry `day_order`. The date decides the day, this decides the
  sequence inside it — the running `balance_after` depends on it, and a bad order can show a dip
  below zero on a day that never had one.
- **Colors:** 6-digit hex strings, e.g. `"#4f46e5"`.
- **Partial updates:** every `PATCH` endpoint only touches the fields you actually send — omit a
  field and it's left unchanged. This matters for fields whose "clear this" value is `null`: sending
  `{"parent_id": null}` explicitly clears a category's parent, while omitting `parent_id` entirely
  leaves it as-is.
- **Enums** are plain lowercase strings — see each resource's table below for the valid values.

## Errors

Standard HTTP status codes:

| Code | Meaning |
|---|---|
| `200` / `201` | Success (`201` on `POST` that creates a resource) |
| `204` | Success, no response body (deletes, and the auth endpoints that only change state) |
| `400` | Invalid request — a business rule was violated (e.g. wrong category kind, duplicate budget) |
| `401` | No session, or an invalid one. Sign in again. |
| `404` | Resource not found |
| `409` | The request would collide with something that already exists (e.g. moving an asset valuation onto a date that already has one) |
| `422` | Request body failed schema validation (wrong type, missing required field, out-of-range value) |
| `428` | The install has no password yet — run `POST /auth/setup` first. Distinct from `401` on purpose: "sign in" and "set a password" are different instructions. |
| `429` | Too many failed logins; locked out for `AURUM_LOCKOUT_MINUTES` |

Error bodies follow FastAPI's default shape:

```json
{ "detail": "Category 'Salary' is a income category and cannot be used for a expense transaction" }
```

`422` validation errors carry a `detail` array with one entry per invalid field instead of a single
string.

## Health Check

### `GET /api/health`

No auth required. Returns `{"status": "ok", "version": "…"}` — `version` is the running app's
version, the same value shown in the UI under Settings. Use this to check the backend is up before
hitting anything else.
