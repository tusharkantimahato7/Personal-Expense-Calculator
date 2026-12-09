# 💸 Spendbook — Personal Expense Calculator & Ledger

<p align="left">
  <a href="https://tusharkantimahato7.github.io/Personal-Expense-Calculator/">
    <img src="https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-14f195?style=for-the-badge&logo=githubpages&logoColor=000000" alt="Live Demo" />
  </a>
  <a href="https://opensource.org/licenses/MIT">
    <img src="https://img.shields.io/badge/License-MIT-9945ff?style=for-the-badge" alt="License: MIT" />
  </a>
  <a href="https://www.python.org/downloads/">
    <img src="https://img.shields.io/badge/Python-3.9%2B-3776AB?style=for-the-badge&logo=python&logoColor=ffffff" alt="Python 3.9+" />
  </a>
  <a href="https://flask.palletsprojects.com/">
    <img src="https://img.shields.io/badge/Flask-3.0%2B-000000?style=for-the-badge&logo=flask&logoColor=ffffff" alt="Flask" />
  </a>
  <a href="#-tech-stack">
    <img src="https://img.shields.io/badge/Frontend-HTML5%20%7C%20CSS3%20%7C%20Canvas%202D%20%7C%20React-14f195?style=for-the-badge&logo=react&logoColor=000000" alt="Frontend" />
  </a>
  <a href="#-core-team">
    <img src="https://img.shields.io/badge/Built%20with-%E2%9D%A4%EF%B8%8F%20%26%20Precision-9945ff?style=for-the-badge" alt="Built with Love" />
  </a>
</p>

**Spendbook** is a modern, high-contrast personal finance and expense tracking web application engineered for daily rupee (`₹`) clarity. It pairs a luminous dark-mode interactive static showcase (`docs/`) hosted live on **GitHub Pages** with a hardened **Python / Flask + SQLite** backend (`app.py`) using exact integer-paise arithmetic, CSRF-protected authentication, automated `pytest` verification, and a mirrored React + Vite frontend (`frontend/`).

