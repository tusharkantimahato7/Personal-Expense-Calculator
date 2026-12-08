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
- Step 4 money precision and validation verification:
  - `python -m pytest -s` -> `11 passed in 0.34s`
- Test isolation proof (production DB unchanged during pytest):
  - `prod_db_before_expense_count=3`
  - `prod_db_after_expense_count=3`
- SQLite persistence files found:
  - `instance/expenses.db`
  - `backend/instance/expenses.db` (separate npm stack)

### NOT VERIFIED
- End-to-end Flask browser CRUD regression in current turn
- CSV export functionality
- Monthly PDF report generation
- Date-range filtering behavior
- Existing production DB migration (`instance/expenses.db`) from float money values to paise integer values (pending explicit approval)

## Pending Migration Plan (Not Executed)
1. Keep backup file `instance/expenses.db.bak` as restore point.
2. Read legacy `expenses.amount` and `budgets.amount` float values.
3. Convert each legacy amount to paise using Decimal with half-up rounding to 2 decimals, then multiply by 100.
4. Write converted paise values into INTEGER money columns inside one transaction.
5. Recompute summary-check queries before/after migration to verify totals match expected rounded values.
6. Only switch production schema/data permanently after explicit approval and verification.

### FAILED
- None recorded

## Gaps / Risks
1. Monetary precision in Flask app currently uses `float` + rounding; project requirement prefers Decimal or integer paise.
2. `PROJECT_STATUS.md` was previously missing (now created).
3. Python dependency/testing metadata files are missing (`requirements.txt`/`pyproject.toml`, `tests/`).
4. Dual-stack repo can cause scope confusion without explicit canonical-stack decision.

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
1. Finalize scope lock decision.
2. Add Python dependency and testing scaffolding.
3. Refactor monetary calculations to Decimal/paise in Flask backend.
4. Implement missing features incrementally (date filtering, CSV, PDF) with verification after each phase.
5. Run full regression and update docs.

## Change Log
- 2026-12-08: Initial audit captured and status file created.
- 2026-12-08: Step 2 scope lock finalized by user (Flask primary, npm stack reference-only, final DB fixed to `instance/expenses.db`).
- 2026-12-08: Step 3 verified; pytest setup executed successfully (`python -m pytest` -> `2 passed in 0.10s`).
- 2026-12-08: Step 4 code verified on temp DB with isolation, money precision tests, and explicit bad-input validation tests (`python -m pytest -s` -> `11 passed in 0.37s`); production migration remains pending approval.
- 2026-12-08: Backed up production DB to `instance/expenses.db.bak`; migration execution is pending approval.

