from __future__ import annotations

import csv
import io
import json
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Optional

import pandas as pd
from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, Query, Response, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.auth import get_current_user, require_permission
from app.config import settings
from app.database import get_db
from app.models.assets import Machine
from app.models.org import User
from app.models.sensors import ConnectorConfig, IngestionJob, Sensor, SensorReading
from app.services.audit import record_audit
from app.services.ingestion_service import (
    ingest_dataframe_readings,
    parse_tabular_or_json_upload,
    test_connector_connectivity,
)
from app.services.realtime import broadcast_sync

router = APIRouter(tags=["sensors-ingestion"])


class SensorCreate(BaseModel):
    machine_id: int
    component_id: Optional[int] = None
    sensor_code: str = Field(min_length=2, max_length=64)
    name: str = Field(min_length=2, max_length=160)
    sensor_type: str = Field(min_length=2, max_length=64)
    unit: str = Field(min_length=1, max_length=32)
    sampling_interval: int = 60
    normal_min: Optional[float] = None
    normal_max: Optional[float] = None
    warning_threshold: Optional[float] = None
    critical_threshold: Optional[float] = None
    source_type: str = "rest_api"
    calibration_date: Optional[date] = None


class SensorUpdate(BaseModel):
    name: Optional[str] = None
    warning_threshold: Optional[float] = None
    critical_threshold: Optional[float] = None
    normal_min: Optional[float] = None
    normal_max: Optional[float] = None
    status: Optional[str] = None
    sampling_interval: Optional[int] = None


class RestReadingItem(BaseModel):
    sensor_code: str
    timestamp: str
    value: float
    unit: Optional[str] = None


class RestIngestionPayload(BaseModel):
    source_name: str = "rest_api_stream"
    readings: list[RestReadingItem] = Field(min_length=1)
    run_ml_after: bool = True


