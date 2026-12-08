# Personal Expense Calculator

Stillbook is a personal expense tracker with monthly budgets, searchable transactions, category breakdowns, and an editorial dashboard. Its Stillbook and classic Flask interfaces share the same API and SQLite database.

## Architecture

- **Backend:** Flask app in `app.py`
- **Database:** SQLite at `instance/expenses.db` (integer paise money storage)
- **Frontend (Flask dashboard):** `templates/index.html` + `static/js/dashboard.js` + `static/css/style.css`
- **Frontend (Stillbook):** `docs/index.html` + `docs/app.js` + `docs/style.css`, served by Flask at `/stillbook`
- **Alternative prototype:** `frontend/` and `backend/` contain a separate React/Vite and Express implementation. They are not used by Stillbook and do not share its database.

Both frontends call the same `/api/*` endpoints and persist data in SQLite.

## Database configuration

- Default instance directory: `instance/`
- Default DB path: `instance/expenses.db`
- Optional overrides:
  - `EXPENSE_INSTANCE_DIR`
  - `EXPENSES_DB_PATH`

The Flask app initializes the database on first run. Amounts are validated with `Decimal`, accept at most two decimal places, and are stored as integer paise for precision. Back up the SQLite file using `scripts/backup_db.py`; do not commit databases or `.env` files.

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

Expense writes accept JSON containing `title`, `category`, `amount`, `expense_date`, and optional `notes`. Budget writes accept `month` and `amount`. Amounts may be decimal strings; dates use ISO format. Errors return JSON with an `error` field. When owner authentication is enabled, write requests require the session's `X-CSRF-Token` from `/api/session`.

## Run locally

```powershell
python -m pip install -r requirements-dev.txt
python -m pytest -o addopts="" -v
python app.py
```

Then open:

- Main dashboard: `http://127.0.0.1:5000/`
- Stillbook UI: `http://127.0.0.1:5000/stillbook`

Flask serves the Stillbook frontend and its API together; there is no separate frontend build step for it. Development runs without a password unless configured. For production, set `APP_ENV=production`, `SECRET_KEY`, and `APP_PASSWORD_HASH` as described in `.env.example` and [DEPLOYMENT.md](DEPLOYMENT.md).

## Deployment note

GitHub Pages serves static files from `docs/` only, so it cannot run Flask APIs or SQLite. Full functionality requires a Flask-capable host, such as PythonAnywhere or a Render web service with persistent disk storage. Serve the frontend and API from that same host, use HTTPS and owner authentication, and keep the database on persistent storage. See [DEPLOYMENT.md](DEPLOYMENT.md) for configuration and backups; deployment is not performed by this project automatically without configuring the host and workflow secrets.
