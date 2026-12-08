from __future__ import annotations

import inspect
import sqlite3
from pathlib import Path

from flask.testing import FlaskClient

import app as app_module

PROD_DATABASE_PATH = app_module.DEFAULT_DATABASE_PATH


def _prod_count() -> int:
    with sqlite3.connect(PROD_DATABASE_PATH) as connection:
        row = connection.execute('SELECT COUNT(*) FROM expenses').fetchone()
    return int(row[0]) if row else 0


def test_tmp_db_isolation_keeps_prod_db_unchanged(client: FlaskClient) -> None:
    prod_db_path = Path(PROD_DATABASE_PATH)
    before_mtime = prod_db_path.stat().st_mtime_ns
    before_count = _prod_count()

    response = client.post(
        '/api/expenses',
        json={
            'title': 'Isolation Check',
            'category': 'Test',
            'amount': '123.45',
            'expense_date': '2026-12-01',
            'notes': 'tmp db write only',
        },
    )

    assert response.status_code == 201

    after_mtime = prod_db_path.stat().st_mtime_ns
    after_count = _prod_count()

    print(f'prod_db_before_mtime_ns={before_mtime}')
    print(f'prod_db_after_mtime_ns={after_mtime}')
    print(f'prod_db_before_expense_count={before_count}')
    print(f'prod_db_after_expense_count={after_count}')

    assert before_mtime == after_mtime
    assert before_count == after_count


def test_db_helpers_use_runtime_database_path(monkeypatch, tmp_path: Path) -> None:
    runtime_db_path = tmp_path / 'runtime-check.db'

    functions_to_check = [
        app_module.get_db_connection,
        app_module.init_db,
        app_module.fetch_expenses,
        app_module.get_budget_for_month,
        app_module.set_budget_for_month,
        app_module.calculate_summary,
        app_module.category_totals,
        app_module.monthly_total,
    ]

    for function in functions_to_check:
        signature = inspect.signature(function)
        defaults = [
            parameter.default
            for parameter in signature.parameters.values()
            if parameter.default is not inspect._empty
        ]
        assert runtime_db_path not in defaults

    monkeypatch.setattr(app_module, 'DATABASE_PATH', runtime_db_path)
    app_module.init_db()

    with app_module.get_db_connection() as connection:
        db_list = connection.execute('PRAGMA database_list').fetchall()

    file_paths = [Path(row[2]).resolve() for row in db_list if row[2]]
    print(f'runtime_db_expected={runtime_db_path.resolve()}')
    print(f'runtime_db_actual={file_paths[0] if file_paths else "<none>"}')
    assert runtime_db_path.resolve() in file_paths
