# KINETRIONA — Troubleshooting

## 1. Port 8041 Already in Use
- Run `netstat -ano | findstr :8041` and terminate any stale `uvicorn` process before running `run.bat`.

## 2. Database Migration or Schema Mismatch
- Ensure you run Alembic from inside `backend/`:
  ```bat
  cd backend
  ..\.venv\Scripts\alembic.exe upgrade head
  ```

## 3. Playwright Chromium Executable Not Found
- `scripts/verify_e2e_and_capture.py` automatically falls back to any cached `ms-playwright\chromium-*` binary or Microsoft Edge (`msedge`). To install Playwright's exact browser version:
  ```bat
  .\.venv\Scripts\playwright.exe install chromium
  ```

## 4. `401 Unauthorized` or `403 Forbidden` on Write Operations
- Sign in via `/login` using an account with the required role (`admin@kinetriona.io`, `engineer@kinetriona.io`, `supervisor@kinetriona.io`, etc.; default password `Kinetriona#2026`).
