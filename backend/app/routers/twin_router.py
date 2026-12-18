from __future__ import annotations

from datetime import datetime, timezone
from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.auth import require_roles
from app.database import get_db
from app.models.alerts import Alert
from app.models.assets import Machine
from app.models.org import User
from app.services.audit import record_audit
from app.services.digital_twin_engine import FAULT_CATALOG, twin_engine
from app.services.realtime import broadcast_sync

router = APIRouter(prefix="/api/twin", tags=["digital-twin"])


class ControlRequest(BaseModel):
    action: Literal["start", "stop", "maintenance", "estop", "reset"]


class FaultInjectRequest(BaseModel):
    fault_type: str
    machine_code: Optional[str] = None


class FaultClearRequest(BaseModel):
    machine_code: str
    fault_type: Optional[str] = None


class QualityLimitsRequest(BaseModel):
    tds_max_mg_l: float
    ph_min: float
    ph_max: float
    turbidity_max_ntu: float
    uv_min_mw_cm2: float
    dissolved_ozone_min_mg_l: float
    dissolved_ozone_max_mg_l: float


def _sync_machine_db_status(db: Session, code: str, twin_state: str) -> Machine | None:
    m = db.query(Machine).filter(Machine.asset_code == code).first()
    if m:
        mapped = {
            "RUNNING": "healthy",
            "STARTING": "healthy",
            "IDLE": "healthy",
            "WARNING": "watch",
            "FAULT": "critical",
            "OFFLINE": "offline",
            "MAINTENANCE": "offline",
            "EMERGENCY_STOP": "critical",
        }.get(twin_state, "healthy")
        m.operating_status = mapped
    return m


@router.get("/state")
def get_twin_state(zone_code: Optional[str] = None):
    return twin_engine.get_snapshot(zone_code=zone_code)


@router.get("/machines/{code}")
def get_twin_machine(code: str):
    ms = twin_engine.machines.get(code)
    if not ms:
        raise HTTPException(status_code=404, detail=f"Twin equipment '{code}' not found.")
    return twin_engine._serialize_machine(ms)


@router.post("/machines/{code}/control")
def control_twin_machine(
    code: str,
    payload: ControlRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_roles(["administrator", "plant_manager", "reliability_engineer", "maintenance_supervisor", "technician"])
    ),
):
    try:
        ms = twin_engine.control_machine(code, payload.action)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc))

    twin_engine.step(0.5)
    db_machine = _sync_machine_db_status(db, code, ms.state)
    record_audit(
        db,
        user_id=current_user.id,
        action=f"twin_control_{payload.action}",
        entity_type="machine",
        entity_id=str(db_machine.id if db_machine else code),
        details={"machine_code": code, "state": ms.state},
    )
    db.commit()
    broadcast_sync("twin_update", {"code": code, "state": ms.state})
    return twin_engine._serialize_machine(ms)


@router.post("/faults/inject")
def inject_twin_fault(
    payload: FaultInjectRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_roles(["administrator", "plant_manager", "reliability_engineer", "maintenance_supervisor", "technician"])
    ),
):
    try:
        res = twin_engine.inject_fault(payload.fault_type, payload.machine_code)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    code = res["machine_code"]
    db_machine = _sync_machine_db_status(db, code, res["state"])
    if db_machine:
        seq = (db.query(Alert).count() or 0) + 1
        meta = FAULT_CATALOG[payload.fault_type]
        db.add(
            Alert(
                alert_code=f"ALT-TWIN-{seq:05d}",
                machine_id=db_machine.id,
                alert_type=f"twin_{payload.fault_type}",
                severity=meta["severity"],
                title=f"Fault Simulation: {meta['label']} on {code}",
                description=f"Operator injected {meta['label']}. Recommended: {meta['recommendation']}",
                observed_value=res["state"],
                expected_range="RUNNING (Nominal)",
                trigger_evidence={"fault_type": payload.fault_type, "source": "digital_twin_simulation"},
                status="new",
                created_at=datetime.now(timezone.utc),
            )
        )
    record_audit(
        db,
        user_id=current_user.id,
        action="twin_fault_inject",
        entity_type="machine",
        entity_id=str(db_machine.id if db_machine else code),
        details=res,
    )
    db.commit()
    broadcast_sync("twin_fault", res)
    return res


@router.post("/faults/clear")
def clear_twin_fault(
    payload: FaultClearRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_roles(["administrator", "plant_manager", "reliability_engineer", "maintenance_supervisor", "technician"])
    ),
):
    try:
        ms = twin_engine.clear_faults(payload.machine_code, payload.fault_type)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    db_machine = _sync_machine_db_status(db, payload.machine_code, ms.state)
    record_audit(
        db,
        user_id=current_user.id,
        action="twin_fault_clear",
        entity_type="machine",
        entity_id=str(db_machine.id if db_machine else payload.machine_code),
        details={"machine_code": payload.machine_code, "state": ms.state},
    )
    db.commit()
    broadcast_sync("twin_recover", {"code": payload.machine_code, "state": ms.state})
    return twin_engine._serialize_machine(ms)


@router.post("/estop")
def trigger_plant_estop(
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_roles(["administrator", "plant_manager", "reliability_engineer", "maintenance_supervisor", "technician"])
    ),
):
    twin_engine.trigger_global_estop()
    twin_engine.step(0.5)
    record_audit(db, user_id=current_user.id, action="twin_global_estop", entity_type="plant", entity_id="1", details={})
    db.commit()
    broadcast_sync("twin_estop", {"global_estop": True})
    return {"global_estop": True}


@router.post("/reset-all")
def reset_plant_estop(
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_roles(["administrator", "plant_manager", "reliability_engineer", "maintenance_supervisor"])
    ),
):
    twin_engine.reset_global_estop()
    twin_engine.step(2.2)
    twin_engine.step(0.5)
    for m in db.query(Machine).all():
        if m.asset_code in twin_engine.machines:
            _sync_machine_db_status(db, m.asset_code, twin_engine.machines[m.asset_code].state)
    record_audit(db, user_id=current_user.id, action="twin_reset_all", entity_type="plant", entity_id="1", details={})
    db.commit()
    broadcast_sync("twin_reset", {"global_estop": False})
    return {"global_estop": False}


@router.post("/step")
def step_twin_simulation(dt: float = 1.0):
    twin_engine.step(dt=dt)
    return {"sim_time_sec": round(twin_engine.sim_time_sec, 1), "tick_count": twin_engine.tick_count}


@router.put("/quality-limits")
def update_quality_limits(
    payload: QualityLimitsRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["administrator", "plant_manager", "reliability_engineer"])),
):
    with twin_engine._lock:
        twin_engine.quality_limits.update(payload.model_dump())
    twin_engine.step(0.5)
    record_audit(
        db,
        user_id=current_user.id,
        action="twin_quality_limits_update",
        entity_type="system",
        entity_id="bis_fssai",
        details=payload.model_dump(),
    )
    db.commit()
    return twin_engine.quality_limits
