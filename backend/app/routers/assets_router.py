from __future__ import annotations

import shutil
from datetime import date
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.auth import get_current_user, require_permission
from app.config import settings
from app.database import get_db
from app.models.alerts import Alert
from app.models.assets import AssetDocument, Component, Machine
from app.models.maintenance import Inspection, MaintenanceHistory, MaintenancePlan, WorkOrder
from app.models.ml import MachineHealthHistory, Prediction
from app.models.org import Plant, ProductionLine, User
from app.models.sensors import Sensor, SensorReading
from app.models.inventory import MachinePartCompatibility, SparePart
from app.services.audit import record_audit
from app.services.parts_calculator import calculate_machine_parts_replacement

router = APIRouter(tags=["assets"])

ALLOWED_DOC_EXTENSIONS = {".pdf", ".png", ".jpg", ".jpeg", ".txt", ".csv", ".xlsx", ".docx"}


class MachineCreate(BaseModel):
    plant_id: int
    production_line_id: Optional[int] = None
    parent_asset_id: Optional[int] = None
    asset_code: str = Field(min_length=2, max_length=40)
    name: str = Field(min_length=2, max_length=160)
    machine_type: str = Field(min_length=2, max_length=80)
    manufacturer: str = ""
    model: str = ""
    serial_number: str = ""
    installation_date: Optional[date] = None
    commissioning_date: Optional[date] = None
    criticality: str = "high"
    operating_status: str = "healthy"
    operating_hours: float = 0.0
    layout_x: Optional[float] = 50.0
    layout_y: Optional[float] = 50.0
    department: str = ""
    notes: str = ""


class MachineUpdate(BaseModel):
    name: Optional[str] = None
    machine_type: Optional[str] = None
    production_line_id: Optional[int] = None
    manufacturer: Optional[str] = None
    model: Optional[str] = None
    serial_number: Optional[str] = None
    criticality: Optional[str] = None
    operating_status: Optional[str] = None
    operating_hours: Optional[float] = None
    layout_x: Optional[float] = None
    layout_y: Optional[float] = None
    department: Optional[str] = None
    notes: Optional[str] = None


class ComponentCreate(BaseModel):
    component_code: str = Field(min_length=2, max_length=64)
    name: str = Field(min_length=2, max_length=160)
    component_type: str = Field(min_length=2, max_length=80)
    manufacturer: str = ""
    model: str = ""
    installation_date: Optional[date] = None
    status: str = "operational"


