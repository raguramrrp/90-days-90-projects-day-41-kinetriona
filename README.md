# KINETRIONA — Industrial Asset Reliability & Predictive Maintenance Platform

**KINETRIONA** is a full-stack industrial asset reliability, telemetry ingestion, predictive maintenance, and maintenance operations management platform engineered for manufacturing plants, rotating machinery fleets, and reliability engineering teams.

It unifies an interactive industrial plant-floor workspace, multi-protocol telemetry validation, scikit-learn / XGBoost failure prediction & anomaly detection models, configurable 0–100 Machine Health Indexing, deduplicated alerting, work-order lifecycle management, spare-parts inventory control, a mobile-first technician field workspace, and multi-format reliability reporting (CSV / Excel / PDF).

---

## Problem Statement & Motivation

Unplanned equipment downtime in pumps, motors, compressors, fans, and conveyors causes high maintenance costs, secondary mechanical damage, and production schedule disruptions. Traditional reactive or purely calendar-based maintenance either intervenes too late or replaces healthy components prematurely. KINETRIONA bridges live/batch industrial telemetry, machine learning fault diagnostics, and structured CMMS maintenance execution in a single decision-support platform.

## Objectives & Intended Users

- **Plant Managers**: Monitor plant-wide reliability KPIs (MTBF, MTTR, Availability, planned maintenance %), approve work orders, and track operational risk.
- **Reliability Engineers**: Analyze multi-sensor time-series trends, validate ML failure predictions and feature evidence, manage alert rules, and govern model promotions.
- **Maintenance Supervisors**: Schedule preventive/predictive tasks, assign technicians, verify completed repairs, and manage spare parts stock.
- **Field Technicians**: Scan asset codes, execute LOTO & inspection checklists, log repair hours, upload inspection photographs, and queue updates safely offline.
- **Administrators & Viewers**: Manage plant hierarchies, RBAC user accounts, industrial protocol endpoints, and audit logs.

---

## Key Features

- **Interactive 3D Bottling Plant Map (`/plant-map`)**: Light, high-contrast engineering interface across **15 ordered Zones (`ZONE 01`–`ZONE 15`)** and **139 industrial assets** (`Nellai Drinking Water Bottling Plant`, `NMP-01`) with connected piping/conveyors, continuous stage-wise PET bottle progression (`preform → empty → rinsed → filled → capped → labeled → coded → 6-pack`), pick-and-place palletizing robots, stretch-film pallet wrapper, full-aisle forklift shuttle, **Top Critical Component Warning** banner (`Focus in 3D` + `Inspect`), 4-channel telemetry charts, live plant stock counters, event timeline, and maintenance queue.
- **Bottling Operations & Control Console (`/process-monitoring`, `/production-analytics`)**: Coupled water-treatment & bottling mass balance, BIS IS 14543 / FSSAI configurable compliance limits, 139-machine status matrix, 22-fault injector, Emergency Stop latch/reset, real-time carried/dispatched stock (`WH-113` rack, `WH-114` forklift, `DP-115` dock), and production/energy analytics.
- **Complete Asset & Equipment Hierarchy**: `Plant → Production Area → Production Line → Machine → Component → Sensor`, dedicated 15-section asset profile pages, document/manual attachments, and chronological lifecycle timelines.
- **Sensor Monitoring & Data Ingestion**: CSV, XLSX, JSON, and REST ingestion with schema mapping, unit normalization (`psi → bar`, `°F/K → °C`, `m/s → mm/s`, `mA → A`), NaN/Inf/range/duplicate/clock-skew validation, gap-preserving charts, and diagnostic connectivity checks for MQTT, OPC UA, Modbus TCP, and CMMS/ERP endpoints.
- **Predictive Maintenance ML Engine**:
  - **Failure Classification**: Benchmarked 4 algorithms (`LogisticRegression`, `RandomForestClassifier`, `GradientBoostingClassifier`, `XGBClassifier`) on the **UCI AI4I 2020 Predictive Maintenance Dataset** (`10,000` records); `GradientBoostingClassifier` selected (**Accuracy `0.989`**, **F1 `0.8226`**, **ROC-AUC `0.9701`**, **PR-AUC `0.8746`**, **5-fold CV ROC-AUC `0.9791`**).
  - **Anomaly Detection**: `IsolationForest` trained on healthy baseline windows (**False Alarm Rate `0.0367`**).
  - **Remaining Useful Life (RUL)**: `XGBRegressor` trained on **NASA C-MAPSS FD001** using equipment-separated `GroupShuffleSplit` across 100 turbofan units (**MAE `11.6` cycles**, **RMSE `16.1` cycles**, **R² `0.8511`** on 20 unseen engines); runtime RUL is surfaced only when degradation trajectory sufficiency is satisfied.
