"""Migrate legacy REAL money columns to INTEGER paise on a copied SQLite DB.

Usage:
  python scripts/migrate_money_to_paise.py \
      --source instance/expenses.db \
      --target instance/expenses.migrated.db

Notes:
- Never mutates the source DB.
- Rebuilds `expenses` and `budgets` tables in one transaction.
- Uses Decimal half-up for every conversion.
- Sets `PRAGMA user_version = 1`.
"""

from __future__ import annotations

import argparse
import shutil
import sqlite3
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path


TWOPLACES = Decimal("0.01")


def to_paise(value: float | int | str | Decimal) -> int:
    dec = Decimal(str(value)).quantize(TWOPLACES, rounding=ROUND_HALF_UP)
    return int(dec * 100)


def has_more_than_two_decimal_places(value: float | int | str | Decimal) -> bool:
    dec = Decimal(str(value))
    return dec.as_tuple().exponent < -2


def print_schema_and_counts(conn: sqlite3.Connection) -> None:
    cur = conn.cursor()
    for table in ("expenses", "budgets"):
        create_sql = cur.execute(
            "SELECT sql FROM sqlite_master WHERE type='table' AND name=?", (table,)
        ).fetchone()
        count = cur.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]
        print(f"{table}_create={create_sql[0] if create_sql else None}")
        print(f"{table}_count={count}")


def migrate(target_db: Path) -> None:
    conn = sqlite3.connect(target_db)
    conn.row_factory = sqlite3.Row
    cur = conn.cursor()

    expense_rows = cur.execute(
        "SELECT id, title, category, amount, expense_date, notes, created_at FROM expenses ORDER BY id"
    ).fetchall()
    budget_rows = cur.execute(
        "SELECT id, month, amount, created_at FROM budgets ORDER BY id"
    ).fetchall()

    expense_count_before = len(expense_rows)
    budget_count_before = len(budget_rows)

    expense_total_before = Decimal("0")
    budget_total_before = Decimal("0")
    expense_insert_rows: list[tuple[int, str, str, int, str, str, str]] = []
    budget_insert_rows: list[tuple[int, str, int, str]] = []

    print("-- expenses row conversion --")
    for row in expense_rows:
        old_amount = Decimal(str(row["amount"]))
        paise = to_paise(old_amount)
        expense_total_before += old_amount
        if has_more_than_two_decimal_places(old_amount):
            print(f"WARNING: expenses id={row['id']} has >2 decimals ({old_amount})")
        print(f"expenses id={row['id']}: {old_amount} -> {paise}")
        expense_insert_rows.append(
            (
                row["id"],
                row["title"],
                row["category"],
                paise,
                row["expense_date"],
                row["notes"],
                row["created_at"],
            )
        )

    print("-- budgets row conversion --")
    for row in budget_rows:
        old_amount = Decimal(str(row["amount"]))
        paise = to_paise(old_amount)
        budget_total_before += old_amount
        if has_more_than_two_decimal_places(old_amount):
            print(f"WARNING: budgets id={row['id']} has >2 decimals ({old_amount})")
        print(f"budgets id={row['id']}: {old_amount} -> {paise}")
        budget_insert_rows.append((row["id"], row["month"], paise, row["created_at"]))

    expected_expense_paise = sum(to_paise(row["amount"]) for row in expense_rows)
    expected_budget_paise = sum(to_paise(row["amount"]) for row in budget_rows)

    print(f"expenses_total_before={expense_total_before}")
    print(f"budgets_total_before={budget_total_before}")

    cur.execute("BEGIN")
    try:
        cur.execute(
            """
            CREATE TABLE expenses_new (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                category TEXT NOT NULL,
                amount INTEGER NOT NULL CHECK(amount > 0),
                expense_date TEXT NOT NULL,
                notes TEXT DEFAULT '',
                created_at TEXT NOT NULL
            )
            """
        )
        cur.executemany(
            """
            INSERT INTO expenses_new (id, title, category, amount, expense_date, notes, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            expense_insert_rows,
        )

        cur.execute(
            """
            CREATE TABLE budgets_new (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                month TEXT NOT NULL UNIQUE,
                amount INTEGER NOT NULL CHECK(amount >= 0),
                created_at TEXT NOT NULL
            )
            """
        )
        cur.executemany(
            """
            INSERT INTO budgets_new (id, month, amount, created_at)
            VALUES (?, ?, ?, ?)
            """,
            budget_insert_rows,
        )

        cur.execute("DROP TABLE expenses")
        cur.execute("ALTER TABLE expenses_new RENAME TO expenses")
        cur.execute("DROP TABLE budgets")
        cur.execute("ALTER TABLE budgets_new RENAME TO budgets")

        cur.execute("CREATE INDEX idx_expenses_date ON expenses(expense_date)")
        cur.execute("CREATE INDEX idx_expenses_category ON expenses(category)")

        expense_count_after = cur.execute("SELECT COUNT(*) FROM expenses").fetchone()[0]
        budget_count_after = cur.execute("SELECT COUNT(*) FROM budgets").fetchone()[0]
        if expense_count_after != expense_count_before:
            raise RuntimeError(
                f"Expense row-count mismatch: before={expense_count_before}, after={expense_count_after}"
            )
        if budget_count_after != budget_count_before:
            raise RuntimeError(
                f"Budget row-count mismatch: before={budget_count_before}, after={budget_count_after}"
            )

        expense_total_after_paise = cur.execute(
            "SELECT COALESCE(SUM(amount), 0) FROM expenses"
        ).fetchone()[0]
        budget_total_after_paise = cur.execute(
            "SELECT COALESCE(SUM(amount), 0) FROM budgets"
        ).fetchone()[0]

        if expense_total_after_paise != expected_expense_paise:
            raise RuntimeError(
                "Expense paise total mismatch: "
                f"expected={expected_expense_paise}, actual={expense_total_after_paise}"
            )
        if budget_total_after_paise != expected_budget_paise:
            raise RuntimeError(
                "Budget paise total mismatch: "
                f"expected={expected_budget_paise}, actual={budget_total_after_paise}"
            )

        cur.execute("PRAGMA user_version = 1")
        conn.commit()
    except Exception:
        conn.rollback()
        raise

    expense_total_after_paise = cur.execute(
        "SELECT COALESCE(SUM(amount), 0) FROM expenses"
    ).fetchone()[0]
    budget_total_after_paise = cur.execute(
        "SELECT COALESCE(SUM(amount), 0) FROM budgets"
    ).fetchone()[0]

    print(f"expenses_total_after_paise={expense_total_after_paise}")
    print(f"budgets_total_after_paise={budget_total_after_paise}")
    print(f"user_version={cur.execute('PRAGMA user_version').fetchone()[0]}")

    print_schema_and_counts(conn)
    conn.close()


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--source", default="instance/expenses.db")
    parser.add_argument("--target", default="instance/expenses.migrated.db")
    args = parser.parse_args()

    source = Path(args.source)
    target = Path(args.target)

    if not source.exists():
        raise FileNotFoundError(f"Source DB not found: {source}")

    if target.exists():
        target.unlink()

    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(source, target)
    print(f"copied_source_to_target={source} -> {target}")

    migrate(target)


if __name__ == "__main__":
    main()
