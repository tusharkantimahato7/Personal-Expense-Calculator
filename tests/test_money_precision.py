from __future__ import annotations

import sqlite3

from flask.testing import FlaskClient

import app as app_module


def test_rejects_expense_with_more_than_two_decimal_places(client: FlaskClient) -> None:
    response = client.post(
        '/api/expenses',
        json={
            'title': 'Too many decimals',
            'category': 'Test',
            'amount': '10.999',
            'expense_date': '2026-12-01',
            'notes': '',
        },
    )

    assert response.status_code == 400
    assert response.get_json() == {'error': 'Amount must have at most 2 decimal places'}


def test_rejects_budget_with_more_than_two_decimal_places(client: FlaskClient) -> None:
    response = client.post('/api/budget', json={'month': '2026-12', 'amount': '999.999'})

    assert response.status_code == 400
    assert response.get_json() == {'error': 'Budget amount must have at most 2 decimal places'}


def test_rejects_negative_expense_amount(client: FlaskClient) -> None:
    response = client.post(
        '/api/expenses',
        json={
            'title': 'Negative expense',
            'category': 'Test',
            'amount': '-1.00',
            'expense_date': '2026-12-01',
            'notes': '',
        },
    )

    assert response.status_code == 400
    assert response.get_json() == {'error': 'Amount must be greater than zero'}


def test_rejects_non_numeric_expense_amount(client: FlaskClient) -> None:
    response = client.post(
        '/api/expenses',
        json={
            'title': 'Non numeric expense',
            'category': 'Test',
            'amount': 'abc',
            'expense_date': '2026-12-01',
            'notes': '',
        },
    )

    assert response.status_code == 400
    assert response.get_json() == {'error': 'Amount must be a number'}


def test_rejects_negative_budget_amount(client: FlaskClient) -> None:
    response = client.post('/api/budget', json={'month': '2026-12', 'amount': '-1.00'})

    assert response.status_code == 400
    assert response.get_json() == {'error': 'Budget amount cannot be negative'}


def test_rejects_non_numeric_budget_amount(client: FlaskClient) -> None:
    response = client.post('/api/budget', json={'month': '2026-12', 'amount': 'abc'})

    assert response.status_code == 400
    assert response.get_json() == {'error': 'Budget amount must be a number'}


def test_stores_money_as_integer_paise(client: FlaskClient) -> None:
    response = client.post(
        '/api/expenses',
        json={
            'title': '0.1 + 0.2 check',
            'category': 'Math',
            'amount': '0.10',
            'expense_date': '2026-12-02',
            'notes': '',
        },
    )
    assert response.status_code == 201

    with sqlite3.connect(app_module.DATABASE_PATH) as connection:
        row = connection.execute('SELECT amount, typeof(amount) FROM expenses LIMIT 1').fetchone()

    assert row is not None
    assert row[0] == 10
    assert row[1] == 'integer'
