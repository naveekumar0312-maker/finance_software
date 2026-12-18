"""Secure CLI command to create or reset the single owner account."""

import getpass
import os
import sys

from app.core.security import hash_password
from app.db.session import SessionLocal
from app.models.owner import Owner


def setup_owner() -> None:
    username = os.environ.get("OWNER_USERNAME", "").strip()
    full_name = os.environ.get("OWNER_FULL_NAME", "").strip()
    password = os.environ.get("OWNER_PASSWORD", "")

    if not username:
        username = input("Owner username [owner]: ").strip() or "owner"
    if not full_name:
        full_name = input("Owner full name [Business Owner]: ").strip() or "Business Owner"
    if not password:
        password = getpass.getpass("Owner password (min 8 chars): ")
        confirm = getpass.getpass("Confirm password: ")
        if password != confirm:
            print("Error: Passwords do not match.", file=sys.stderr)
            sys.exit(1)

    if len(password) < 8:
        print("Error: Password must be at least 8 characters long.", file=sys.stderr)
        sys.exit(1)

    db = SessionLocal()
    try:
        existing = db.query(Owner).filter(Owner.username == username).first()
        if existing:
            print(f"Owner '{username}' already exists (id={existing.id}).")
            return

        owner = Owner(
            username=username,
            full_name=full_name,
            password_hash=hash_password(password),
            is_active=True,
        )
        db.add(owner)
        db.commit()
        db.refresh(owner)
        print(f"Owner '{owner.username}' created successfully (id={owner.id}).")
    finally:
        db.close()


if __name__ == "__main__":
    setup_owner()
