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
- Step 4 money precision/validation code verification (temp DB only):
  - `python -m pytest -s` -> `11 passed in 0.37s`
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
2. Run migration script on a COPY (`instance/expenses.migrated.db`) only.
3. Rebuild tables (`expenses_new`, `budgets_new`) with INTEGER paise columns.
4. Copy rows with Decimal half-up conversion, verify row counts and paise sums, then recreate indexes.
5. Swap step (pending approval): replace production `instance/expenses.db` only after verification.
6. Confirm `PRAGMA user_version = 1` and run full regression after swap.

### FAILED
- None recorded

## Gaps / Risks
1. Production DB migration from legacy REAL money values to INTEGER paise is pending explicit approval and execution.
2. Step 4 is code-verified on isolated temp DB only; production data/schema not yet migrated.
3. End-to-end UI regression against migrated production DB is pending.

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
1. Review dry-run output on `instance/expenses.migrated.db` and approve production swap step.
2. Swap migrated DB into production path only after explicit approval.
3. Remove/gate legacy money fallback after production migration confirmation.
4. Add max-amount cap validation and tests.
5. Run full Flask API/UI regression and update docs.

## Change Log
- 2026-12-08: Initial audit captured and status file created.
- 2026-12-08: Step 2 scope lock finalized by user (Flask primary, npm stack reference-only, final DB fixed to `instance/expenses.db`).
- 2026-12-08: Step 3 verified; pytest setup executed successfully (`python -m pytest` -> `2 passed in 0.10s`).
- 2026-12-08: Step 4 code verified on temp DB with isolation, money precision tests, and explicit bad-input validation tests (`python -m pytest -s` -> `11 passed in 0.37s`); production migration remains pending approval.
- 2026-12-08: Backed up production DB to `instance/expenses.db.bak`; migration execution is pending approval.