class ConnectorPayload(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    protocol: str
    endpoint: str = ""
    config_json: Optional[dict[str, Any]] = None
    enabled: bool = False


def _compute_sensor_stats(sensor: Sensor, readings: list[SensorReading]) -> dict[str, Any]:
    now = datetime.now(timezone.utc)
    if not readings:
        return {
            "current_value": sensor.last_value,
            "previous_value": None,
            "min": None,
            "max": None,
            "average": None,
            "trend_delta": None,
            "gap_count": 0,
            "freshness_status": "no_data",
        }
    vals = [float(r.value) for r in readings]
    current_val = vals[-1]
    prev_val = vals[-2] if len(vals) >= 2 else None
    trend_delta = round(current_val - prev_val, 3) if prev_val is not None else None

    gap_count = 0
    max_allowed_gap = max(120, sensor.sampling_interval * 2.5)
    for i in range(1, len(readings)):
        t1 = readings[i - 1].timestamp
        t2 = readings[i].timestamp
        if t1.tzinfo is None:
            t1 = t1.replace(tzinfo=timezone.utc)
        if t2.tzinfo is None:
            t2 = t2.replace(tzinfo=timezone.utc)
        if (t2 - t1).total_seconds() > max_allowed_gap:
            gap_count += 1

    latest_ts = readings[-1].timestamp
    if latest_ts.tzinfo is None:
        latest_ts = latest_ts.replace(tzinfo=timezone.utc)
    age_mins = (now - latest_ts).total_seconds() / 60.0
    if sensor.status == "offline":
        freshness = "offline"
    elif age_mins > max(60.0, sensor.sampling_interval * 5 / 60.0):
        freshness = "stale"
    else:
        freshness = "fresh"

    return {
        "current_value": round(current_val, 3),
        "previous_value": round(prev_val, 3) if prev_val is not None else None,
        "min": round(min(vals), 3),
        "max": round(max(vals), 3),
        "average": round(sum(vals) / len(vals), 3),
        "trend_delta": trend_delta,
        "gap_count": gap_count,
        "freshness_status": freshness,
    }


@router.get("/api/sensors")
def list_sensors(
    machine_id: Optional[int] = None,
    sensor_type: Optional[str] = None,
    status: Optional[str] = None,
    db: Session = Depends(get_db),
):
    q = db.query(Sensor)
    if machine_id is not None:
        q = q.filter(Sensor.machine_id == machine_id)
    if sensor_type:
        q = q.filter(Sensor.sensor_type == sensor_type)
    if status:
        q = q.filter(Sensor.status == status)
    sensors = q.order_by(Sensor.sensor_code.asc()).all()
    m_map = {m.id: m for m in db.query(Machine).all()}

    out = []
    for s in sensors:
        m = m_map.get(s.machine_id)
        out.append(
            {
                "id": s.id,
                "machine_id": s.machine_id,
                "asset_code": m.asset_code if m else "",
                "machine_name": m.name if m else "",
                "component_id": s.component_id,
                "sensor_code": s.sensor_code,
                "name": s.name,
                "sensor_type": s.sensor_type,
                "unit": s.unit,
                "sampling_interval": s.sampling_interval,
                "normal_min": s.normal_min,
                "normal_max": s.normal_max,
                "warning_threshold": s.warning_threshold,
                "critical_threshold": s.critical_threshold,
                "status": s.status,
                "source_type": s.source_type,
                "calibration_date": s.calibration_date.isoformat() if s.calibration_date else None,
                "last_value": s.last_value,
                "last_reading_at": s.last_reading_at.isoformat() if s.last_reading_at else None,
                "data_quality_status": s.data_quality_status,
            }
        )
    return out


@router.post("/api/sensors", status_code=201)
def create_sensor(
    payload: SensorCreate,
    current_user: User = Depends(require_permission("sensors:write")),
    db: Session = Depends(get_db),
):
    if not db.query(Machine).filter(Machine.id == payload.machine_id).first():
        raise HTTPException(status_code=404, detail="Machine not found.")
    if db.query(Sensor).filter(Sensor.sensor_code == payload.sensor_code.strip()).first():
        raise HTTPException(status_code=409, detail=f"Sensor code '{payload.sensor_code}' already exists.")
    data = payload.model_dump()
    data["sensor_code"] = data["sensor_code"].strip().upper()
    sensor = Sensor(**data)
    db.add(sensor)
    db.flush()
    record_audit(db, user_id=current_user.id, action="sensor_registered", entity_type="sensor", entity_id=sensor.id)
    db.commit()
    db.refresh(sensor)
    return {"id": sensor.id, "sensor_code": sensor.sensor_code, "name": sensor.name}


@router.patch("/api/sensors/{sensor_id}")
def update_sensor(
    sensor_id: int,
    payload: SensorUpdate,
    current_user: User = Depends(require_permission("sensors:write")),
    db: Session = Depends(get_db),
):
    s = db.query(Sensor).filter(Sensor.id == sensor_id).first()
    if not s:
        raise HTTPException(status_code=404, detail="Sensor not found.")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(s, k, v)
    record_audit(db, user_id=current_user.id, action="sensor_updated", entity_type="sensor", entity_id=s.id)
    db.commit()
    return {"id": s.id, "status": s.status}


@router.get("/api/sensors/{sensor_id}")
def get_sensor_detail(
    sensor_id: int,
    range_key: str = Query("24h"),
    start_iso: Optional[str] = None,
    end_iso: Optional[str] = None,
    db: Session = Depends(get_db),
):
    s = db.query(Sensor).filter(Sensor.id == sensor_id).first()
    if not s:
        raise HTTPException(status_code=404, detail="Sensor not found.")
    m = db.query(Machine).filter(Machine.id == s.machine_id).first()

    now = datetime.now(timezone.utc)
    hours_map = {"1h": 1, "6h": 6, "24h": 24, "7d": 168, "30d": 720}
    if start_iso and end_iso:
        window_start = datetime.fromisoformat(start_iso.replace("Z", "+00:00"))
        window_end = datetime.fromisoformat(end_iso.replace("Z", "+00:00"))
    else:
        window_start = now - timedelta(hours=hours_map.get(range_key, 24))
        window_end = now

    readings = (
        db.query(SensorReading)
        .filter(
            SensorReading.sensor_id == s.id,
            SensorReading.timestamp >= window_start,
            SensorReading.timestamp <= window_end,
        )
        .order_by(SensorReading.timestamp.asc())
        .all()
    )
    if not readings and not (start_iso and end_iso):
        latest_r = (
            db.query(SensorReading)
            .filter(SensorReading.sensor_id == s.id)
            .order_by(SensorReading.timestamp.desc())
            .first()
        )
        if latest_r:
            anchor_end = latest_r.timestamp if latest_r.timestamp.tzinfo else latest_r.timestamp.replace(tzinfo=timezone.utc)
            anchor_start = anchor_end - timedelta(hours=hours_map.get(range_key, 24))
            readings = (
                db.query(SensorReading)
                .filter(
                    SensorReading.sensor_id == s.id,
                    SensorReading.timestamp >= anchor_start,
                    SensorReading.timestamp <= anchor_end,
                )
                .order_by(SensorReading.timestamp.asc())
                .all()
            )
    stats = _compute_sensor_stats(s, readings)

    # Insert explicit null gap markers if gap exceeds 3x sampling interval so chart shows gaps accurately
    chart_points: list[dict[str, Any]] = []
    gap_threshold = max(300, s.sampling_interval * 3)
    for idx, r in enumerate(readings):
        if idx > 0:
            t_prev = readings[idx - 1].timestamp
            t_curr = r.timestamp
            if t_prev.tzinfo is None:
                t_prev = t_prev.replace(tzinfo=timezone.utc)
            if t_curr.tzinfo is None:
                t_curr = t_curr.replace(tzinfo=timezone.utc)
            if (t_curr - t_prev).total_seconds() > gap_threshold:
                mid_ts = t_prev + (t_curr - t_prev) / 2
                chart_points.append({"timestamp": mid_ts.isoformat(), "value": None, "quality_status": "missing_gap"})
        chart_points.append(
            {
                "timestamp": r.timestamp.isoformat(),
                "value": round(float(r.value), 3),
                "quality_status": r.quality_status,
                "source_reference": r.source_reference,
            }
        )

    return {
        "sensor": {
            "id": s.id,
            "machine_id": s.machine_id,
            "asset_code": m.asset_code if m else "",
            "machine_name": m.name if m else "",
            "sensor_code": s.sensor_code,
            "name": s.name,
            "sensor_type": s.sensor_type,
            "unit": s.unit,
            "mount_location": s.mount_location,
            "sampling_interval": s.sampling_interval,
            "normal_min": s.normal_min,
            "normal_max": s.normal_max,
            "warning_threshold": s.warning_threshold,
            "critical_threshold": s.critical_threshold,
            "status": s.status,
            "source_type": s.source_type,
            "calibration_date": s.calibration_date.isoformat() if s.calibration_date else None,
            "data_quality_status": s.data_quality_status,
        },
        "stats": stats,
        "points": chart_points,
    }


@router.get("/api/sensors/{sensor_id}/export")
def export_sensor_csv(sensor_id: int, db: Session = Depends(get_db)):
    s = db.query(Sensor).filter(Sensor.id == sensor_id).first()
    if not s:
        raise HTTPException(status_code=404, detail="Sensor not found.")
    readings = (
        db.query(SensorReading)
        .filter(SensorReading.sensor_id == s.id)
        .order_by(SensorReading.timestamp.asc())
        .all()
    )
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["sensor_code", "timestamp", "value", "unit", "quality_status", "source_reference"])
    for r in readings:
        writer.writerow([s.sensor_code, r.timestamp.isoformat(), r.value, s.unit, r.quality_status, r.source_reference])
    return Response(
        content=buf.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{s.sensor_code}_readings.csv"'},
    )


