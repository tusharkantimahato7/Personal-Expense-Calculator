from flask.testing import FlaskClient
from werkzeug.security import generate_password_hash

import app as app_module


def test_stillbook_assets_and_database_round_trip(client: FlaskClient) -> None:
    page = client.get('/stillbook', follow_redirects=True)
    assert page.status_code == 200
    assert b'Stillbook' in page.data
    assert client.get('/stillbook/app.js').status_code == 200
    assert client.get('/stillbook/style.css').status_code == 200

    session = client.get('/api/session').get_json()
    assert session['csrf_token']
    assert client.post('/api/budget', json={'month': '2026-03', 'amount': '500.25'}).status_code == 200
    expense = {
        'title': 'Studio', 'category': 'Custom category', 'amount': '100.10',
        'expense_date': '2026-03-05', 'notes': 'Original note',
    }
    created = client.post('/api/expenses', json=expense)
    assert created.status_code == 201
    expense_id = created.get_json()['id']
    expense['amount'] = '125.20'
    assert client.put(f'/api/expenses/{expense_id}', json=expense).status_code == 200

    with app_module.app.test_client() as second_session:
        item = second_session.get('/api/expenses?month=2026-03').get_json()['items'][0]
        assert (item['category'], item['notes'], item['amount']) == ('Custom category', 'Original note', 125.2)
        summary = second_session.get('/api/summary?month=2026-03').get_json()
        assert summary['remaining_balance'] == 375.05
        assert second_session.get('/api/charts/category?month=2026-03').get_json()['labels'] == ['Custom category']

    assert client.delete(f'/api/expenses/{expense_id}').status_code == 200
    assert client.get('/api/expenses?month=2026-03').get_json()['items'] == []


def test_stillbook_login_returns_to_workspace_and_supports_csrf(client, monkeypatch) -> None:
    monkeypatch.setenv('APP_PASSWORD_HASH', generate_password_hash('test password'))
    app_module.reset_login_rate_limits()
    response = client.get('/stillbook/')
    assert response.status_code == 302
    assert '/login' in response.location
    assert client.get('/login').status_code == 200
    with client.session_transaction() as browser_session:
        token = browser_session['csrf_token']
    login = client.post('/login', data={'password': 'test password', 'csrf_token': token})
    assert login.status_code == 302
    assert login.location.endswith('/stillbook/')
    session = client.get('/api/session').get_json()
    assert session['auth_enabled'] and session['authenticated']
    assert client.post('/api/budget', json={'month': '2026-03', 'amount': '50'}, headers={'X-CSRF-Token': session['csrf_token']}).status_code == 200
    assert client.post('/logout', json={}, headers={'X-CSRF-Token': session['csrf_token']}).status_code == 200
    assert client.get('/api/session').status_code == 401
