from __future__ import annotations

import hmac
import os
import re
import secrets
import sqlite3
import time
from datetime import date, datetime
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from pathlib import Path
from typing import Any

from flask import Flask, Response, abort, jsonify, redirect, render_template, request, send_from_directory, session, url_for
from werkzeug.exceptions import HTTPException
from werkzeug.security import check_password_hash


BASE_DIR = Path(__file__).resolve().parent
DOCS_DIR = BASE_DIR / "docs"

if os.environ.get("LOAD_DOTENV", "1") != "0":
    try:
        from dotenv import load_dotenv

        load_dotenv(BASE_DIR / ".env", override=False)
    except ImportError:
        pass

DEFAULT_INSTANCE_DIR = BASE_DIR / "instance"
DEFAULT_DATABASE_PATH = DEFAULT_INSTANCE_DIR / "expenses.db"
INSTANCE_DIR = Path(os.environ.get("EXPENSE_INSTANCE_DIR", str(DEFAULT_INSTANCE_DIR)))
DATABASE_PATH = Path(os.environ.get("EXPENSES_DB_PATH", str(INSTANCE_DIR / "expenses.db")))
PAISE_MULTIPLIER = Decimal("100")
MONEY_QUANTUM = Decimal("0.01")
MAX_AMOUNT_RUPEES = Decimal("100000000.00")
MAX_AMOUNT_PAISE = int((MAX_AMOUNT_RUPEES * PAISE_MULTIPLIER).to_integral_value(rounding=ROUND_HALF_UP))

MAX_TITLE_LENGTH = 120
MAX_CATEGORY_LENGTH = 60
MAX_NOTES_LENGTH = 500
MAX_QUERY_LENGTH = 120
ISO_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
ISO_MONTH_RE = re.compile(r"^\d{4}-\d{2}$")

LOGIN_MAX_ATTEMPTS = 5
LOGIN_WINDOW_SECONDS = 60.0
_FAILED_LOGINS: dict[str, list[float]] = {}

WRITE_MAX_REQUESTS = 30
WRITE_WINDOW_SECONDS = 60.0
_WRITE_REQUESTS: dict[str, list[float]] = {}

CONTENT_SECURITY_POLICY = (
    "default-src 'self'; "
    "script-src 'self' https://cdn.jsdelivr.net; "
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
    "font-src 'self' https://fonts.gstatic.com; "
    "img-src 'self' data:; "
    "connect-src 'self'; "
    "frame-ancestors 'none'; "
    "base-uri 'self'; "
    "form-action 'self'"
)


def is_production_env() -> bool:
    return os.environ.get("APP_ENV", "").strip().lower() == "production"


def get_configured_password_hash() -> str:
    return os.environ.get("APP_PASSWORD_HASH", "").strip()


def is_auth_enabled() -> bool:
    return bool(get_configured_password_hash()) or is_production_env()


def get_or_create_csrf_token() -> str:
    token = session.get("csrf_token")
    if not isinstance(token, str) or not token:
        token = secrets.token_urlsafe(32)
        session["csrf_token"] = token
    return token


def _client_ip() -> str:
    return request.remote_addr or "unknown"


def reset_login_rate_limits() -> None:
    _FAILED_LOGINS.clear()


def reset_write_rate_limits() -> None:
    _WRITE_REQUESTS.clear()


def _is_write_rate_limited(ip: str) -> bool:
    now = time.monotonic()
    recent = [ts for ts in _WRITE_REQUESTS.get(ip, []) if now - ts < WRITE_WINDOW_SECONDS]
    if len(recent) >= WRITE_MAX_REQUESTS:
        _WRITE_REQUESTS[ip] = recent
        return True
    recent.append(now)
    _WRITE_REQUESTS[ip] = recent
    return False


def _is_login_rate_limited(ip: str) -> bool:
    now = time.monotonic()
    recent = [ts for ts in _FAILED_LOGINS.get(ip, []) if now - ts < LOGIN_WINDOW_SECONDS]
    if recent:
        _FAILED_LOGINS[ip] = recent
    else:
        _FAILED_LOGINS.pop(ip, None)
    return len(recent) >= LOGIN_MAX_ATTEMPTS


