from __future__ import annotations

import hashlib
import sqlite3
from pathlib import Path

from scripts.migrate_money_to_paise import migrate


def make_legacy_db(path: Path) -> None:
    connection = sqlite3.connect(path)
    try:
        connection.execute(
            """
            CREATE TABLE expenses (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                category TEXT NOT NULL,
                amount REAL NOT NULL CHECK(amount > 0),
                expense_date TEXT NOT NULL,
                notes TEXT DEFAULT '',
                created_at TEXT NOT NULL
            )
            """
        )
        connection.execute(
            """
            CREATE TABLE budgets (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                month TEXT NOT NULL UNIQUE,
                amount REAL NOT NULL CHECK(amount >= 0),
                created_at TEXT NOT NULL
            )
            """
        )
        connection.execute("CREATE INDEX idx_expenses_date ON expenses(expense_date)")
        connection.execute("CREATE INDEX idx_expenses_category ON expenses(category)")

        connection.executemany(
            """
            INSERT INTO expenses (id, title, category, amount, expense_date, notes, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            [
                (1, "A", "Food", 0.1, "2026-12-01", "", "2026-12-01T10:00:00+05:30"),
                (2, "B", "Travel", 19.99, "2026-12-02", "", "2026-12-02T10:00:00+05:30"),
                (3, "C", "Misc", 0.30000000000000004, "2026-12-03", "", "2026-12-03T10:00:00+05:30"),
            ],
        )
        connection.execute(
            "INSERT INTO budgets (id, month, amount, created_at) VALUES (?, ?, ?, ?)",
            (1, "2026-12", 100.0, "2026-12-01T00:00:00+05:30"),
        )
        connection.commit()
    finally:
        connection.close()


def test_migrate_rebuilds_money_columns_as_integer_and_preserves_rows(tmp_path: Path) -> None:
    source_db = tmp_path / "legacy.db"
    target_db = tmp_path / "legacy-copy.db"

    make_legacy_db(source_db)
    source_before_hash = hashlib.sha256(source_db.read_bytes()).hexdigest()
    target_db.write_bytes(source_db.read_bytes())

    migrate(target_db)

    source_after_hash = hashlib.sha256(source_db.read_bytes()).hexdigest()
    assert source_after_hash == source_before_hash

    with sqlite3.connect(target_db) as connection:
        expense_rows = connection.execute(
            "SELECT id, amount, typeof(amount) FROM expenses ORDER BY id"
        ).fetchall()
        budget_rows = connection.execute(
            "SELECT id, amount, typeof(amount) FROM budgets ORDER BY id"
        ).fetchall()

        assert expense_rows == [
            (1, 10, "integer"),
            (2, 1999, "integer"),
            (3, 30, "integer"),
        ]
        assert budget_rows == [(1, 10000, "integer")]

        expense_count = connection.execute("SELECT COUNT(*) FROM expenses").fetchone()[0]
        budget_count = connection.execute("SELECT COUNT(*) FROM budgets").fetchone()[0]
        assert expense_count == 3
        assert budget_count == 1

        user_version = connection.execute("PRAGMA user_version").fetchone()[0]
        assert user_version == 1

        index_names = {
            row[0]
            for row in connection.execute(
                "SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'expenses'"
            ).fetchall()
        }
        assert "idx_expenses_date" in index_names
        assert "idx_expenses_category" in index_names
