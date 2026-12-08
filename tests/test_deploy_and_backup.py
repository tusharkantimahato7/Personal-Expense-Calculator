from __future__ import annotations

import sqlite3
from pathlib import Path

from scripts.backup_db import create_sqlite_backup
from scripts.deploy_pythonanywhere import collect_deployable_files, is_deployable_path


def test_wsgi_application_imports_cleanly() -> None:
    import wsgi

    assert wsgi.application is not None
    with wsgi.application.test_client() as wsgi_client:
        resp = wsgi_client.get("/api/health")
        assert resp.status_code == 200
        assert resp.get_json() == {"status": "ok"}


def test_sqlite_online_backup_and_retention(tmp_path: Path) -> None:
    source_db = tmp_path / "live_expenses.db"
    backup_dir = tmp_path / "backups"

    with sqlite3.connect(source_db) as conn:
        conn.execute("CREATE TABLE expenses (id INTEGER PRIMARY KEY, title TEXT, amount INTEGER)")
        conn.execute("INSERT INTO expenses (title, amount) VALUES ('Groceries', 150000)")
        conn.commit()

    backup_1 = create_sqlite_backup(source_db, backup_dir, keep=2)
    backup_2 = create_sqlite_backup(source_db, backup_dir, keep=2)
    backup_3 = create_sqlite_backup(source_db, backup_dir, keep=2)

    assert backup_3.exists()
    assert backup_2.exists()
    assert not backup_1.exists()

    with sqlite3.connect(backup_3) as restored:
        rows = restored.execute("SELECT title, amount FROM expenses").fetchall()
    assert rows == [("Groceries", 150000)]


def test_deploy_filter_excludes_databases_secrets_and_untracked_stacks() -> None:
    blocked = [
        ".env",
        ".env.production",
        "instance/expenses.db",
        "instance/expenses.db.bak",
        "instance/expenses.db-wal",
        "backups/expenses-backup-2026.db",
        "backend/src/server.js",
        "frontend/src/App.jsx",
        "tests/test_smoke.py",
        ".github/workflows/deploy.yml",
        "requirements-dev.txt",
        "pytest.ini",
    ]
    for path in blocked:
        assert not is_deployable_path(path), f"Path should never be deployed: {path}"

    allowed = [
        "app.py",
        "wsgi.py",
        "requirements.txt",
        "templates/index.html",
        "templates/login.html",
        "static/js/dashboard.js",
        "static/css/style.css",
        "scripts/migrate_money_to_paise.py",
        "scripts/backup_db.py",
        ".env.example",
    ]
    for path in allowed:
        assert is_deployable_path(path), f"Runtime path should be deployable: {path}"

    repo_root = Path(__file__).resolve().parents[1]
    actual = collect_deployable_files(repo_root)
    assert "app.py" in actual
    assert not any(p.endswith(".db") or p.endswith(".bak") or p == ".env" for p in actual)


def test_github_pages_static_showcase_is_self_contained_and_honest() -> None:
    repo_root = Path(__file__).resolve().parents[1]
    index_html = (repo_root / "docs" / "index.html").read_text(encoding="utf-8")
    style_css = (repo_root / "docs" / "style.css").read_text(encoding="utf-8")
    workflow_yml = (repo_root / ".github" / "workflows" / "pages.yml").read_text(encoding="utf-8")

    assert "{{" not in index_html
    assert "localhost" not in index_html.lower()
    assert "127.0.0.1" not in index_html
    assert "fetch(" not in index_html
    assert "GitHub Pages" in index_html
    assert "not running" in index_html
    assert ".notice-banner" in style_css
    assert "actions/deploy-pages@v4" in workflow_yml
    assert "path: docs" in workflow_yml