def _record_failed_login(ip: str) -> None:
    now = time.monotonic()
    recent = [ts for ts in _FAILED_LOGINS.get(ip, []) if now - ts < LOGIN_WINDOW_SECONDS]
    recent.append(now)
    _FAILED_LOGINS[ip] = recent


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

    exponent = value.as_tuple().exponent
    if isinstance(exponent, int) and exponent < -2:
        return None, f"{field_label} must have at most 2 decimal places"

    quantized = value.quantize(MONEY_QUANTUM, rounding=ROUND_HALF_UP)
    paise = int((quantized * PAISE_MULTIPLIER).to_integral_value(rounding=ROUND_HALF_UP))

    if allow_zero:
        if paise < 0:
            return None, f"{field_label} cannot be negative"
    elif paise <= 0:
        return None, f"{field_label} must be greater than zero"

    if paise > MAX_AMOUNT_PAISE:
        return None, f"{field_label} must be less than or equal to {MAX_AMOUNT_RUPEES}"

    return paise, None


def db_money_to_paise(raw_value: Any) -> int:
    if raw_value is None:
        return 0
    return int(raw_value)


def create_app() -> Flask:
    app = Flask(__name__, instance_path=str(INSTANCE_DIR), instance_relative_config=True)
    INSTANCE_DIR.mkdir(parents=True, exist_ok=True)
    DATABASE_PATH.parent.mkdir(parents=True, exist_ok=True)

    secret_key = os.environ.get("SECRET_KEY", "").strip()
    password_hash = get_configured_password_hash()
    production = is_production_env()

    if production and (not secret_key or not password_hash):
        raise RuntimeError(
            "Production deployment requires both SECRET_KEY and APP_PASSWORD_HASH environment variables"
        )
    if password_hash and not secret_key:
        raise RuntimeError("SECRET_KEY environment variable is required when APP_PASSWORD_HASH is set")

    app.config.update(
        SECRET_KEY=secret_key or secrets.token_hex(32),
        SESSION_COOKIE_HTTPONLY=True,
        SESSION_COOKIE_SAMESITE="Lax",
        SESSION_COOKIE_SECURE=production,
    )

    init_db()

    @app.before_request
    def enforce_auth_and_csrf() -> Any:
        app.config["SESSION_COOKIE_SECURE"] = is_production_env()

        if request.endpoint in {"health", "static"}:
            return None

        if request.path.startswith("/api/") and request.method in {"POST", "PUT", "DELETE", "PATCH"}:
            if _is_write_rate_limited(_client_ip()):
                return jsonify({"error": "Too many write requests. Please slow down."}), 429

        if not is_auth_enabled():
            return None

        if not get_configured_password_hash():
            if request.path.startswith("/api/"):
                return jsonify({"error": "Server authentication is not configured"}), 503
            return Response("Server authentication is not configured.", status=503, mimetype="text/plain")

        if request.endpoint in {"login_page", "login_submit"}:
            return None

        if not session.get("authenticated"):
            if request.path.startswith("/api/"):
                return jsonify({"error": "Authentication required"}), 401
            if request.path == "/stillbook" or request.path.startswith("/stillbook/"):
                session["after_login"] = "stillbook"
            return redirect(url_for("login_page"))

        if request.method in {"POST", "PUT", "DELETE", "PATCH"}:
            expected_token = session.get("csrf_token", "")
            provided_token = (
                request.headers.get("X-CSRF-Token")
                or request.form.get("csrf_token")
                or ""
            )
            if not expected_token or not provided_token or not hmac.compare_digest(expected_token, provided_token):
                return jsonify({"error": "Invalid or missing CSRF token"}), 403

        return None

    @app.after_request
    def apply_security_headers(response: Response) -> Response:
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.headers.setdefault("Permissions-Policy", "geolocation=(), microphone=(), camera=()")
        response.headers.setdefault("Content-Security-Policy", CONTENT_SECURITY_POLICY)

        if is_production_env() or request.is_secure:
            response.headers.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")

        if request.path.startswith("/api/") and request.path != "/api/health":
            response.headers.setdefault("Cache-Control", "no-store")

        return response

    @app.errorhandler(404)
    def handle_not_found(error: HTTPException) -> Any:
        if request.path.startswith("/api/"):
            return jsonify({"error": "Not found"}), 404
        return Response("Not found", status=404, mimetype="text/plain")

    @app.errorhandler(405)
    def handle_method_not_allowed(error: HTTPException) -> Any:
        if request.path.startswith("/api/"):
            return jsonify({"error": "Method not allowed"}), 405
        return Response("Method not allowed", status=405, mimetype="text/plain")

    @app.errorhandler(Exception)
    def handle_unexpected_error(error: Exception) -> Any:
        if isinstance(error, HTTPException):
            if request.path.startswith("/api/"):
                return jsonify({"error": error.name}), error.code or 500
            return Response(error.name, status=error.code or 500, mimetype="text/plain")
        app.logger.exception("Unhandled application error")
        if request.path.startswith("/api/"):
            return jsonify({"error": "Internal server error"}), 500
        return Response("Internal server error", status=500, mimetype="text/plain")

    @app.get("/login")
    def login_page() -> Any:
        if not is_auth_enabled() or session.get("authenticated"):
            return redirect(url_for("index"))
        return render_template("login.html", csrf_token=get_or_create_csrf_token(), error=None)

    @app.post("/login")
    def login_submit() -> Any:
        if not is_auth_enabled():
            return redirect(url_for("index"))

        ip = _client_ip()
        if _is_login_rate_limited(ip):
            message = "Too many login attempts. Please try again in a minute."
            if request.is_json:
                return jsonify({"error": message}), 429
            return (
                render_template("login.html", csrf_token=get_or_create_csrf_token(), error=message),
                429,
            )

        expected_csrf = session.get("csrf_token", "")
        provided_csrf = request.headers.get("X-CSRF-Token") or request.form.get("csrf_token") or ""
        if not expected_csrf or not provided_csrf or not hmac.compare_digest(expected_csrf, provided_csrf):
            message = "Invalid or expired login session. Please try again."
            if request.is_json:
                return jsonify({"error": "Invalid or missing CSRF token"}), 403
            return (
                render_template("login.html", csrf_token=get_or_create_csrf_token(), error=message),
                403,
            )

        if request.is_json:
            body = request.get_json(silent=True)
            password = str(body.get("password", "")) if isinstance(body, dict) else ""
        else:
            password = str(request.form.get("password", ""))

        configured_hash = get_configured_password_hash()
        if password and configured_hash and check_password_hash(configured_hash, password):
            _FAILED_LOGINS.pop(ip, None)
            return_to_stillbook = session.get("after_login") == "stillbook"
            session.clear()
            session["authenticated"] = True
            csrf_token = get_or_create_csrf_token()
            if request.is_json:
                return jsonify({"message": "Logged in", "csrf_token": csrf_token})
            return redirect(url_for("stillbook_page" if return_to_stillbook else "index"))

        _record_failed_login(ip)
        message = "Invalid password"
        if request.is_json:
            return jsonify({"error": message}), 401
        return render_template("login.html", csrf_token=get_or_create_csrf_token(), error=message), 401

    @app.post("/logout")
    def logout_submit() -> Any:
        session.clear()
        if request.is_json or request.path.startswith("/api/"):
            return jsonify({"message": "Logged out"})
        return redirect(url_for("login_page"))

    @app.get("/")
    def index() -> str:
        return render_template(
            "index.html",
            csrf_token=get_or_create_csrf_token(),
            auth_enabled=is_auth_enabled(),
        )


    @app.get("/stillbook")
    def stillbook_root() -> Any:
        return redirect(url_for("stillbook_page"))

    @app.get("/stillbook/")
    def stillbook_page() -> Any:
        if not DOCS_DIR.exists():
            return Response("Stillbook page is unavailable", status=404, mimetype="text/plain")
        return send_from_directory(DOCS_DIR, "index.html")

    @app.get("/stillbook/<path:asset>")
    def stillbook_asset(asset: str) -> Any:
        if not DOCS_DIR.exists():
            return Response("Stillbook asset is unavailable", status=404, mimetype="text/plain")

        safe_asset = asset.strip().lstrip("/")
        if not safe_asset or safe_asset.startswith("."):
            abort(404)

        target_path = (DOCS_DIR / safe_asset).resolve()
        docs_root = DOCS_DIR.resolve()

        if docs_root != target_path and docs_root not in target_path.parents:
            abort(404)
        if not target_path.is_file():
            abort(404)

        return send_from_directory(DOCS_DIR, safe_asset)

    @app.get("/api/health")
    def health() -> Any:
        return jsonify({"status": "ok"})

    

    @app.get("/api/session")
    def session_state() -> Any:
        return jsonify(
            {
                "auth_enabled": is_auth_enabled(),
                "authenticated": bool(session.get("authenticated")) if is_auth_enabled() else True,
                "csrf_token": get_or_create_csrf_token(),
            }
        )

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
        start = request.args.get("start")
        end = request.args.get("end")

        if category and len(category.strip()) > MAX_CATEGORY_LENGTH:
            return jsonify({"error": f"Category filter must be {MAX_CATEGORY_LENGTH} characters or fewer"}), 400
        if query_text and len(query_text.strip()) > MAX_QUERY_LENGTH:
            return jsonify({"error": f"Search query must be {MAX_QUERY_LENGTH} characters or fewer"}), 400

        parsed_filters, filter_error = parse_expense_list_filters(month=month, start=start, end=end)
        if filter_error:
            return jsonify({"error": filter_error}), 400

        rows = fetch_expenses(
            month=parsed_filters["month"],
            category=category,
            query_text=query_text,
            start_date=parsed_filters["start"],
            end_date=parsed_filters["end"],
        )
        return jsonify({"items": rows, "count": len(rows)})

    @app.post("/api/expenses")
    def create_expense() -> Any:
        raw_payload = request.get_json(silent=True)
        payload = {} if raw_payload is None else raw_payload
        if not isinstance(payload, dict):
            return jsonify({"error": "JSON payload must be an object"}), 400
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
        raw_payload = request.get_json(silent=True)
        payload = {} if raw_payload is None else raw_payload
        if not isinstance(payload, dict):
            return jsonify({"error": "JSON payload must be an object"}), 400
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
        raw_payload = request.get_json(silent=True)
        payload = {} if raw_payload is None else raw_payload
        if not isinstance(payload, dict):
            return jsonify({"error": "JSON payload must be an object"}), 400

        raw_month = payload.get("month")
        if raw_month is not None and str(raw_month).strip() != "":
            candidate_month = str(raw_month).strip()
            if not ISO_MONTH_RE.match(candidate_month):
                return jsonify({"error": "Month must be in YYYY-MM format"}), 400
            try:
                datetime.strptime(candidate_month, "%Y-%m")
            except ValueError:
                return jsonify({"error": "Month must be in YYYY-MM format"}), 400
            month = candidate_month
        else:
            month = sanitize_month(None)

        budget_paise, error = parse_money_to_paise(
            payload.get("amount"),
            field_label="Budget amount",
            allow_zero=True,
        )
        if error or budget_paise is None:
            return jsonify({"error": error or "Invalid budget amount"}), 400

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
    DATABASE_PATH.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(DATABASE_PATH, timeout=5.0)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA busy_timeout = 5000")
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
    if isinstance(raw_month, str):
        candidate = raw_month.strip()
        if ISO_MONTH_RE.match(candidate):
            try:
                datetime.strptime(candidate, "%Y-%m")
                return candidate
            except ValueError:
                pass
    return date.today().strftime("%Y-%m")