@router.get("/api/machines")
def list_machines(
    plant_id: Optional[int] = None,
    line_id: Optional[int] = None,
    machine_type: Optional[str] = None,
    status: Optional[str] = None,
    criticality: Optional[str] = None,
    search: Optional[str] = None,
    db: Session = Depends(get_db),
):
    q = db.query(Machine)
    if plant_id is not None:
        q = q.filter(Machine.plant_id == plant_id)
    if line_id is not None:
        q = q.filter(Machine.production_line_id == line_id)
    if machine_type:
        q = q.filter(Machine.machine_type == machine_type)
    if status:
        q = q.filter(Machine.operating_status == status)
    if criticality:
        q = q.filter(Machine.criticality == criticality)
    if search:
        term = f"%{search.strip()}%"
        q = q.filter(
            (Machine.asset_code.ilike(term))
            | (Machine.name.ilike(term))
            | (Machine.machine_type.ilike(term))
            | (Machine.serial_number.ilike(term))
        )

    machines = q.order_by(Machine.asset_code.asc()).all()
    plant_map = {p.id: p.name for p in db.query(Plant).all()}
    line_map = {l.id: l.name for l in db.query(ProductionLine).all()}

    out = []
    for m in machines:
        latest_h = (
            db.query(MachineHealthHistory)
            .filter(MachineHealthHistory.machine_id == m.id)
            .order_by(MachineHealthHistory.calculated_at.desc())
            .first()
        )
        latest_p = (
            db.query(Prediction)
            .filter(Prediction.machine_id == m.id)
            .order_by(Prediction.created_at.desc())
            .first()
        )
        last_maint = (
            db.query(MaintenanceHistory)
            .filter(MaintenanceHistory.machine_id == m.id)
            .order_by(MaintenanceHistory.completed_at.desc())
            .first()
        )
        next_plan = (
            db.query(MaintenancePlan)
            .filter(MaintenancePlan.machine_id == m.id, MaintenancePlan.active.is_(True))
            .order_by(MaintenancePlan.next_due.asc())
            .first()
        )
        sensor_count = db.query(Sensor).filter(Sensor.machine_id == m.id).count()
        out.append(
            {
                "id": m.id,
                "plant_id": m.plant_id,
                "plant_name": plant_map.get(m.plant_id, ""),
                "production_line_id": m.production_line_id,
                "line_name": line_map.get(m.production_line_id, "") if m.production_line_id else "",
                "asset_code": m.asset_code,
                "name": m.name,
                "machine_type": m.machine_type,
                "manufacturer": m.manufacturer,
                "model": m.model,
                "serial_number": m.serial_number,
                "installation_date": m.installation_date.isoformat() if m.installation_date else None,
                "commissioning_date": m.commissioning_date.isoformat() if m.commissioning_date else None,
                "criticality": m.criticality,
                "operating_status": m.operating_status,
                "operating_hours": m.operating_hours,
                "layout_x": m.layout_x,
                "layout_y": m.layout_y,
                "department": m.department,
                "health_index": latest_h.health_index if latest_h else None,
                "failure_probability": round(latest_p.failure_probability * 100.0, 1) if latest_p else None,
                "predicted_fault": latest_p.predicted_fault if latest_p else None,
                "last_maintenance": last_maint.completed_at.date().isoformat() if last_maint else None,
                "next_scheduled_maintenance": next_plan.next_due.date().isoformat() if next_plan else None,
                "sensor_count": sensor_count,
            }
        )
    return out


@router.post("/api/machines", status_code=201)
def create_machine(
    payload: MachineCreate,
    current_user: User = Depends(require_permission("assets:write")),
    db: Session = Depends(get_db),
):
    if not db.query(Plant).filter(Plant.id == payload.plant_id).first():
        raise HTTPException(status_code=404, detail="Plant not found.")
    if db.query(Machine).filter(Machine.asset_code == payload.asset_code.strip()).first():
        raise HTTPException(status_code=409, detail=f"Asset code '{payload.asset_code}' already exists.")
    data = payload.model_dump()
    data["asset_code"] = data["asset_code"].strip().upper()
    machine = Machine(**data)
    db.add(machine)
    db.flush()
    record_audit(
        db,
        user_id=current_user.id,
        action="machine_registered",
        entity_type="machine",
        entity_id=machine.id,
        details={"asset_code": machine.asset_code, "name": machine.name},
    )
    db.commit()
    db.refresh(machine)
    return {"id": machine.id, "asset_code": machine.asset_code, "name": machine.name}


