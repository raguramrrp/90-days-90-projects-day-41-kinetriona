from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.auth import get_current_user, require_permission
from app.database import get_db
from app.models.admin import AuditLog, Notification, SystemSetting
from app.models.assets import Machine
from app.models.inventory import InventoryTransaction, MachinePartCompatibility, SparePart, Supplier
from app.models.maintenance import WorkOrder
from app.models.ml import Prediction
from app.models.org import User
from app.services.analytics_service import calculate_reliability_kpis
from app.services.audit import record_audit
from app.services.report_service import (
    REPORT_TYPES,
    build_report_dataset,
    export_report_csv,
    export_report_pdf,
    export_report_xlsx,
)

router = APIRouter(tags=["inventory-reports-admin"])


class SparePartCreate(BaseModel):
    part_number: str = Field(min_length=2, max_length=64)
    name: str = Field(min_length=2, max_length=160)
    manufacturer: str = ""
    category: str
    unit_cost: float = Field(ge=0.0)
    current_stock: int = Field(ge=0, default=0)
    minimum_stock: int = Field(ge=0, default=2)
    reorder_quantity: int = Field(ge=1, default=5)
    storage_location: str = "Central Crib"
    supplier_id: Optional[int] = None
    compatible_machine_ids: list[int] = Field(default_factory=list)


class PartTransactionRequest(BaseModel):
    transaction_type: str  # add, remove, reserve, release, purchase, return, adjust
    quantity: int
    work_order_id: Optional[int] = None
    notes: str = ""


