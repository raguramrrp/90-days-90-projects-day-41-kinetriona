from __future__ import annotations

import io
import json
import math
import socket
from datetime import datetime, timedelta, timezone
from typing import Any
from urllib.parse import urlparse

import pandas as pd
from sqlalchemy.orm import Session

from app.models.assets import Machine
from app.models.sensors import ConnectorConfig, IngestionJob, Sensor, SensorReading
from app.services.alert_service import evaluate_sensor_and_prediction_alerts
from app.services.health_index import compute_machine_health
from app.services.ml_pipeline import run_machine_inference


# Physical unit normalization multipliers/offsets to canonical KINETRIONA units
UNIT_CONVERSIONS: dict[tuple[str, str], Any] = {
    ("F", "°C"): lambda v: (v - 32.0) * 5.0 / 9.0,
    ("°F", "°C"): lambda v: (v - 32.0) * 5.0 / 9.0,
    ("K", "°C"): lambda v: v - 273.15,
    ("psi", "bar"): lambda v: v * 0.0689476,
    ("kPa", "bar"): lambda v: v * 0.01,
    ("MPa", "bar"): lambda v: v * 10.0,
    ("m/s", "mm/s"): lambda v: v * 1000.0,
    ("mA", "A"): lambda v: v * 0.001,
}

# Physical sanity bounds per sensor_type
PHYSICAL_BOUNDS: dict[str, tuple[float, float]] = {
    "vibration": (0.0, 200.0),
    "bearing_temperature": (-40.0, 260.0),
    "motor_temperature": (-40.0, 260.0),
    "winding_temperature": (-40.0, 280.0),
    "ambient_temperature": (-50.0, 85.0),
    "motor_current": (0.0, 5000.0),
    "voltage": (0.0, 50000.0),
    "power": (0.0, 50000.0),
    "pressure": (-1.0, 500.0),
    "flow_rate": (0.0, 100000.0),
    "rpm": (0.0, 50000.0),
    "humidity": (0.0, 100.0),
}


def parse_tabular_or_json_upload(filename: str, raw_bytes: bytes) -> pd.DataFrame:
    lower = filename.lower()
    if lower.endswith(".csv"):
        if not raw_bytes.strip():
            raise ValueError("Uploaded CSV file is empty.")
        return pd.read_csv(io.BytesIO(raw_bytes))
    if lower.endswith(".xlsx") or lower.endswith(".xls"):
        return pd.read_excel(io.BytesIO(raw_bytes))
    if lower.endswith(".json"):
        payload = json.loads(raw_bytes.decode("utf-8"))
        if isinstance(payload, dict) and "readings" in payload:
            payload = payload["readings"]
        if not isinstance(payload, list) or not payload:
            raise ValueError("JSON payload must contain a non-empty list of readings.")
        return pd.DataFrame(payload)
    raise ValueError("Unsupported file format. Accepted formats: .csv, .xlsx, .json")


