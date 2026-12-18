from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy.orm import Session

from app.config import settings
from app.models.assets import Machine
from app.models.ml import AnomalyEvent, MachineHealthHistory, Prediction
from app.models.sensors import Sensor, SensorReading


def compute_machine_health(db: Session, machine: Machine, *, persist: bool = True) -> dict[str, Any]:
    """
    Calculate documented 0-100 Machine Health Index from measurable signals:
    - Sensor baseline deviation (default weight 0.30)
    - Latest ML failure probability (default weight 0.35)
    - Recent anomaly severity (default weight 0.20)
    - Sensor data quality & freshness (default weight 0.15)
    """
    sensors = db.query(Sensor).filter(Sensor.machine_id == machine.id).all()
    now = datetime.now(timezone.utc)
    stale_cutoff = now - timedelta(hours=24)

    if not sensors:
        result = {
            "health_index": None,
            "previous_health": None,
            "delta": None,
            "data_sufficiency": "unavailable",
            "operating_status": "offline",
            "contributing_factors": {
                "reason": "No sensors registered on this asset.",
                "weights": {
                    "sensor_condition": settings.HEALTH_WEIGHT_SENSOR,
                    "failure_risk": settings.HEALTH_WEIGHT_FAILURE_RISK,
                    "anomaly_severity": settings.HEALTH_WEIGHT_ANOMALY,
                    "data_quality": settings.HEALTH_WEIGHT_QUALITY,
                },
            },
        }
        return result

    online_count = 0
    valid_reading_count = 0
    sensor_scores: list[float] = []
    sensor_notes: list[str] = []

    for sensor in sensors:
        latest = (
            db.query(SensorReading)
            .filter(SensorReading.sensor_id == sensor.id)
            .order_by(SensorReading.timestamp.desc())
            .first()
        )
        if not latest:
            sensor_notes.append(f"{sensor.name}: no readings")
            continue

        ts = latest.timestamp
        if ts.tzinfo is None:
            ts = ts.replace(tzinfo=timezone.utc)

        if sensor.status != "offline" and ts >= stale_cutoff:
            online_count += 1
        if latest.quality_status == "valid":
            valid_reading_count += 1

        # Score sensor proximity to normal & threshold limits
        val = float(latest.value)
        score = 100.0
        if sensor.critical_threshold is not None and val >= sensor.critical_threshold:
            over_ratio = min(1.0, (val - sensor.critical_threshold) / max(1e-6, abs(sensor.critical_threshold) * 0.25))
            score = max(10.0, 40.0 - over_ratio * 30.0)
            sensor_notes.append(f"{sensor.name} at {val:.2f} {sensor.unit} (above critical {sensor.critical_threshold})")
        elif sensor.warning_threshold is not None and val >= sensor.warning_threshold:
            span = max(1e-6, (sensor.critical_threshold or sensor.warning_threshold * 1.2) - sensor.warning_threshold)
            frac = min(1.0, (val - sensor.warning_threshold) / span)
            score = 75.0 - frac * 35.0
            sensor_notes.append(f"{sensor.name} at {val:.2f} {sensor.unit} (above warning {sensor.warning_threshold})")
        elif sensor.normal_min is not None and sensor.normal_max is not None:
            mid = (sensor.normal_min + sensor.normal_max) / 2.0
            half = max(1e-6, (sensor.normal_max - sensor.normal_min) / 2.0)
            norm_dev = abs(val - mid) / half
            if norm_dev <= 1.0:
                score = 100.0 - norm_dev * 12.0
            else:
                score = max(45.0, 88.0 - (norm_dev - 1.0) * 18.0)
                sensor_notes.append(f"{sensor.name} deviating from baseline ({val:.2f} {sensor.unit})")
        sensor_scores.append(score)

    if not sensor_scores:
        return {
            "health_index": None,
            "previous_health": None,
            "delta": None,
            "data_sufficiency": "unavailable",
            "operating_status": "offline",
            "contributing_factors": {
                "reason": "Registered sensors have no recorded measurements.",
            },
        }

    sensor_component = sum(sensor_scores) / len(sensor_scores)
    quality_ratio = valid_reading_count / len(sensors)
    freshness_ratio = online_count / len(sensors)
    quality_component = ((quality_ratio * 0.6) + (freshness_ratio * 0.4)) * 100.0

    latest_pred = (
        db.query(Prediction)
        .filter(Prediction.machine_id == machine.id)
        .order_by(Prediction.created_at.desc())
        .first()
    )
    failure_prob = float(latest_pred.failure_probability) if latest_pred else 0.15
    failure_component = (1.0 - min(1.0, max(0.0, failure_prob))) * 100.0

    recent_anomalies = (
        db.query(AnomalyEvent)
        .filter(AnomalyEvent.machine_id == machine.id, AnomalyEvent.detected_at >= stale_cutoff)
        .all()
    )
    anomaly_penalty = 0.0
    for ev in recent_anomalies:
        if ev.severity == "critical":
            anomaly_penalty += 22.0
        elif ev.severity in ("warning", "high"):
            anomaly_penalty += 11.0
        else:
            anomaly_penalty += 5.0
    anomaly_component = max(0.0, 100.0 - min(90.0, anomaly_penalty))

    w_s = settings.HEALTH_WEIGHT_SENSOR
    w_f = settings.HEALTH_WEIGHT_FAILURE_RISK
    w_a = settings.HEALTH_WEIGHT_ANOMALY
    w_q = settings.HEALTH_WEIGHT_QUALITY
    total_w = max(1e-6, w_s + w_f + w_a + w_q)

    health_index = round(
        (
            sensor_component * w_s
            + failure_component * w_f
            + anomaly_component * w_a
            + quality_component * w_q
        )
        / total_w,
        1,
    )

    if online_count == 0:
        sufficiency = "low_confidence"
    elif len(sensor_scores) < len(sensors):
        sufficiency = "partial"
    else:
        sufficiency = "sufficient"

    # Determine consistent operating status
    if all(s.status == "offline" for s in sensors):
        op_status = "offline"
    elif health_index < 45.0 or failure_prob >= 0.78:
        op_status = "critical"
    elif health_index < 75.0 or failure_prob >= 0.55:
        op_status = "degrading"
    elif health_index < 86.0 or failure_prob >= 0.30:
        op_status = "watch"
    else:
        op_status = "healthy"

    prev_entry = (
        db.query(MachineHealthHistory)
        .filter(MachineHealthHistory.machine_id == machine.id)
        .order_by(MachineHealthHistory.calculated_at.desc())
        .first()
    )
    prev_val = float(prev_entry.health_index) if prev_entry else None
    delta = round(health_index - prev_val, 1) if prev_val is not None else None

    factors = {
        "sensor_condition_score": round(sensor_component, 1),
        "failure_risk_score": round(failure_component, 1),
        "anomaly_severity_score": round(anomaly_component, 1),
        "data_quality_score": round(quality_component, 1),
        "failure_probability": round(failure_prob, 3),
        "recent_anomaly_count": len(recent_anomalies),
        "online_sensors": online_count,
        "total_sensors": len(sensors),
        "notes": sensor_notes[:5],
        "weights": {
            "sensor_condition": w_s,
            "failure_risk": w_f,
            "anomaly_severity": w_a,
            "data_quality": w_q,
        },
    }

    if persist:
        machine.operating_status = op_status
        db.add(
            MachineHealthHistory(
                machine_id=machine.id,
                health_index=health_index,
                previous_health=prev_val,
                data_sufficiency=sufficiency,
                contributing_factors=factors,
            )
        )
        db.flush()

    return {
        "health_index": health_index,
        "previous_health": prev_val,
        "delta": delta,
        "data_sufficiency": sufficiency,
        "operating_status": op_status,
        "contributing_factors": factors,
    }