def parse_expense_list_filters(
    *, month: str | None, start: str | None, end: str | None
) -> tuple[dict[str, str | None], str | None]:
    normalized_month = month.strip() if isinstance(month, str) else None
    normalized_start = start.strip() if isinstance(start, str) else None
    normalized_end = end.strip() if isinstance(end, str) else None

    if normalized_month == "":
        normalized_month = None
    if normalized_start == "":
        normalized_start = None
    if normalized_end == "":
        normalized_end = None

    if normalized_month and (normalized_start or normalized_end):
        return {}, "Month filter cannot be combined with start or end"

    start_date_obj: date | None = None
    end_date_obj: date | None = None

    if normalized_month:
        if not ISO_MONTH_RE.match(normalized_month):
            return {}, "Month must be in YYYY-MM format"
        try:
            datetime.strptime(normalized_month, "%Y-%m")
        except ValueError:
            return {}, "Month must be in YYYY-MM format"

    if normalized_start:
        if not ISO_DATE_RE.match(normalized_start):
            return {}, "Start date must be in YYYY-MM-DD format"
        try:
            start_date_obj = datetime.strptime(normalized_start, "%Y-%m-%d").date()
        except ValueError:
            return {}, "Start date must be in YYYY-MM-DD format"

    if normalized_end:
        if not ISO_DATE_RE.match(normalized_end):
            return {}, "End date must be in YYYY-MM-DD format"
        try:
            end_date_obj = datetime.strptime(normalized_end, "%Y-%m-%d").date()
        except ValueError:
            return {}, "End date must be in YYYY-MM-DD format"

    if start_date_obj and end_date_obj and start_date_obj > end_date_obj:
        return {}, "Start date cannot be after end date"

    return {
        "month": normalized_month,
        "start": normalized_start,
        "end": normalized_end,
    }, None


