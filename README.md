<div align="center">

# Spendbook

*Precision control over every rupee you spend — a luminous personal expense ledger with real-time behavioral telemetry.*

<p>
  <a href="https://tusharkantimahato7.github.io/Personal-Expense-Calculator/">
    <img src="https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-14f195?style=for-the-badge&logo=githubpages&logoColor=000000" alt="Live Demo" />
  </a>
  <a href="https://www.python.org/downloads/">
    <img src="https://img.shields.io/badge/Python-3.9%2B-3776AB?style=for-the-badge&logo=python&logoColor=ffffff" alt="Python 3.9+" />
  </a>
  <a href="https://flask.palletsprojects.com/">
    <img src="https://img.shields.io/badge/Flask-3.0%2B-0d0c11?style=for-the-badge&logo=flask&logoColor=ffffff" alt="Flask" />
  </a>
  <a href="https://opensource.org/licenses/MIT">
    <img src="https://img.shields.io/badge/License-MIT-9945ff?style=for-the-badge" alt="MIT License" />
  </a>
</p>

**[Launch Live Spendbook Showcase → `tusharkantimahato7.github.io/Personal-Expense-Calculator`](https://tusharkantimahato7.github.io/Personal-Expense-Calculator/)**

[Dual-Mode Architecture](#dual-mode-architecture) · [Signature Features](#signature-features) · [Repository Map](#repository-map) · [Quick Start](#quick-start) · [Core Builders](#core-builders)

</div>

---

## Dual-Mode Architecture

Spendbook is engineered to work both as an instant zero-install web showcase and as a private, authenticated full-stack finance server:

| Dimension | 🌐 Live Static Vault (`docs/` on GitHub Pages) | ⚙️ Full-Stack Local Server (`app.py` + SQLite) |
| :--- | :--- | :--- |
| **Launch Path** | [tusharkantimahato7.github.io/Personal-Expense-Calculator](https://tusharkantimahato7.github.io/Personal-Expense-Calculator/) | `python app.py` → `http://127.0.0.1:5000` (and `/stillbook/`) |
| **Persistence** | 100% browser-local `localStorage` (zero server required) | SQLite database (`instance/expenses.db`) stored in exact integer paise |
| **Core Capabilities** | Live INR (`₹`) runway tracking, interactive Canvas 2D combo chart, 8-emotion stickman telemetry, White/Black theme switch, CSV/JSON export | Hardened Werkzeug password auth, CSRF-protected JSON API, environment-based secrets, online SQLite backups, 47 automated `pytest` checks |
| **Frontend Runtime** | Self-contained HTML5 / CSS3 / Vanilla JS / Canvas 2D / GSAP | Served by Flask (`templates/` + `static/`, `/stillbook/`) plus optional React 18 + Vite SPA (`frontend/`) |

---

## Signature Features

- **INR (`₹`) Budget Runway & Ledger** — Real-time balance, monthly spend caps, dynamic utilization thresholds, instant keyword search and category filtering, inline row management, and clean CSV/JSON data portability.
- **Combo Chart & 8-Emotion Stickman Telemetry** — High-DPI Canvas 2D bar-and-cumulative-trend chart paired side-by-side with a live oscillating frequency waveform and an emotion-reactive stickman (**Happiness**, **Surprise**, **Anxiety**, **Anger**, **Fear**, **Disgust**, **Guilt & Shame**, **Sadness**) driven by your live spending-to-budget ratio.
- **Editorial Typography & Cross-Platform Motion** — Pairs `Plus Jakarta Sans`, italic `Instrument Serif` (mint `#14f195` to violet `#9945ff` gradient), and `JetBrains Mono` (`tabular-nums`) with a 60fps text-scramble hero decode, White/Black theme toggle, and `100dvh` GPU-composited animations tuned for Android, iOS Safari, and Desktop Web.
- **Hardened Local Security** — Strict `.gitignore` isolation blocking `*.db`, `*.sqlite`, `*.sqlite3`, `*.bak`, `.env`, and `instance/`, safe `.env.example` secret templates, CSRF-verified write endpoints, and automated auth/precision regression tests in `tests/`.

---

## Repository Map

```text
Personal-Expense-Calculator/
├── .github/workflows/pages.yml   # Automated GitHub Pages build & deploy from docs/
├── docs/                         # Zero-build static Spendbook showcase (index.html, style.css, app.js)
├── frontend/                     # Mirrored React 18 + Vite SPA (Combo, Stickman, Scramble Hero, Theme Toggle)
├── templates/ & static/          # Flask server-rendered dashboard and login views
├── scripts/                      # Online SQLite backup, paise migration, and deploy-filter utilities
├── tests/                        # 47 automated pytest tests (API contracts, precision, auth, DB isolation)
├── app.py                        # Hardened Flask application & REST API (default port 5000)
├── wsgi.py                       # Production WSGI entrypoint (Gunicorn / PythonAnywhere)
├── requirements.txt              # Production Python dependencies (Flask, python-dotenv, gunicorn)
├── requirements-dev.txt          # Development & testing dependencies (pytest, pip-audit)
├── .env.example                  # Safe environment variable template
└── LICENSE                       # MIT License
```

---

## Quick Start

Run the full-stack Flask + SQLite server locally in under two minutes:

### 1. Clone & Create a Virtual Environment

```bash
git clone https://github.com/tusharkantimahato7/Personal-Expense-Calculator.git
cd Personal-Expense-Calculator
```

**Windows (CMD / PowerShell):**
```powershell
python -m venv venv
venv\Scripts\activate
```

**macOS / Linux:**
```bash
python3 -m venv venv
source venv/bin/activate
```

### 2. Install Dependencies

```bash
pip install -r requirements-dev.txt
```

*(Optional — to run the React + Vite frontend dev server alongside the API:)*
```bash
cd frontend && npm install && npm run dev
```

### 3. Configure Environment Variables

Copy `.env.example` to `.env` (kept strictly outside Git via `.gitignore`):

```bash
# Windows
copy .env.example .env

# macOS / Linux
cp .env.example .env
```

Set `APP_ENV=development` for passwordless local development and generate a strong local `SECRET_KEY`:

```bash
python -c "import secrets; print(secrets.token_hex(32))"
```

### 4. Launch Spendbook & Run Tests

```bash
python app.py
```

Open **`http://127.0.0.1:5000`** (or **`http://127.0.0.1:5000/stillbook/`** for the luminous Spendbook UI wired directly to Flask & SQLite).

Verify all 47 automated tests:

```bash
pytest
```

> **Automatic GitHub Pages Deployment:** Pushing updates inside `docs/` to `main` automatically runs [`.github/workflows/pages.yml`](.github/workflows/pages.yml) to publish the live static showcase. See [`DEPLOYMENT.md`](DEPLOYMENT.md) for Flask server hosting and backup guides.

---

## Core Builders

| Builder | Role |
| :--- | :--- |
| **Tushar Kanti Mahato** ([@tusharkantimahato7](https://github.com/tusharkantimahato7)) | **Project Creator & Lead Architect** |
| **Suvadeep** | **Co-Builder & Core Contributor** |
| **Utsab** | **Co-Builder & Core Contributor** |

---

## License & Contact

Released under the **[MIT License](LICENSE)** — Copyright © 2026 Tushar Kanti Mahato.

- **Email:** [tushargkd230@gmail.com](mailto:tushargkd230@gmail.com)
- **Issues & Feedback:** [GitHub Issues](https://github.com/tusharkantimahato7/Personal-Expense-Calculator/issues)
- **X / Twitter:** [@tusharkmahato7](https://x.com/tusharkmahato7)

<div align="center">
  <br />
  <a href="#spendbook">⬆ Back to top</a>
</div>
