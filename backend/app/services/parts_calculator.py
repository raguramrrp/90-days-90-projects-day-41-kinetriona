from __future__ import annotations

from typing import Any

from sqlalchemy.orm import Session

from app.models.assets import Machine
from app.models.inventory import MachinePartCompatibility, SparePart, Supplier
from app.models.ml import Prediction


LABOR_RATE_USD = 45.0
SAFETY_BUFFER_DAYS = 2.0


def calculate_machine_parts_replacement(db: Session, machine: Machine) -> dict[str, Any]:
    """
    Calculate spare-part replacement readiness, order-by timing, and replacement cost
    from compatible inventory records, supplier lead time, and latest RUL estimate.
    """
    compat = db.query(MachinePartCompatibility).filter(MachinePartCompatibility.machine_id == machine.id).all()
    part_ids = [c.part_id for c in compat]
    parts = db.query(SparePart).filter(SparePart.id.in_(part_ids)).all() if part_ids else []
    suppliers = {s.id: s for s in db.query(Supplier).all()}

    latest_pred = (
        db.query(Prediction)
        .filter(Prediction.machine_id == machine.id)
        .order_by(Prediction.created_at.desc())
        .first()
    )
    rul_days = float(latest_pred.estimated_rul) if (latest_pred and latest_pred.rul_supported and latest_pred.estimated_rul is not None) else None
    failure_prob = float(latest_pred.failure_probability) if latest_pred else 0.0

    # Estimate labor hours by equipment type
    est_labor_hours = 4.0 if machine.machine_type in ("Air Compressor", "Gearbox", "Generator", "Turbine") else 3.0
    labor_cost = round(est_labor_hours * LABOR_RATE_USD, 2)

    items: list[dict[str, Any]] = []
    total_parts_cost = 0.0
    for p in parts:
        sup = suppliers.get(p.supplier_id) if p.supplier_id else None
        lead_days = int(sup.lead_time_days) if sup else 7
        avail = p.available_quantity
        total_parts_cost += float(p.unit_cost)

        order_by_days: float | None = None
        if rul_days is not None:
            order_by_days = round(max(0.0, rul_days - lead_days - SAFETY_BUFFER_DAYS), 1)

        need_reorder = avail <= p.minimum_stock or (avail == 0)
        if avail == 0 and (rul_days is not None and rul_days <= lead_days + SAFETY_BUFFER_DAYS or failure_prob >= 0.55):
            action_status = "ORDER_IMMEDIATELY"
        elif need_reorder:
            action_status = "REORDER_RECOMMENDED"
        elif rul_days is not None and order_by_days is not None and order_by_days <= 5.0:
            action_status = "PREPARE_REPLACEMENT"
        else:
            action_status = "STOCK_READY"

        items.append(
            {
                "part_id": p.id,
                "part_number": p.part_number,
                "name": p.name,
                "category": p.category,
                "unit_cost": round(float(p.unit_cost), 2),
                "current_stock": p.current_stock,
                "reserved_quantity": p.reserved_quantity,
                "available_quantity": avail,
                "minimum_stock": p.minimum_stock,
                "lead_time_days": lead_days,
                "supplier_name": sup.name if sup else "Unassigned Supplier",
                "order_by_days": order_by_days,
                "action_status": action_status,
            }
        )

    return {
        "machine_id": machine.id,
        "asset_code": machine.asset_code,
        "estimated_rul_days": rul_days,
        "estimated_labor_hours": est_labor_hours,
        "labor_rate_usd": LABOR_RATE_USD,
        "estimated_labor_cost": labor_cost,
        "estimated_parts_cost": round(total_parts_cost, 2),
        "estimated_total_cost": round(total_parts_cost + labor_cost, 2),
        "compatible_parts": items,
        "formula": "Order Deadline = Estimated RUL - Supplier Lead Time - 2d Safety Buffer | Total Cost = Parts + (Est. Hours × $45/hr)",
    }
