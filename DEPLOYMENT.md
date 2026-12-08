# Deployment Guide – Personal Expense Calculator

This guide covers deploying the production **Flask + SQLite (integer paise) + Vanilla JS + Chart.js** application with:
- A **permanent HTTPS URL** accessible from any device.
- **Persistent SQLite storage** that survives restarts and redeployments without losing records.
- **Single-owner password authentication**, CSRF protection, login rate limiting, and security headers.
- **Automatic GitHub push deployment** (`VS Code → pytest → git push origin main → GitHub Actions → Live URL updated`).

Stillbook is available at `/stillbook/` on the Flask host; the original dashboard remains at `/`. The deployment must include the tracked `docs/` files alongside `app.py`. GitHub Pages serves only the static page and cannot supply its Flask API or SQLite database.

---

## 1. Hosting Architecture & Free-Tier Reality

SQLite is an embedded single-file database (`expenses.db`). It requires **persistent disk storage** attached to a single web worker:

| Platform | Cost | Persistent SQLite Disk? | Auto-Deploy from GitHub? | Recommendation |
| :--- | :--- | :--- | :--- | :--- |
| **PythonAnywhere (Beginner / Free)** | **$0 / month** | **Yes** (`/home/<user>/data/expenses.db`) | **Yes** (via included `.github/workflows/deploy.yml` + official PythonAnywhere API) | **Recommended free option** |
| **Render Web Service (Free Tier)** | $0 / month | **No** (ephemeral disk wipes SQLite on every deploy/sleep) | Yes | **Do NOT use Free tier for SQLite** |
| **Render Starter + Persistent Disk** | ~$7.25 / month | **Yes** (mount disk at `/var/data`) | Yes (uses included `Procfile`) | Good paid alternative |

> **Free-Tier Limitation Note (PythonAnywhere):** Free accounts give you `https://<username>.pythonanywhere.com` with persistent disk storage and no sleeping spin-up penalty on DB files, **but** require clicking **"Run until 3 months from today"** in the PythonAnywhere **Web** tab once every 3 months to keep the site active. Always keep periodic backups using `scripts/backup_db.py`.

---

## 2. Pre-Push Check (Git Privacy)

Before pushing to GitHub:
1. Recommended: set your GitHub repository (`tusharkantimahato7/Personal-Expense-Calculator`) visibility to **Private** (or keep `.env` and `instance/*.db` untracked—`.gitignore` already blocks `.env`, `*.db`, and `*.bak`).
2. Note: an earlier unpushed local commit (`38738a0`) added `instance/expenses.db.bak` before commit `d905850` removed it. Keeping the GitHub repo **Private** ensures historical commits remain private without rewriting Git history.

---

## 3. One-Time Setup on PythonAnywhere (Free Tier)

### Step 3.1 – Create Account & Directories
1. Sign up / log in at `https://www.pythonanywhere.com` (note your `<username>`, and note whether your host is `www.pythonanywhere.com` or `eu.pythonanywhere.com`).
2. Open a **Bash** console on PythonAnywhere and create separate directories for code, persistent database storage, and backups:
   ```bash
   mkdir -p ~/Personal-Expense-Calculator ~/data ~/backups
   python3.12 -m venv ~/.virtualenvs/expense-calc
   source ~/.virtualenvs/expense-calc/bin/activate
   pip install --upgrade pip Flask python-dotenv
   ```
3. *(Optional – preserve your existing local database)*: In the PythonAnywhere **Files** tab, navigate to `/home/<username>/data/` and upload your migrated local `instance/expenses.db` (`PRAGMA user_version = 1`). If you skip this, `init_db()` will initialize a fresh paise-schema database automatically on first launch.

### Step 3.2 – Generate Secrets & Create Server `.env`
Run these two commands locally (or in the PythonAnywhere Bash console) to generate your `SECRET_KEY` and `APP_PASSWORD_HASH`:

```bash
python -c "import secrets; print(secrets.token_hex(32))"
python -c "from werkzeug.security import generate_password_hash; import getpass; print(generate_password_hash(getpass.getpass('Choose Owner Password: ')))"
```

On PythonAnywhere, create `/home/<username>/Personal-Expense-Calculator/.env` (this file is never overwritten by GitHub deployments):

```ini
APP_ENV=production
SECRET_KEY=<paste-64-char-hex-secret-key>
APP_PASSWORD_HASH=<paste-werkzeug-password-hash>
EXPENSES_DB_PATH=/home/<username>/data/expenses.db
```

Lock down permissions on your `.env` and database directory:
```bash
chmod 600 ~/Personal-Expense-Calculator/.env
chmod 700 ~/data ~/backups
```

### Step 3.3 – Create the Web App & WSGI Configuration
1. Go to the **Web** tab on PythonAnywhere → **Add a new web app** → **Manual configuration** → **Python 3.12**.
2. Set:
   - **Source code:** `/home/<username>/Personal-Expense-Calculator`
   - **Working directory:** `/home/<username>/Personal-Expense-Calculator`
   - **Virtualenv:** `/home/<username>/.virtualenvs/expense-calc`