def validate_expense_payload(payload: dict[str, Any]) -> dict[str, Any]:
    if not isinstance(payload, dict):
        return {"error": "JSON payload must be an object"}

    title = str(payload.get("title", "")).strip()
    category = str(payload.get("category", "")).strip()
    notes = str(payload.get("notes", "")).strip()
    expense_date = str(payload.get("expense_date", "")).strip()

    if not title:
        return {"error": "Title is required"}
    if len(title) > MAX_TITLE_LENGTH:
        return {"error": f"Title must be {MAX_TITLE_LENGTH} characters or fewer"}
    if not category:
        return {"error": "Category is required"}
    if len(category) > MAX_CATEGORY_LENGTH:
        return {"error": f"Category must be {MAX_CATEGORY_LENGTH} characters or fewer"}
    if len(notes) > MAX_NOTES_LENGTH:
        return {"error": f"Notes must be {MAX_NOTES_LENGTH} characters or fewer"}

    amount_paise, amount_error = parse_money_to_paise(
        payload.get("amount"),
        field_label="Amount",
        allow_zero=False,
    )
    if amount_error:
        return {"error": amount_error}

    if not expense_date:
        expense_date = date.today().isoformat()

    if not ISO_DATE_RE.match(expense_date):
        return {"error": "Expense date must be in YYYY-MM-DD format"}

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
    start_date: str | None = None,
    end_date: str | None = None,
) -> list[dict[str, Any]]:
    filters: list[str] = []
    values: list[Any] = []

    if month:
        month = sanitize_month(month)
        filters.append("substr(expense_date, 1, 7) = ?")
        values.append(month)

    if start_date:
        filters.append("expense_date >= ?")
        values.append(start_date)

    if end_date:
        filters.append("expense_date <= ?")
        values.append(end_date)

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
    SELECT id, title, category, amount, expense_date, notes, created_at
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
                "amount": paise_to_amount(db_money_to_paise(row["amount"])),
                "expense_date": row["expense_date"],
                "notes": row["notes"] or "",
                "created_at": row["created_at"],
            }
        )
    return result


