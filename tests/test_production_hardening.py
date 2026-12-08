from __future__ import annotations

import re
from pathlib import Path

import pytest
from flask.testing import FlaskClient
from werkzeug.security import generate_password_hash

import app as app_module


def _extract_csrf_from_html(html: str) -> str:
    meta_match = re.search(r'<meta\s+name="csrf-token"\s+content="([^"]+)"', html)
    if meta_match:
        return meta_match.group(1)
    input_match = re.search(r'name="csrf_token"\s+value="([^"]+)"', html)
    assert input_match is not None, "CSRF token not found in HTML"
    return input_match.group(1)


def test_non_object_json_payloads_return_400_json(client: FlaskClient) -> None:
    for method, path in [
        ("post", "/api/expenses"),
        ("put", "/api/expenses/1"),
        ("post", "/api/budget"),
    ]:
        response = getattr(client, method)(path, json=[1, 2, 3])
        assert response.status_code == 400
        assert response.is_json
        assert response.get_json() == {"error": "JSON payload must be an object"}


def test_unpadded_dates_and_months_are_rejected(client: FlaskClient) -> None:
    bad_expense_date = client.post(
        "/api/expenses",
        json={
            "title": "Coffee",
            "category": "Food",
            "amount": "10.00",
            "expense_date": "2026-1-5",
        },
    )
    assert bad_expense_date.status_code == 400
    assert bad_expense_date.get_json() == {"error": "Expense date must be in YYYY-MM-DD format"}

    bad_month = client.get("/api/expenses?month=2026-1")
    assert bad_month.status_code == 400
    assert bad_month.get_json() == {"error": "Month must be in YYYY-MM format"}

    bad_start = client.get("/api/expenses?start=2026-1-05")
    assert bad_start.status_code == 400
    assert bad_start.get_json() == {"error": "Start date must be in YYYY-MM-DD format"}


def test_input_max_length_boundaries(client: FlaskClient) -> None:
    ok_max = client.post(
        "/api/expenses",
        json={
            "title": "T" * 120,
            "category": "C" * 60,
            "amount": "12.00",
            "expense_date": "2026-12-01",
            "notes": "N" * 500,
        },
    )
    assert ok_max.status_code == 201

    too_long_title = client.post(
        "/api/expenses",
        json={
            "title": "T" * 121,
            "category": "Food",
            "amount": "12.00",
            "expense_date": "2026-12-01",
        },
    )
    assert too_long_title.status_code == 400
    assert "120" in too_long_title.get_json()["error"]

    too_long_category = client.post(
        "/api/expenses",
        json={
            "title": "Valid",
            "category": "C" * 61,
            "amount": "12.00",
            "expense_date": "2026-12-01",
        },
    )
    assert too_long_category.status_code == 400
    assert "60" in too_long_category.get_json()["error"]

    too_long_notes = client.post(
        "/api/expenses",
        json={
            "title": "Valid",
            "category": "Food",
            "amount": "12.00",
            "expense_date": "2026-12-01",
            "notes": "N" * 501,
        },
    )
    assert too_long_notes.status_code == 400
    assert "500" in too_long_notes.get_json()["error"]

    assert client.get(f"/api/expenses?q={'Q' * 120}").status_code == 200
    assert client.get(f"/api/expenses?q={'Q' * 121}").status_code == 400
    assert client.get(f"/api/expenses?category={'C' * 60}").status_code == 200
    assert client.get(f"/api/expenses?category={'C' * 61}").status_code == 400


