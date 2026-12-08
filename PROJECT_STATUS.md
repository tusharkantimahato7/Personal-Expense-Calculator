# PROJECT STATUS – Personal Expense Calculator

## Project Snapshot
- Date: 2026-12-08
- Primary target stack: Flask + SQLite + HTML/CSS/JS + Chart.js
- Existing workspace currently contains:
  - Flask implementation (`app.py`, `templates/`, `static/`)
  - Separate Node/React implementation (`backend/`, `frontend/`) kept as parallel implementation

## Verification Log

### VERIFIED
- Flask API smoke checks executed:
  - `GET /api/health` -> 200, returns status payload
  - `GET /api/summary?month=2026-12` -> 200, returns full summary keys
- Step 3 test scaffolding verification:
  - `python -m pytest` -> `2 passed in 0.10s`
- Production DB migration to INTEGER paise (swap executed 2026-12-08):
  - Pre-swap source sha256 = `cb76da6e...694d8e` (equals `expenses.db.bak`)
  - Post-swap `instance/expenses.db` sha256 = `421eb097...8380de`
  - `PRAGMA user_version` = 1; counts expenses=3, budgets=1; `typeof(amount)` = integer
  - `SUM(amount)` expenses=530000, budgets=1000000; indexes `idx_expenses_date`, `idx_expenses_category` present
- Step 4 complete (code verified):
  - `python -m pytest -s` -> `18 passed in 1.31s`
  - Summary exactness, warning-state boundaries, and amount-cap boundary checks verified via API tests
  - Expense CRUD lifecycle verified via API tests (create/list/update/delete + 404 missing id + 400 invalid PUT with unchanged row)
  - Test DB isolation verified by unchanged production DB sha256 before/after test run
- Step 5a complete (API-only verification):
  - Date-range filtering (`start`/`end`, inclusive, open-ended, validation errors, combined filters) verified via API tests
  - `python -m pytest -s` -> `30 passed in 2.71s`
- Step 6 production readiness, security hardening & deployment automation complete (verified 2026-12-08):
  - Fixed clean-checkout/CI `FileNotFoundError` in `tests/test_db_isolation.py` when `instance/expenses.db` is absent
  - Eliminated DOM XSS in `static/js/dashboard.js` (`replaceChildren` + `textContent`; zero `innerHTML` usage)
  - Hardened API validation: non-object JSON body handling (`400`), strict zero-padded ISO dates/months, max-length boundaries (`title`<=120, `category`<=60, `notes`<=500, `q`<=120), JSON `404`/`405`/`500` handlers without stack traces, and CSP/security headers
  - Added single-owner authentication (`APP_PASSWORD_HASH` + `SECRET_KEY`, fail-closed when `APP_ENV=production`), `HttpOnly`/`SameSite=Lax`/`Secure` session cookies, CSRF protection (`X-CSRF-Token`), login rate limiting (`429` after 5 failed attempts/60s), and `/api/*` write rate limiting (`429` after 30 writes/60s) while keeping `GET /api/health` public
  - Hardened `POST /api/budget` month format validation (`400` on malformed non-empty month), cached raw expense items by ID for lossless edit-prefill in `static/js/dashboard.js`, and added `prefers-reduced-motion` animation hook files (`static/css/animations.css`, `static/js/animations.js`)
  - Split `requirements.txt` (runtime) and `requirements-dev.txt`; `python -m pip_audit -r requirements.txt` -> `No known vulnerabilities found` (`exit=0`)
  - Added `wsgi.py`, `Procfile`, `.env.example`, `scripts/backup_db.py` (online SQLite backup + `PRAGMA integrity_check`), `scripts/deploy_pythonanywhere.py`, `.github/workflows/deploy.yml`, `DEPLOYMENT.md`, and updated `README.md`
  - Verified full test suite (`python -m pytest -o addopts="" -v` -> `44 passed in 3.72s`) and live multi-process WSGI restart persistence + online backup smoke check (`LIVE_RESTART_PERSISTENCE_AND_BACKUP=VERIFIED`)

### NOT VERIFIED
- Live external cloud URL verification (requires user GitHub login + PythonAnywhere account secrets `PA_API_TOKEN`, `PA_USERNAME`, `PA_DOMAIN` per `DEPLOYMENT.md`)
- End-to-end Flask browser manual click-through regression
- Date-range filtering controls in UI/browser
- CSV export functionality
- Monthly PDF report generation

### FAILED
- None recorded

## Step 2: Scope Lock (Architecture Decision)

### Finalized Decision (Approved)
- Canonical academic deliverable stack: **Flask + SQLite + HTML/CSS/JS + Chart.js** (**scope frozen**).
- `backend/` and `frontend/` remain as optional reference only for now.
- Do not edit or run `backend/` and `frontend/` during submission-focused phases.
- Final database source of truth: `instance/expenses.db`.
- `backend/instance/expenses.db` is out-of-scope for submission verification.

### Decision Checklist
- [x] Flask is approved as the primary submission stack.
- [x] npm stack is retained as optional reference only (archive after submission).
- [x] Final DB path confirmed as `instance/expenses.db`.
- [x] Test strategy baseline confirmed (`pytest` + API smoke + manual UI regression).

## Next Action Queue (Priority Order)
1. Configure PythonAnywhere Web App + `.env` + GitHub Actions secrets (`PA_API_TOKEN`, `PA_USERNAME`, `PA_DOMAIN`) per `DEPLOYMENT.md` and push `main` to publish and verify the permanent live HTTPS URL.
2. Run manual browser click-through verification on the live HTTPS deployment (login, CRUD, persistence across reload, console check).
3. Optional feature enhancements: UI date-range inputs, CSV export, and monthly PDF report generation.

## Change Log
- 2026-12-08: Initial audit captured and status file created.
- 2026-12-08: Step 2 scope lock finalized by user (Flask primary, npm stack reference-only, final DB fixed to `instance/expenses.db`).
- 2026-12-08: Step 3 verified; pytest setup executed successfully (`python -m pytest` -> `2 passed in 0.10s`).
- 2026-12-08: Production DB backup and migration table-rebuild flow completed; swap verification confirmed (`PRAGMA user_version=1`, integer paise schema, index recreation, endpoint smoke checks).
- 2026-12-08: Step 4 cleanup completed: strict integer-paise reads, cap validation, runtime DB-path isolation hardening, and expanded API tests (`python -m pytest -s` -> `18 passed in 1.31s`).
- 2026-12-08: Step 5a implemented: reusable date-range filter parsing/validation for `/api/expenses` with month conflict checks; API test suite now passes (`python -m pytest -s` -> `30 passed in 2.71s`).
- 2026-12-08: Production hardening & deployment pipeline completed: XSS removal, input/error/CSP hardening, single-owner auth + CSRF + rate limiting, WSGI entrypoint, atomic SQLite backup utility, GitHub Actions CI + PythonAnywhere auto-deploy workflow, `DEPLOYMENT.md`, and 41 passing pytest tests + live restart persistence verification.
