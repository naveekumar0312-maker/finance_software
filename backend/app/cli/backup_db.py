"""Online SQLite backup and integrity verification utility."""

from datetime import datetime
from pathlib import Path
import sqlite3
import sys

from app.core.config import get_settings


def backup_database(output_dir: str = "./backups") -> Path:
    settings = get_settings()
    if not settings.DATABASE_URL.startswith("sqlite:///"):
        print("Error: Backup utility only supports file-based SQLite.", file=sys.stderr)
        sys.exit(1)

    src_path = Path(settings.DATABASE_URL.removeprefix("sqlite:///")).resolve()
    if not src_path.exists():
        print(f"Error: Source database not found at {src_path}", file=sys.stderr)
        sys.exit(1)

    dest_dir = Path(output_dir).resolve()
    dest_dir.mkdir(parents=True, exist_ok=True)
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    dest_path = dest_dir / f"financebook100_{timestamp}.db"

    with sqlite3.connect(src_path) as src_conn:
        with sqlite3.connect(dest_path) as dest_conn:
            src_conn.backup(dest_conn)

    with sqlite3.connect(dest_path) as check_conn:
        result = check_conn.execute("PRAGMA integrity_check").fetchone()
        if not result or result[0] != "ok":
            print(f"Error: Backup integrity check failed: {result}", file=sys.stderr)
            sys.exit(1)

    print(f"Backup created and verified: {dest_path}")
    return dest_path


if __name__ == "__main__":
    backup_database()