@router.get("/api/machines/{machine_id}")
def get_machine_detail(machine_id: int, db: Session = Depends(get_db)):
    m = db.query(Machine).filter(Machine.id == machine_id).first()
    if not m:
        raise HTTPException(status_code=404, detail="Machine not found.")

    plant = db.query(Plant).filter(Plant.id == m.plant_id).first()
    line = db.query(ProductionLine).filter(ProductionLine.id == m.production_line_id).first() if m.production_line_id else None
    components = db.query(Component).filter(Component.machine_id == m.id).order_by(Component.id.asc()).all()
    sensors = db.query(Sensor).filter(Sensor.machine_id == m.id).order_by(Sensor.id.asc()).all()
    health_hist = (
        db.query(MachineHealthHistory)
        .filter(MachineHealthHistory.machine_id == m.id)
        .order_by(MachineHealthHistory.calculated_at.desc())
        .limit(30)
        .all()
    )
    predictions = (
        db.query(Prediction)
        .filter(Prediction.machine_id == m.id)
        .order_by(Prediction.created_at.desc())
        .limit(20)
        .all()
    )
    alerts = db.query(Alert).filter(Alert.machine_id == m.id).order_by(Alert.created_at.desc()).limit(20).all()
    work_orders = db.query(WorkOrder).filter(WorkOrder.machine_id == m.id).order_by(WorkOrder.created_at.desc()).all()
    maint_history = (
        db.query(MaintenanceHistory)
        .filter(MaintenanceHistory.machine_id == m.id)
        .order_by(MaintenanceHistory.completed_at.desc())
        .all()
    )
    inspections = (
        db.query(Inspection)
        .filter(Inspection.machine_id == m.id)
        .order_by(Inspection.inspected_at.desc())
        .all()
    )
    documents = (
        db.query(AssetDocument)
        .filter(AssetDocument.machine_id == m.id)
        .order_by(AssetDocument.created_at.desc())
        .all()
    )
    compat_links = db.query(MachinePartCompatibility).filter(MachinePartCompatibility.machine_id == m.id).all()
    part_ids = [c.part_id for c in compat_links]
    spare_parts = db.query(SparePart).filter(SparePart.id.in_(part_ids)).all() if part_ids else []

    # Build sensor historical trend snippets (last 48 readings per sensor)
    sensor_trends = {}
    for s in sensors:
        pts = (
            db.query(SensorReading)
            .filter(SensorReading.sensor_id == s.id)
            .order_by(SensorReading.timestamp.desc())
            .limit(48)
            .all()
        )
        sensor_trends[s.id] = [
            {"timestamp": r.timestamp.isoformat(), "value": r.value, "quality_status": r.quality_status}
            for r in reversed(pts)
        ]

    # Chronological equipment lifecycle timeline
    lifecycle: list[dict] = []
    if m.installation_date:
        lifecycle.append({"date": m.installation_date.isoformat(), "type": "installation", "title": "Equipment Installed", "detail": f"Model {m.model} SN {m.serial_number}"})
    if m.commissioning_date:
        lifecycle.append({"date": m.commissioning_date.isoformat(), "type": "commissioning", "title": "Commissioned into Service", "detail": line.name if line else plant.name if plant else ""})
    for mh in maint_history:
        lifecycle.append({"date": mh.completed_at.isoformat(), "type": "failure" if mh.was_failure else "maintenance", "title": f"{mh.maintenance_type.title()} Maintenance", "detail": f"{mh.description} (Downtime: {mh.downtime_hours}h, Cost: ${mh.cost})"})
    for ins in inspections:
        lifecycle.append({"date": ins.inspected_at.isoformat(), "type": "inspection", "title": f"Inspection ({ins.result})", "detail": ins.findings})
    for al in alerts[:10]:
        lifecycle.append({"date": al.created_at.isoformat(), "type": "alert", "title": al.title, "detail": f"Severity: {al.severity} | Status: {al.status}"})
    lifecycle.sort(key=lambda x: x["date"], reverse=True)

    latest_h = health_hist[0] if health_hist else None
    latest_p = predictions[0] if predictions else None

    return {
        "machine": {
            "id": m.id,
            "plant_id": m.plant_id,
            "plant_name": plant.name if plant else "",
            "production_line_id": m.production_line_id,
            "line_name": line.name if line else "",
            "asset_code": m.asset_code,
            "name": m.name,
            "machine_type": m.machine_type,
            "manufacturer": m.manufacturer,
            "model": m.model,
            "serial_number": m.serial_number,
            "installation_date": m.installation_date.isoformat() if m.installation_date else None,
            "commissioning_date": m.commissioning_date.isoformat() if m.commissioning_date else None,
            "criticality": m.criticality,
            "operating_status": m.operating_status,
            "operating_hours": m.operating_hours,
            "layout_x": m.layout_x,
            "layout_y": m.layout_y,
            "flow_stage": m.flow_stage,
            "flow_order": m.flow_order,
            "upstream_asset_code": m.upstream_asset_code,
            "rated_power_kw": m.rated_power_kw,
            "department": m.department,
            "notes": m.notes,
        },
        "part_replacement": calculate_machine_parts_replacement(db, m),
        "current_health": {
            "health_index": latest_h.health_index if latest_h else None,
            "previous_health": latest_h.previous_health if latest_h else None,
            "data_sufficiency": latest_h.data_sufficiency if latest_h else "unavailable",
            "contributing_factors": latest_h.contributing_factors if latest_h else {},
        },
        "health_history": [
            {"calculated_at": h.calculated_at.isoformat(), "health_index": h.health_index}
            for h in reversed(health_hist)
        ],
        "latest_prediction": {
            "id": latest_p.id,
            "failure_probability": round(latest_p.failure_probability * 100.0, 1),
            "risk_category": latest_p.risk_category,
            "confidence": round(latest_p.confidence * 100.0, 1),
            "predicted_fault": latest_p.predicted_fault,
            "estimated_rul": latest_p.estimated_rul if latest_p.rul_supported else None,
            "rul_uncertainty": latest_p.rul_uncertainty if latest_p.rul_supported else None,
            "rul_supported": latest_p.rul_supported,
            "evidence": latest_p.evidence,
            "recommended_action": latest_p.recommended_action,
            "created_at": latest_p.created_at.isoformat(),
        }
        if latest_p
        else None,
        "predictions": [
            {
                "id": p.id,
                "failure_probability": round(p.failure_probability * 100.0, 1),
                "confidence": round(p.confidence * 100.0, 1),
                "risk_category": p.risk_category,
                "predicted_fault": p.predicted_fault,
                "estimated_rul": p.estimated_rul if p.rul_supported else None,
                "rul_supported": p.rul_supported,
                "created_at": p.created_at.isoformat(),
            }
            for p in predictions
        ],
        "components": [
            {
                "id": c.id,
                "component_code": c.component_code,
                "name": c.name,
                "component_type": c.component_type,
                "manufacturer": c.manufacturer,
                "model": c.model,
                "status": c.status,
            }
            for c in components
        ],
        "sensors": [
            {
                "id": s.id,
                "component_id": s.component_id,
                "sensor_code": s.sensor_code,
                "name": s.name,
                "sensor_type": s.sensor_type,
                "unit": s.unit,
                "warning_threshold": s.warning_threshold,
                "critical_threshold": s.critical_threshold,
                "status": s.status,
                "source_type": s.source_type,
                "last_value": s.last_value,
                "last_reading_at": s.last_reading_at.isoformat() if s.last_reading_at else None,
                "data_quality_status": s.data_quality_status,
                "recent_trend": sensor_trends.get(s.id, []),
            }
            for s in sensors
        ],
        "alerts": [
            {
                "id": a.id,
                "alert_code": a.alert_code,
                "severity": a.severity,
                "title": a.title,
                "status": a.status,
                "created_at": a.created_at.isoformat(),
            }
            for a in alerts
        ],
        "work_orders": [
            {
                "id": w.id,
                "work_order_number": w.work_order_number,
                "title": w.title,
                "priority": w.priority,
                "maintenance_type": w.maintenance_type,
                "status": w.status,
                "due_date": w.due_date.isoformat() if w.due_date else None,
            }
            for w in work_orders
        ],
        "maintenance_history": [
            {
                "id": mh.id,
                "maintenance_type": mh.maintenance_type,
                "description": mh.description,
                "downtime_hours": mh.downtime_hours,
                "cost": mh.cost,
                "was_failure": mh.was_failure,
                "completed_at": mh.completed_at.isoformat(),
            }
            for mh in maint_history
        ],
        "inspections": [
            {
                "id": ins.id,
                "result": ins.result,
                "findings": ins.findings,
                "inspected_at": ins.inspected_at.isoformat(),
            }
            for ins in inspections
        ],
        "spare_parts": [
            {
                "id": sp.id,
                "part_number": sp.part_number,
                "name": sp.name,
                "current_stock": sp.current_stock,
                "available_quantity": sp.available_quantity,
                "unit_cost": sp.unit_cost,
            }
            for sp in spare_parts
        ],
        "documents": [
            {
                "id": d.id,
                "title": d.title,
                "document_type": d.document_type,
                "file_size_bytes": d.file_size_bytes,
                "created_at": d.created_at.isoformat(),
            }
            for d in documents
        ],
        "lifecycle": lifecycle,
    }


