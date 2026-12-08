"""Safe online SQLite backup utility using SQLite's native backup API.

Usage:
  python scripts/backup_db.py
  python scripts/backup_db.py --source /home/user/data/expenses.db --dest-dir /home/user/backups --keep 14
"""

from __future__ import annotations

import argparse
from contextlib import closing
import os
import sqlite3
from datetime import datetime, timezone
from pathlib import Path


def create_sqlite_backup(source_db: Path, dest_dir: Path, *, keep: int = 10) -> Path:
    if not source_db.exists():
        raise FileNotFoundError(f"Source database does not exist: {source_db}")

    dest_dir.mkdir(parents=True, exist_ok=True)
    timestamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    backup_path = dest_dir / f"expenses-backup-{timestamp}.db"
    counter = 1
    while backup_path.exists():
        backup_path = dest_dir / f"expenses-backup-{timestamp}-{counter}.db"
        counter += 1

    src_uri = f"file:{source_db.as_posix()}?mode=ro"
    with closing(sqlite3.connect(src_uri, uri=True, timeout=10.0)) as src_conn:
        with closing(sqlite3.connect(backup_path, timeout=10.0)) as dst_conn:
            src_conn.backup(dst_conn)

    with closing(sqlite3.connect(f"file:{backup_path.as_posix()}?mode=ro", uri=True)) as check_conn:
        integrity = check_conn.execute("PRAGMA integrity_check").fetchone()[0]
        if integrity != "ok":
            check_conn.close()
            backup_path.unlink(missing_ok=True)
            raise RuntimeError(f"Backup integrity check failed: {integrity}")

    if keep > 0:
        backups = sorted(
            dest_dir.glob("expenses-backup-*.db"),
            key=lambda p: (p.stat().st_mtime_ns, p.name),
        )
        for stale in backups[:-keep]:
            stale.unlink(missing_ok=True)

    return backup_path


def main() -> None:
    default_source = os.environ.get("EXPENSES_DB_PATH", "instance/expenses.db")
    parser = argparse.ArgumentParser(description="Create an atomic SQLite backup with integrity verification.")
    parser.add_argument("--source", default=default_source, help="Path to active SQLite database")
    parser.add_argument("--dest-dir", default="backups", help="Directory where timestamped backups are stored")
    parser.add_argument("--keep", type=int, default=10, help="Number of recent backups to retain (0 = unlimited)")
    args = parser.parse_args()

    created = create_sqlite_backup(Path(args.source), Path(args.dest_dir), keep=args.keep)
    print(f"backup_created={created}")


if __name__ == "__main__":
    main()
