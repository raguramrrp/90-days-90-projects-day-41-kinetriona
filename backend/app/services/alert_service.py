from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy.orm import Session

from app.models.alerts import Alert, AlertHistory, AlertRule
from app.models.assets import Machine
from app.models.ml import Prediction
from app.models.org import User
from app.models.sensors import Sensor, SensorReading
from app.services.audit import notify_users


ALLOWED_ALERT_TRANSITIONS: dict[str, set[str]] = {
    "new": {"acknowledged", "assigned", "investigating", "resolved", "closed"},
    "acknowledged": {"assigned", "investigating", "resolved", "closed"},
    "assigned": {"investigating", "resolved", "closed"},
    "investigating": {"assigned", "resolved", "closed"},
    "resolved": {"closed", "investigating"},
    "closed": set(),
}


def _next_alert_code(db: Session) -> str:
    last = db.query(Alert).order_by(Alert.id.desc()).first()
    seq = (last.id + 1) if last else 1
    return f"ALT-{seq:05d}"


def evaluate_sensor_and_prediction_alerts(
    db: Session,
    machine: Machine,
    *,
    prediction: Prediction | None = None,
) -> list[Alert]:
    """
    Evaluate sensor thresholds, configured AlertRules, and failure risk predictions
    with deduplication, cooldown windows, and hysteresis.
    """
    created_or_updated: list[Alert] = []
    now = datetime.now(timezone.utc)
    sensors = db.query(Sensor).filter(Sensor.machine_id == machine.id).all()
    rules = db.query(AlertRule).filter(AlertRule.enabled.is_(True)).all()

    engineers = [
        u.id
        for u in db.query(User)
        .filter(User.role.in_(["administrator", "reliability_engineer", "maintenance_supervisor"]), User.active.is_(True))
        .all()
    ]

    for sensor in sensors:
        latest = (
            db.query(SensorReading)
            .filter(SensorReading.sensor_id == sensor.id)
            .order_by(SensorReading.timestamp.desc())
            .first()
        )
        if not latest:
            continue

        val = float(latest.value)
        severity: str | None = None
        alert_type = "sensor_threshold_breach"
        title = ""
        expected = ""

        if sensor.critical_threshold is not None and val >= sensor.critical_threshold:
            severity = "critical"
            alert_type = f"{sensor.sensor_type}_critical"
            title = f"{sensor.name} critical threshold exceeded ({val:.2f} {sensor.unit})"
            expected = f"< {sensor.critical_threshold:.2f} {sensor.unit}"
        elif sensor.warning_threshold is not None and val >= sensor.warning_threshold:
            severity = "warning"
            alert_type = f"{sensor.sensor_type}_warning"
            title = f"{sensor.name} warning threshold exceeded ({val:.2f} {sensor.unit})"
            expected = f"< {sensor.warning_threshold:.2f} {sensor.unit}"

        # Check matching custom AlertRules
        cooldown_mins = 30
        for rule in rules:
            if rule.sensor_type != sensor.sensor_type:
                continue
            if rule.machine_type and rule.machine_type != machine.machine_type:
                continue
            cooldown_mins = rule.cooldown_minutes
            triggered = False
            if rule.condition_operator == "gt" and val > rule.threshold_value:
                triggered = True
            elif rule.condition_operator == "lt" and val < rule.threshold_value:
                triggered = True
            if triggered:
                severity = rule.severity
                title = f"{rule.name}: {sensor.name} at {val:.2f} {sensor.unit}"
                expected = f"{rule.condition_operator} {rule.threshold_value} {sensor.unit}"

        if not severity:
            continue

        # Deduplication & cooldown check against open alerts for same machine+sensor+type
        cooldown_cutoff = now - timedelta(minutes=cooldown_mins)
        existing = (
            db.query(Alert)
            .filter(
                Alert.machine_id == machine.id,
                Alert.sensor_id == sensor.id,
                Alert.status.notin_(["resolved", "closed"]),
            )
            .order_by(Alert.created_at.desc())
            .first()
        )
        if existing:
            last_ts = existing.last_triggered_at
            if last_ts.tzinfo is None:
                last_ts = last_ts.replace(tzinfo=timezone.utc)
            if last_ts >= cooldown_cutoff:
                existing.occurrence_count += 1
                existing.last_triggered_at = now
                existing.observed_value = f"{val:.2f} {sensor.unit}"
                if severity == "critical":
                    existing.severity = "critical"
                created_or_updated.append(existing)
                continue

        alert = Alert(
            alert_code=_next_alert_code(db),
            machine_id=machine.id,
            sensor_id=sensor.id,
            prediction_id=prediction.id if prediction else None,
            alert_type=alert_type,
            severity=severity,
            title=title,
            description=f"Sensor {sensor.sensor_code} on {machine.asset_code} ({machine.name}) reported {val:.2f} {sensor.unit}.",
            observed_value=f"{val:.2f} {sensor.unit}",
            expected_range=expected,
            trigger_evidence={
                "sensor_code": sensor.sensor_code,
                "value": val,
                "unit": sensor.unit,
                "warning_threshold": sensor.warning_threshold,
                "critical_threshold": sensor.critical_threshold,
                "timestamp": latest.timestamp.isoformat(),
            },
            status="new",
        )
        db.add(alert)
        db.flush()
        db.add(
            AlertHistory(
                alert_id=alert.id,
                user_id=None,
                action="created",
                notes=f"Triggered automatically by threshold evaluation ({val:.2f} {sensor.unit}).",
            )
        )
        notify_users(
            db,
            user_ids=engineers,
            notification_type=f"alert_{severity}",
            title=f"[{machine.asset_code}] {title}",
            message=alert.description,
            link=f"/alerts/{alert.id}",
        )
        created_or_updated.append(alert)

    # Evaluate prediction-level failure risk alert
    if prediction and prediction.failure_probability >= 0.55:
        existing_pred_alert = (
            db.query(Alert)
            .filter(
                Alert.machine_id == machine.id,
                Alert.alert_type == "critical_failure_risk",
                Alert.status.notin_(["resolved", "closed"]),
            )
            .first()
        )
        sev = "critical" if prediction.failure_probability >= 0.75 else "warning"
        if existing_pred_alert:
            existing_pred_alert.occurrence_count += 1
            existing_pred_alert.last_triggered_at = now
            existing_pred_alert.prediction_id = prediction.id
            existing_pred_alert.observed_value = f"{prediction.failure_probability * 100:.1f}%"
            existing_pred_alert.severity = sev
            created_or_updated.append(existing_pred_alert)
        else:
            p_alert = Alert(
                alert_code=_next_alert_code(db),
                machine_id=machine.id,
                sensor_id=None,
                prediction_id=prediction.id,
                alert_type="critical_failure_risk",
                severity=sev,
                title=f"Elevated failure risk ({prediction.failure_probability * 100:.0f}%): {prediction.predicted_fault}",
                description=prediction.recommended_action or f"Failure probability reached {prediction.failure_probability * 100:.1f}%.",
                observed_value=f"{prediction.failure_probability * 100:.1f}%",
                expected_range="< 55.0%",
                trigger_evidence=prediction.evidence,
                status="new",
            )
            db.add(p_alert)
            db.flush()
            db.add(
                AlertHistory(
                    alert_id=p_alert.id,
                    user_id=None,
                    action="created",
                    notes=f"ML inference predicted {prediction.predicted_fault} with {prediction.failure_probability * 100:.1f}% probability.",
                )
            )
            notify_users(
                db,
                user_ids=engineers,
                notification_type=f"alert_{sev}",
                title=f"[{machine.asset_code}] {p_alert.title}",
                message=p_alert.description,
                link=f"/alerts/{p_alert.id}",
            )
            created_or_updated.append(p_alert)

    db.flush()
    return created_or_updated


def transition_alert(
    db: Session,
    alert: Alert,
    *,
    new_status: str,
    user: User,
    notes: str = "",
    assigned_user_id: int | None = None,
) -> Alert:
    if new_status != alert.status:
        allowed = ALLOWED_ALERT_TRANSITIONS.get(alert.status, set())
        if new_status not in allowed:
            raise ValueError(f"Invalid alert transition from '{alert.status}' to '{new_status}'.")
    alert.status = new_status
    if assigned_user_id is not None:
        alert.assigned_user_id = assigned_user_id
    if new_status in ("resolved", "closed"):
        alert.resolved_at = datetime.now(timezone.utc)
        if notes:
            alert.resolution_notes = notes
    db.add(
        AlertHistory(
            alert_id=alert.id,
            user_id=user.id,
            action=new_status,
            notes=notes or f"Alert moved to {new_status} by {user.name}.",
        )
    )
    db.flush()
    return alert
