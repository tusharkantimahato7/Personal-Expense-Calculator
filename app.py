from __future__ import annotations

import os
import sqlite3
from datetime import date, datetime
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from pathlib import Path
from typing import Any

from flask import Flask, jsonify, render_template, request


BASE_DIR = Path(__file__).resolve().parent
DEFAULT_INSTANCE_DIR = BASE_DIR / "instance"
DEFAULT_DATABASE_PATH = DEFAULT_INSTANCE_DIR / "expenses.db"
INSTANCE_DIR = Path(os.environ.get("EXPENSE_INSTANCE_DIR", str(DEFAULT_INSTANCE_DIR)))
DATABASE_PATH = Path(os.environ.get("EXPENSES_DB_PATH", str(INSTANCE_DIR / "expenses.db")))
PAISE_MULTIPLIER = Decimal("100")
MONEY_QUANTUM = Decimal("0.01")


def now_utc_iso() -> str:
    return datetime.now().astimezone().isoformat(timespec="seconds")


def paise_to_amount(paise: int) -> float:
    decimal_value = (Decimal(paise) / PAISE_MULTIPLIER).quantize(MONEY_QUANTUM)
    return float(decimal_value)


def parse_money_to_paise(
    raw_value: Any,
    *,
    field_label: str,
    allow_zero: bool,
) -> tuple[int | None, str | None]:
    try:
        value = Decimal(str(raw_value))
    except (InvalidOperation, ValueError, TypeError):
        return None, f"{field_label} must be a number"

    if not value.is_finite():
        return None, f"{field_label} must be a number"

    if value.as_tuple().exponent < -2:
        return None, f"{field_label} must have at most 2 decimal places"

    quantized = value.quantize(MONEY_QUANTUM, rounding=ROUND_HALF_UP)
    paise = int((quantized * PAISE_MULTIPLIER).to_integral_value(rounding=ROUND_HALF_UP))

    if allow_zero:
        if paise < 0:
            return None, f"{field_label} cannot be negative"
    elif paise <= 0:
        return None, f"{field_label} must be greater than zero"

    return paise, None


def db_money_to_paise(raw_value: Any, raw_type: str | None) -> int:
    if raw_value is None:
        return 0

    if raw_type == "integer":
        return int(raw_value)

    try:
        decimal_value = Decimal(str(raw_value))
    except (InvalidOperation, ValueError, TypeError):
        return 0

    return int((decimal_value.quantize(MONEY_QUANTUM, rounding=ROUND_HALF_UP) * PAISE_MULTIPLIER).to_integral_value(rounding=ROUND_HALF_UP))


