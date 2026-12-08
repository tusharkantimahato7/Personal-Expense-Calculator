from __future__ import annotations

from pathlib import Path

import pytest

import app as app_module


@pytest.fixture()
def client(monkeypatch: pytest.MonkeyPatch, tmp_path: Path):
    temp_instance_dir = tmp_path / 'instance'
    temp_instance_dir.mkdir(parents=True, exist_ok=True)
    temp_db_path = temp_instance_dir / 'expenses.db'

    monkeypatch.setattr(app_module, 'INSTANCE_DIR', temp_instance_dir)
    monkeypatch.setattr(app_module, 'DATABASE_PATH', temp_db_path)
    app_module.init_db()

    app_module.app.config.update(TESTING=True)
    with app_module.app.test_client() as test_client:
        yield test_client