- **Configurable Machine Health Index (0–100)**: Weighted calculation combining sensor deviation (`0.30`), ML failure risk (`0.35`), recent anomaly severity (`0.20`), and sensor data quality (`0.15`).
- **Alert & Work-Order Lifecycles**: Deduplication, cooldown windows, hysteresis rules, 6-state alert lifecycle, and 10-state RBAC-enforced work-order lifecycle with checklist tasks, labor logging, spare-part consumption, and inspection photo uploads.
- **Mobile Technician Workspace (`/technician-workspace`)**: Responsive mobile layout with asset QR/tag lookup and local offline queue that explicitly marks unsynchronized updates until synced.
- **Reliability Analytics & Exports**: MTBF, MTTR, Availability, OEE (computed only when production performance & quality yield metrics are provided), downtime, cost analysis, and 10 report templates exportable to **CSV**, **Excel (`.xlsx`)**, and **PDF**.

---

## Screenshots (`1920 × 1080`, 16:9 — Excluded from Git Tree)

> Per repository policy, `screenshots/` is listed in `.gitignore` so image binaries are **not** pushed into the repository tree. Drag and drop the 8 main `1920×1080` (16:9) PNGs from your local `screenshots/` folder into GitHub's README editor to attach them cleanly via GitHub media links:

1. **Plant Overview & 3D Map + Top Critical Component Warning** — `01_plant_overview_3d.png`
2. **Bottling Plant Operations & Control Console (15 Zones, Mass Balance & Live Stock)** — `02_operations_console.png`
3. **Zone 08: Rinsing, 10-Head Rotary Filling & Capping** — `03_zone08_filling_line.png`
4. **Zone 11: Carton Erector, Case Packer, Case Sealer & Robot Cell** — `04_zone11_packaging.png`
5. **Zones 12–14: Pallet Wrapper, Multi-Tier Rack & Forklift Shuttle Dispatch** — `05_zone13_14_dispatch.png`
6. **Asset Profile & Predictive Intelligence** — `06_asset_detail.png`
7. **Sensor Telemetry & Thresholds** — `07_sensor_telemetry.png`
8. **Reliability Analytics & Reports (MTBF, MTTR, Availability, Exports)** — `08_reliability_reports.png`

---

## Architecture Overview

```mermaid
flowchart LR
    UI["React + TypeScript + Tailwind + Recharts"] -->|REST & JWT / WebSocket| API["FastAPI Backend + RBAC"]
    API --> SVC["Services: Health Index, Ingestion, Alert Rules, Work Orders, Analytics"]
    API --> ML["ML Pipeline: scikit-learn, XGBoost, SciPy, Joblib"]
    SVC --> DB["SQLAlchemy 2.0 + Alembic (PostgreSQL / SQLite)"]
    ML --> ART["Model Artifacts (data/models/*.joblib)"]
    DS["UCI AI4I 2020 & NASA C-MAPSS FD001"] --> ML
```

---

## Technology Stack

- **Frontend**: React 18, TypeScript, Vite 5, Tailwind CSS 3, React Router 7, TanStack Query 5, Recharts 2, Lucide Icons
- **Backend**: Python 3.12, FastAPI, Pydantic v2, SQLAlchemy 2, Alembic, PyJWT, bcrypt, WebSockets
- **Database**: PostgreSQL 16+ (Docker / production) and SQLite WAL (zero-dependency Windows local execution)
- **Machine Learning & Reporting**: pandas, NumPy, scikit-learn, SciPy, XGBoost, Joblib, openpyxl, ReportLab
- **Testing & QA**: Pytest, Vitest, React Testing Library, Playwright

---

## Project Directory Structure

```text
90-days-90-projects-day-41-kinetriona/
├── backend/
│   ├── alembic/                  # Database migrations
│   ├── app/
│   │   ├── models/               # 30 relational & time-series ORM models
│   │   ├── routers/              # Auth, plants/dashboard, assets, sensors, ML, operations, reports
│   │   ├── services/             # Health index, ML pipeline, ingestion, alerts, work orders, analytics
│   │   ├── auth.py               # JWT & 6-role RBAC permissions
│   │   ├── config.py             # Environment settings
│   │   ├── database.py           # Engine & session management
│   │   └── main.py               # FastAPI entrypoint, WebSocket & SPA hosting
│   ├── alembic.ini
│   └── requirements.txt
├── frontend/
│   ├── public/assets/            # Bespoke industrial facility visualization
│   ├── src/
│   │   ├── api/                  # Fetch client & session storage
│   │   ├── components/           # AppLayout, TelemetryChart, HealthGauge, StatusBadge, WorkOrderModal
│   │   ├── context/              # Global plant/line/date-range/auth/WebSocket state
│   │   ├── pages/                # All 26 application routes
│   │   └── test/                 # Vitest component tests
│   ├── package.json
│   └── vite.config.ts
├── data/
│   ├── datasets/                 # UCI AI4I 2020, NASA C-MAPSS FD001, telemetry CSV batch
│   ├── models/                   # Trained .joblib artifacts
│   └── README.md
├── docs/                         # Architecture, User Guide, Testing, Development Notes, Troubleshooting
├── screenshots/                  # Verified application captures
├── scripts/
│   ├── train_and_seed.py         # ML training + database initialization
│   └── verify_e2e_and_capture.py # Playwright 25-route E2E, responsive & screenshot verification
├── tests/
│   ├── conftest.py               # Isolated test DB fixture
│   └── test_kinetriona_api_and_ml.py
├── .env.example
├── Dockerfile
├── docker-compose.yml
├── QUICKSTART.md
├── DEMO_SCRIPT.md
├── setup.bat
├── run.bat
└── test.bat
```

