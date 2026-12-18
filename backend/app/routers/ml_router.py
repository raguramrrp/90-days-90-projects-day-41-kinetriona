from __future__ import annotations

import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.auth import get_current_user, require_permission
from app.config import settings
from app.database import SessionLocal, get_db
from app.models.assets import Machine
from app.models.ml import ModelVersion, Prediction
from app.models.org import User
from app.models.sensors import Sensor
from app.services.alert_service import evaluate_sensor_and_prediction_alerts
from app.services.audit import record_audit
from app.services.health_index import compute_machine_health
from app.services.ml_pipeline import run_machine_inference, train_ai4i_models

router = APIRouter(tags=["ml"])


class TrainRequest(BaseModel):
    dataset_filename: str = "ai4i2020.csv"
    version_tag: Optional[str] = None
    auto_activate: bool = False


def _run_training_background(dataset_path: Path, version_tag: str, auto_activate: bool, user_id: int):
    db = SessionLocal()
    try:
        results = train_ai4i_models(dataset_path, Path(settings.MODEL_ARTIFACT_DIR))
        for key, info in results.items():
            task_type = {"classifier": "classification", "anomaly": "anomaly_detection", "rul": "rul_regression"}[key]
            status_val = "active" if auto_activate else "staged"
            if auto_activate:
                db.query(ModelVersion).filter(ModelVersion.task_type == task_type, ModelVersion.status == "active").update(
                    {"status": "archived"}
                )
            mv = ModelVersion(
                model_name=info["model_name"],
                version=version_tag,
                task_type=task_type,
                algorithm=info["algorithm"],
                dataset_reference=dataset_path.name,
                validation_method="80/20 stratified holdout + 5-fold CV",
                feature_schema=list(info["metrics"].get("feature_importance", {}).keys()) or ["air_temp_k", "process_temp_k", "rotational_speed_rpm", "torque_nm", "tool_wear_min", "temp_diff_k", "power_proxy_w"],
                evaluation_metrics=info["metrics"],
                artifact_location=info["artifact_location"],
                status=status_val,
                limitations="Trained on UCI AI4I 2020 rotary industrial equipment dataset; requires valid temperature, speed/vibration, and current/torque mapping.",
            )
            db.add(mv)
        record_audit(db, user_id=user_id, action="models_trained", entity_type="model_version", entity_id=version_tag)
        db.commit()
    finally:
        db.close()


@router.get("/api/ml/models")
def list_models(db: Session = Depends(get_db)):
    models = db.query(ModelVersion).order_by(ModelVersion.created_at.desc()).all()
    datasets = [p.name for p in Path(settings.DATASET_DIR).glob("*.csv")]
    return {
        "available_datasets": datasets,
        "models": [
            {
                "id": m.id,
                "model_name": m.model_name,
                "version": m.version,
                "task_type": m.task_type,
                "algorithm": m.algorithm,
                "dataset_reference": m.dataset_reference,
                "validation_method": m.validation_method,
                "feature_schema": m.feature_schema,
                "evaluation_metrics": m.evaluation_metrics,
                "artifact_location": m.artifact_location,
                "status": m.status,
                "limitations": m.limitations,
                "created_at": m.created_at.isoformat(),
            }
            for m in models
        ],
    }


@router.post("/api/ml/train")
def trigger_model_training(
    payload: TrainRequest,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(require_permission("models:manage")),
    db: Session = Depends(get_db),
):
    dataset_path = Path(settings.DATASET_DIR) / Path(payload.dataset_filename).name
    if not dataset_path.exists():
        raise HTTPException(status_code=404, detail=f"Dataset '{payload.dataset_filename}' not found in data/datasets/.")

    v_tag = payload.version_tag or datetime.now(timezone.utc).strftime("%Y.%m.%d.%H%M%S")
    background_tasks.add_task(_run_training_background, dataset_path, v_tag, payload.auto_activate, current_user.id)
    return {"message": f"Training job queued for dataset {dataset_path.name}", "version": v_tag, "auto_activate": payload.auto_activate}


