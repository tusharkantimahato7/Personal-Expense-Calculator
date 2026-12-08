from __future__ import annotations

from flask.testing import FlaskClient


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


def _seed_expenses(client: FlaskClient) -> None:
    rows = [
        ("Groceries", "Food", "50.00", "2026-12-01", "alpha groceries"),
        ("Fuel", "Transport", "70.00", "2026-12-05", "beta commute"),
        ("Lunch", "Food", "30.00", "2026-12-10", "gamma lunch"),
        ("Book", "Study", "40.00", "2026-12-15", "delta reading"),
        ("Rent", "Housing", "500.00", "2026-11-30", "monthly rent"),
    ]
    for title, category, amount, expense_date, notes in rows:
        response = _create_expense(
            client,
            title=title,
            category=category,
            amount=amount,
            expense_date=expense_date,
            notes=notes,
        )
        assert response.status_code == 201


def test_month_filter_still_works(client: FlaskClient) -> None:
    _seed_expenses(client)

    response = client.get("/api/expenses?month=2026-12")
    assert response.status_code == 200
    payload = response.get_json()
    assert payload["count"] == 4
    assert {item["title"] for item in payload["items"]} == {"Groceries", "Fuel", "Lunch", "Book"}


def test_date_range_inclusive_both_ends(client: FlaskClient) -> None:
    _seed_expenses(client)

    response = client.get("/api/expenses?start=2026-12-05&end=2026-12-10")
    assert response.status_code == 200
    payload = response.get_json()
    assert payload["count"] == 2
    assert {item["title"] for item in payload["items"]} == {"Fuel", "Lunch"}


def test_date_range_only_start_open_ended(client: FlaskClient) -> None:
    _seed_expenses(client)

    response = client.get("/api/expenses?start=2026-12-10")
    assert response.status_code == 200
    payload = response.get_json()
    assert payload["count"] == 2
    assert {item["title"] for item in payload["items"]} == {"Lunch", "Book"}


def test_date_range_only_end_open_ended(client: FlaskClient) -> None:
    _seed_expenses(client)

    response = client.get("/api/expenses?end=2026-12-05")
    assert response.status_code == 200
    payload = response.get_json()
    assert payload["count"] == 3
    assert {item["title"] for item in payload["items"]} == {"Rent", "Groceries", "Fuel"}


def test_date_range_same_day(client: FlaskClient) -> None:
    _seed_expenses(client)

    response = client.get("/api/expenses?start=2026-12-10&end=2026-12-10")
    assert response.status_code == 200
    payload = response.get_json()
    assert payload["count"] == 1
    assert payload["items"][0]["title"] == "Lunch"


def test_date_range_no_matches_returns_empty_list(client: FlaskClient) -> None:
    _seed_expenses(client)

    response = client.get("/api/expenses?start=2026-12-20&end=2026-12-21")
    assert response.status_code == 200
    payload = response.get_json()
    assert payload["count"] == 0
    assert payload["items"] == []


def test_date_range_with_category_and_q_filters(client: FlaskClient) -> None:
    _seed_expenses(client)

    response = client.get("/api/expenses?start=2026-12-01&end=2026-12-31&category=Food&q=Lunch")
    assert response.status_code == 200
    payload = response.get_json()
    assert payload["count"] == 1
    assert payload["items"][0]["title"] == "Lunch"


def test_month_with_start_returns_400(client: FlaskClient) -> None:
    _seed_expenses(client)

    response = client.get("/api/expenses?month=2026-12&start=2026-12-01")
    assert response.status_code == 400


def test_month_with_end_returns_400(client: FlaskClient) -> None:
    _seed_expenses(client)

    response = client.get("/api/expenses?month=2026-12&end=2026-12-31")
    assert response.status_code == 400


def test_invalid_start_date_returns_400(client: FlaskClient) -> None:
    _seed_expenses(client)

    response = client.get("/api/expenses?start=2026/12/01")
    assert response.status_code == 400


def test_invalid_end_date_returns_400(client: FlaskClient) -> None:
    _seed_expenses(client)

    response = client.get("/api/expenses?end=12-31-2026")
    assert response.status_code == 400


def test_start_after_end_returns_400(client: FlaskClient) -> None:
    _seed_expenses(client)

    response = client.get("/api/expenses?start=2026-12-20&end=2026-12-01")
    assert response.status_code == 400
