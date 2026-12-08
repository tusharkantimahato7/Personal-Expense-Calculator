# Personal Expense Calculator

A personal finance and monthly budget tracker built with **Python Flask**, **SQLite** (exact integer-paise money storage), **HTML/CSS/JavaScript**, and **Chart.js**.

## Main Technologies

- **Backend:** Python, Flask
- **Database:** SQLite (`instance/expenses.db`, integer paise schema)
- **Frontend:** HTML5, CSS3, Vanilla JavaScript
- **Charts:** Chart.js
- **Testing:** pytest

## Current Deployment

- **Platform:** GitHub Pages (static showcase from `docs/` via `.github/workflows/pages.yml`)
- **Live URL:** https://tusharkantimahato7.github.io/Personal-Expense-Calculator/
- **Current Limitation:** GitHub Pages hosts static files only. The Flask backend API and SQLite database are **not** hosted on GitHub Pages, so live expense CRUD, budgets, login, and database-backed charts require running Flask locally or on a Python backend host.

## Run Locally

```powershell
python -m pip install -r requirements-dev.txt
python -m pytest -o addopts="" -v
python app.py
```

## Future Deployment Roadmap

*These are future plans, not completed deployments.*

| Platform | Planned Purpose |
|---|---|
| GitHub Pages | Initial static showcase |
| Vercel | Frontend hosting |
| Netlify | Alternative frontend hosting |
| Render | Flask backend hosting |
| PythonAnywhere | Alternative Flask hosting |
| Persistent storage | Production database persistence |
