"""Production WSGI entrypoint for PythonAnywhere, Gunicorn, or uWSGI."""

from __future__ import annotations

import sys
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

try:
    from dotenv import load_dotenv

    load_dotenv(BASE_DIR / ".env", override=False)
except ImportError:
    pass

from app import app as application  # noqa: E402

__all__ = ["application"]