@router.patch("/api/machines/{machine_id}")
def update_machine(
    machine_id: int,
    payload: MachineUpdate,
    current_user: User = Depends(require_permission("assets:write")),
    db: Session = Depends(get_db),
):
    m = db.query(Machine).filter(Machine.id == machine_id).first()
    if not m:
        raise HTTPException(status_code=404, detail="Machine not found.")
    updates = payload.model_dump(exclude_unset=True)
    for k, v in updates.items():
        setattr(m, k, v)
    record_audit(db, user_id=current_user.id, action="machine_updated", entity_type="machine", entity_id=m.id, details=updates)
    db.commit()
    return {"id": m.id, "asset_code": m.asset_code, "layout_x": m.layout_x, "layout_y": m.layout_y}


@router.post("/api/machines/{machine_id}/components", status_code=201)
def add_component(
    machine_id: int,
    payload: ComponentCreate,
    current_user: User = Depends(require_permission("assets:write")),
    db: Session = Depends(get_db),
):
    m = db.query(Machine).filter(Machine.id == machine_id).first()
    if not m:
        raise HTTPException(status_code=404, detail="Machine not found.")
    comp = Component(machine_id=m.id, **payload.model_dump())
    db.add(comp)
    db.flush()
    record_audit(db, user_id=current_user.id, action="component_added", entity_type="component", entity_id=comp.id)
    db.commit()
    db.refresh(comp)
    return {"id": comp.id, "component_code": comp.component_code, "name": comp.name}


