"""Zero-dependency GitHub Actions deployer for PythonAnywhere (Free or Paid tier).

Uploads tracked runtime application files via the official PythonAnywhere Files API,
never touches persistent SQLite databases or .env files, triggers a WSGI hot-reload,
and verifies GET /api/health over HTTPS.
"""

from __future__ import annotations

import json
import os
import subprocess
import sys
import urllib.error
import urllib.request
import uuid
from pathlib import Path

EXCLUDED_PREFIXES = (
    ".git/",
    ".github/",
    ".anima/",
    "backend/",
    "frontend/",
    "instance/",
    "backups/",
    "tests/",
    "__pycache__/",
    ".pytest_cache/",
    "node_modules/",
)

EXCLUDED_EXACT = {
    ".env",
    ".gitignore",
    "pytest.ini",
    "requirements-dev.txt",
}

EXCLUDED_SUFFIXES = (
    ".db",
    ".db-journal",
    ".db-wal",
    ".db-shm",
    ".bak",
    ".pyc",
    ".pyo",
    ".diff",
)


def is_deployable_path(rel_posix_path: str) -> bool:
    normalized = rel_posix_path.strip().replace("\\", "/")
    while normalized.startswith("./"):
        normalized = normalized[2:]
    normalized = normalized.lstrip("/")
    if not normalized:
        return False
    name = normalized.rsplit("/", 1)[-1]
    if normalized in EXCLUDED_EXACT or name in EXCLUDED_EXACT:
        return False
    if name.startswith(".env.") and name != ".env.example":
        return False
    if any(normalized.startswith(prefix) for prefix in EXCLUDED_PREFIXES):
        return False
    if any(normalized.endswith(suffix) for suffix in EXCLUDED_SUFFIXES):
        return False
    return True


def collect_deployable_files(repo_root: Path) -> list[str]:
    result = subprocess.run(
        ["git", "ls-files"],
        cwd=repo_root,
        check=True,
        capture_output=True,
        text=True,
    )
    candidates = [line.strip().replace("\\", "/") for line in result.stdout.splitlines()]
    return sorted(
        path
        for path in candidates
        if is_deployable_path(path) and (repo_root / path).is_file()
    )


def _encode_multipart_content(filename: str, data: bytes) -> tuple[bytes, str]:
    boundary = f"----PAUploadBoundary{uuid.uuid4().hex}"
    header = (
        f"--{boundary}\r\n"
        f'Content-Disposition: form-data; name="content"; filename="{filename}"\r\n'
        f"Content-Type: application/octet-stream\r\n\r\n"
    ).encode("utf-8")
    footer = f"\r\n--{boundary}--\r\n".encode("utf-8")
    return header + data + footer, f"multipart/form-data; boundary={boundary}"


def upload_file(
    *,
    host: str,
    username: str,
    token: str,
    remote_posix_path: str,
    local_file: Path,
) -> int:
    body, content_type = _encode_multipart_content(local_file.name, local_file.read_bytes())
    url = f"https://{host}/api/v0/user/{username}/files/path{remote_posix_path}"
    req = urllib.request.Request(
        url,
        data=body,
        method="POST",
        headers={
            "Authorization": f"Token {token}",
            "Content-Type": content_type,
        },
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        return resp.status


def reload_webapp(*, host: str, username: str, token: str, domain: str) -> int:
    url = f"https://{host}/api/v0/user/{username}/webapps/{domain}/reload/"
    req = urllib.request.Request(
        url,
        data=b"",
        method="POST",
        headers={"Authorization": f"Token {token}"},
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        return resp.status


def verify_live_health(domain: str) -> dict[str, object]:
    url = f"https://{domain}/api/health"
    req = urllib.request.Request(url, method="GET")
    with urllib.request.urlopen(req, timeout=30) as resp:
        payload = json.loads(resp.read().decode("utf-8"))
        if resp.status != 200 or payload.get("status") != "ok":
            raise RuntimeError(f"Unexpected health response ({resp.status}): {payload}")
        return payload


def main() -> int:
    token = os.environ.get("PA_API_TOKEN", "").strip()
    username = os.environ.get("PA_USERNAME", "").strip()
    domain = os.environ.get("PA_DOMAIN", "").strip()
    host = os.environ.get("PA_HOST", "www.pythonanywhere.com").strip() or "www.pythonanywhere.com"

    if not token or not username or not domain:
        print("ERROR: PA_API_TOKEN, PA_USERNAME, and PA_DOMAIN must be set.", file=sys.stderr)
        return 1

    remote_dir = (
        os.environ.get("PA_REMOTE_DIR", "").strip()
        or f"/home/{username}/Personal-Expense-Calculator"
    ).rstrip("/")

    repo_root = Path(__file__).resolve().parents[1]
    files = collect_deployable_files(repo_root)
    print(f"Uploading {len(files)} runtime files to {remote_dir} on {host}...")

    for rel_path in files:
        remote_path = f"{remote_dir}/{rel_path}"
        status = upload_file(
            host=host,
            username=username,
            token=token,
            remote_posix_path=remote_path,
            local_file=repo_root / rel_path,
        )
        if status not in (200, 201):
            raise RuntimeError(f"Upload failed for {rel_path}: HTTP {status}")
        print(f"  [{status}] {rel_path}")

    reload_status = reload_webapp(host=host, username=username, token=token, domain=domain)
    print(f"Reloaded {domain} (HTTP {reload_status})")

    health = verify_live_health(domain)
    print(f"Verified https://{domain}/api/health -> {health}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