3. Click the **WSGI configuration file** link (`/var/www/<username>_pythonanywhere_com_wsgi.py`) and replace its contents with:
   ```python
   import sys
   from pathlib import Path

   PROJECT_DIR = Path("/home/<username>/Personal-Expense-Calculator")
   if str(PROJECT_DIR) not in sys.path:
       sys.path.insert(0, str(PROJECT_DIR))

   from wsgi import application  # noqa: E402
   ```
   *(Replace `<username>` with your actual PythonAnywhere username.)*
4. Under **Static files** on the **Web** tab, add one mapping:
   - **URL:** `/static/`
   - **Directory:** `/home/<username>/Personal-Expense-Calculator/static`
5. Under **Security** on the **Web** tab:
   - Toggle **Force HTTPS** to **Enabled**.

---

## 4. Connect Automatic GitHub Push Deployment

1. On PythonAnywhere, go to **Account → API token** and click **Create a new API token**.
2. In your GitHub repository (`Settings → Secrets and variables → Actions → New repository secret`), add:
   - `PA_API_TOKEN`: your PythonAnywhere API token
   - `PA_USERNAME`: your PythonAnywhere username
   - `PA_DOMAIN`: `<username>.pythonanywhere.com`
   - *(Optional)* `PA_HOST`: `www.pythonanywhere.com` (set to `eu.pythonanywhere.com` only for EU accounts)
3. Push your branch to GitHub:
   ```powershell
   git push -u origin main
   ```

What happens automatically on every push to `main`:
1. GitHub Actions runs `pip-audit -r requirements.txt` and the configured `pytest` suite.
2. If tests pass, `scripts/deploy_pythonanywhere.py` uploads only tracked runtime files (`app.py`, `wsgi.py`, `templates/*`, `static/*`, `scripts/*`, etc.) to `/home/<username>/Personal-Expense-Calculator`.
3. Persistent data (`/home/<username>/data/expenses.db`) and `.env` are **excluded by code and tested in CI**, so deployments never reset or overwrite your database.
4. The script triggers PythonAnywhere's `/reload/` API and verifies `GET https://<PA_DOMAIN>/api/health` returns `{"status": "ok"}`.

---

## 5. Permanent Everyday Editing Workflow

Whenever you want to change or add features in the future:

```powershell
# 1. Edit code in VS Code, then run the automated test suite locally:
python -m pytest -o addopts="" -v

# 2. Stage, commit, and push to GitHub:
git add .
git commit -m "Describe your update"
git push origin main
```

GitHub Actions will test and update your **same permanent live URL** within ~45 seconds.

---

## 6. Paid Alternative: Render Web Service + Persistent Disk

If you later approve a paid persistent volume (~$7/month Starter Web Service + $0.25/GB/month disk):
1. Connect the GitHub repo as a **Render Web Service** (Python 3).
2. **Build Command:** `pip install -r requirements.txt`
3. **Start Command:** `gunicorn wsgi:application --workers 1 --threads 4 --bind 0.0.0.0:$PORT --timeout 60` (matches `Procfile`; keep `--workers 1` for SQLite).
4. Attach a **Persistent Disk** mounted at `/var/data`.
5. Set Environment Variables (`APP_ENV=production`, `SECRET_KEY`, `APP_PASSWORD_HASH`, `EXPENSES_DB_PATH=/var/data/expenses.db`).

---

## 7. Database Backup & Recovery

### Create a Safe Online Backup (Zero Downtime)
`scripts/backup_db.py` uses SQLite's native online backup API (`sqlite3.Connection.backup`) and runs `PRAGMA integrity_check` on the snapshot:

```bash
# Local backup (writes timestamped snapshot to ./backups/ and keeps latest 10):
python scripts/backup_db.py

# Production backup on PythonAnywhere (can also be added under the "Tasks" tab daily):
/home/<username>/.virtualenvs/expense-calc/bin/python /home/<username>/Personal-Expense-Calculator/scripts/backup_db.py \
  --source /home/<username>/data/expenses.db \
  --dest-dir /home/<username>/backups \
  --keep 14
```

You can download any snapshot from `/home/<username>/backups/` via the PythonAnywhere **Files** tab to keep an off-site copy on your PC.

### Restore a Backup
1. First back up the current file before replacing it:
   ```bash
   cp /home/<username>/data/expenses.db /home/<username>/backups/pre-restore.db
   ```
2. Copy the chosen verified backup into place and reload the web app:
   ```bash
   cp /home/<username>/backups/expenses-backup-<TIMESTAMP>.db /home/<username>/data/expenses.db
   ```
3. Click **Reload** in the PythonAnywhere **Web** tab and verify your records at `https://<username>.pythonanywhere.com`.
