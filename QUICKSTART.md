# KINETRIONA Quick Start Guide

## Option 1: One-Command Windows Batch Scripts

1. Open Command Prompt or PowerShell in `90-days-90-projects-day-41-kinetriona`.
2. Run setup:
   ```bat
   setup.bat
   ```
3. Launch the platform:
   ```bat
   run.bat
   ```
4. Open `http://127.0.0.1:8041` in your browser.

## Option 2: Manual Setup (Windows PowerShell)

```powershell
copy .env.example .env
python -m venv .venv
.\.venv\Scripts\pip.exe install -r backend\requirements.txt

cd backend
..\.venv\Scripts\alembic.exe upgrade head
cd ..

.\.venv\Scripts\python.exe scripts\train_and_seed.py

cd frontend
npm install
npm run build
cd ..

.\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8041
```

## Option 3: Running Frontend Dev Server Separately

In terminal 1 (Backend on port `8041`):
```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --reload --host 127.0.0.1 --port 8041
```

In terminal 2 (Vite dev server on port `5173`, proxying `/api` and `/ws` to `8041`):
```powershell
cd frontend
npm run dev
```

## Verification Tests

```bat
test.bat
```