@router.post("/api/machines/{machine_id}/documents", status_code=201)
def upload_machine_document(
    machine_id: int,
    document_type: str = Form(...),
    title: str = Form(...),
    file: UploadFile = File(...),
    current_user: User = Depends(require_permission("assets:write")),
    db: Session = Depends(get_db),
):
    m = db.query(Machine).filter(Machine.id == machine_id).first()
    if not m:
        raise HTTPException(status_code=404, detail="Machine not found.")
    suffix = Path(file.filename or "").suffix.lower()
    if suffix not in ALLOWED_DOC_EXTENSIONS:
        raise HTTPException(status_code=400, detail=f"File type '{suffix}' is not permitted.")
    raw = file.file.read()
    if len(raw) > settings.max_upload_bytes:
        raise HTTPException(status_code=413, detail=f"File exceeds {settings.MAX_UPLOAD_SIZE_MB} MB limit.")

    dest_dir = Path(settings.UPLOAD_DIR) / f"machine_{m.id}"
    dest_dir.mkdir(parents=True, exist_ok=True)
    safe_name = f"{Path(file.filename or 'document').stem}_{len(raw)}{suffix}"
    dest_path = dest_dir / safe_name
    dest_path.write_bytes(raw)

    doc = AssetDocument(
        machine_id=m.id,
        title=title.strip(),
        document_type=document_type,
        file_location=str(dest_path),
        file_size_bytes=len(raw),
        mime_type=file.content_type or "application/octet-stream",
        uploaded_by=current_user.id,
    )
    db.add(doc)
    db.flush()
    record_audit(db, user_id=current_user.id, action="document_uploaded", entity_type="asset_document", entity_id=doc.id)
    db.commit()
    return {"id": doc.id, "title": doc.title, "document_type": doc.document_type, "file_size_bytes": doc.file_size_bytes}


@router.get("/api/documents/{doc_id}/download")
def download_document(
    doc_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = db.query(AssetDocument).filter(AssetDocument.id == doc_id).first()
    if not doc or not Path(doc.file_location).exists():
        raise HTTPException(status_code=404, detail="Document not found.")
    return FileResponse(doc.file_location, filename=Path(doc.file_location).name)
