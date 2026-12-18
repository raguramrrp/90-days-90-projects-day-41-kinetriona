# KINETRIONA — Testing & Verification Report

## Automated Test Suites

1. **Backend Integration & ML Tests (`tests/test_kinetriona_api_and_ml.py`)**
   - Command: `.venv\Scripts\python.exe -m pytest tests -v`
   - Covers: `/api/health`, `/api/dashboard`, JWT & RBAC role denial (`401`/`403`), machine/component/sensor registration, CSV/XLSX/REST ingestion validation & unit conversion, ML inference & connector failure honesty, alert & work-order state transitions, spare-part consumption, reliability KPIs, and CSV/XLSX/PDF report exports.
   - Isolated via `tests/conftest.py` using a temporary copy of the database.

2. **Frontend Unit & Component Tests (`frontend/src/test/App.test.tsx`)**
   - Command: `cd frontend && npm test`
   - Covers: `HealthGauge`, `StatusBadge`, `TelemetryChart` empty state, `LoginPage`.

3. **Playwright Full-Stack E2E & Responsive Verification (`scripts/verify_e2e_and_capture.py`)**
   - Command: `.venv\Scripts\python.exe scripts\verify_e2e_and_capture.py`
   - Verifies all 25 routes, interactive plant-map hotspot selection, UI authentication, 0 console/page/5xx errors, 0 forbidden placeholder terms, and 0 horizontal overflow across 8 viewports (`1920×1080`, `1536×1024`, `1440×900`, `1280×800`, `1024×768`, `768×1024`, `390×844`, `360×800`).