@router.post("/api/ml/models/{model_id}/activate")
def activate_model(
    model_id: int,
    current_user: User = Depends(require_permission("models:manage")),
    db: Session = Depends(get_db),
):
    mv = db.query(ModelVersion).filter(ModelVersion.id == model_id).first()
    if not mv:
        raise HTTPException(status_code=404, detail="Model version not found.")
    if not Path(mv.artifact_location).exists():
        raise HTTPException(status_code=400, detail="Model artifact file is missing on disk.")

    db.query(ModelVersion).filter(ModelVersion.task_type == mv.task_type, ModelVersion.status == "active").update(
        {"status": "archived"}
    )
    mv.status = "active"
    record_audit(db, user_id=current_user.id, action="model_activated", entity_type="model_version", entity_id=mv.id)
    db.commit()
    return {"id": mv.id, "status": mv.status}


@router.post("/api/ml/models/{model_id}/rollback")
def rollback_model(
    model_id: int,
    current_user: User = Depends(require_permission("models:manage")),
    db: Session = Depends(get_db),
):
    return activate_model(model_id, current_user=current_user, db=db)


@router.post("/api/ml/predict/{machine_id}")
def predict_single_machine(
    machine_id: int,
    current_user: User = Depends(require_permission("read")),
    db: Session = Depends(get_db),
):
    machine = db.query(Machine).filter(Machine.id == machine_id).first()
    if not machine:
        raise HTTPException(status_code=404, detail="Machine not found.")
    t0 = time.perf_counter()
    try:
        res = run_machine_inference(db, machine, persist=True)
    except (RuntimeError, ValueError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    latest_pred = db.query(Prediction).filter(Prediction.machine_id == machine.id).order_by(Prediction.created_at.desc()).first()
    evaluate_sensor_and_prediction_alerts(db, machine, prediction=latest_pred)
    health = compute_machine_health(db, machine, persist=True)
    db.commit()
    res["latency_ms"] = round((time.perf_counter() - t0) * 1000.0, 2)
    res["health"] = health
    return res


@router.post("/api/ml/predict-all")
def predict_all_machines(
    current_user: User = Depends(require_permission("models:manage")),
    db: Session = Depends(get_db),
):
    machines = db.query(Machine).all()
    evaluated = 0
    skipped = []
    for m in machines:
        try:
            run_machine_inference(db, m, persist=True)
            latest_pred = db.query(Prediction).filter(Prediction.machine_id == m.id).order_by(Prediction.created_at.desc()).first()
            evaluate_sensor_and_prediction_alerts(db, m, prediction=latest_pred)
            compute_machine_health(db, m, persist=True)
            evaluated += 1
        except Exception as exc:
            skipped.append({"asset_code": m.asset_code, "reason": str(exc)})
    db.commit()
    return {"evaluated": evaluated, "skipped": skipped}


@router.get("/api/ml/monitoring")
def get_model_monitoring(db: Session = Depends(get_db)):
    preds = db.query(Prediction).order_by(Prediction.created_at.desc()).limit(100).all()
    risk_dist = {"healthy": 0, "watch": 0, "degrading": 0, "critical": 0}
    avg_conf = 0.0
    low_conf_count = 0
    for p in preds:
        risk_dist[p.risk_category] = risk_dist.get(p.risk_category, 0) + 1
        avg_conf += p.confidence
        if p.confidence < 0.65:
            low_conf_count += 1
    total_sensors = db.query(Sensor).count()
    offline_sensors = db.query(Sensor).filter(Sensor.status == "offline").count()
    return {
        "total_predictions_sampled": len(preds),
        "risk_distribution": risk_dist,
        "average_confidence_pct": round((avg_conf / len(preds)) * 100.0, 1) if preds else None,
        "low_confidence_predictions": low_conf_count,
        "missing_or_offline_sensors": offline_sensors,
        "total_sensors": total_sensors,
    }
