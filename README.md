# FinanceBook 100 — Daily Finance Collection Management System

Production-oriented daily finance collection management system for a single finance business owner.

## Architecture

- `backend/` — FastAPI, SQLAlchemy 2.x, Alembic, SQLite (WAL mode + FK enforcement), Argon2id auth, openpyxl, ReportLab
- `frontend/` — React, TypeScript, Vite, Tailwind CSS, TanStack Query, Recharts
- `deployment/` — Nginx HTTPS reverse proxy & systemd single-worker service

## Quick Start (Local)

### Backend
```powershell
cd backend
.\.venv\Scripts\alembic.exe upgrade head
.\.venv\Scripts\python.exe -m app.cli.setup_owner
.\.venv\Scripts\uvicorn.exe app.main:app --reload
```

### Frontend
```powershell
cd frontend
npm run dev
```

### Tests & Backup
```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -v
.\.venv\Scripts\python.exe -m app.cli.backup_db
```

## SQLite Operational Limits & PostgreSQL Migration Strategy

- SQLite with `WAL` mode and `busy_timeout=5000` handles single-owner and low-concurrency workloads reliably when deployed with `--workers 1`.
- If multi-user concurrent writes grow, update `DATABASE_URL` to PostgreSQL (`postgresql+psycopg://...`) and run `alembic upgrade head`.