@router.post("/api/ingestion/upload")
def upload_sensor_file(
    file: UploadFile = File(...),
    column_map_json: str = Form("{}"),
    default_sensor_code: Optional[str] = Form(None),
    run_ml_after: bool = Form(True),
    current_user: User = Depends(require_permission("ingestion:write")),
    db: Session = Depends(get_db),
):
    raw = file.file.read()
    if len(raw) > settings.max_upload_bytes:
        raise HTTPException(status_code=413, detail=f"Upload exceeds {settings.MAX_UPLOAD_SIZE_MB} MB limit.")
    try:
        column_map = json.loads(column_map_json) if column_map_json else {}
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Invalid column_map_json.") from exc

    try:
        df = parse_tabular_or_json_upload(file.filename or "upload.csv", raw)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    ext = Path(file.filename or ".csv").suffix.lower().lstrip(".") or "csv"
    job = ingest_dataframe_readings(
        db,
        df=df,
        source_type=ext,
        source_name=file.filename or "uploaded_file",
        submitted_by=current_user.id,
        column_map=column_map,
        default_sensor_code=default_sensor_code,
        run_ml_after=run_ml_after,
    )
    record_audit(
        db,
        user_id=current_user.id,
        action="ingestion_upload",
        entity_type="ingestion_job",
        entity_id=job.id,
        details={"accepted": job.records_accepted, "rejected": job.records_rejected},
    )
    db.commit()
    broadcast_sync("telemetry_ingested", {"job_id": job.id, "accepted": job.records_accepted})
    return {
        "id": job.id,
        "source_type": job.source_type,
        "source_name": job.source_name,
        "status": job.status,
        "records_received": job.records_received,
        "records_accepted": job.records_accepted,
        "records_rejected": job.records_rejected,
        "error_details": job.error_details or [],
    }


