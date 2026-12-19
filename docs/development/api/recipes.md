## Recipes

Every recipe assumes you've signed in once and kept the cookie jar:

```bash
curl -c /tmp/aurum.jar -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username": "admin", "password": "your-password"}'
```

### Add an expense transaction

```bash
curl -b /tmp/aurum.jar -X POST http://localhost:3000/api/transactions \
  -H "Content-Type: application/json" \
  -d '{
    "account_id": 1,
    "category_id": 4,
    "type": "expense",
    "amount": 12.50,
    "description": "Coffee",
    "date": "2026-08-30"
  }'
```

### Add income with a tag

```bash
# 1. Find or create the tag
curl -b /tmp/aurum.jar -X POST http://localhost:3000/api/tags \
  -H "Content-Type: application/json" -d '{"name": "Freelance"}'
# -> {"id": 9, "name": "Freelance"}

# 2. Create the transaction referencing it
curl -b /tmp/aurum.jar -X POST http://localhost:3000/api/transactions \
  -H "Content-Type: application/json" \
  -d '{
    "account_id": 1,
    "category_id": 2,
    "type": "income",
    "amount": 800,
    "description": "Client invoice",
    "date": "2026-08-30",
    "tag_ids": [9]
  }'
```

### Move money between two of your own accounts

```bash
curl -b /tmp/aurum.jar -X POST http://localhost:3000/api/transactions \
  -H "Content-Type: application/json" \
  -d '{
    "account_id": 1,
    "transfer_account_id": 2,
    "type": "transfer",
    "amount": 500,
    "description": "Move to savings",
    "date": "2026-08-30"
  }'
```

### Record lending money to a friend

```bash
curl -b /tmp/aurum.jar -X POST http://localhost:3000/api/transactions \
  -H "Content-Type: application/json" \
  -d '{
    "account_id": 1,
    "type": "external_out",
    "settlement_kind": "loan_out",
    "counterparty_id": 4,
    "amount": 1000,
    "description": "Until payday",
    "date": "2026-08-30"
  }'
```

The repayment is the same call with `"type": "external_in"` and `"settlement_kind": "repayment"`.
Neither touches income; `GET /settlements` shows the balance between you.

### Record a receipt with line items

```bash
curl -b /tmp/aurum.jar -X POST http://localhost:3000/api/transactions \
  -H "Content-Type: application/json" \
  -d '{
    "account_id": 1,
    "category_id": 4,
    "type": "expense",
    "amount": 145.40,
    "description": "Grocery run",
    "store_id": 5,
    "date": "2026-08-30",
    "items": [
      { "product_id": 8, "name": "Milk", "quantity": 1, "unit_id": 3, "price": 89.90, "amount": 89.90 },
      { "product_id": 9, "name": "Bread", "quantity": 1, "unit_id": 4, "price": 55.50, "amount": 55.50 }
    ]
  }'
```

### Pull this month's spend by category (for an external dashboard)

```bash
curl -b /tmp/aurum.jar "http://localhost:3000/api/dashboard/summary?range=month" \
  | jq '.spending_by_category'
```

### Bulk-import transactions from your own data source

```bash
curl -b /tmp/aurum.jar -X POST http://localhost:3000/api/transactions/bulk \
  -H "Content-Type: application/json" \
  -d '{
    "items": [
      { "account_id": 1, "type": "expense", "amount": 9.99, "description": "Subscription", "date": "2026-08-01" },
      { "account_id": 1, "type": "expense", "amount": 45.00, "description": "Fuel", "date": "2026-08-03" }
    ]
  }'
```

---

For self-hosting, environment variables, and running Aurum-Ex itself, see [README.md](../../../README.md).
What each screen is for is explained in [docs/guide.md](../../guide.md).
