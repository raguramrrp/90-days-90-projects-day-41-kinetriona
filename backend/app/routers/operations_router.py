from __future__ import annotations

from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.auth import get_current_user, require_permission
from app.config import settings
from app.database import get_db
from app.models.alerts import Alert, AlertHistory, AlertRule
from app.models.assets import Machine
from app.models.inventory import InventoryTransaction, SparePart
from app.models.maintenance import Inspection, MaintenancePlan, WorkOrder, WorkOrderLabor, WorkOrderTask
from app.models.org import User
from app.models.sensors import Sensor
from app.services.alert_service import transition_alert
from app.services.audit import record_audit
from app.services.realtime import broadcast_sync
from app.services.work_order_service import consume_part_for_work_order, next_work_order_number, transition_work_order

router = APIRouter(tags=["operations"])


class AlertTransitionRequest(BaseModel):
    status: str
    notes: str = ""
    assigned_user_id: Optional[int] = None


class AlertRuleCreate(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    machine_type: Optional[str] = None
    sensor_type: str
    condition_operator: str = "gt"
    threshold_value: float
    hysteresis_margin: float = 0.0
    min_breach_count: int = 1
    cooldown_minutes: int = 30
    severity: str = "warning"
    escalation_role: str = "reliability_engineer"
    enabled: bool = True


class WorkOrderCreate(BaseModel):
    machine_id: int
    component_id: Optional[int] = None
    alert_id: Optional[int] = None
    priority: str = "high"
    maintenance_type: str = "predictive"
    title: str = Field(min_length=3, max_length=200)
    description: str = Field(min_length=3)
    fault_evidence: Optional[dict | list] = None
    required_skills: str = "Mechanical & Vibration Analysis"
    safety_instructions: str = "Follow Lockout/Tagout (LOTO) procedure and verify zero energy state before servicing."
    assigned_user_id: Optional[int] = None
    planned_start: Optional[datetime] = None
    due_date: Optional[datetime] = None
    estimated_duration_hours: float = 2.0
    checklist: list[str] = Field(default_factory=list)


class WorkOrderTransitionRequest(BaseModel):
    status: str
    notes: str = ""
    assigned_user_id: Optional[int] = None
    planned_start: Optional[datetime] = None
    due_date: Optional[datetime] = None
    downtime_hours: float = 0.0
    maintenance_cost: Optional[float] = None


class TaskUpdate(BaseModel):
    status: str
    completion_notes: str = ""


class LaborLogRequest(BaseModel):
    hours: float = Field(gt=0, le=100)
    notes: str = ""


class ConsumePartRequest(BaseModel):
    part_id: int
    quantity: int = Field(gt=0)
    notes: str = ""


class MaintenancePlanCreate(BaseModel):
    machine_id: int
    title: str = Field(min_length=2, max_length=160)
    maintenance_type: str
    frequency: str
    interval_days: int = Field(ge=1)
    next_due: datetime
    assigned_role: str = "technician"
    checklist: list[str] = Field(default_factory=list)


@router.get("/api/alerts")
def list_alerts(
    plant_id: Optional[int] = None,
    machine_id: Optional[int] = None,
    severity: Optional[str] = None,
    status: Optional[str] = None,
    db: Session = Depends(get_db),
):
    q = db.query(Alert)
    if machine_id is not None:
        q = q.filter(Alert.machine_id == machine_id)
    if severity:
        q = q.filter(Alert.severity == severity)
    if status:
        q = q.filter(Alert.status == status)
    alerts = q.order_by(Alert.created_at.desc()).all()

    m_map = {m.id: m for m in db.query(Machine).all()}
    u_map = {u.id: u.name for u in db.query(User).all()}
    s_map = {s.id: s for s in db.query(Sensor).all()}

    out = []
    for a in alerts:
        m = m_map.get(a.machine_id)
        if plant_id is not None and (not m or m.plant_id != plant_id):
            continue
        s = s_map.get(a.sensor_id) if a.sensor_id else None
        out.append(
            {
                "id": a.id,
                "alert_code": a.alert_code,
                "machine_id": a.machine_id,
                "asset_code": m.asset_code if m else "",
                "machine_name": m.name if m else "",
                "sensor_id": a.sensor_id,
                "sensor_code": s.sensor_code if s else None,
                "prediction_id": a.prediction_id,
                "alert_type": a.alert_type,
                "severity": a.severity,
                "title": a.title,
                "description": a.description,
                "observed_value": a.observed_value,
                "expected_range": a.expected_range,
                "occurrence_count": a.occurrence_count,
                "status": a.status,
                "assigned_user_id": a.assigned_user_id,
                "assigned_user_name": u_map.get(a.assigned_user_id, "Unassigned") if a.assigned_user_id else "Unassigned",
                "created_at": a.created_at.isoformat(),
                "last_triggered_at": a.last_triggered_at.isoformat(),
                "resolved_at": a.resolved_at.isoformat() if a.resolved_at else None,
            }
        )
    return out


@router.get("/api/alerts/{alert_id}")
def get_alert_detail(alert_id: int, db: Session = Depends(get_db)):
    a = db.query(Alert).filter(Alert.id == alert_id).first()
    if not a:
        raise HTTPException(status_code=404, detail="Alert not found.")
    m = db.query(Machine).filter(Machine.id == a.machine_id).first()
    s = db.query(Sensor).filter(Sensor.id == a.sensor_id).first() if a.sensor_id else None
    u_map = {u.id: u.name for u in db.query(User).all()}
    history = db.query(AlertHistory).filter(AlertHistory.alert_id == a.id).order_by(AlertHistory.created_at.asc()).all()
    linked_wos = db.query(WorkOrder).filter(WorkOrder.alert_id == a.id).all()
    return {
        "id": a.id,
        "alert_code": a.alert_code,
        "machine_id": a.machine_id,
        "asset_code": m.asset_code if m else "",
        "machine_name": m.name if m else "",
        "sensor_id": a.sensor_id,
        "sensor_name": s.name if s else None,
        "prediction_id": a.prediction_id,
        "alert_type": a.alert_type,
        "severity": a.severity,
        "title": a.title,
        "description": a.description,
        "observed_value": a.observed_value,
        "expected_range": a.expected_range,
        "trigger_evidence": a.trigger_evidence,
        "occurrence_count": a.occurrence_count,
        "status": a.status,
        "assigned_user_id": a.assigned_user_id,
        "assigned_user_name": u_map.get(a.assigned_user_id, "Unassigned") if a.assigned_user_id else "Unassigned",
        "resolution_notes": a.resolution_notes,
        "created_at": a.created_at.isoformat(),
        "resolved_at": a.resolved_at.isoformat() if a.resolved_at else None,
        "history": [
            {
                "id": h.id,
                "action": h.action,
                "user_name": u_map.get(h.user_id, "System") if h.user_id else "System",
                "notes": h.notes,
                "created_at": h.created_at.isoformat(),
            }
            for h in history
        ],
        "linked_work_orders": [
            {"id": w.id, "work_order_number": w.work_order_number, "status": w.status, "title": w.title}
            for w in linked_wos
        ],
    }


@router.post("/api/alerts/{alert_id}/transition")
def change_alert_status(
    alert_id: int,
    payload: AlertTransitionRequest,
    current_user: User = Depends(require_permission("alerts:manage")),
    db: Session = Depends(get_db),
):
    alert = db.query(Alert).filter(Alert.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found.")
    try:
        updated = transition_alert(
            db,
            alert,
            new_status=payload.status,
            user=current_user,
            notes=payload.notes,
            assigned_user_id=payload.assigned_user_id,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    record_audit(db, user_id=current_user.id, action=f"alert_{payload.status}", entity_type="alert", entity_id=alert.id)
    db.commit()
    broadcast_sync("alert_updated", {"alert_id": updated.id, "status": updated.status})
    return {"id": updated.id, "status": updated.status}


@router.get("/api/alert-rules")
def list_alert_rules(db: Session = Depends(get_db)):
    rules = db.query(AlertRule).order_by(AlertRule.id.asc()).all()
    return [
        {
            "id": r.id,
            "name": r.name,
            "machine_type": r.machine_type,
            "sensor_type": r.sensor_type,
            "condition_operator": r.condition_operator,
            "threshold_value": r.threshold_value,
            "hysteresis_margin": r.hysteresis_margin,
            "min_breach_count": r.min_breach_count,
            "cooldown_minutes": r.cooldown_minutes,
            "severity": r.severity,
            "escalation_role": r.escalation_role,
            "enabled": r.enabled,
        }
        for r in rules
    ]


@router.post("/api/alert-rules", status_code=201)
def create_alert_rule(
    payload: AlertRuleCreate,
    current_user: User = Depends(require_permission("alerts:rules")),
    db: Session = Depends(get_db),
):
    if db.query(AlertRule).filter(AlertRule.name == payload.name.strip()).first():
        raise HTTPException(status_code=409, detail="Alert rule with this name already exists.")
    rule = AlertRule(**payload.model_dump())
    db.add(rule)
    db.flush()
    record_audit(db, user_id=current_user.id, action="alert_rule_created", entity_type="alert_rule", entity_id=rule.id)
    db.commit()
    db.refresh(rule)
    return {"id": rule.id, "name": rule.name}


@router.get("/api/work-orders")
def list_work_orders(
    plant_id: Optional[int] = None,
    machine_id: Optional[int] = None,
    status: Optional[str] = None,
    priority: Optional[str] = None,
    assigned_user_id: Optional[int] = None,
    db: Session = Depends(get_db),
):
    q = db.query(WorkOrder)
    if machine_id is not None:
        q = q.filter(WorkOrder.machine_id == machine_id)
    if status:
        q = q.filter(WorkOrder.status == status)
    if priority:
        q = q.filter(WorkOrder.priority == priority)
    if assigned_user_id is not None:
        q = q.filter(WorkOrder.assigned_user_id == assigned_user_id)
    wos = q.order_by(WorkOrder.created_at.desc()).all()

    m_map = {m.id: m for m in db.query(Machine).all()}
    u_map = {u.id: u.name for u in db.query(User).all()}
    out = []
    for w in wos:
        m = m_map.get(w.machine_id)
        if plant_id is not None and (not m or m.plant_id != plant_id):
            continue
        out.append(
            {
                "id": w.id,
                "work_order_number": w.work_order_number,
                "machine_id": w.machine_id,
                "asset_code": m.asset_code if m else "",
                "machine_name": m.name if m else "",
                "alert_id": w.alert_id,
                "priority": w.priority,
                "maintenance_type": w.maintenance_type,
                "title": w.title,
                "description": w.description,
                "assigned_user_id": w.assigned_user_id,
                "assigned_user_name": u_map.get(w.assigned_user_id, "Unassigned") if w.assigned_user_id else "Unassigned",
                "status": w.status,
                "planned_start": w.planned_start.isoformat() if w.planned_start else None,
                "due_date": w.due_date.isoformat() if w.due_date else None,
                "estimated_duration_hours": w.estimated_duration_hours,
                "completed_at": w.completed_at.isoformat() if w.completed_at else None,
                "created_at": w.created_at.isoformat(),
            }
        )
    return out


@router.post("/api/work-orders", status_code=201)
def create_work_order(
    payload: WorkOrderCreate,
    current_user: User = Depends(require_permission("work_orders:create")),
    db: Session = Depends(get_db),
):
    machine = db.query(Machine).filter(Machine.id == payload.machine_id).first()
    if not machine:
        raise HTTPException(status_code=404, detail="Machine not found.")

    wo = WorkOrder(
        work_order_number=next_work_order_number(db),
        machine_id=machine.id,
        component_id=payload.component_id,
        alert_id=payload.alert_id,
        priority=payload.priority,
        maintenance_type=payload.maintenance_type,
        title=payload.title.strip(),
        description=payload.description.strip(),
        fault_evidence=payload.fault_evidence,
        required_skills=payload.required_skills,
        safety_instructions=payload.safety_instructions,
        assigned_user_id=payload.assigned_user_id,
        created_by=current_user.id,
        status="pending_approval" if current_user.role not in ("administrator", "plant_manager", "maintenance_supervisor") else "approved",
        planned_start=payload.planned_start,
        due_date=payload.due_date or (datetime.now(timezone.utc) + timedelta(days=3)),
        estimated_duration_hours=payload.estimated_duration_hours,
    )
    if wo.status == "approved":
        wo.approved_by = current_user.id
    db.add(wo)
    db.flush()

    checklist_items = payload.checklist or [
        "Verify Lockout/Tagout (LOTO) and zero mechanical/electrical energy",
        "Inspect component alignment, lubrication, and thermal signature",
        "Record post-maintenance baseline vibration & temperature readings",
    ]
    for desc in checklist_items:
        db.add(WorkOrderTask(work_order_id=wo.id, task_description=desc))

    record_audit(
        db,
        user_id=current_user.id,
        action="work_order_created",
        entity_type="work_order",
        entity_id=wo.id,
        details={"wo_number": wo.work_order_number, "machine": machine.asset_code},
    )
    db.commit()
    db.refresh(wo)
    broadcast_sync("work_order_created", {"id": wo.id, "work_order_number": wo.work_order_number})
    return {"id": wo.id, "work_order_number": wo.work_order_number, "status": wo.status}


@router.get("/api/work-orders/{wo_id}")
def get_work_order_detail(wo_id: int, db: Session = Depends(get_db)):
    w = db.query(WorkOrder).filter(WorkOrder.id == wo_id).first()
    if not w:
        raise HTTPException(status_code=404, detail="Work order not found.")
    m = db.query(Machine).filter(Machine.id == w.machine_id).first()
    u_map = {u.id: u.name for u in db.query(User).all()}
    parts_used = (
        db.query(InventoryTransaction)
        .filter(InventoryTransaction.work_order_id == w.id, InventoryTransaction.transaction_type == "consume")
        .all()
    )
    part_map = {p.id: p for p in db.query(SparePart).all()}
    return {
        "id": w.id,
        "work_order_number": w.work_order_number,
        "machine_id": w.machine_id,
        "asset_code": m.asset_code if m else "",
        "machine_name": m.name if m else "",
        "alert_id": w.alert_id,
        "priority": w.priority,
        "maintenance_type": w.maintenance_type,
        "title": w.title,
        "description": w.description,
        "fault_evidence": w.fault_evidence,
        "required_skills": w.required_skills,
        "safety_instructions": w.safety_instructions,
        "assigned_user_id": w.assigned_user_id,
        "assigned_user_name": u_map.get(w.assigned_user_id, "Unassigned") if w.assigned_user_id else "Unassigned",
        "status": w.status,
        "planned_start": w.planned_start.isoformat() if w.planned_start else None,
        "due_date": w.due_date.isoformat() if w.due_date else None,
        "estimated_duration_hours": w.estimated_duration_hours,
        "completed_at": w.completed_at.isoformat() if w.completed_at else None,
        "created_at": w.created_at.isoformat(),
        "tasks": [
            {
                "id": t.id,
                "task_description": t.task_description,
                "status": t.status,
                "completion_notes": t.completion_notes,
            }
            for t in w.tasks
        ],
        "labor_entries": [
            {
                "id": l.id,
                "user_name": u_map.get(l.user_id, "Technician") if l.user_id else "Technician",
                "hours": l.hours,
                "notes": l.notes,
                "logged_at": l.logged_at.isoformat(),
            }
            for l in w.labor_entries
        ],
        "inspections": [
            {
                "id": i.id,
                "inspector_name": u_map.get(i.inspector_id, "Inspector") if i.inspector_id else "Inspector",
                "findings": i.findings,
                "result": i.result,
                "photo_location": i.photo_location,
                "inspected_at": i.inspected_at.isoformat(),
            }
            for i in w.inspections
        ],
        "parts_consumed": [
            {
                "id": t.id,
                "part_number": part_map[t.part_id].part_number if t.part_id in part_map else str(t.part_id),
                "part_name": part_map[t.part_id].name if t.part_id in part_map else "",
                "quantity": abs(t.quantity),
                "created_at": t.created_at.isoformat(),
            }
            for t in parts_used
        ],
    }


@router.post("/api/work-orders/{wo_id}/transition")
def change_work_order_status(
    wo_id: int,
    payload: WorkOrderTransitionRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    wo = db.query(WorkOrder).filter(WorkOrder.id == wo_id).first()
    if not wo:
        raise HTTPException(status_code=404, detail="Work order not found.")
    try:
        updated = transition_work_order(
            db,
            wo,
            new_status=payload.status,
            user=current_user,
            notes=payload.notes,
            assigned_user_id=payload.assigned_user_id,
            planned_start=payload.planned_start,
            due_date=payload.due_date,
            downtime_hours=payload.downtime_hours,
            maintenance_cost=payload.maintenance_cost,
        )
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    db.commit()
    broadcast_sync("work_order_updated", {"id": updated.id, "status": updated.status})
    return {"id": updated.id, "status": updated.status}


@router.patch("/api/work-orders/{wo_id}/tasks/{task_id}")
def update_work_order_task(
    wo_id: int,
    task_id: int,
    payload: TaskUpdate,
    current_user: User = Depends(require_permission("work_orders:execute")),
    db: Session = Depends(get_db),
):
    task = db.query(WorkOrderTask).filter(WorkOrderTask.id == task_id, WorkOrderTask.work_order_id == wo_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Checklist task not found.")
    task.status = payload.status
    task.completion_notes = payload.completion_notes
    db.commit()
    return {"id": task.id, "status": task.status}


@router.post("/api/work-orders/{wo_id}/labor", status_code=201)
def log_work_order_labor(
    wo_id: int,
    payload: LaborLogRequest,
    current_user: User = Depends(require_permission("work_orders:execute")),
    db: Session = Depends(get_db),
):
    wo = db.query(WorkOrder).filter(WorkOrder.id == wo_id).first()
    if not wo:
        raise HTTPException(status_code=404, detail="Work order not found.")
    entry = WorkOrderLabor(work_order_id=wo.id, user_id=current_user.id, hours=payload.hours, notes=payload.notes)
    db.add(entry)
    record_audit(db, user_id=current_user.id, action="labor_logged", entity_type="work_order", entity_id=wo.id, details={"hours": payload.hours})
    db.commit()
    db.refresh(entry)
    return {"id": entry.id, "hours": entry.hours}


@router.post("/api/work-orders/{wo_id}/inspections", status_code=201)
def submit_inspection(
    wo_id: int,
    findings: str = Form(...),
    result: str = Form("passed"),
    photo: Optional[UploadFile] = File(None),
    current_user: User = Depends(require_permission("work_orders:execute")),
    db: Session = Depends(get_db),
):
    wo = db.query(WorkOrder).filter(WorkOrder.id == wo_id).first()
    if not wo:
        raise HTTPException(status_code=404, detail="Work order not found.")

    photo_loc = None
    if photo is not None and photo.filename:
        suffix = Path(photo.filename).suffix.lower()
        if suffix not in {".png", ".jpg", ".jpeg", ".webp"}:
            raise HTTPException(status_code=400, detail="Inspection photo must be PNG, JPG, or WEBP.")
        raw = photo.file.read()
        if len(raw) > settings.max_upload_bytes:
            raise HTTPException(status_code=413, detail="Photo exceeds max upload size.")
        dest_dir = Path(settings.UPLOAD_DIR) / f"wo_{wo.id}"
        dest_dir.mkdir(parents=True, exist_ok=True)
        dest_path = dest_dir / f"inspection_{len(raw)}{suffix}"
        dest_path.write_bytes(raw)
        photo_loc = str(dest_path)

    ins = Inspection(
        machine_id=wo.machine_id,
        work_order_id=wo.id,
        inspector_id=current_user.id,
        findings=findings.strip(),
        result=result,
        photo_location=photo_loc,
    )
    db.add(ins)
    record_audit(db, user_id=current_user.id, action="inspection_submitted", entity_type="work_order", entity_id=wo.id)
    db.commit()
    db.refresh(ins)
    return {"id": ins.id, "result": ins.result, "photo_location": ins.photo_location}


@router.post("/api/work-orders/{wo_id}/consume-part", status_code=201)
def consume_wo_part(
    wo_id: int,
    payload: ConsumePartRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role == "viewer":
        raise HTTPException(status_code=403, detail="Viewers cannot consume inventory parts.")
    wo = db.query(WorkOrder).filter(WorkOrder.id == wo_id).first()
    part = db.query(SparePart).filter(SparePart.id == payload.part_id).first()
    if not wo or not part:
        raise HTTPException(status_code=404, detail="Work order or spare part not found.")
    try:
        txn = consume_part_for_work_order(db, wo=wo, part=part, quantity=payload.quantity, user=current_user, notes=payload.notes)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    db.commit()
    return {"transaction_id": txn.id, "remaining_stock": part.current_stock}


@router.get("/api/maintenance-plans")
def list_maintenance_plans(plant_id: Optional[int] = None, db: Session = Depends(get_db)):
    plans = db.query(MaintenancePlan).order_by(MaintenancePlan.next_due.asc()).all()
    m_map = {m.id: m for m in db.query(Machine).all()}
    out = []
    for p in plans:
        m = m_map.get(p.machine_id)
        if plant_id is not None and (not m or m.plant_id != plant_id):
            continue
        out.append(
            {
                "id": p.id,
                "machine_id": p.machine_id,
                "asset_code": m.asset_code if m else "",
                "machine_name": m.name if m else "",
                "title": p.title,
                "maintenance_type": p.maintenance_type,
                "frequency": p.frequency,
                "interval_days": p.interval_days,
                "next_due": p.next_due.isoformat(),
                "assigned_role": p.assigned_role,
                "checklist": p.checklist,
                "active": p.active,
            }
        )
    return out


@router.post("/api/maintenance-plans", status_code=201)
def create_maintenance_plan(
    payload: MaintenancePlanCreate,
    current_user: User = Depends(require_permission("maintenance:manage")),
    db: Session = Depends(get_db),
):
    if not db.query(Machine).filter(Machine.id == payload.machine_id).first():
        raise HTTPException(status_code=404, detail="Machine not found.")
    plan = MaintenancePlan(**payload.model_dump())
    db.add(plan)
    db.flush()
    record_audit(db, user_id=current_user.id, action="maintenance_plan_created", entity_type="maintenance_plan", entity_id=plan.id)
    db.commit()
    db.refresh(plan)
    return {"id": plan.id, "title": plan.title}


@router.get("/api/maintenance-calendar")
def get_maintenance_calendar(plant_id: Optional[int] = None, db: Session = Depends(get_db)):
    now = datetime.now(timezone.utc)
    m_map = {m.id: m for m in db.query(Machine).all()}
    u_map = {u.id: u.name for u in db.query(User).all()}

    wos = db.query(WorkOrder).filter(WorkOrder.status.notin_(["closed"])).all()
    plans = db.query(MaintenancePlan).filter(MaintenancePlan.active.is_(True)).all()

    events: list[dict[str, Any]] = []
    for w in wos:
        m = m_map.get(w.machine_id)
        if plant_id is not None and (not m or m.plant_id != plant_id):
            continue
        dt = w.planned_start or w.due_date or w.created_at
        dt_utc = dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
        events.append(
            {
                "id": f"wo-{w.id}",
                "source": "work_order",
                "work_order_id": w.id,
                "code": w.work_order_number,
                "title": w.title,
                "asset_code": m.asset_code if m else "",
                "machine_name": m.name if m else "",
                "maintenance_type": w.maintenance_type,
                "priority": w.priority,
                "status": w.status,
                "assigned_to": u_map.get(w.assigned_user_id, "Unassigned") if w.assigned_user_id else "Unassigned",
                "scheduled_at": dt_utc.isoformat(),
                "overdue": dt_utc < now and w.status not in ("completed", "verified", "closed"),
            }
        )
    for p in plans:
        m = m_map.get(p.machine_id)
        if plant_id is not None and (not m or m.plant_id != plant_id):
            continue
        dt_utc = p.next_due if p.next_due.tzinfo else p.next_due.replace(tzinfo=timezone.utc)
        events.append(
            {
                "id": f"plan-{p.id}",
                "source": "maintenance_plan",
                "plan_id": p.id,
                "code": f"PM-{p.id:03d}",
                "title": p.title,
                "asset_code": m.asset_code if m else "",
                "machine_name": m.name if m else "",
                "maintenance_type": p.maintenance_type,
                "priority": "medium",
                "status": "scheduled",
                "assigned_to": p.assigned_role.replace("_", " ").title(),
                "scheduled_at": dt_utc.isoformat(),
                "overdue": dt_utc < now,
            }
        )
    events.sort(key=lambda e: e["scheduled_at"])
    return events
