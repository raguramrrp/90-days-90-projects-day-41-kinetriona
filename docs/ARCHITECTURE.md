# KINETRIONA — Architecture & Database Design

## Component Architecture

```mermaid
flowchart TD
    Browser["React 18 SPA (26 Routes)"] -->|"HTTP REST + JWT / WS"| FastAPI["FastAPI Application"]
    FastAPI --> Auth["auth.py (JWT + 6-Role RBAC)"]
    FastAPI --> Services["Domain Services"]
    Services --> Health["health_index.py (0-100 Weighted Score)"]
    Services --> ML["ml_pipeline.py (Classifier, IsolationForest, C-MAPSS RUL)"]
    Services --> Ingest["ingestion_service.py (CSV/XLSX/JSON/REST + TCP Probe)"]
    Services --> Ops["alert_service.py & work_order_service.py"]
    Services --> Rep["analytics_service.py & report_service.py"]
    Services --> DB[("SQLAlchemy 2.0 + Alembic\nPostgreSQL / SQLite WAL")]
```

## Database Tables (30 Tables)
- **Organization**: `users`, `plants`, `production_areas`, `production_lines`
- **Assets**: `machines`, `components`, `asset_documents`
- **Telemetry**: `sensors`, `sensor_readings` (indexed `(sensor_id, timestamp)`), `ingestion_jobs`, `connector_configs`
- **Predictive AI**: `model_versions`, `predictions`, `machine_health_history`, `anomaly_events`
- **Alerts & Rules**: `alerts`, `alert_history`, `alert_rules`
- **Maintenance**: `maintenance_plans`, `work_orders`, `work_order_tasks`, `work_order_labor`, `inspections`, `maintenance_history`
- **Inventory**: `suppliers`, `spare_parts`, `machine_part_compatibility`, `inventory_transactions`
- **Governance**: `audit_logs`, `notifications`, `system_settings`

## Key API Endpoint Groups
- `/api/auth/*`, `/api/users`
- `/api/plants`, `/api/production-areas`, `/api/production-lines`, `/api/dashboard`
- `/api/machines/*`, `/api/sensors/*`, `/api/ingestion/*`, `/api/connectors/*`
- `/api/ml/*`
- `/api/alerts/*`, `/api/alert-rules`, `/api/work-orders/*`, `/api/maintenance-plans`, `/api/maintenance-calendar`
- `/api/spare-parts/*`, `/api/suppliers`, `/api/reports/*`, `/api/notifications`, `/api/audit-logs`, `/api/settings/*`
- `/ws/telemetry` (WebSocket live broadcast + 25s heartbeat)
