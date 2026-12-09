<a id="top"></a>

<div align="center">

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:0d0c11,50:9945ff,100:14f195&height=210&section=header&text=Spendbook&fontSize=58&fontColor=ffffff&animation=fadeIn&fontAlignY=38&desc=Personal%20Expense%20Calculator%20%26%20Ledger&descAlignY=62&descSize=18" width="100%" alt="Spendbook — Personal Expense Calculator & Ledger" />

<a href="https://tusharkantimahato7.github.io/Personal-Expense-Calculator/">
  <img src="https://readme-typing-svg.demolab.com?font=JetBrains+Mono&weight=500&size=18&duration=3000&pause=1200&color=14F195&center=true&vCenter=true&width=760&lines=Precision+control+over+every+rupee+you+spend.;Canvas+2D+Combo+Chart+%2B+8-Emotion+Stickman+Telemetry;Fresh-Every-Click+Smart+Budget+Planner+(INR);Self-Contained+Local+Vault+%2B+Hardened+Flask+%26+SQLite" alt="Spendbook Live Highlights" />
</a>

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

**[Launch Live Showcase → `https://tusharkantimahato7.github.io/Personal-Expense-Calculator/`](https://tusharkantimahato7.github.io/Personal-Expense-Calculator/)**

[Dual-Mode Architecture](#dual-mode-architecture) · [Signature Highlights](#signature-highlights) · [Repository Map](#repository-map) · [Quick Start](#quick-start) · [Core Builders](#core-builders)

</div>

---

## Dual-Mode Architecture

Spendbook ships in two seamlessly synchronized modes — an instant browser-native showcase on GitHub Pages and a hardened local Flask + SQLite server:

| 🌐 Live Static Vault (`docs/` on GitHub Pages) | ⚙️ Full-Stack Local Server (`app.py` + SQLite) |
| :--- | :--- |
| **Instant Access:** Opens directly at [tusharkantimahato7.github.io/Personal-Expense-Calculator](https://tusharkantimahato7.github.io/Personal-Expense-Calculator/) with zero setup | **Local Server:** Runs via `python app.py` at `http://127.0.0.1:5000` (and `/stillbook/`) |
| **Client-Side Vault:** 100% browser-local `localStorage` persistence with one-click CSV/JSON export | **SQLite Precision:** Persists to `instance/expenses.db` using exact integer-paise arithmetic |
| **Interactive Telemetry:** Live INR (`₹`) runway, fresh-every-click budget planner, Canvas 2D combo chart, frequency & 8-emotion stickman, White/Black theme switch | **Hardened Security:** Optional Werkzeug password auth (`APP_PASSWORD_HASH`), CSRF-protected REST API, online DB backups, and 47 automated `pytest` tests |
| **Zero-Build Frontend:** Self-contained HTML5, CSS3, Vanilla JS, Canvas 2D, and GSAP (`docs/`) | **Modular Stack:** Flask (`templates/` & `static/`) plus mirrored React 18 + Vite SPA (`frontend/`) |

---

## Signature Highlights

- **INR (`₹`) Expense Ledger & Budget Runway** — Real-time total balance, monthly spend caps, dynamic runway utilization thresholds, instant keyword search & category filters (`Food`, `Bills`, `Travel`, `Tech`, `Other`), inline management, and CSV/JSON export.
- **Fresh-Every-Click Smart Budget Planner** — Enter your **Total Monthly Budget** and **Target Monthly Spend**, then click **Generate Fresh Spend Plan** to populate randomized realistic Indian merchants across categories with natural `±15%` variance, live `en-IN` timestamps, and a `Replace Previous` / `Mode: Append` switch.
- **Combo Chart + 8-Emotion Stickman Telemetry** — High-DPI Canvas 2D bar-and-cumulative-trend chart paired side-by-side with a live 60fps oscillating frequency meter and an emotion-reactive stickman (**Happiness**, **Surprise**, **Anxiety**, **Anger**, **Fear**, **Disgust**, **Guilt & Shame**, **Sadness**) driven by your live spend-to-budget ratio.
- **Editorial Typography, Motion & White/Black Theme** — Combines `Plus Jakarta Sans`, italic `Instrument Serif` (`#14f195 → #9945ff`), and `JetBrains Mono` (`tabular-nums`) with a 60fps hero scramble decode, 7-second kinetic intro, persistent White/Black theme switch, and `100dvh` GPU-composited animations tuned for Android, iOS Safari, and Desktop Web.
- **Hardened Local Security** — Strict `.gitignore` isolation excluding `*.db`, `*.sqlite`, `*.sqlite3`, `*.bak`, `.env`, and `instance/`, safe `.env.example` defaults, CSRF write protection, and full `pytest` coverage in `tests/`.

---

## Repository Map

```text
Personal-Expense-Calculator/
├── .github/workflows/pages.yml   # Automated GitHub Pages deployment from docs/
├── docs/                         # Live static Spendbook showcase (index.html, style.css, app.js)
├── frontend/                     # Mirrored React 18 + Vite SPA (Combo, Stickman, Hero Scramble, Theme)
├── backend/                      # Optional Node.js / Express API mirror & tests
├── templates/ & static/          # Flask server-rendered views and assets
├── scripts/                      # Online SQLite backup, paise migration, and deploy utilities
├── tests/                        # 47 automated pytest tests (API contracts, precision, auth, isolation)
├── app.py                        # Hardened Flask server & REST API (default 127.0.0.1:5000)
├── wsgi.py                       # Production WSGI entrypoint (Gunicorn / PythonAnywhere)
├── requirements.txt              # Runtime dependencies (Flask>=3.0, python-dotenv, gunicorn on Unix)
├── requirements-dev.txt          # Dev & test dependencies (pytest, pip-audit)
├── .env.example                  # Safe environment variable template
├── DEPLOYMENT.md                 # Hosting, WSGI, and SQLite backup guide
└── LICENSE                       # MIT License
```

---

## Quick Start

Run the full-stack Flask + SQLite app locally in four steps:

### 1. Clone & Create a Virtual Environment

```bash
git clone https://github.com/tusharkantimahato7/Personal-Expense-Calculator.git
cd Personal-Expense-Calculator
```

**Windows (PowerShell / CMD):**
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

Runtime dependencies (`Flask>=3.0,<4.0`, `python-dotenv>=1.0,<2.0`, and `gunicorn` on macOS/Linux):
```bash
pip install -r requirements.txt
```

Include development & test tooling (`pytest`, `pip-audit`):
```bash
pip install -r requirements-dev.txt
```

*(Optional — run the mirrored React + Vite frontend dev server:)*
```bash
cd frontend && npm install && npm run dev
```

### 3. Configure Environment

Copy `.env.example` to `.env` (strictly ignored by `.gitignore`):

```bash
# Windows
copy .env.example .env

# macOS / Linux
cp .env.example .env
```

Set `APP_ENV=development` for local runs and generate a strong `SECRET_KEY`:
```bash
python -c "import secrets; print(secrets.token_hex(32))"
```

### 4. Run Spendbook & Verify Tests

```bash
python app.py
```

Open **`http://127.0.0.1:5000`** (or **`http://127.0.0.1:5000/stillbook/`** for the dark Spendbook ledger backed by Flask & SQLite). Override the default port anytime with `PORT=5050`.

Run the automated test suite:
```bash
pytest
```

> **Automatic GitHub Pages Deployment:** Pushing changes in `docs/` to `main` triggers [`.github/workflows/pages.yml`](.github/workflows/pages.yml) to republish [`https://tusharkantimahato7.github.io/Personal-Expense-Calculator/`](https://tusharkantimahato7.github.io/Personal-Expense-Calculator/).

---

## Core Builders

| Builder | Role |
| :--- | :--- |
| **Tushar Kanti Mahato** ([@tusharkantimahato7](https://github.com/tusharkantimahato7)) | **Project Creator & Lead Architect** |
| **Suvadeep** | **Co-Builder & Core Contributor** |
| **Utsab** | **Co-Builder & Core Contributor** |

---

## License & Contact

Licensed under the **[MIT License](LICENSE)** — Copyright © 2026 Tushar Kanti Mahato.

- **Email:** [tushargkd230@gmail.com](mailto:tushargkd230@gmail.com)
- **Issues & Feedback:** [GitHub Issues](https://github.com/tusharkantimahato7/Personal-Expense-Calculator/issues)
- **X / Twitter:** [@tusharkmahato7](https://x.com/tusharkmahato7)

<div align="center">
  <br />
  <a href="#top">⬆ Back to top</a>
  <br /><br />
  <img src="https://capsule-render.vercel.app/api?type=waving&color=0:14f195,50:9945ff,100:0d0c11&height=115&section=footer" width="100%" alt="Spendbook Footer Wave" />
</div>