def create_app() -> Flask:
    app = Flask(__name__, instance_path=str(INSTANCE_DIR), instance_relative_config=True)
    INSTANCE_DIR.mkdir(parents=True, exist_ok=True)

    init_db()

    @app.get("/")
    def index() -> str:
        return render_template("index.html")

    @app.get("/api/health")
    def health() -> Any:
        return jsonify({"status": "ok"})

    @app.get("/api/summary")
    def summary() -> Any:
        month = request.args.get("month")
        result = calculate_summary(month)
        return jsonify(result)

    @app.get("/api/expenses")
    def list_expenses() -> Any:
        month = request.args.get("month")
        category = request.args.get("category")
        query_text = request.args.get("q")

        rows = fetch_expenses(month=month, category=category, query_text=query_text)
        return jsonify({"items": rows, "count": len(rows)})

    @app.post("/api/expenses")
    def create_expense() -> Any:
        payload = request.get_json(silent=True) or {}
        validated = validate_expense_payload(payload)
        if "error" in validated:
            return jsonify({"error": validated["error"]}), 400

        with get_db_connection() as connection:
            cursor = connection.execute(
                """
                INSERT INTO expenses (title, category, amount, expense_date, notes, created_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (
                    validated["title"],
                    validated["category"],
                    validated["amount_paise"],
                    validated["expense_date"],
                    validated["notes"],
                    now_utc_iso(),
                ),
            )
            new_id = cursor.lastrowid

        return jsonify({"id": new_id, "message": "Expense created"}), 201

    @app.put("/api/expenses/<int:expense_id>")
    def update_expense(expense_id: int) -> Any:
        payload = request.get_json(silent=True) or {}
        validated = validate_expense_payload(payload)
        if "error" in validated:
            return jsonify({"error": validated["error"]}), 400

        with get_db_connection() as connection:
            cursor = connection.execute(
                """
                UPDATE expenses
                SET title = ?, category = ?, amount = ?, expense_date = ?, notes = ?
                WHERE id = ?
                """,
                (
                    validated["title"],
                    validated["category"],
                    validated["amount_paise"],
                    validated["expense_date"],
                    validated["notes"],
                    expense_id,
                ),
            )
            updated = cursor.rowcount

        if updated == 0:
            return jsonify({"error": "Expense not found"}), 404

        return jsonify({"message": "Expense updated"})

    @app.delete("/api/expenses/<int:expense_id>")
    def delete_expense(expense_id: int) -> Any:
        with get_db_connection() as connection:
            cursor = connection.execute("DELETE FROM expenses WHERE id = ?", (expense_id,))
            deleted = cursor.rowcount

        if deleted == 0:
            return jsonify({"error": "Expense not found"}), 404

        return jsonify({"message": "Expense deleted"})

    @app.get("/api/budget")
    def get_budget() -> Any:
        month = sanitize_month(request.args.get("month"))
        amount = get_budget_for_month(month)
        return jsonify({"month": month, "amount": amount})

    @app.post("/api/budget")
    def save_budget() -> Any:
        payload = request.get_json(silent=True) or {}
        month = sanitize_month(payload.get("month"))

        budget_paise, error = parse_money_to_paise(
            payload.get("amount"),
            field_label="Budget amount",
            allow_zero=True,
        )
        if error:
            return jsonify({"error": error}), 400

        set_budget_for_month(month, budget_paise)
        return jsonify({"message": "Budget saved", "month": month, "amount": paise_to_amount(budget_paise)})

    @app.get("/api/charts/category")
    def category_chart() -> Any:
        month = sanitize_month(request.args.get("month"))
        rows = category_totals(month)
        labels = [row["category"] for row in rows]
        values = [paise_to_amount(row["total_amount_paise"]) for row in rows]
        return jsonify({"month": month, "labels": labels, "values": values})

    @app.get("/api/charts/monthly-history")
    def monthly_history_chart() -> Any:
        months_back_raw = request.args.get("months", "6")
        try:
            months_back = max(1, min(int(months_back_raw), 24))
        except ValueError:
            months_back = 6

        labels = build_month_labels(months_back)
        totals = [monthly_total(label) for label in labels]
        budgets = [get_budget_for_month(label) for label in labels]

        return jsonify({"labels": labels, "totals": totals, "budgets": budgets})

    return app


def get_db_connection() -> sqlite3.Connection:
    connection = sqlite3.connect(DATABASE_PATH)
    connection.row_factory = sqlite3.Row
    return connection


def init_db() -> None:
    with get_db_connection() as connection:
        table_count = connection.execute(
            "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name IN ('expenses', 'budgets')"
        ).fetchone()[0]
        user_version = connection.execute("PRAGMA user_version").fetchone()[0]

        if table_count > 0 and user_version < 1:
            raise RuntimeError("Legacy database schema detected: run the migration first")

        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS expenses (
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
        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS budgets (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                month TEXT NOT NULL UNIQUE,
                amount INTEGER NOT NULL CHECK(amount >= 0),
                created_at TEXT NOT NULL
            )
            """
        )
        connection.execute(
            "CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(expense_date)"
        )
        connection.execute(
            "CREATE INDEX IF NOT EXISTS idx_expenses_category ON expenses(category)"
        )

        if user_version < 1:
            connection.execute("PRAGMA user_version = 1")


def sanitize_month(raw_month: str | None) -> str:
    if raw_month:
        try:
            datetime.strptime(raw_month, "%Y-%m")
            return raw_month
        except ValueError:
            pass
    return date.today().strftime("%Y-%m")


def validate_expense_payload(payload: dict[str, Any]) -> dict[str, Any]:
    title = str(payload.get("title", "")).strip()
    category = str(payload.get("category", "")).strip()
    notes = str(payload.get("notes", "")).strip()
    expense_date = str(payload.get("expense_date", "")).strip()

    if not title:
        return {"error": "Title is required"}
    if not category:
        return {"error": "Category is required"}

    amount_paise, amount_error = parse_money_to_paise(
        payload.get("amount"),
        field_label="Amount",
        allow_zero=False,
    )
    if amount_error:
        return {"error": amount_error}

    if not expense_date:
        expense_date = date.today().isoformat()

    try:
        datetime.strptime(expense_date, "%Y-%m-%d")
    except ValueError:
        return {"error": "Expense date must be in YYYY-MM-DD format"}

    return {
        "title": title,
        "category": category,
        "amount_paise": amount_paise,
        "expense_date": expense_date,
        "notes": notes,
    }


def fetch_expenses(
    month: str | None = None,
    category: str | None = None,
    query_text: str | None = None,
) -> list[dict[str, Any]]:
    filters: list[str] = []
    values: list[Any] = []

    if month:
        month = sanitize_month(month)
        filters.append("substr(expense_date, 1, 7) = ?")
        values.append(month)

    if category:
        filters.append("category = ?")
        values.append(category)

    if query_text:
        filters.append("(title LIKE ? OR notes LIKE ?)")
        like_value = f"%{query_text.strip()}%"
        values.extend([like_value, like_value])

    where_clause = ""
    if filters:
        where_clause = "WHERE " + " AND ".join(filters)

    sql = f"""
    SELECT id, title, category, amount, typeof(amount) AS amount_type, expense_date, notes, created_at
    FROM expenses
    {where_clause}
    ORDER BY expense_date DESC, id DESC
    """

    with get_db_connection() as connection:
        rows = connection.execute(sql, values).fetchall()

    result: list[dict[str, Any]] = []
    for row in rows:
        result.append(
            {
                "id": row["id"],
                "title": row["title"],
                "category": row["category"],
                "amount": paise_to_amount(db_money_to_paise(row["amount"], row["amount_type"])),
                "expense_date": row["expense_date"],
                "notes": row["notes"] or "",
                "created_at": row["created_at"],
            }
        )
    return result