> **Quick Navigation:** [🌐 Live Showcase](#-live-showcase--dual-architecture) · [✨ Key Features](#-key-features) · [🏗️ Project Architecture](#-project-architecture) · [🛠️ Tech Stack](#-tech-stack) · [🚀 Quick Start](#-quick-start-local-setup) · [🔧 Configuration & Deployment](#-configuration--deployment) · [👨‍💻 Core Team](#-core-team) · [🗺️ Roadmap](#-roadmap) · [🤝 Contributing](#-contributing) · [📬 Support](#-support--community)

---

## 🌐 Live Showcase & Dual-Architecture

Spendbook runs cleanly in two complementary modes—try it instantly in your browser or self-host it with full SQLite database persistence:

| Mode | Entry Point | Storage & Capabilities |
| :--- | :--- | :--- |
| **🌐 Live Static Showcase (GitHub Pages)** | **[tusharkantimahato7.github.io/Personal-Expense-Calculator](https://tusharkantimahato7.github.io/Personal-Expense-Calculator/)** | Runs **100% client-side** from `docs/` via `localStorage` with live INR (`₹`) calculations, interactive Canvas 2D combo charts, live frequency & 8-emotion stickman behavioral telemetry, White/Black theme toggle, and one-click CSV export. |
| **🗄️ Full-Stack Local App (Flask + SQLite)** | `python app.py` → `http://127.0.0.1:5000` | Runs locally with exact integer-paise SQLite storage (`instance/expenses.db`), hardened Werkzeug password hashing & session CSRF protection, online backup scripts, and 47 automated `pytest` tests. |

> [!NOTE]
> The GitHub Pages deployment serves the self-contained static showcase in `docs/`—no backend server is running there, so all edits stay completely private inside your browser's `localStorage`. For multi-device SQLite persistence and authenticated API routes, run the local Flask server (`python app.py`) below.

---

## ✨ Key Features

### 💰 Smart Expense Ledger & Budget Runway (`₹` INR)
- **Live Financial Telemetry:** Real-time **Total Balance**, **Monthly Spend**, and **Remaining Runway** KPI metrics formatted in Indian Rupee (`₹`) grouping with exact integer-paise backend precision.
- **Dynamic Budget Runway Monitor:** Interactive monthly budget cap with live progress tracking that responds across **Safe**, **Warning**, and **Overspend** thresholds.
- **Instant Filtering & Portability:** Real-time keyword search, category filtering (including Food, Bills, Travel, Tech, Housing, Transport, Utilities, Shopping, Health, Other, and custom categories), inline editing/deletion, and formula-safe **CSV** export.

### 📈 Pro Analytics & Behavioral Telemetry
- **Interactive Canvas 2D Combo Expense Chart:** High-DPI (`devicePixelRatio`) vertical bar + cumulative spending trend spline that smoothly animates on scroll and replays whenever an expense is added, edited, or deleted.
- **Live Frequency Level Graph & 8-Emotion Stickman Engine:** Side-by-side behavioral telemetry visualizer combining oscillating frequency bars, harmonic waveform curves, and an animated 8-emotion stickman (**Happiness**, **Surprise**, **Anxiety**, **Anger**, **Fear**, **Disgust**, **Guilt & Shame**, **Sadness**) reacting dynamically to your live spending-to-budget ratio with clickable preview pills.

### 🎨 High-Craft Luminous UI & Motion
- **Editorial-Fintech Typography & Scramble Decode:** Pure dark-mode aesthetic with electric mint (`#14f195`) and optical violet (`#9945ff`) accents, Option B display headline pairing (`Plus Jakarta Sans` + italic `Instrument Serif` gradient) with a 60fps 1.2s fintech-glyph scramble decode on reveal/hover/tap, 7-second Orange Avenue editorial kinetic intro overlay, and auto-playing GSAP hero ticker banner.
- **White / Black Theme Toggle:** Scoped Sun/Moon animated toggle persisted in `localStorage` that smoothly switches all UI surfaces and both Canvas 2D telemetry engines between Dark Mode and high-contrast Editorial White Mode.
- **Cross-Platform 60fps Motion:** Engineered with `100dvh` / `-webkit-fill-available`, `-webkit-backdrop-filter`, GPU-composited transforms, and `prefers-reduced-motion` fallbacks for smooth performance across **Android**, **iOS Safari**, and **Desktop Web**.

### 🔒 Hardened Security & Testing
- **Session Auth & CSRF Protection:** Optional password login powered by `werkzeug.security` hashes, rate-limited auth endpoints, secure session cookies, and `X-CSRF-Token` verification on state-changing API calls.
- **Strict Database & Secret Isolation:** `.gitignore` strictly blocks `*.db`, `*.sqlite`, `*.sqlite3`, `*.bak`, `.env`, `.env.*` (allowing only `.env.example`), `instance/`, `__pycache__/`, and `node_modules/`.
- **Automated Test Coverage:** 47 `pytest` tests across `tests/` validating API contracts, integer-paise money precision, date-range filters, DB isolation, SQLite online backups, production hardening, and static showcase integrity.

---

## 🏗️ Project Architecture

```text
Personal-Expense-Calculator/
├── .github/
│   └── workflows/
│       └── pages.yml                 # Automated GitHub Pages build & deploy workflow (docs/)
├── docs/                             # Self-contained GitHub Pages static showcase (zero build deps)
│   ├── index.html                    # Semantic HTML, kinetic intro, ticker, scramble hero, dual canvas
│   ├── style.css                     # Dark/Light design tokens, glassmorphism, 60fps animations
│   └── app.js                        # Local Vault engine, Flask API auto-detect, Canvas 2D & stickman
├── frontend/                         # Optional React + Vite SPA mirror of Spendbook
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js
│   └── src/
│       ├── App.jsx                   # Full Spendbook React workspace
│       ├── HeroScrambleTitle.jsx     # Option B typography + 60fps scramble decode headline
│       ├── ComboExpenseChart.jsx     # Canvas 2D bar + cumulative trend spline component
│       ├── BehavioralFrequencyPanel.jsx  # Live frequency graph + 8-emotion stickman panel
│       ├── KineticIntroOverlay.jsx   # 7s Orange Avenue editorial launch overlay
│       ├── HorizontalTickerMarquee.jsx   # Auto-playing GSAP continuous ticker banner
│       ├── ThemeToggleSwitch.jsx     # Sun/Moon White ↔ Black theme switch
│       ├── api.js                    # REST API client
│       └── styles.css
├── templates/                        # Flask Jinja templates (classic dashboard & login views)
│   ├── index.html
│   └── login.html
├── static/                           # Classic Flask static CSS/JS assets
│   ├── css/
│   └── js/
├── scripts/                          # Operational & maintenance utilities
│   ├── backup_db.py                  # Online SQLite backup with retention
│   ├── deploy_pythonanywhere.py      # Production deploy file filter
│   └── migrate_money_to_paise.py     # Integer-paise schema migration script
├── tests/                            # Automated pytest suite (47 passing tests)
│   ├── conftest.py
│   ├── test_api_contracts.py
│   ├── test_date_range_filters.py
│   ├── test_db_isolation.py
│   ├── test_deploy_and_backup.py
│   ├── test_migration.py
│   ├── test_money_precision.py
│   ├── test_production_hardening.py
│   ├── test_smoke.py
│   └── test_stillbook.py
├── app.py                            # Hardened Flask application & REST API (default port 5000)
├── wsgi.py                           # Production WSGI entrypoint (Gunicorn / PythonAnywhere)
├── Procfile                          # Process definition for PaaS deployment
├── requirements.txt                  # Core Python production dependencies
├── requirements-dev.txt              # Development & testing dependencies (pytest, pip-audit)
├── pytest.ini                        # Pytest configuration
├── .env.example                      # Safe environment variable template
├── .gitignore                        # Strict exclusions for databases, backups, secrets & builds
├── DEPLOYMENT.md                     # Production hosting & backup runbook
├── LICENSE                           # MIT License
└── README.md
```

---

## 🛠️ Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend & Visualizations** | HTML5, Modern CSS3 (Custom Properties, Glassmorphism, `100dvh`), Vanilla JavaScript (ES6+), HTML5 Canvas 2D (Retina DPR), GSAP 3, React 18, Vite 6, Chart.js |
| **Typography & Design** | `Plus Jakarta Sans`, `Instrument Serif` (italic), `Inter`, `JetBrains Mono`, `IBM Plex Mono`, `Bodoni Moda`, `Cinzel Decorative` |
| **Backend & Database** | Python 3.9+, Flask 3.0+, SQLite3 (Integer-Paise Precision), Werkzeug Security, Python-dotenv, Gunicorn |
| **Testing & Deployment** | Pytest 9, `pip-audit`, GitHub Actions (`actions/deploy-pages@v4`), GitHub Pages |

---

## 🚀 Quick Start (Local Setup)

Follow these verified steps to run the full-stack Flask + SQLite application locally.

### 1. Clone the Repository

```bash
git clone https://github.com/tusharkantimahato7/Personal-Expense-Calculator.git
cd Personal-Expense-Calculator
```

### 2. Create & Activate a Virtual Environment

**Windows (PowerShell):**
```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
```

**Windows (Command Prompt):**
```cmd
python -m venv .venv
.venv\Scripts\activate
```

**macOS / Linux:**
```bash
python3 -m venv .venv
source .venv/bin/activate
```

### 3. Install Dependencies

Install core Flask runtime dependencies (or use `requirements-dev.txt` to include `pytest` and `pip-audit`):

```bash
pip install -r requirements-dev.txt
```

*(Optional)* If you also want to run or build the React + Vite frontend in `frontend/`:

```bash
cd frontend
npm install
npm run dev
```

### 4. Configure Environment Variables

Copy the safe template `.env.example` into a local `.env` file (never committed to Git):

**Windows:**
```powershell
copy .env.example .env
```

**macOS / Linux:**
```bash
cp .env.example .env
```

Open `.env` and set `APP_ENV=development` (for quick local development without login) plus a freshly generated `SECRET_KEY`:

```bash
python -c "import secrets; print(secrets.token_hex(32))"
```

### 5. Run the Application & Automated Tests

Start the Flask server on `http://127.0.0.1:5000`:

```bash
python app.py
```

Open **`http://127.0.0.1:5000`** (or **`http://127.0.0.1:5000/stillbook/`** for the luminous Spendbook UI connected live to Flask & SQLite).

Run the full automated test suite (47 tests):

```bash
pytest
```

---

## 🔧 Configuration & Deployment

### Environment Variables (`.env.example`)

All sensitive runtime values live strictly inside your local `.env` file (excluded by `.gitignore`). Below is the safe placeholder structure from `.env.example`:

```env
# Copy to .env (never commit .env to Git)
# For local development without login, leave APP_ENV=development and APP_PASSWORD_HASH unset.

APP_ENV=production

# Generate with:
#   python -c "import secrets; print(secrets.token_hex(32))"
SECRET_KEY=replace-with-64-char-random-hex

# Generate with:
#   python -c "from werkzeug.security import generate_password_hash; import getpass; print(generate_password_hash(getpass.getpass()))"
APP_PASSWORD_HASH=replace-with-werkzeug-password-hash

# Persistent SQLite database path (outside ephemeral/deploy directories in production)
EXPENSES_DB_PATH=instance/expenses.db
```

### Automatic GitHub Pages Deployment

Every push to `main` automatically runs [`.github/workflows/pages.yml`](.github/workflows/pages.yml) (**Deploy Static Showcase to GitHub Pages**):

1. **`build` job (`Package docs/ showcase artifact`):** Checks out the repo, configures GitHub Pages, and packages `docs/` via `actions/upload-pages-artifact@v3`.
2. **`deploy` job (`Publish docs/ to GitHub Pages`):** Publishes the verified artifact directly to **[https://tusharkantimahato7.github.io/Personal-Expense-Calculator/](https://tusharkantimahato7.github.io/Personal-Expense-Calculator/)** via `actions/deploy-pages@v4`.

For production Flask hosting (PythonAnywhere, Render, or Gunicorn) and automated SQLite backups, see [`DEPLOYMENT.md`](DEPLOYMENT.md).

---

## 👨‍💻 Core Team

| Builder | Role | Focus Areas |
| :--- | :--- | :--- |
| **Tushar Kanti Mahato** ([@tusharkantimahato7](https://github.com/tusharkantimahato7)) | **Project Creator & Lead Architect** | Precision paise engine, dual-canvas telemetry & stickman visualizer, luminous Spendbook UI, security hardening & DevOps |
| **Suvadeep** | **Co-Builder & Core Contributor** | Transaction workflows, ledger filtering ergonomics, and core feature design |
| **Utsab** | **Co-Builder & Core Contributor** | Visual polish, analytics clarity, and cross-device performance |

---

## 🗺️ Roadmap

- [x] **v1.0 Core Engine:** Hardened Flask + SQLite backend with exact integer-paise precision & 47 automated `pytest` tests
- [x] **v1.0 Luminous Showcase:** Zero-dependency GitHub Pages static app (`docs/`) with `localStorage` Local Vault & mirrored React + Vite UI (`frontend/`)
- [x] **v1.0 Telemetry & Motion:** Canvas 2D Combo Expense Chart, Live Frequency & 8-Emotion Stickman visualizer, Option B Scramble Hero Headline, and White/Black Theme Toggle
- [ ] **v2.0 Multi-Currency Support:** Seamless switching across `₹ INR`, `$ USD`, `€ EUR`, and `£ GBP` with live conversion presets
- [ ] **v2.0 Recurring Bills & Subscriptions:** Automated monthly recurring ledger templates and upcoming bill alerts
- [ ] **v2.0 Managed Cloud Backend:** Optional hosted PostgreSQL/SQLite cloud sync with multi-device encrypted vault backup

---

## 🤝 Contributing

Contributions, bug reports, and UI/UX refinements are always welcome:

1. **Fork** the repository on GitHub.
2. **Create a feature branch:** `git checkout -b feat/your-feature-name`
3. **Verify locally:** Run `pytest` (and `npm --prefix frontend run build` if editing `frontend/`) and ensure zero `.db`, `.sqlite`, `.bak`, or `.env` files are staged.
4. **Commit cleanly:** `git commit -m "feat: describe your improvement"`
5. **Push & open a Pull Request** targeting `main`.

---

## 📄 License

Distributed under the **MIT License**. See [`LICENSE`](LICENSE) for full details.

---

## 📬 Support & Community

- 🐛 **Bug Reports & Feature Requests:** [GitHub Issues](https://github.com/tusharkantimahato7/Personal-Expense-Calculator/issues)
- 💬 **Ideas & Q&A:** [GitHub Discussions](https://github.com/tusharkantimahato7/Personal-Expense-Calculator/discussions)
- 📧 **Direct Email:** [tushargkd230@gmail.com](mailto:tushargkd230@gmail.com)
- 𝕏 **X / Twitter:** [@tusharkmahato7](https://x.com/tusharkmahato7)

---

<p align="center">
  Made with ❤️ by <strong>Tushar</strong>, <strong>Suvadeep</strong> &amp; <strong>Utsab</strong>
  <br />
  <a href="#-spendbook--personal-expense-calculator--ledger">⬆ Back to top</a>
</p>