def test_json_error_handlers_and_no_tracebacks(
    client: FlaskClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    not_found = client.get("/api/nonexistent-endpoint")
    assert not_found.status_code == 404
    assert not_found.is_json
    assert not_found.get_json() == {"error": "Not found"}

    method_not_allowed = client.delete("/api/health")
    assert method_not_allowed.status_code == 405
    assert method_not_allowed.is_json
    assert method_not_allowed.get_json() == {"error": "Method not allowed"}

    def _boom(_month):
        raise ValueError("secret internal failure detail")

    monkeypatch.setattr(app_module, "calculate_summary", _boom)
    monkeypatch.setitem(app_module.app.config, "PROPAGATE_EXCEPTIONS", False)
    monkeypatch.setitem(app_module.app.config, "TESTING", False)
    server_err = client.get("/api/summary?month=2026-12")
    assert server_err.status_code == 500
    assert server_err.is_json
    body_text = server_err.get_data(as_text=True)
    assert "Traceback" not in body_text
    assert "secret internal failure detail" not in body_text
    assert server_err.get_json() == {"error": "Internal server error"}


def test_security_headers_and_csp(client: FlaskClient, monkeypatch: pytest.MonkeyPatch) -> None:
    page = client.get("/")
    assert page.status_code == 200
    assert page.headers["X-Content-Type-Options"] == "nosniff"
    assert page.headers["X-Frame-Options"] == "DENY"
    assert page.headers["Referrer-Policy"] == "strict-origin-when-cross-origin"
    csp = page.headers["Content-Security-Policy"]
    assert "https://cdn.jsdelivr.net" in csp
    assert "https://fonts.googleapis.com" in csp
    assert "https://fonts.gstatic.com" in csp

    api_resp = client.get("/api/summary?month=2026-12")
    assert api_resp.headers.get("Cache-Control") == "no-store"

    monkeypatch.setenv("APP_ENV", "production")
    health = client.get("/api/health")
    assert "max-age=31536000" in health.headers.get("Strict-Transport-Security", "")


def test_dashboard_js_has_no_innerhtml_and_xss_payload_roundtrips_literally(
    client: FlaskClient,
) -> None:
    js_path = Path(__file__).resolve().parents[1] / "static" / "js" / "dashboard.js"
    js_source = js_path.read_text(encoding="utf-8")
    assert "innerHTML" not in js_source
    assert "outerHTML" not in js_source
    assert "insertAdjacentHTML" not in js_source

    xss_payload = '<img src=x onerror="alert(1)">'
    created = client.post(
        "/api/expenses",
        json={
            "title": xss_payload,
            "category": 'Food" onclick="alert(2)',
            "amount": "25.50",
            "expense_date": "2026-12-08",
            "notes": "<script>alert(3)</script>",
        },
    )
    assert created.status_code == 201
    items = client.get("/api/expenses?month=2026-12").get_json()["items"]
    assert items[0]["title"] == xss_payload


def test_production_env_fails_closed_without_secrets(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(app_module, "INSTANCE_DIR", tmp_path)
    monkeypatch.setattr(app_module, "DATABASE_PATH", tmp_path / "expenses.db")
    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.delenv("SECRET_KEY", raising=False)
    monkeypatch.delenv("APP_PASSWORD_HASH", raising=False)

    with pytest.raises(RuntimeError, match="SECRET_KEY and APP_PASSWORD_HASH"):
        app_module.create_app()


def test_single_owner_auth_csrf_cookies_and_rate_limit(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    app_module.reset_login_rate_limits()
    pw_hash = generate_password_hash("CorrectHorseBatteryStaple!9")

    monkeypatch.setattr(app_module, "INSTANCE_DIR", tmp_path)
    monkeypatch.setattr(app_module, "DATABASE_PATH", tmp_path / "auth_test.db")
    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.setenv("SECRET_KEY", "test-production-secret-key-0123456789abcdef")
    monkeypatch.setenv("APP_PASSWORD_HASH", pw_hash)

    secured_app = app_module.create_app()
    secured_app.config.update(TESTING=True)

    with secured_app.test_client() as auth_client:
        # 1. Health endpoint remains public
        health = auth_client.get("/api/health")
        assert health.status_code == 200
        assert health.get_json() == {"status": "ok"}

        # 2. Dashboard and private API routes require authentication
        root_resp = auth_client.get("/")
        assert root_resp.status_code == 302
        assert "/login" in root_resp.headers["Location"]

        for path in ("/api/expenses", "/api/summary?month=2026-12", "/api/budget?month=2026-12"):
            assert auth_client.get(path).status_code == 401
        assert auth_client.post("/api/expenses", json={"title": "x"}).status_code == 401

        # 3. Login requires valid CSRF token
        login_get = auth_client.get("/login")
        assert login_get.status_code == 200
        set_cookie = login_get.headers.get("Set-Cookie", "")
        assert "HttpOnly" in set_cookie
        assert "SameSite=Lax" in set_cookie
        assert "Secure" in set_cookie

        login_csrf = _extract_csrf_from_html(login_get.get_data(as_text=True))
        no_csrf_login = auth_client.post("/login", data={"password": "CorrectHorseBatteryStaple!9"})
        assert no_csrf_login.status_code == 403

        # 4. Rate limit kicks in after 5 failed password attempts
        for _ in range(5):
            bad = auth_client.post(
                "/login",
                data={"password": "wrong-password", "csrf_token": login_csrf},
            )
            assert bad.status_code == 401

        limited = auth_client.post(
            "/login",
            data={"password": "CorrectHorseBatteryStaple!9", "csrf_token": login_csrf},
        )
        assert limited.status_code == 429

        # 5. Reset limiter, log in with valid password, verify CSRF required on writes
        app_module.reset_login_rate_limits()
        ok_login = auth_client.post(
            "/login",
            data={"password": "CorrectHorseBatteryStaple!9", "csrf_token": login_csrf},
        )
        assert ok_login.status_code == 302

        dashboard = auth_client.get("/")
        assert dashboard.status_code == 200
        api_csrf = _extract_csrf_from_html(dashboard.get_data(as_text=True))

        # Write without X-CSRF-Token -> 403
        missing_csrf_post = auth_client.post(
            "/api/expenses",
            json={
                "title": "Tea",
                "category": "Food",
                "amount": "15.00",
                "expense_date": "2026-12-08",
            },
        )
        assert missing_csrf_post.status_code == 403

        # Write with X-CSRF-Token -> 201
        authed_post = auth_client.post(
            "/api/expenses",
            headers={"X-CSRF-Token": api_csrf},
            json={
                "title": "Tea",
                "category": "Food",
                "amount": "15.00",
                "expense_date": "2026-12-08",
            },
        )
        assert authed_post.status_code == 201

        # Logout clears session
        logout = auth_client.post("/logout", data={"csrf_token": api_csrf})
        assert logout.status_code == 302
        assert auth_client.get("/api/expenses").status_code == 401
    app_module.reset_login_rate_limits()


def test_budget_rejects_malformed_month(client: FlaskClient) -> None:
    bad = client.post("/api/budget", json={"month": "2026-1", "amount": "500.00"})
    assert bad.status_code == 400
    assert bad.get_json() == {"error": "Month must be in YYYY-MM format"}

    garbage = client.post("/api/budget", json={"month": "not-a-month", "amount": "500.00"})
    assert garbage.status_code == 400
    assert garbage.get_json() == {"error": "Month must be in YYYY-MM format"}


def test_write_endpoint_rate_limiting(client: FlaskClient) -> None:
    app_module.reset_write_rate_limits()
    for index in range(app_module.WRITE_MAX_REQUESTS):
        resp = client.post("/api/budget", json={"month": "2026-12", "amount": f"{index + 1}.00"})
        assert resp.status_code == 200

    limited = client.post("/api/budget", json={"month": "2026-12", "amount": "999.00"})
    assert limited.status_code == 429
    assert "Too many write requests" in limited.get_json()["error"]
    app_module.reset_write_rate_limits()


def test_animation_hooks_linked_and_served(client: FlaskClient) -> None:
    page = client.get("/")
    assert page.status_code == 200
    html = page.get_data(as_text=True)
    assert "css/animations.css" in html
    assert "js/animations.js" in html

    css_resp = client.get("/static/css/animations.css")
    assert css_resp.status_code == 200
    assert "prefers-reduced-motion" in css_resp.get_data(as_text=True)

    js_resp = client.get("/static/js/animations.js")
    assert js_resp.status_code == 200
    assert "prefers-reduced-motion" in js_resp.get_data(as_text=True)