def get_budget_for_month(month: str) -> float:
    with get_db_connection() as connection:
        row = connection.execute(
            "SELECT amount, typeof(amount) AS amount_type FROM budgets WHERE month = ?", (month,)
        ).fetchone()
    return paise_to_amount(db_money_to_paise(row["amount"], row["amount_type"])) if row else 0.0


def set_budget_for_month(month: str, amount_paise: int) -> None:
    with get_db_connection() as connection:
        connection.execute(
            """
            INSERT INTO budgets (month, amount, created_at)
            VALUES (?, ?, ?)
            ON CONFLICT(month)
            DO UPDATE SET amount = excluded.amount
            """,
            (month, amount_paise, now_utc_iso()),
        )


def calculate_summary(month: str | None) -> dict[str, Any]:
    month_value = sanitize_month(month)

    with get_db_connection() as connection:
        rows = connection.execute(
            """
            SELECT amount, typeof(amount) AS amount_type
            FROM expenses
            WHERE substr(expense_date, 1, 7) = ?
            """,
            (month_value,),
        ).fetchall()

    expense_paise_values = [db_money_to_paise(row["amount"], row["amount_type"]) for row in rows]
    total_expenditure_paise = sum(expense_paise_values)
    highest_expense_paise = max(expense_paise_values) if expense_paise_values else 0
    expense_count = len(expense_paise_values)

    total_expenditure = paise_to_amount(total_expenditure_paise)
    highest_expense = paise_to_amount(highest_expense_paise)
    if expense_count > 0:
        average_paise = int((Decimal(total_expenditure_paise) / Decimal(expense_count)).quantize(Decimal("1"), rounding=ROUND_HALF_UP))
        average_expense = paise_to_amount(average_paise)
    else:
        average_expense = 0.0
    budget = get_budget_for_month(month_value)
    budget_paise, _ = parse_money_to_paise(budget, field_label="Budget amount", allow_zero=True)
    remaining_balance = paise_to_amount((budget_paise or 0) - total_expenditure_paise)
    if budget_paise and budget_paise > 0:
        utilization = float((Decimal(total_expenditure_paise) * Decimal("100") / Decimal(budget_paise)).quantize(MONEY_QUANTUM, rounding=ROUND_HALF_UP))
    else:
        utilization = 0.0

    recent_expenses = fetch_expenses(month=month_value)[:5]
    warning_state = "healthy"
    if budget > 0 and utilization >= 100:
        warning_state = "critical"
    elif budget > 0 and utilization >= 80:
        warning_state = "warning"

    return {
        "month": month_value,
        "monthly_budget": budget,
        "total_expenditure": total_expenditure,
        "remaining_balance": remaining_balance,
        "budget_utilization": utilization,
        "highest_expense": highest_expense,
        "average_expense": average_expense,
        "expense_count": expense_count,
        "warning_state": warning_state,
        "recent_expenses": recent_expenses,
    }


def category_totals(month: str) -> list[dict[str, Any]]:
    with get_db_connection() as connection:
        rows = connection.execute(
            """
            SELECT category, amount, typeof(amount) AS amount_type
            FROM expenses
            WHERE substr(expense_date, 1, 7) = ?
            ORDER BY category ASC
            """,
            (month,),
        ).fetchall()

    totals: dict[str, int] = {}
    for row in rows:
        category = row["category"]
        totals[category] = totals.get(category, 0) + db_money_to_paise(row["amount"], row["amount_type"])

    return [
        {"category": category, "total_amount_paise": amount_paise}
        for category, amount_paise in sorted(totals.items(), key=lambda item: (-item[1], item[0]))
    ]


def build_month_labels(months_back: int) -> list[str]:
    cursor = date.today().replace(day=1)
    labels: list[str] = []
    for _ in range(months_back):
        labels.append(cursor.strftime("%Y-%m"))
        if cursor.month == 1:
            cursor = cursor.replace(year=cursor.year - 1, month=12)
        else:
            cursor = cursor.replace(month=cursor.month - 1)
    labels.reverse()
    return labels


def monthly_total(month: str) -> float:
    with get_db_connection() as connection:
        rows = connection.execute(
            "SELECT amount, typeof(amount) AS amount_type FROM expenses WHERE substr(expense_date, 1, 7) = ?",
            (month,),
        ).fetchall()

    total_paise = sum(db_money_to_paise(row["amount"], row["amount_type"]) for row in rows)
    return paise_to_amount(total_paise)


app = create_app()


if __name__ == "__main__":
    app.run(debug=True)



