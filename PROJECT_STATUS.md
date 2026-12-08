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

### NOT VERIFIED
- End-to-end Flask browser CRUD regression in current turn
- Date-range filtering behavior in UI/browser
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
1. Run browser-based CRUD regression against Flask UI and check console errors.
2. Verify date-range filtering behavior in UI/browser.
3. Implement and verify CSV export.
4. Implement and verify monthly PDF report generation.

## Change Log
- 2026-12-08: Initial audit captured and status file created.
- 2026-12-08: Step 2 scope lock finalized by user (Flask primary, npm stack reference-only, final DB fixed to `instance/expenses.db`).
- 2026-12-08: Step 3 verified; pytest setup executed successfully (`python -m pytest` -> `2 passed in 0.10s`).
- 2026-12-08: Production DB backup and migration table-rebuild flow completed; swap verification confirmed (`PRAGMA user_version=1`, integer paise schema, index recreation, endpoint smoke checks).
- 2026-12-08: Step 4 cleanup completed: strict integer-paise reads, cap validation, runtime DB-path isolation hardening, and expanded API tests (`python -m pytest -s` -> `18 passed in 1.31s`).
- 2026-12-08: Step 5a implemented: reusable date-range filter parsing/validation for `/api/expenses` with month conflict checks; API test suite now passes (`python -m pytest -s` -> `30 passed in 2.71s`).
