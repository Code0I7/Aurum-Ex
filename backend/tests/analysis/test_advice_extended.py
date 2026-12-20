from datetime import date, timedelta

from httpx import AsyncClient

from tests.helpers import txn_payload


async def _items(client: AsyncClient):
    resp = await client.get("/advice")
    assert resp.status_code == 200, resp.text
    rows = resp.json()["items"]
    assert len({row["key"] for row in rows}) == len(rows)
    return {row["key"]: row["params"] for row in rows}


async def test_goal_reminders_use_deadlines_and_actual_savings(client: AsyncClient):
    today = date.today()
    for name, days, amount in [("Late", -1, 25), ("Soon", 14, 40), ("Done", -3, 100),
                               ("Later", 15, 0), ("Cancelled", -5, 0)]:
        resp = await client.post("/goals", json={
            "name": name, "target_amount": "100", "planned_on": (today + timedelta(days=days)).isoformat(),
        })
        path = "/goals/" + str(resp.json()["id"])
        if amount:
            resp = await client.post(path + "/contributions", json={"date": today.isoformat(), "amount": str(amount)})
            assert resp.status_code == 201
        if name == "Cancelled":
            assert (await client.patch(path, json={"status": "cancelled"})).status_code == 200

    items = await _items(client)
    assert items["goal_overdue"]["goal"] == "Late"
    assert items["goal_overdue"]["amount"] == 75
    assert items["goal_due_soon"]["goal"] == "Soon"
    assert items["goal_due_soon"]["amount"] == 60
    assert items["goal_reached"]["goal"] == "Done"


async def test_uncategorized_purchases_skip_splits_and_excluded_rows(client: AsyncClient, account_id, categories):
    today = date.today()

    async def add(**kwargs):
        payload = txn_payload(account_id, date=today.isoformat(), category_id=None, **kwargs)
        resp = await client.post("/transactions", json=payload)
        assert resp.status_code == 201, resp.text

    await add()
    await add()
    await add(is_excluded=True)
    ids = [row["id"] for row in categories.values() if row["kind"] == "expense"]
    await add(splits=[{"category_id": i, "amount": "5.00"} for i in ids[:2]])
    assert "uncategorized_purchases" not in await _items(client)
    await add()
    assert (await _items(client))["uncategorized_purchases"] == {"count": 3, "amount": 30}


async def test_advice_explains_negative_spending_only(client: AsyncClient, account_id):
    party = (await client.post("/counterparties", json={"name": "Sample"})).json()["id"]
    today = date.today().isoformat()
    for payload in [
        txn_payload(account_id, date=today, type="external_in", settlement_kind="repayment",
                    counterparty_id=party, amount="50"),
        txn_payload(account_id, date=today, amount="20"),
    ]:
        assert (await client.post("/transactions", json=payload)).status_code == 201
    assert (await _items(client))["repayments_above_purchases"] == {"returned": 50, "purchases": 20}
    await client.post("/transactions", json=txn_payload(account_id, date=today, amount="30"))
    assert "repayments_above_purchases" not in await _items(client)


async def test_month_end_goal_ignores_later_contributions(client):
    goal = (await client.post("/goals", json={
        "name": "Demo", "target_amount": "100", "started_on": "2024-12-01", "planned_on": "2025-01-05",
    })).json()
    for day, amount in [("2024-12-31", "20"), ("2025-01-01", "80")]:
        result = await client.post(f"/goals/{goal['id']}/contributions", json={"date": day, "amount": amount})
        assert result.status_code == 201
    rows = (await client.get("/advice?year=2024&month=12")).json()["items"]
    assert next(i for i in rows if i["key"] == "goal_due_soon")["params"]["amount"] == 80
    rows = (await client.get("/advice?year=2025&month=1")).json()["items"]
    assert any(i["key"] == "goal_reached" for i in rows)