@router.post("/api/ingestion/rest")
def ingest_rest_readings(
    payload: RestIngestionPayload,
    current_user: User = Depends(require_permission("ingestion:write")),
    db: Session = Depends(get_db),
):
    df = pd.DataFrame([r.model_dump() for r in payload.readings])
    job = ingest_dataframe_readings(
        db,
        df=df,
        source_type="rest_api",
        source_name=payload.source_name,
        submitted_by=current_user.id,
        run_ml_after=payload.run_ml_after,
    )
    broadcast_sync("telemetry_ingested", {"job_id": job.id, "accepted": job.records_accepted})
    return {
        "id": job.id,
        "status": job.status,
        "records_received": job.records_received,
        "records_accepted": job.records_accepted,
        "records_rejected": job.records_rejected,
        "error_details": job.error_details or [],
    }


@router.get("/api/ingestion/jobs")
def list_ingestion_jobs(db: Session = Depends(get_db)):
    jobs = db.query(IngestionJob).order_by(IngestionJob.started_at.desc()).limit(50).all()
    return [
        {
            "id": j.id,
            "source_type": j.source_type,
            "source_name": j.source_name,
            "status": j.status,
            "records_received": j.records_received,
            "records_accepted": j.records_accepted,
            "records_rejected": j.records_rejected,
            "error_details": j.error_details or [],
            "started_at": j.started_at.isoformat(),
            "completed_at": j.completed_at.isoformat() if j.completed_at else None,
        }
        for j in jobs
    ]


@router.get("/api/connectors")
def list_connectors(db: Session = Depends(get_db)):
    conns = db.query(ConnectorConfig).order_by(ConnectorConfig.id.asc()).all()
    return [
        {
            "id": c.id,
            "name": c.name,
            "protocol": c.protocol,
            "endpoint": c.endpoint,
            "config_json": c.config_json or {},
            "enabled": c.enabled,
            "connection_status": c.connection_status,
            "last_checked_at": c.last_checked_at.isoformat() if c.last_checked_at else None,
            "last_error": c.last_error,
        }
        for c in conns
    ]


@router.post("/api/connectors", status_code=201)
def upsert_connector(
    payload: ConnectorPayload,
    current_user: User = Depends(require_permission("settings:manage")),
    db: Session = Depends(get_db),
):
    conn = db.query(ConnectorConfig).filter(ConnectorConfig.name == payload.name.strip()).first()
    if conn:
        conn.protocol = payload.protocol
        conn.endpoint = payload.endpoint.strip()
        conn.config_json = payload.config_json
        conn.enabled = payload.enabled
    else:
        conn = ConnectorConfig(
            name=payload.name.strip(),
            protocol=payload.protocol,
            endpoint=payload.endpoint.strip(),
            config_json=payload.config_json,
            enabled=payload.enabled,
            connection_status="disconnected",
        )
        db.add(conn)
    db.flush()
    record_audit(db, user_id=current_user.id, action="connector_configured", entity_type="connector", entity_id=conn.id)
    db.commit()
    db.refresh(conn)
    return {"id": conn.id, "name": conn.name, "connection_status": conn.connection_status}


@router.post("/api/connectors/{connector_id}/test")
def test_connector(
    connector_id: int,
    current_user: User = Depends(require_permission("settings:manage")),
    db: Session = Depends(get_db),
):
    conn = db.query(ConnectorConfig).filter(ConnectorConfig.id == connector_id).first()
    if not conn:
        raise HTTPException(status_code=404, detail="Connector not found.")
    updated = test_connector_connectivity(db, conn)
    return {
        "id": updated.id,
        "connection_status": updated.connection_status,
        "last_checked_at": updated.last_checked_at.isoformat() if updated.last_checked_at else None,
        "last_error": updated.last_error,
    }
