from __future__ import annotations

from flask.testing import FlaskClient


MONTH = "2026-12"
CAP_AMOUNT = "100000000.00"
ABOVE_CAP_AMOUNT = "100000000.01"


def _create_expense(
    client: FlaskClient,
    *,
    title: str,
    category: str,
    amount: str,
    expense_date: str,
    notes: str = "",
):
    return client.post(
        "/api/expenses",
        json={
            "title": title,
            "category": category,
            "amount": amount,
            "expense_date": expense_date,
            "notes": notes,
        },
    )


def _set_budget(client: FlaskClient, amount: str):
    return client.post("/api/budget", json={"month": MONTH, "amount": amount})


def test_summary_exactness_and_rounding(client: FlaskClient) -> None:
    assert _set_budget(client, "1.00").status_code == 200

    assert _create_expense(
        client,
        title="Coffee",
        category="Food",
        amount="0.10",
        expense_date="2026-12-01",
    ).status_code == 201
    assert _create_expense(
        client,
        title="Snack",
        category="Food",
        amount="0.20",
        expense_date="2026-12-02",
    ).status_code == 201

    summary = client.get(f"/api/summary?month={MONTH}")
    assert summary.status_code == 200
    summary_data = summary.get_json()
    assert summary_data["total_expenditure"] == 0.3
    assert summary_data["remaining_balance"] == 0.7
    assert summary_data["budget_utilization"] == 30.0

    assert _create_expense(
        client,
        title="Bus",
        category="Travel",
        amount="0.70",
        expense_date="2026-12-03",
    ).status_code == 201

    rounded_summary = client.get(f"/api/summary?month={MONTH}")
    assert rounded_summary.status_code == 200
    rounded_data = rounded_summary.get_json()
    assert rounded_data["total_expenditure"] == 1.0
    assert rounded_data["average_expense"] == 0.33
    assert rounded_data["remaining_balance"] == 0.0
    assert rounded_data["budget_utilization"] == 100.0


def test_warning_state_boundaries(client: FlaskClient) -> None:
    scenarios = [
        ("79.99", "healthy"),
        ("80.00", "warning"),
        ("99.99", "warning"),
        ("100.00", "critical"),
    ]

    for index, (expense_amount, expected_state) in enumerate(scenarios):
        month = f"2026-{index + 1:02d}"
        budget_response = client.post("/api/budget", json={"month": month, "amount": "100.00"})
        assert budget_response.status_code == 200

        expense_response = _create_expense(
            client,
            title=f"Boundary {expense_amount}",
            category="Test",
            amount=expense_amount,
            expense_date=f"{month}-01",
        )
        assert expense_response.status_code == 201

        summary = client.get(f"/api/summary?month={month}")
        assert summary.status_code == 200
        assert summary.get_json()["warning_state"] == expected_state

    zero_budget_month = "2026-11"
    expense_response = _create_expense(
        client,
        title="No budget",
        category="Test",
        amount="10.00",
        expense_date=f"{zero_budget_month}-02",
    )
    assert expense_response.status_code == 201

    zero_budget_summary = client.get(f"/api/summary?month={zero_budget_month}")
    assert zero_budget_summary.status_code == 200
    zero_budget_data = zero_budget_summary.get_json()
    assert zero_budget_data["monthly_budget"] == 0.0
    assert zero_budget_data["warning_state"] == "healthy"


def test_expense_crud_lifecycle_and_error_codes(client: FlaskClient) -> None:
    created = _create_expense(
        client,
        title="Laptop stand",
        category="Office",
        amount="123.45",
        expense_date="2026-12-04",
    )
    assert created.status_code == 201
    expense_id = created.get_json()["id"]

    listed = client.get("/api/expenses?month=2026-12")
    assert listed.status_code == 200
    listed_data = listed.get_json()
    assert listed_data["count"] == 1
    assert listed_data["items"][0]["id"] == expense_id
    assert listed_data["items"][0]["amount"] == 123.45

    updated = client.put(
        f"/api/expenses/{expense_id}",
        json={
            "title": "Laptop stand updated",
            "category": "Office",
            "amount": "200.01",
            "expense_date": "2026-12-05",
            "notes": "updated",
        },
    )
    assert updated.status_code == 200

    listed_after_update = client.get("/api/expenses?month=2026-12")
    assert listed_after_update.status_code == 200
    updated_item = listed_after_update.get_json()["items"][0]
    assert updated_item["title"] == "Laptop stand updated"
    assert updated_item["amount"] == 200.01

    bad_update = client.put(
        f"/api/expenses/{expense_id}",
        json={
            "title": "Laptop stand updated",
            "category": "Office",
            "amount": "10.999",
            "expense_date": "2026-12-05",
            "notes": "invalid",
        },
    )
    assert bad_update.status_code == 400

    listed_after_bad_update = client.get("/api/expenses?month=2026-12")
    assert listed_after_bad_update.status_code == 200
    unchanged_item = listed_after_bad_update.get_json()["items"][0]
    assert unchanged_item["title"] == "Laptop stand updated"
    assert unchanged_item["amount"] == 200.01

    missing_put = client.put(
        "/api/expenses/999999",
        json={
            "title": "Missing",
            "category": "None",
            "amount": "1.00",
            "expense_date": "2026-12-05",
            "notes": "",
        },
    )
    assert missing_put.status_code == 404

    deleted = client.delete(f"/api/expenses/{expense_id}")
    assert deleted.status_code == 200

    missing_delete = client.delete(f"/api/expenses/{expense_id}")
    assert missing_delete.status_code == 404

    final_list = client.get("/api/expenses?month=2026-12")
    assert final_list.status_code == 200
    assert final_list.get_json()["count"] == 0


def test_amount_cap_boundary(client: FlaskClient) -> None:
    at_cap = _create_expense(
        client,
        title="At cap",
        category="Boundary",
        amount=CAP_AMOUNT,
        expense_date="2026-12-06",
    )
    assert at_cap.status_code == 201

    listed = client.get("/api/expenses?month=2026-12")
    assert listed.status_code == 200
    assert listed.get_json()["items"][0]["amount"] == 100000000.0

    above_cap = _create_expense(
        client,
        title="Above cap",
        category="Boundary",
        amount=ABOVE_CAP_AMOUNT,
        expense_date="2026-12-06",
    )
    assert above_cap.status_code == 400
