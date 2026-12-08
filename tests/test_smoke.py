from __future__ import annotations

from flask.testing import FlaskClient


def test_health_returns_ok(client: FlaskClient) -> None:
    response = client.get('/api/health')

    assert response.status_code == 200
    assert response.get_json() == {'status': 'ok'}


def test_summary_returns_expected_keys(client: FlaskClient) -> None:
    response = client.get('/api/summary?month=2026-12')

    assert response.status_code == 200
    data = response.get_json()
    expected_keys = {
        'month',
        'monthly_budget',
        'total_expenditure',
        'remaining_balance',
        'budget_utilization',
        'highest_expense',
        'average_expense',
        'expense_count',
        'warning_state',
        'recent_expenses',
    }
    assert expected_keys.issubset(data.keys())
    assert data['month'] == '2026-12'