def ingest_dataframe_readings(
    db: Session,
    *,
    df: pd.DataFrame,
    source_type: str,
    source_name: str,
    submitted_by: int | None,
    column_map: dict[str, str] | None = None,
    default_sensor_code: str | None = None,
    run_ml_after: bool = True,
) -> IngestionJob:
    """
    Validate, normalize units, deduplicate, and persist sensor readings from a DataFrame.
    Logs rejected records with detailed reasons in IngestionJob.error_details.
    """
    job = IngestionJob(
        source_type=source_type,
        source_name=source_name,
        status="running",
        records_received=len(df),
        submitted_by=submitted_by,
    )
    db.add(job)
    db.flush()

    cmap = column_map or {}
    ts_col = cmap.get("timestamp", "timestamp")
    val_col = cmap.get("value", "value")
    sensor_col = cmap.get("sensor_code", "sensor_code")
    unit_col = cmap.get("unit", "unit")

    if ts_col not in df.columns or val_col not in df.columns:
        job.status = "failed"
        job.records_rejected = len(df)
        job.error_details = [
            {
                "row": 0,
                "reason": f"Missing required columns. Expected '{ts_col}' and '{val_col}', found {list(df.columns)}.",
            }
        ]
        job.completed_at = datetime.now(timezone.utc)
        db.commit()
        return job

    sensor_cache: dict[str, Sensor] = {s.sensor_code: s for s in db.query(Sensor).all()}
    errors: list[dict[str, Any]] = []
    accepted = 0
    touched_machines: dict[int, Machine] = {}
    now = datetime.now(timezone.utc)
    future_limit = now + timedelta(minutes=15)

    for idx, row in df.iterrows():
        row_num = int(idx) + 1
        s_code = str(row[sensor_col]).strip() if sensor_col in df.columns and pd.notna(row[sensor_col]) else default_sensor_code
        if not s_code or s_code not in sensor_cache:
            errors.append({"row": row_num, "reason": f"Unknown or missing sensor_code '{s_code}'"})
            continue

        sensor = sensor_cache[s_code]

        # Timestamp validation
        raw_ts = row[ts_col]
        if pd.isna(raw_ts):
            errors.append({"row": row_num, "sensor": s_code, "reason": "Missing timestamp"})
            continue
        try:
            ts = pd.to_datetime(raw_ts, utc=True).to_pydatetime()
        except Exception:
            errors.append({"row": row_num, "sensor": s_code, "reason": f"Invalid timestamp '{raw_ts}'"})
            continue

        if ts > future_limit:
            errors.append({"row": row_num, "sensor": s_code, "reason": f"Clock skew: timestamp {ts.isoformat()} is in the future"})
            continue

        # Numeric validation
        raw_val = row[val_col]
        try:
            val = float(raw_val)
            if math.isnan(val) or math.isinf(val):
                raise ValueError("NaN/Inf")
        except Exception:
            errors.append({"row": row_num, "sensor": s_code, "reason": f"Invalid numeric value '{raw_val}'"})
            continue

        # Unit validation & conversion
        if unit_col in df.columns and pd.notna(row[unit_col]):
            incoming_unit = str(row[unit_col]).strip()
            if incoming_unit != sensor.unit:
                conv = UNIT_CONVERSIONS.get((incoming_unit, sensor.unit))
                if conv is None:
                    errors.append(
                        {
                            "row": row_num,
                            "sensor": s_code,
                            "reason": f"Incompatible unit '{incoming_unit}' (expected '{sensor.unit}')",
                        }
                    )
                    continue
                val = float(conv(val))

        # Physical sanity range check
        bounds = PHYSICAL_BOUNDS.get(sensor.sensor_type)
        if bounds and not (bounds[0] <= val <= bounds[1]):
            errors.append(
                {
                    "row": row_num,
                    "sensor": s_code,
                    "reason": f"Out-of-range value {val:.3f} {sensor.unit} (valid physical bounds {bounds[0]}..{bounds[1]})",
                }
            )
            continue

        # Duplicate reading check
        dup = (
            db.query(SensorReading.id)
            .filter(SensorReading.sensor_id == sensor.id, SensorReading.timestamp == ts)
            .first()
        )
        if dup:
            errors.append({"row": row_num, "sensor": s_code, "reason": f"Duplicate timestamp {ts.isoformat()}"})
            continue

        reading = SensorReading(
            sensor_id=sensor.id,
            value=round(val, 4),
            timestamp=ts,
            quality_status="valid",
            source_reference=source_name,
        )
        db.add(reading)
        accepted += 1

        # Update sensor latest state if newer
        prev_ts = sensor.last_reading_at
        if prev_ts and prev_ts.tzinfo is None:
            prev_ts = prev_ts.replace(tzinfo=timezone.utc)
        if prev_ts is None or ts >= prev_ts:
            sensor.last_reading_at = ts
            sensor.last_value = round(val, 4)
            sensor.status = "online"
            sensor.data_quality_status = "valid"
            sensor.source_type = source_type

        if sensor.machine_id not in touched_machines:
            m = db.query(Machine).filter(Machine.id == sensor.machine_id).first()
            if m:
                touched_machines[m.id] = m

    job.records_accepted = accepted
    job.records_rejected = len(errors)
    job.error_details = errors[:100]
    job.status = "completed" if accepted > 0 or len(errors) == 0 else "completed_with_errors"
    if accepted == 0 and len(errors) > 0:
        job.status = "rejected"
    job.completed_at = datetime.now(timezone.utc)
    db.flush()

    if run_ml_after and accepted > 0:
        for machine in touched_machines.values():
            try:
                pred_res = run_machine_inference(db, machine, persist=True)
                pred_obj = (
                    db.query(machine.predictions.property.mapper.class_)
                    .filter_by(machine_id=machine.id)
                    .order_by(machine.predictions.property.mapper.class_.created_at.desc())
                    .first()
                )
                evaluate_sensor_and_prediction_alerts(db, machine, prediction=pred_obj)
            except Exception:
                pass
            compute_machine_health(db, machine, persist=True)

    db.commit()
    return job


def test_connector_connectivity(db: Session, connector: ConnectorConfig) -> ConnectorConfig:
    """
    Perform an authentic network/socket connection test to the configured industrial endpoint.
    Never marks a connector as connected unless the real handshake succeeds.
    """
    now = datetime.now(timezone.utc)
    connector.last_checked_at = now
    endpoint = (connector.endpoint or "").strip()

    if not endpoint:
        connector.connection_status = "disconnected"
        connector.last_error = "No endpoint host/URL configured."
        connector.updated_at = now
        db.commit()
        return connector

    host = endpoint
    port = 80
    try:
        if "://" in endpoint:
            parsed = urlparse(endpoint)
            host = parsed.hostname or ""
            if parsed.port:
                port = parsed.port
            elif parsed.scheme in ("mqtts", "https"):
                port = 443
            elif parsed.scheme == "mqtt":
                port = 1883
            elif parsed.scheme == "opc.tcp":
                port = 4840
        elif ":" in endpoint:
            h, p = endpoint.rsplit(":", 1)
            host = h
            port = int(p)
        elif connector.protocol == "mqtt":
            port = 1883
        elif connector.protocol == "modbus_tcp":
            port = 502
        elif connector.protocol == "opcua":
            port = 4840

        if not host:
            raise ValueError("Invalid endpoint hostname.")

        with socket.create_connection((host, port), timeout=2.5):
            connector.connection_status = "connected"
            connector.last_error = ""
    except Exception as exc:
        connector.connection_status = "disconnected"
        connector.last_error = f"Connection failed to {host}:{port} — {type(exc).__name__}: {exc}"

    connector.updated_at = now
    db.commit()
    return connector
