from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.models.inventory import InventoryTransaction, SparePart
from app.models.maintenance import MaintenanceHistory, WorkOrder, WorkOrderLabor, WorkOrderTask
from app.models.org import User
from app.services.audit import notify_users, record_audit


WORK_ORDER_TRANSITIONS: dict[str, set[str]] = {
    "draft": {"pending_approval", "approved", "scheduled"},
    "pending_approval": {"approved", "draft"},
    "approved": {"scheduled", "assigned", "in_progress"},
    "scheduled": {"assigned", "in_progress", "waiting_for_parts"},
    "assigned": {"in_progress", "waiting_for_parts", "scheduled"},
    "in_progress": {"waiting_for_parts", "completed", "assigned"},
    "waiting_for_parts": {"in_progress", "scheduled", "assigned"},
    "completed": {"verified", "in_progress"},
    "verified": {"closed"},
    "closed": set(),
}


def next_work_order_number(db: Session) -> str:
    last = db.query(WorkOrder).order_by(WorkOrder.id.desc()).first()
    seq = (last.id + 1) if last else 101
    return f"WO-{datetime.now(timezone.utc).year}-{seq:04d}"


def transition_work_order(
    db: Session,
    wo: WorkOrder,
    *,
    new_status: str,
    user: User,
    notes: str = "",
    assigned_user_id: int | None = None,
    planned_start: datetime | None = None,
    due_date: datetime | None = None,
    downtime_hours: float = 0.0,
    maintenance_cost: float | None = None,
) -> WorkOrder:
    if new_status != wo.status:
        allowed = WORK_ORDER_TRANSITIONS.get(wo.status, set())
        if new_status not in allowed:
            raise ValueError(f"Invalid work-order transition from '{wo.status}' to '{new_status}'.")

    if new_status == "approved" and user.role not in ("administrator", "plant_manager", "maintenance_supervisor"):
        raise PermissionError("Only Plant Managers, Maintenance Supervisors, or Administrators can approve work orders.")
    if new_status in ("verified", "closed") and user.role not in ("administrator", "plant_manager", "maintenance_supervisor", "reliability_engineer"):
        raise PermissionError("Only Supervisors, Reliability Engineers, Plant Managers, or Administrators can verify/close work orders.")

    prev_status = wo.status
    wo.status = new_status

    if new_status == "approved":
        wo.approved_by = user.id
    if assigned_user_id is not None:
        wo.assigned_user_id = assigned_user_id
        notify_users(
            db,
            user_ids=[assigned_user_id],
            notification_type="work_order_assigned",
            title=f"Assigned {wo.work_order_number}",
            message=f"You have been assigned: {wo.title}",
            link=f"/work-orders/{wo.id}",
        )
    if planned_start is not None:
        wo.planned_start = planned_start
    if due_date is not None:
        wo.due_date = due_date

    if new_status == "completed":
        wo.completed_at = datetime.now(timezone.utc)
    if new_status in ("verified", "closed") and prev_status not in ("verified", "closed"):
        if wo.completed_at is None:
            wo.completed_at = datetime.now(timezone.utc)
        # Compute actual parts + labor cost if not supplied
        existing_hist = db.query(MaintenanceHistory).filter(MaintenanceHistory.work_order_id == wo.id).first()
        if not existing_hist:
            labor_hrs = sum(float(l.hours) for l in wo.labor_entries)
            parts_txns = (
                db.query(InventoryTransaction)
                .filter(
                    InventoryTransaction.work_order_id == wo.id,
                    InventoryTransaction.transaction_type == "consume",
                )
                .all()
            )
            parts_cost = 0.0
            for txn in parts_txns:
                part = db.query(SparePart).filter(SparePart.id == txn.part_id).first()
                if part:
                    parts_cost += abs(txn.quantity) * float(part.unit_cost)
            computed_cost = maintenance_cost if maintenance_cost is not None else round(parts_cost + labor_hrs * 45.0, 2)
            db.add(
                MaintenanceHistory(
                    machine_id=wo.machine_id,
                    work_order_id=wo.id,
                    maintenance_type=wo.maintenance_type,
                    description=wo.title + (f" — {notes}" if notes else ""),
                    downtime_hours=downtime_hours,
                    cost=computed_cost,
                    was_failure=wo.maintenance_type in ("corrective", "emergency"),
                    completed_at=wo.completed_at or datetime.now(timezone.utc),
                )
            )

    record_audit(
        db,
        user_id=user.id,
        action=f"work_order_{new_status}",
        entity_type="work_order",
        entity_id=wo.id,
        details={"from": prev_status, "to": new_status, "notes": notes},
    )
    db.flush()
    return wo


def consume_part_for_work_order(
    db: Session,
    *,
    wo: WorkOrder,
    part: SparePart,
    quantity: int,
    user: User,
    notes: str = "",
) -> InventoryTransaction:
    if quantity <= 0:
        raise ValueError("Quantity must be positive.")
    if part.current_stock < quantity:
        raise ValueError(f"Insufficient stock for {part.part_number} ({part.current_stock} available).")

    part.current_stock -= quantity
    if part.reserved_quantity > 0:
        part.reserved_quantity = max(0, part.reserved_quantity - quantity)

    txn = InventoryTransaction(
        part_id=part.id,
        transaction_type="consume",
        quantity=-quantity,
        work_order_id=wo.id,
        performed_by=user.id,
        notes=notes or f"Consumed on {wo.work_order_number}",
    )
    db.add(txn)
    record_audit(
        db,
        user_id=user.id,
        action="part_consumed",
        entity_type="spare_part",
        entity_id=part.id,
        details={"work_order": wo.work_order_number, "quantity": quantity},
    )
    db.flush()
    return txn
