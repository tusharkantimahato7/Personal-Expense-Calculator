from __future__ import annotations

import os
import tempfile
from pathlib import Path

import pytest

_BOOTSTRAP_DIR = Path(tempfile.mkdtemp(prefix='expense-tests-bootstrap-'))
_BOOTSTRAP_INSTANCE = _BOOTSTRAP_DIR / 'instance'
_BOOTSTRAP_INSTANCE.mkdir(parents=True, exist_ok=True)
os.environ['LOAD_DOTENV'] = '0'
os.environ['APP_ENV'] = 'development'
os.environ.pop('APP_PASSWORD_HASH', None)
os.environ['EXPENSE_INSTANCE_DIR'] = str(_BOOTSTRAP_INSTANCE)
os.environ['EXPENSES_DB_PATH'] = str(_BOOTSTRAP_INSTANCE / 'expenses.db')

import app as app_module


@pytest.fixture()
def client(monkeypatch: pytest.MonkeyPatch, tmp_path: Path):
    temp_instance_dir = tmp_path / 'instance'
    temp_instance_dir.mkdir(parents=True, exist_ok=True)
    temp_db_path = temp_instance_dir / 'expenses.db'

    monkeypatch.setattr(app_module, 'INSTANCE_DIR', temp_instance_dir)
    monkeypatch.setattr(app_module, 'DATABASE_PATH', temp_db_path)
    app_module.reset_login_rate_limits()
    app_module.reset_write_rate_limits()
    app_module.init_db()

    app_module.app.config.update(TESTING=True)
    with app_module.app.test_client() as test_client:
        yield test_client
