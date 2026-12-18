from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy.orm import Session

from app.models.assets import Machine
from app.models.inventory import InventoryTransaction, SparePart
from app.models.maintenance import MaintenanceHistory, MaintenancePlan, WorkOrder


def calculate_reliability_kpis(
    db: Session,
    *,
    plant_id: int | None = None,
    machine_id: int | None = None,
    days: int = 30,
    production_performance_ratio: float | None = None,
    production_quality_ratio: float | None = None,
) -> dict[str, Any]:
    """
    Calculate industrial reliability metrics strictly from stored database records.
    Never invents missing production performance/quality metrics: OEE is only computed
    when both performance and quality ratios are explicitly supplied.
    """
    now = datetime.now(timezone.utc)
    cutoff = now - timedelta(days=days)

    m_query = db.query(Machine)
    if plant_id is not None:
        m_query = m_query.filter(Machine.plant_id == plant_id)
    if machine_id is not None:
        m_query = m_query.filter(Machine.id == machine_id)
    machines = m_query.all()
    machine_ids = [m.id for m in machines]

    if not machine_ids:
        return {
            "mtbf_hours": None,
            "mttr_hours": None,
            "availability_pct": None,
            "oee_pct": None,
            "oee_note": "No matching machines found.",
            "total_downtime_hours": 0.0,
            "unplanned_downtime_hours": 0.0,
            "planned_maintenance_pct": None,
            "pm_compliance_pct": None,
            "pdm_compliance_pct": None,
            "failure_count": 0,
            "total_maintenance_cost": 0.0,
            "parts_consumed_units": 0,
            "repeat_failure_rate_pct": None,
            "machine_count": 0,
        }

    histories = (
        db.query(MaintenanceHistory)
        .filter(MaintenanceHistory.machine_id.in_(machine_ids), MaintenanceHistory.completed_at >= cutoff)
        .all()
    )
    all_histories = db.query(MaintenanceHistory).filter(MaintenanceHistory.machine_id.in_(machine_ids)).all()
    work_orders = (
        db.query(WorkOrder)
        .filter(WorkOrder.machine_id.in_(machine_ids), WorkOrder.created_at >= cutoff)
        .all()
    )
    plans = db.query(MaintenancePlan).filter(MaintenancePlan.machine_id.in_(machine_ids), MaintenancePlan.active.is_(True)).all()

    total_operating_hours = sum(float(m.operating_hours or 0.0) for m in machines)
    window_scheduled_hours = len(machines) * days * 24.0

    failures = [h for h in all_histories if h.was_failure]
    window_failures = [h for h in histories if h.was_failure]

    total_downtime = sum(float(h.downtime_hours or 0.0) for h in histories)
    unplanned_downtime = sum(float(h.downtime_hours or 0.0) for h in window_failures)
    total_cost = sum(float(h.cost or 0.0) for h in histories)

    mtbf = round(total_operating_hours / len(failures), 1) if failures and total_operating_hours > 0 else None
    repair_events = [h for h in histories if float(h.downtime_hours or 0.0) > 0]
    mttr = round(sum(float(h.downtime_hours) for h in repair_events) / len(repair_events), 2) if repair_events else None

    uptime_hours = max(0.0, window_scheduled_hours - total_downtime)
    availability_pct = round((uptime_hours / window_scheduled_hours) * 100.0, 2) if window_scheduled_hours > 0 else None

    oee_pct = None
    oee_note = "Production performance & quality yield data not provided; OEE omitted."
    if (
        availability_pct is not None
        and production_performance_ratio is not None
        and production_quality_ratio is not None
    ):
        oee_pct = round((availability_pct / 100.0) * production_performance_ratio * production_quality_ratio * 100.0, 2)
        oee_note = "Calculated from Availability × supplied Performance × supplied Quality."

    planned_wos = [w for w in work_orders if w.maintenance_type in ("preventive", "predictive", "condition_based", "inspection", "calibration", "lubrication")]
    planned_pct = round((len(planned_wos) / len(work_orders)) * 100.0, 1) if work_orders else None

    pm_wos = [w for w in work_orders if w.maintenance_type == "preventive"]
    pm_done = [w for w in pm_wos if w.status in ("completed", "verified", "closed")]
    pm_compliance = round((len(pm_done) / len(pm_wos)) * 100.0, 1) if pm_wos else None

    pdm_wos = [w for w in work_orders if w.maintenance_type == "predictive"]
    pdm_done = [w for w in pdm_wos if w.status in ("completed", "verified", "closed")]
    pdm_compliance = round((len(pdm_done) / len(pdm_wos)) * 100.0, 1) if pdm_wos else None

    wo_ids = [w.id for w in work_orders]
    parts_consumed = 0
    if wo_ids:
        txns = (
            db.query(InventoryTransaction)
            .filter(InventoryTransaction.work_order_id.in_(wo_ids), InventoryTransaction.transaction_type == "consume")
            .all()
        )
        parts_consumed = sum(abs(int(t.quantity)) for t in txns)

    # Repeat failure rate: machines with >1 failure / machines with >=1 failure
    fail_counts: dict[int, int] = {}
    for f in failures:
        fail_counts[f.machine_id] = fail_counts.get(f.machine_id, 0) + 1
    repeat_rate = (
        round((sum(1 for c in fail_counts.values() if c > 1) / len(fail_counts)) * 100.0, 1)
        if fail_counts
        else 0.0
    )

    return {
        "mtbf_hours": mtbf,
        "mttr_hours": mttr,
        "availability_pct": availability_pct,
        "oee_pct": oee_pct,
        "oee_note": oee_note,
        "total_downtime_hours": round(total_downtime, 2),
        "unplanned_downtime_hours": round(unplanned_downtime, 2),
        "planned_maintenance_pct": planned_pct,
        "pm_compliance_pct": pm_compliance,
        "pdm_compliance_pct": pdm_compliance,
        "failure_count": len(window_failures),
        "historical_failure_count": len(failures),
        "total_maintenance_cost": round(total_cost, 2),
        "parts_consumed_units": parts_consumed,
        "repeat_failure_rate_pct": repeat_rate,
        "machine_count": len(machines),
        "active_maintenance_plans": len(plans),
        "formulas": {
            "mtbf": "Total Operating Hours / Historical Failure Incidents",
            "mttr": "Total Repair Downtime Hours / Repair Events",
            "availability": "(Scheduled Window Hours - Total Downtime Hours) / Scheduled Window Hours × 100",
            "oee": "Availability × Performance × Quality (computed only when production yield & rate metrics exist)",
        },
    }