class SupplierCreate(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    contact_details: str = ""
    lead_time_days: int = Field(ge=1, default=7)


class SettingUpdate(BaseModel):
    value_json: Any


@router.get("/api/suppliers")
def list_suppliers(db: Session = Depends(get_db)):
    return [
        {"id": s.id, "name": s.name, "contact_details": s.contact_details, "lead_time_days": s.lead_time_days}
        for s in db.query(Supplier).order_by(Supplier.name.asc()).all()
    ]


@router.post("/api/suppliers", status_code=201)
def create_supplier(
    payload: SupplierCreate,
    current_user: User = Depends(require_permission("parts:manage")),
    db: Session = Depends(get_db),
):
    sup = Supplier(**payload.model_dump())
    db.add(sup)
    db.commit()
    db.refresh(sup)
    return {"id": sup.id, "name": sup.name}


@router.get("/api/spare-parts")
def list_spare_parts(category: Optional[str] = None, low_stock_only: bool = False, db: Session = Depends(get_db)):
    q = db.query(SparePart)
    if category:
        q = q.filter(SparePart.category == category)
    parts = q.order_by(SparePart.part_number.asc()).all()
    sup_map = {s.id: s for s in db.query(Supplier).all()}
    out = []
    for p in parts:
        avail = p.available_quantity
        is_low = avail <= p.minimum_stock
        if low_stock_only and not is_low:
            continue
        sup = sup_map.get(p.supplier_id)
        out.append(
            {
                "id": p.id,
                "part_number": p.part_number,
                "name": p.name,
                "manufacturer": p.manufacturer,
                "category": p.category,
                "unit_cost": p.unit_cost,
                "current_stock": p.current_stock,
                "reserved_quantity": p.reserved_quantity,
                "available_quantity": avail,
                "minimum_stock": p.minimum_stock,
                "reorder_quantity": p.reorder_quantity,
                "storage_location": p.storage_location,
                "supplier_name": sup.name if sup else "",
                "lead_time_days": sup.lead_time_days if sup else None,
                "low_stock": is_low,
            }
        )
    return out


@router.post("/api/spare-parts", status_code=201)
def create_spare_part(
    payload: SparePartCreate,
    current_user: User = Depends(require_permission("parts:manage")),
    db: Session = Depends(get_db),
):
    if db.query(SparePart).filter(SparePart.part_number == payload.part_number.strip()).first():
        raise HTTPException(status_code=409, detail="Part number already exists.")
    data = payload.model_dump(exclude={"compatible_machine_ids"})
    data["part_number"] = data["part_number"].strip().upper()
    part = SparePart(**data)
    db.add(part)
    db.flush()
    for mid in payload.compatible_machine_ids:
        db.add(MachinePartCompatibility(machine_id=mid, part_id=part.id))
    record_audit(db, user_id=current_user.id, action="spare_part_created", entity_type="spare_part", entity_id=part.id)
    db.commit()
    db.refresh(part)
    return {"id": part.id, "part_number": part.part_number}


@router.get("/api/spare-parts/reorder-recommendations")
def get_reorder_recommendations(db: Session = Depends(get_db)):
    """Identify spare parts needed based on low stock, open work orders, and elevated failure predictions."""
    parts = db.query(SparePart).all()
    high_risk_machines = {
        p.machine_id
        for p in db.query(Prediction).filter(Prediction.risk_category.in_(["degrading", "critical"])).all()
    }
    open_wo_machines = {
        w.machine_id
        for w in db.query(WorkOrder).filter(WorkOrder.status.notin_(["closed", "verified", "completed"])).all()
    }
    compat = db.query(MachinePartCompatibility).all()
    part_machines: dict[int, set[int]] = {}
    for c in compat:
        part_machines.setdefault(c.part_id, set()).add(c.machine_id)

    recs = []
    for p in parts:
        avail = p.available_quantity
        linked = part_machines.get(p.id, set())
        at_risk_count = len(linked & high_risk_machines)
        wo_demand_count = len(linked & open_wo_machines)
        if avail <= p.minimum_stock or (at_risk_count > 0 and avail <= p.minimum_stock + 2):
            reasons = []
            if avail <= p.minimum_stock:
                reasons.append(f"Available stock ({avail}) at/below minimum ({p.minimum_stock})")
            if at_risk_count > 0:
                reasons.append(f"{at_risk_count} compatible asset(s) flagged degrading/critical")
            if wo_demand_count > 0:
                reasons.append(f"{wo_demand_count} open work order(s) on compatible assets")
            recs.append(
                {
                    "part_id": p.id,
                    "part_number": p.part_number,
                    "name": p.name,
                    "available_quantity": avail,
                    "minimum_stock": p.minimum_stock,
                    "suggested_order_qty": p.reorder_quantity,
                    "estimated_cost": round(p.reorder_quantity * p.unit_cost, 2),
                    "reasons": reasons,
                }
            )
    return recs


@router.get("/api/spare-parts/{part_id}")
def get_spare_part_detail(part_id: int, db: Session = Depends(get_db)):
    p = db.query(SparePart).filter(SparePart.id == part_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Spare part not found.")
    sup = db.query(Supplier).filter(Supplier.id == p.supplier_id).first() if p.supplier_id else None
    compat_links = db.query(MachinePartCompatibility).filter(MachinePartCompatibility.part_id == p.id).all()
    m_ids = [c.machine_id for c in compat_links]
    machines = db.query(Machine).filter(Machine.id.in_(m_ids)).all() if m_ids else []
    txns = (
        db.query(InventoryTransaction)
        .filter(InventoryTransaction.part_id == p.id)
        .order_by(InventoryTransaction.created_at.desc())
        .all()
    )
    return {
        "part": {
            "id": p.id,
            "part_number": p.part_number,
            "name": p.name,
            "manufacturer": p.manufacturer,
            "category": p.category,
            "unit_cost": p.unit_cost,
            "current_stock": p.current_stock,
            "reserved_quantity": p.reserved_quantity,
            "available_quantity": p.available_quantity,
            "minimum_stock": p.minimum_stock,
            "reorder_quantity": p.reorder_quantity,
            "storage_location": p.storage_location,
            "supplier": {"id": sup.id, "name": sup.name, "lead_time_days": sup.lead_time_days, "contact": sup.contact_details} if sup else None,
        },
        "compatible_machines": [
            {"id": m.id, "asset_code": m.asset_code, "name": m.name, "operating_status": m.operating_status}
            for m in machines
        ],
        "transactions": [
            {
                "id": t.id,
                "transaction_type": t.transaction_type,
                "quantity": t.quantity,
                "work_order_id": t.work_order_id,
                "notes": t.notes,
                "created_at": t.created_at.isoformat(),
            }
            for t in txns
        ],
    }


@router.post("/api/spare-parts/{part_id}/transaction")
def record_part_transaction(
    part_id: int,
    payload: PartTransactionRequest,
    current_user: User = Depends(require_permission("parts:manage")),
    db: Session = Depends(get_db),
):
    p = db.query(SparePart).filter(SparePart.id == part_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Spare part not found.")
    qty = payload.quantity
    ttype = payload.transaction_type

    if ttype in ("add", "purchase", "return"):
        if qty <= 0:
            raise HTTPException(status_code=400, detail="Quantity must be positive.")
        p.current_stock += qty
        signed_qty = qty
    elif ttype == "remove":
        if qty <= 0 or p.current_stock < qty:
            raise HTTPException(status_code=400, detail="Invalid removal quantity or insufficient stock.")
        p.current_stock -= qty
        signed_qty = -qty
    elif ttype == "reserve":
        if qty <= 0 or p.available_quantity < qty:
            raise HTTPException(status_code=400, detail="Insufficient available quantity to reserve.")
        p.reserved_quantity += qty
        signed_qty = qty
    elif ttype == "release":
        if qty <= 0 or p.reserved_quantity < qty:
            raise HTTPException(status_code=400, detail="Cannot release more than reserved quantity.")
        p.reserved_quantity -= qty
        signed_qty = -qty
    elif ttype == "adjust":
        if qty < 0:
            raise HTTPException(status_code=400, detail="Adjusted stock cannot be negative.")
        signed_qty = qty - p.current_stock
        p.current_stock = qty
    else:
        raise HTTPException(status_code=400, detail=f"Unsupported transaction_type '{ttype}'.")

    txn = InventoryTransaction(
        part_id=p.id,
        transaction_type=ttype,
        quantity=signed_qty,
        work_order_id=payload.work_order_id,
        performed_by=current_user.id,
        notes=payload.notes,
    )
    db.add(txn)
    record_audit(db, user_id=current_user.id, action=f"inventory_{ttype}", entity_type="spare_part", entity_id=p.id, details={"quantity": signed_qty})
    db.commit()
    return {"id": txn.id, "current_stock": p.current_stock, "reserved_quantity": p.reserved_quantity, "available_quantity": p.available_quantity}


@router.get("/api/reports/catalog")
def get_report_catalog():
    return [{"key": k, "title": v} for k, v in REPORT_TYPES]


@router.get("/api/reports/kpis")
def get_reliability_kpis(
    plant_id: Optional[int] = None,
    machine_id: Optional[int] = None,
    days: int = Query(30, ge=1, le=365),
    performance_ratio: Optional[float] = Query(None, gt=0, le=1.0),
    quality_ratio: Optional[float] = Query(None, gt=0, le=1.0),
    db: Session = Depends(get_db),
):
    return calculate_reliability_kpis(
        db,
        plant_id=plant_id,
        machine_id=machine_id,
        days=days,
        production_performance_ratio=performance_ratio,
        production_quality_ratio=quality_ratio,
    )


@router.get("/api/reports/{report_type}")
def generate_report(
    report_type: str,
    plant_id: Optional[int] = None,
    days: int = Query(30, ge=1, le=365),
    db: Session = Depends(get_db),
):
    if report_type not in dict(REPORT_TYPES):
        raise HTTPException(status_code=404, detail=f"Unknown report type '{report_type}'.")
    return build_report_dataset(db, report_type, plant_id=plant_id, days=days)


@router.get("/api/reports/{report_type}/export")
def export_report(
    report_type: str,
    format: str = Query("csv"),
    plant_id: Optional[int] = None,
    days: int = Query(30, ge=1, le=365),
    db: Session = Depends(get_db),
):
    if report_type not in dict(REPORT_TYPES):
        raise HTTPException(status_code=404, detail=f"Unknown report type '{report_type}'.")
    report = build_report_dataset(db, report_type, plant_id=plant_id, days=days)
    fmt = format.lower()
    if fmt == "csv":
        return Response(
            content=export_report_csv(report),
            media_type="text/csv",
            headers={"Content-Disposition": f'attachment; filename="{report_type}.csv"'},
        )
    if fmt in ("xlsx", "excel"):
        return Response(
            content=export_report_xlsx(report),
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={"Content-Disposition": f'attachment; filename="{report_type}.xlsx"'},
        )
    if fmt == "pdf":
        return Response(
            content=export_report_pdf(report),
            media_type="application/pdf",
            headers={"Content-Disposition": f'attachment; filename="{report_type}.pdf"'},
        )
    raise HTTPException(status_code=400, detail="Format must be csv, xlsx, or pdf.")


@router.get("/api/notifications")
def list_notifications(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    items = (
        db.query(Notification)
        .filter(Notification.user_id == current_user.id)
        .order_by(Notification.created_at.desc())
        .limit(50)
        .all()
    )
    return [
        {
            "id": n.id,
            "notification_type": n.notification_type,
            "title": n.title,
            "message": n.message,
            "link": n.link,
            "read_at": n.read_at.isoformat() if n.read_at else None,
            "created_at": n.created_at.isoformat(),
        }
        for n in items
    ]


@router.post("/api/notifications/{notif_id}/read")
def mark_notification_read(notif_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    n = db.query(Notification).filter(Notification.id == notif_id, Notification.user_id == current_user.id).first()
    if not n:
        raise HTTPException(status_code=404, detail="Notification not found.")
    n.read_at = datetime.now(timezone.utc)
    db.commit()
    return {"id": n.id, "read_at": n.read_at.isoformat()}


@router.post("/api/notifications/read-all")
def mark_all_notifications_read(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    now = datetime.now(timezone.utc)
    db.query(Notification).filter(Notification.user_id == current_user.id, Notification.read_at.is_(None)).update({"read_at": now})
    db.commit()
    return {"status": "ok"}


@router.get("/api/audit-logs")
def list_audit_logs(
    entity_type: Optional[str] = None,
    limit: int = Query(100, ge=1, le=500),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(AuditLog)
    if entity_type:
        q = q.filter(AuditLog.entity_type == entity_type)
    logs = q.order_by(AuditLog.created_at.desc()).limit(limit).all()
    u_map = {u.id: u.name for u in db.query(User).all()}
    return [
        {
            "id": l.id,
            "user_name": u_map.get(l.user_id, "System") if l.user_id else "System",
            "action": l.action,
            "entity_type": l.entity_type,
            "entity_id": l.entity_id,
            "details": l.details,
            "created_at": l.created_at.isoformat(),
        }
        for l in logs
    ]


@router.get("/api/settings")
def get_system_settings(db: Session = Depends(get_db)):
    rows = db.query(SystemSetting).all()
    return {r.key: r.value_json for r in rows}


@router.put("/api/settings/{key}")
def update_system_setting(
    key: str,
    payload: SettingUpdate,
    current_user: User = Depends(require_permission("settings:manage")),
    db: Session = Depends(get_db),
):
    row = db.query(SystemSetting).filter(SystemSetting.key == key).first()
    if row:
        row.value_json = payload.value_json
        row.updated_at = datetime.now(timezone.utc)
    else:
        row = SystemSetting(key=key, value_json=payload.value_json)
        db.add(row)
    record_audit(db, user_id=current_user.id, action="setting_updated", entity_type="system_setting", entity_id=key)
    db.commit()
    return {"key": key, "value_json": row.value_json}