---

## Prerequisites

- **Windows 10/11**
- **Python 3.11 or 3.12** (`python --version`)
- **Node.js 18+ & npm** (`node --version`)
- Optional for containerized PostgreSQL deployment: **Docker Desktop / Docker Compose**

---

## Step-by-Step Windows Installation & Quick Start

1. **Run automated setup** (creates `.env` from `.env.example`, `.venv`, installs dependencies, runs Alembic migrations, trains ML models, initializes database, and builds the frontend):
   ```bat
   setup.bat
   ```
2. **Start the platform**:
   ```bat
   run.bat
   ```
3. **Open in browser**:
   - Application UI: `http://127.0.0.1:8041`
   - Interactive OpenAPI Docs: `http://127.0.0.1:8041/api/docs`

### Role Accounts (Local Baseline)

Default password for all seeded local operator roles: `Kinetriona#2026`
- `admin@kinetriona.io` (Administrator)
- `manager@kinetriona.io` (Plant Manager)
- `engineer@kinetriona.io` (Reliability Engineer)
- `supervisor@kinetriona.io` (Maintenance Supervisor)
- `tech@kinetriona.io` (Technician)
- `viewer@kinetriona.io` (Viewer)

---

## Environment Variables

Copy `.env.example` to `.env` to override defaults:

- `DATABASE_URL`: PostgreSQL (`postgresql+psycopg://user:pass@localhost:5432/kinetriona`) or SQLite (`sqlite:///./backend/kinetriona.db`)
- `SECRET_KEY`: Cryptographically random signing secret for JWT tokens
- `CORS_ORIGINS`: Comma-separated allowed origins
- `MAX_UPLOAD_SIZE_MB`: File upload ceiling (default `25`)
- `HEALTH_WEIGHT_*`: Configurable weights for Health Index scoring

---

## Testing Instructions & Verified Status

Run all automated suites on Windows:
```bat
test.bat
```

| Suite | Scope | Status |
|---|---|---|
| Backend Pytest (`tests/test_kinetriona_api_and_ml.py`) | 8 integration tests covering RBAC, asset/sensor CRUD, CSV/XLSX/REST ingestion validation, ML inference, connector diagnostics, alert & work-order lifecycles, KPIs/exports, 15-zone mass balance, 22 faults, E-Stop & forklift stock transfer | **PASS (8/8)** |
| Frontend Vitest (`frontend/src/test/App.test.tsx`) | 4 component tests covering `HealthGauge`, `StatusBadge`, `TelemetryChart`, `LoginPage` | **PASS (4/4)** |
| Playwright E2E (`scripts/verify_e2e_and_capture.py`) | 27 routes verified, Top Critical Warning & 3D orbit drag, 0 console/page/5xx/forbidden-term errors, 8 responsive viewports (`1920×1080` down to `360×800`) | **PASS (27/27 routes, 8/8 viewports)** |

---

## Docker Deployment

```bash
docker compose up --build
```
Starts PostgreSQL 16 + KINETRIONA on `http://localhost:8041`.

---

## Known Limitations & Security Considerations

- **Industrial Gateways (MQTT, OPC UA, Modbus TCP)**: Connector configuration and live TCP socket diagnostics are implemented, and connectors honestly report `disconnected` until pointed at an active broker/PLC on your network. Full streaming daemon subscribers for OPC UA / Modbus register polling require site-specific tag maps and credentials.
- **OEE Calculation**: OEE requires production throughput and quality yield inputs; when absent, KINETRIONA intentionally omits OEE rather than fabricating production numbers.
- **Decision-Support Boundary**: KINETRIONA does not issue write/control commands to plant PLCs or actuators; all maintenance actions require human authorization.
- **Production Hardening**: Replace the default `SECRET_KEY` and operator passwords before any network-exposed deployment, and run behind TLS with PostgreSQL.

---

## Learning Outcomes & Technical Skills

- **Full-Stack Architecture**: FastAPI, React 18, TypeScript, TanStack Query, SQLAlchemy 2.0, Alembic migrations, WebSockets.
- **Applied Industrial ML**: Imbalanced failure classification benchmarking, Isolation Forest anomaly detection, equipment-grouped RUL regression without leakage, feature contribution attribution.
- **Quality Assurance**: Pytest API/workflow tests, Vitest component testing, Playwright cross-viewport verification.

## License

MIT License — see [LICENSE](LICENSE).
