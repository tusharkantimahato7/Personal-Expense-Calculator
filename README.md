# Personal Expense Calculator

Personal Expense Calculator is a Flask + SQLite expense tracker with an editorial Stillbook UI and a classic dashboard UI, both using the same backend APIs and database.

## Architecture

- **Backend:** Flask app in `app.py`
- **Database:** SQLite at `instance/expenses.db` (integer paise money storage)
- **Frontend (Flask dashboard):** `templates/index.html` + `static/js/dashboard.js` + `static/css/style.css`
- **Frontend (Stillbook):** `docs/index.html` + `docs/app.js` + `docs/style.css`, served by Flask at `/stillbook`

Both frontends call the same `/api/*` endpoints and persist data in SQLite.

## Database configuration

- Default instance directory: `instance/`
- Default DB path: `instance/expenses.db`
- Optional overrides:
  - `EXPENSE_INSTANCE_DIR`
  - `EXPENSES_DB_PATH`

Money values are validated with `Decimal`, rounded half-up, and stored as integer paise for precision.

## API endpoints

- `GET /api/health`
- `GET /api/session`
- `GET /api/summary?month=YYYY-MM`
- `GET /api/expenses?month=YYYY-MM[&category=...&q=...&start=YYYY-MM-DD&end=YYYY-MM-DD]`
- `POST /api/expenses`
- `PUT /api/expenses/<id>`
- `DELETE /api/expenses/<id>`
- `GET /api/budget?month=YYYY-MM`
- `POST /api/budget`
- `GET /api/charts/category?month=YYYY-MM`
- `GET /api/charts/monthly-history?months=6`

## Run locally

```powershell
python -m pip install -r requirements-dev.txt
python -m pytest -o addopts="" -v
python app.py
```

Then open:

- Main dashboard: `http://127.0.0.1:5000/`
- Stillbook UI: `http://127.0.0.1:5000/stillbook`

## Deployment note

GitHub Pages serves static files from `docs/` only, so it cannot run Flask APIs or SQLite. Full create/edit/delete persistence requires running the Flask backend (or deploying it to a Python host).
