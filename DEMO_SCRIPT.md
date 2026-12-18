# KINETRIONA — 90-Second Portfolio Demonstration Script

1. **0:00 – 0:20 | Industrial Control-Room Dashboard (`/plant-map`)**
   - Open `http://127.0.0.1:8041/plant-map`.
   - Highlight the dark industrial control-room aesthetic, plant/line/date-range selectors, status counts (`Healthy 12`, `Watch 3`, `Critical 1`), and interactive floor map (`UTILITIES`, `PUMP HOUSE`, `COMPRESSOR BAY`, `LINE 02`).
   - Click hotspot `M-208`, then click `P-104` to show the live inspection panel updating Health Index (`76/100`), Failure Probability sparkline, RUL window, `Bearing wear` diagnosis, key feature evidence, and 4 synchronized sensor charts.

2. **0:20 – 0:40 | Asset Profile & On-Demand ML Inference (`/assets/1`)**
   - Click `Open Full Asset Profile →` on `P-104`.
   - Click **Run Failure Inference** to execute live scikit-learn/XGBoost scoring against stored sensor trends and inspect the updated feature contributions, components, sensors, and lifecycle timeline.

3. **0:40 – 1:00 | Telemetry Ingestion & Data Validation (`/data-ingestion`)**
   - Navigate to `Ingestion`, upload `data/datasets/pump_telemetry_upload.csv`, and show real-time schema validation, accepted/rejected counts, and automatic alert evaluation.

4. **1:00 – 1:20 | Alerts, Work Order Lifecycle & Technician Mobile (`/alerts`, `/work-orders`, `/technician-workspace`)**
   - Open an active alert, click **Create Work Order**, approve/schedule/complete a task, and switch to `Technician` view (`390×844` mobile layout) to demonstrate QR asset lookup and offline sync queueing.

5. **1:20 – 1:30 | Reliability Analytics & ML Registry (`/reports`, `/models`)**
   - Show MTBF, MTTR, Availability, and export a PDF/Excel reliability report alongside benchmarked ML validation metrics on `/models`.