def get_budget_paise_for_month(month: str) -> int:
    with get_db_connection() as connection:
        row = connection.execute("SELECT amount FROM budgets WHERE month = ?", (month,)).fetchone()
    return db_money_to_paise(row["amount"]) if row else 0


def get_budget_for_month(month: str) -> float:
    return paise_to_amount(get_budget_paise_for_month(month))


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
            SELECT amount
            FROM expenses
            WHERE substr(expense_date, 1, 7) = ?
            """,
            (month_value,),
        ).fetchall()

    expense_paise_values = [db_money_to_paise(row["amount"]) for row in rows]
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
    budget_paise = get_budget_paise_for_month(month_value)
    budget = paise_to_amount(budget_paise)
    remaining_balance = paise_to_amount(budget_paise - total_expenditure_paise)
    if budget_paise > 0:
        utilization = float((Decimal(total_expenditure_paise) * Decimal("100") / Decimal(budget_paise)).quantize(MONEY_QUANTUM, rounding=ROUND_HALF_UP))
    else:
        utilization = 0.0

    recent_expenses = fetch_expenses(month=month_value)[:5]
    warning_state = "healthy"
    if budget_paise > 0 and utilization >= 100:
        warning_state = "critical"
    elif budget_paise > 0 and utilization >= 80:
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
            SELECT category, amount
            FROM expenses
            WHERE substr(expense_date, 1, 7) = ?
            ORDER BY category ASC
            """,
            (month,),
        ).fetchall()

    totals: dict[str, int] = {}
    for row in rows:
        category = row["category"]
        totals[category] = totals.get(category, 0) + db_money_to_paise(row["amount"])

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
            "SELECT amount FROM expenses WHERE substr(expense_date, 1, 7) = ?",
            (month,),
        ).fetchall()

    total_paise = sum(db_money_to_paise(row["amount"]) for row in rows)
    return paise_to_amount(total_paise)


app = create_app()


if __name__ == "__main__":
    debug_enabled = os.environ.get("FLASK_DEBUG", "0") == "1" and not is_production_env()
    port = int(os.environ.get("PORT", "5000"))
    app.run(host="127.0.0.1", port=port, debug=debug_enabled)

