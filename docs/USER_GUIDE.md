# KINETRIONA — User Guide

## 1. Plant Map Dashboard (`/plant-map`)
- Use the top header selectors to filter by **Plant**, **Production Line**, and **Time Window** (`1h`, `6h`, `24h`, `7d`, `30d`, `Custom`).
- Click any equipment marker (`P-104`, `M-208`, `C-310`, `F-112`, etc.) to inspect its Health Index, Failure Probability trend, RUL estimate, likely fault, feature evidence, and 4-channel telemetry charts.
- Authorized administrators can click **Layout** on the plant canvas to reposition machine markers.

## 2. Asset & Sensor Workflows (`/assets`, `/sensors`)
- Register new machines, components, and sensors at `/asset-registration` or `/sensor-registration`.
- Open `/assets/:id` to view specifications, trigger **Run Failure Inference**, upload manuals, and inspect the chronological equipment lifecycle.
- Open `/sensors/:id` to zoom telemetry charts, inspect missing-data gaps, adjust warning/critical thresholds, and export CSV readings.

## 3. Data Ingestion & Gateways (`/data-ingestion`)
- Upload `.csv`, `.xlsx`, or `.json` files with custom column mapping (`timestamp`, `value`, `sensor_code`, `unit`).
- Configure MQTT, OPC UA, Modbus TCP, or CMMS endpoints and click **Test Connection** to run live TCP socket verification.

## 4. Alerts, Work Orders & Mobile Technician (`/alerts`, `/work-orders`, `/technician-workspace`)
- Investigate alerts, acknowledge/assign/resolve them, or escalate directly into a Work Order.
- Track work orders through the 10-state lifecycle (`draft` → `pending_approval` → `approved` → `scheduled` → `assigned` → `in_progress` → `completed` → `verified` → `closed`), logging labor, parts consumed, and inspection photos.
- Use `/technician-workspace` on mobile viewports for QR/tag lookup and explicit offline queueing.

## 5. Reliability Reports & ML Governance (`/reports`, `/models`)
- Inspect MTBF, MTTR, Availability, Downtime, and optional OEE, and export any of the 10 report types as CSV, XLSX, or PDF.
- Review model metrics, feature importance, train staged versions, and promote or roll back model versions at `/models`.
