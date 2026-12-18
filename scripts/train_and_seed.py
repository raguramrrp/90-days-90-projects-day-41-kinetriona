from __future__ import annotations

import csv
import math
import sys
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import numpy as np

ROOT_DIR = Path(__file__).resolve().parent.parent
BACKEND_DIR = ROOT_DIR / "backend"
sys.path.insert(0, str(BACKEND_DIR))

from app.auth import hash_password
from app.config import settings
from app.database import SessionLocal
from app.models.admin import SystemSetting
from app.models.alerts import AlertRule
from app.models.assets import Component, Machine
from app.models.inventory import MachinePartCompatibility, SparePart, Supplier
from app.models.maintenance import MaintenanceHistory, MaintenancePlan, WorkOrder, WorkOrderTask
from app.models.ml import ModelVersion, Prediction
from app.models.org import Plant, ProductionArea, ProductionLine, User
from app.models.sensors import ConnectorConfig, IngestionJob, Sensor, SensorReading
from app.services.alert_service import evaluate_sensor_and_prediction_alerts
from app.services.health_index import compute_machine_health
from app.services.ml_pipeline import run_machine_inference, train_ai4i_models
from app.services.plant_catalog import EQUIPMENT_CATALOG, ZONE_CATALOG


def generate_telemetry_series(
    *,
    hours: int,
    interval_minutes: int,
    base: float,
    noise_std: float,
    drift_total: float = 0.0,
    spike_at_end: bool = False,
    spike_magnitude: float = 0.0,
    seed: int = 42,
) -> list[tuple[datetime, float]]:
    rng = np.random.default_rng(seed)
    now = datetime.now(timezone.utc).replace(second=0, microsecond=0)
    total_steps = int((hours * 60) / interval_minutes)
    out: list[tuple[datetime, float]] = []
    for i in range(total_steps):
        frac = i / max(1, total_steps - 1)
        ts = now - timedelta(minutes=(total_steps - 1 - i) * interval_minutes)
        wave = math.sin(frac * math.pi * 6.0) * (noise_std * 0.6)
        val = base + drift_total * (frac**1.8) + wave + float(rng.normal(0.0, noise_std))
        if spike_at_end and 0.88 <= frac <= 0.96:
            peak_weight = 1.0 - abs(frac - 0.92) / 0.04
            val += spike_magnitude * max(0.0, peak_weight)
        out.append((ts, round(max(0.1, val), 3)))
    return out


def main() -> None:
    dataset_path = Path(settings.DATASET_DIR) / "ai4i2020.csv"
    print(f"[1/4] Training ML models on {dataset_path}...", flush=True)
    ml_results = train_ai4i_models(dataset_path, Path(settings.MODEL_ARTIFACT_DIR))
    for k, info in ml_results.items():
        print(f"   -> {info['model_name']} ({info['algorithm']}): {info['metrics']}", flush=True)

    db = SessionLocal()
    try:
        if db.query(Plant).count() > 0:
            print("[INFO] Database already populated; skipping seed insertion.", flush=True)
            return

        print("[2/4] Registering trained ModelVersions & system configuration...", flush=True)
        for key, info in ml_results.items():
            task_type = {"classifier": "classification", "anomaly": "anomaly_detection", "rul": "rul_regression"}[key]
            db.add(
                ModelVersion(
                    model_name=info["model_name"],
                    version=info["version"],
                    task_type=task_type,
                    algorithm=info["algorithm"],
                    dataset_reference=info.get("dataset_reference", "UCI AI4I 2020 Predictive Maintenance Dataset (ai4i2020.csv)"),
                    validation_method=info.get("validation_method", "80/20 stratified holdout + 5-fold CV"),
                    feature_schema=list(info["metrics"].get("feature_importance", {}).keys())
                    or [
                        "air_temp_k",
                        "process_temp_k",
                        "rotational_speed_rpm",
                        "torque_nm",
                        "tool_wear_min",
                        "temp_diff_k",
                        "power_proxy_w",
                    ],
                    evaluation_metrics=info["metrics"],
                    artifact_location=info["artifact_location"],
                    status="active",
                    limitations="Validated on documented public industrial benchmark datasets; sensor domain mapping and trajectory sufficiency rules apply at inference.",
                )
            )

        db.add_all(
            [
                SystemSetting(
                    key="health_index_weights",
                    value_json={
                        "sensor_condition": settings.HEALTH_WEIGHT_SENSOR,
                        "failure_risk": settings.HEALTH_WEIGHT_FAILURE_RISK,
                        "anomaly_severity": settings.HEALTH_WEIGHT_ANOMALY,
                        "data_quality": settings.HEALTH_WEIGHT_QUALITY,
                    },
                ),
                SystemSetting(
                    key="risk_thresholds",
                    value_json={"watch": 0.30, "degrading": 0.55, "critical": 0.75},
                ),
            ]
        )

        print("[3/4] Creating plants, production hierarchy, users, and assets...", flush=True)
        plant1 = Plant(
            code="NMP-01",
            name="Nellai Drinking Water Bottling Plant",
            location="Tirunelveli Industrial Corridor, Tamil Nadu",
            timezone="Asia/Kolkata",
            description="Purified drinking water treatment, 40-bar PET blow molding, rotary filling, labeling & shrink-pack facility.",
            layout_image_url="/assets/plant-floor.jpg",
        )
        db.add(plant1)
        db.flush()

        # Users for all 6 roles
        default_pw = hash_password("Kinetriona#2026")
        users = {
            "admin": User(name="Arjun Krishnan", email="admin@kinetriona.io", password_hash=default_pw, role="administrator", plant_scope_id=None),
            "manager": User(name="Meenakshi Sundaram", email="manager@kinetriona.io", password_hash=default_pw, role="plant_manager", plant_scope_id=plant1.id),
            "engineer": User(name="Karthik Raja", email="engineer@kinetriona.io", password_hash=default_pw, role="reliability_engineer", plant_scope_id=plant1.id),
            "supervisor": User(name="Senthil Kumar", email="supervisor@kinetriona.io", password_hash=default_pw, role="maintenance_supervisor", plant_scope_id=plant1.id),
            "tech": User(name="Vigneshwari M", email="tech@kinetriona.io", password_hash=default_pw, role="technician", plant_scope_id=plant1.id),
            "viewer": User(name="Deepak Nair", email="viewer@kinetriona.io", password_hash=default_pw, role="viewer", plant_scope_id=plant1.id),
        }
        db.add_all(users.values())
        db.flush()

        # Plant 1 Areas: All 15 Ordered Packaged Drinking Water Production Zones
        zone_areas: dict[str, ProductionArea] = {}
        for z in ZONE_CATALOG:
            area_obj = ProductionArea(
                plant_id=plant1.id,
                name=z.name,
                description=z.description,
                label_x=z.label_x,
                label_y=z.label_y,
            )
            zone_areas[z.code] = area_obj
            db.add(area_obj)
        db.flush()

        line_intake = ProductionLine(area_id=zone_areas["ZONE 01"].id, name="Line 01 (Water Intake & Pretreatment)", status="operational")
        line_ro = ProductionLine(area_id=zone_areas["ZONE 03"].id, name="Line 02 (RO, UV, Ozone & Treated Water)", status="operational")
        line_bottle = ProductionLine(area_id=zone_areas["ZONE 08"].id, name="Line 03 (PET Blow, Filling, Capping & Packaging)", status="operational")
        line_util = ProductionLine(area_id=zone_areas["ZONE 15"].id, name="Line 04 (Utilities, Dispatch & Electrical)", status="operational")
        db.add_all([line_intake, line_ro, line_bottle, line_util])
        db.flush()

        zone_line_map = {
            "ZONE 01": line_intake,
            "ZONE 02": line_intake,
            "ZONE 03": line_ro,
            "ZONE 04": line_ro,
            "ZONE 05": line_ro,
            "ZONE 06": line_bottle,
            "ZONE 07": line_bottle,
            "ZONE 08": line_bottle,
            "ZONE 09": line_bottle,
            "ZONE 10": line_bottle,
            "ZONE 11": line_bottle,
            "ZONE 12": line_util,
            "ZONE 13": line_util,
            "ZONE 14": line_util,
            "ZONE 15": line_util,
        }

        profile_overrides = {
            "P-104": "degrading",
            "P-103": "watch",
            "DRY-301": "watch",
            "G-401": "watch",
            "M-204": "critical",
        }

        machine_specs: list[tuple] = []
        for idx_cat, eq in enumerate(EQUIPMENT_CATALOG):
            stage_num = int(eq.zone_code.split()[1])
            line_obj = zone_line_map.get(eq.zone_code, line_intake)
            prof = profile_overrides.get(eq.code, "healthy")
            upstream = eq.upstream_codes[0] if eq.upstream_codes else None
            machine_specs.append(
                (eq.code, eq.name, eq.machine_type, line_obj, eq.layout_x, eq.layout_y, eq.criticality, 4800.0 + idx_cat * 85.0, prof, eq.zone_code, stage_num, eq.seq, upstream, eq.rated_power_kw, eq.db_seed_full_history)
            )

        created_machines: list[tuple[Machine, str, bool]] = []
        now = datetime.now(timezone.utc)

        for idx, (code, name, mtype, line_obj, lx, ly, crit, hrs, profile, dept, f_stage, f_order, upstream, rated_kw, full_hist) in enumerate(machine_specs):
            plant_obj = plant1
            m = Machine(
                plant_id=plant_obj.id,
                production_line_id=line_obj.id,
                asset_code=code,
                name=name,
                machine_type=mtype,
                manufacturer="Flowserve" if "Pump" in mtype else ("Siemens" if "Motor" in mtype else ("Krones" if f_stage in (6, 7, 8, 9, 10) else "Grundfos / Atlas Copco")),
                model=f"KR-{200 + idx}",
                serial_number=f"SN-2026-{1000 + idx}",
                installation_date=date(2023, 3, 15),
                commissioning_date=date(2023, 4, 2),
                criticality=crit,
                operating_status="healthy" if profile == "healthy" else profile,
                operating_hours=hrs,
                layout_x=lx,
                layout_y=ly,
                flow_stage=f_stage,
                flow_order=f_order,
                upstream_asset_code=upstream,
                rated_power_kw=rated_kw,
                department=dept,
                notes=f"{dept} (#{f_order}) — {name} ({mtype}).",
            )
            db.add(m)
            db.flush()
            created_machines.append((m, profile, full_hist))

            # Components
            comp_bearing = Component(
                machine_id=m.id,
                component_code=f"{code}-BRG",
                name="Drive-End Bearing Assembly",
                component_type="Bearing",
                manufacturer="SKF",
                model="6312-2Z",
                installation_date=date(2023, 4, 2),
                status="degraded" if profile in ("degrading", "critical") else "operational",
            )
            comp_drive = Component(
                machine_id=m.id,
                component_code=f"{code}-DRV",
                name="Primary Drive & Stator",
                component_type="Motor / Drive",
                manufacturer="ABB",
                model="M3BP-160",
                installation_date=date(2023, 4, 2),
                status="operational",
            )
            db.add_all([comp_bearing, comp_drive])
            db.flush()

            # Configure telemetry sensors per machine
            if profile == "degrading":
                vib_cfg = (2.1, 0.25, 2.5, True, 2.2)
                temp_cfg = (60.0, 2.4, 24.0, True, 18.0)
                curr_cfg = (42.0, 3.8, 22.0, True, 34.0)
                pres_cfg = (4.0, 0.12, 0.5, False, 0.0)
                pwr_cfg = (rated_kw * 0.78, 1.4, rated_kw * 0.24, True, rated_kw * 0.18)
            elif profile == "critical":
                vib_cfg = (3.1, 0.35, 3.4, True, 2.6)
                temp_cfg = (68.0, 2.8, 28.0, True, 15.0)
                curr_cfg = (50.0, 4.5, 30.0, True, 28.0)
                pres_cfg = (4.2, 0.18, 0.8, False, 0.0)
                pwr_cfg = (rated_kw * 0.85, 1.8, rated_kw * 0.28, True, rated_kw * 0.22)
            elif profile == "watch":
                vib_cfg = (2.2, 0.20, 1.5, False, 0.0)
                temp_cfg = (61.0, 1.9, 13.0, False, 0.0)
                curr_cfg = (43.0, 2.6, 11.0, False, 0.0)
                pres_cfg = (4.0, 0.10, 0.2, False, 0.0)
                pwr_cfg = (rated_kw * 0.74, 1.1, rated_kw * 0.12, False, 0.0)
            else:
                vib_cfg = (1.7, 0.14, 0.15, False, 0.0)
                temp_cfg = (56.0, 1.3, 1.2, False, 0.0)
                curr_cfg = (39.0, 1.8, 1.0, False, 0.0)
                pres_cfg = (4.1, 0.08, 0.1, False, 0.0)
                pwr_cfg = (max(0.2, rated_kw * 0.68), max(0.05, rated_kw * 0.04), 0.15, False, 0.0)

            sensors_def = [
                ("VIB", "Vibration Sensor", "vibration", "mm/s", "drive_end_bearing", 0.5, 3.5, 4.2, 5.2, comp_bearing.id, vib_cfg),
                ("TMP", "Temperature Sensor", "bearing_temperature", "°C", "bearing_housing", 35.0, 72.0, 78.0, 90.0, comp_bearing.id, temp_cfg),
                ("PRS", "Pressure Sensor", "pressure", "bar", "discharge_flange", 3.2, 5.0, 5.6, 6.2, comp_drive.id, pres_cfg),
                ("PWR", "Power Meter", "power", "kW", "electrical_cabinet", 0.1, round(max(1.0, rated_kw * 0.92), 2), round(max(1.5, rated_kw * 1.05), 2), round(max(2.0, rated_kw * 1.18), 2), comp_drive.id, pwr_cfg),
                ("CUR", "Current Sensor", "motor_current", "A", "motor_terminal_box", 2.0, 58.0, 70.0, 88.0, comp_drive.id, curr_cfg),
            ]

            hours_span = 24 if full_hist else 4
            interval_m = 60
            reading_batch: list[SensorReading] = []
            for s_suffix, s_name, s_type, s_unit, mount_loc, nmin, nmax, warn, crit_t, cid, cfg in sensors_def:
                s = Sensor(
                    machine_id=m.id,
                    component_id=cid,
                    sensor_code=f"{code}-{s_suffix}",
                    name=s_name,
                    sensor_type=s_type,
                    unit=s_unit,
                    mount_location=mount_loc,
                    sampling_interval=interval_m * 60,
                    normal_min=nmin,
                    normal_max=nmax,
                    warning_threshold=warn,
                    critical_threshold=crit_t,
                    status="online",
                    source_type="configured_plant_baseline",
                    calibration_date=date(2026, 6, 10),
                    data_quality_status="valid",
                )
                db.add(s)
                db.flush()

                pts = generate_telemetry_series(
                    hours=hours_span,
                    interval_minutes=interval_m,
                    base=cfg[0],
                    noise_std=cfg[1],
                    drift_total=cfg[2],
                    spike_at_end=cfg[3],
                    spike_magnitude=cfg[4],
                    seed=100 + idx * 17 + len(s_suffix),
                )
                for ts, val in pts:
                    reading_batch.append(
                        SensorReading(
                            sensor_id=s.id,
                            value=val,
                            timestamp=ts,
                            quality_status="valid",
                            source_reference="plant_historian_baseline",
                        )
                    )
                s.last_reading_at = pts[-1][0]
                s.last_value = pts[-1][1]
            db.add_all(reading_batch)

        db.flush()

        print("[4/4] Running ML inference, alert evaluation, health scoring, and maintenance seeding...", flush=True)
        from app.models.ml import MachineHealthHistory
        for m, profile, full_hist in created_machines:
            baseline_h = 80.0 if profile == "degrading" else (88.0 if profile == "watch" else (65.0 if profile == "critical" else 92.0))
            db.add(
                MachineHealthHistory(
                    machine_id=m.id,
                    health_index=baseline_h,
                    previous_health=None,
                    data_sufficiency="sufficient",
                    contributing_factors={"baseline": True},
                    calculated_at=now - timedelta(hours=24),
                )
            )
            if full_hist:
                if profile in ("degrading", "critical", "watch"):
                    step_probs = (
                        [0.24, 0.35, 0.46, 0.58]
                        if profile == "degrading"
                        else ([0.32, 0.48, 0.64, 0.74] if profile == "critical" else [0.16, 0.22, 0.29, 0.36])
                    )
                    for h_idx, sp in enumerate(step_probs):
                        db.add(
                            Prediction(
                                machine_id=m.id,
                                model_version_id=1,
                                prediction_type="failure_risk",
                                failure_probability=sp,
                                risk_category="watch" if sp < 0.55 else "degrading",
                                confidence=0.82,
                                predicted_fault="Bearing wear" if profile != "watch" else "Developing mechanical degradation",
                                rul_supported=False,
                                prediction_horizon="7 days",
                                evidence={"signals": ["Historical progression checkpoint"]},
                                recommended_action="Monitor degradation slope.",
                                created_at=now - timedelta(hours=(4 - h_idx) * 5),
                            )
                        )
                run_machine_inference(db, m, persist=True)
                latest_pred = (
                    db.query(Prediction).filter(Prediction.machine_id == m.id).order_by(Prediction.created_at.desc()).first()
                )
                evaluate_sensor_and_prediction_alerts(db, m, prediction=latest_pred)
                compute_machine_health(db, m, persist=True)
            else:
                db.add(
                    MachineHealthHistory(
                        machine_id=m.id,
                        health_index=96.0,
                        previous_health=baseline_h,
                        data_sufficiency="sufficient",
                        contributing_factors={"sensor_condition": 96.0, "status": "nominal"},
                        calculated_at=now,
                    )
                )

            if profile == "healthy" and m.operating_status != "healthy":
                m.operating_status = "healthy"
            elif profile == "watch" and m.operating_status == "healthy":
                m.operating_status = "watch"
            elif profile == "degrading":
                m.operating_status = "degrading"
            elif profile == "critical":
                m.operating_status = "critical"

        # Alert Rules
        db.add_all(
            [
                AlertRule(
                    name="High Centrifugal Vibration",
                    machine_type="Centrifugal Pump",
                    sensor_type="vibration",
                    condition_operator="gt",
                    threshold_value=4.2,
                    hysteresis_margin=0.3,
                    min_breach_count=2,
                    cooldown_minutes=30,
                    severity="warning",
                    escalation_role="reliability_engineer",
                ),
                AlertRule(
                    name="Bearing Thermal Excursion",
                    machine_type=None,
                    sensor_type="bearing_temperature",
                    condition_operator="gt",
                    threshold_value=82.0,
                    hysteresis_margin=2.0,
                    min_breach_count=1,
                    cooldown_minutes=20,
                    severity="critical",
                    escalation_role="maintenance_supervisor",
                ),
            ]
        )

        # Suppliers & Bottling Plant Spare Parts
        sup1 = Supplier(name="SKF Industrial Bearings India", contact_details="orders@skf-dist.example | +91-44-2250-8810", lead_time_days=4)
        sup2 = Supplier(name="Flowserve Mechanical Seals", contact_details="supply@flowserve-ind.example | +91-22-4091-3300", lead_time_days=7)
        sup3 = Supplier(name="HydroPure Membranes & Disinfection", contact_details="spares@hydropure-ind.example | +91-44-2498-7712", lead_time_days=5)
        sup4 = Supplier(name="Krones Bottling Line Spares", contact_details="parts@krones-ind.example | +91-80-4112-9040", lead_time_days=6)
        db.add_all([sup1, sup2, sup3, sup4])
        db.flush()

        p_brg = SparePart(part_number="BRG-SKF-6312", name="Deep Groove Ball Bearing 6312-2Z", manufacturer="SKF", category="Bearings", unit_cost=145.0, current_stock=3, reserved_quantity=1, minimum_stock=3, reorder_quantity=6, storage_location="Crib A - Rack 04", supplier_id=sup1.id)
        p_seal = SparePart(part_number="SEAL-FLW-104", name="Cartridge Mechanical Seal 55mm", manufacturer="Flowserve", category="Seals & Gaskets", unit_cost=380.0, current_stock=5, reserved_quantity=0, minimum_stock=2, reorder_quantity=4, storage_location="Crib B - Rack 02", supplier_id=sup2.id)
        p_belt = SparePart(part_number="BLT-OPT-B68", name="Industrial V-Belt Drive Set", manufacturer="Optibelt", category="Power Transmission", unit_cost=65.0, current_stock=12, reserved_quantity=0, minimum_stock=4, reorder_quantity=8, storage_location="Crib A - Rack 09", supplier_id=sup1.id)
        p_ro = SparePart(part_number="MEM-RO-8040", name="RO Spiral Membrane Element 8x40", manufacturer="DuPont FilmTec", category="Water Filtration", unit_cost=520.0, current_stock=6, reserved_quantity=0, minimum_stock=3, reorder_quantity=6, storage_location="Crib C - Rack 01", supplier_id=sup3.id)
        p_uv = SparePart(part_number="UV-LMP-254", name="UV-C Quartz Sleeve Lamp Assembly", manufacturer="TrojanUV", category="Disinfection", unit_cost=295.0, current_stock=4, reserved_quantity=0, minimum_stock=2, reorder_quantity=4, storage_location="Crib C - Rack 03", supplier_id=sup3.id)
        p_cart = SparePart(part_number="FLT-CRT-02", name="0.2 um Sanitary Micron Cartridge", manufacturer="Pall", category="Water Filtration", unit_cost=78.0, current_stock=18, reserved_quantity=2, minimum_stock=8, reorder_quantity=16, storage_location="Crib C - Rack 04", supplier_id=sup3.id)
        p_oz = SparePart(part_number="OZ-CEL-05", name="Ozone Dielectric Discharge Tube", manufacturer="Wedeco", category="Disinfection", unit_cost=410.0, current_stock=2, reserved_quantity=0, minimum_stock=2, reorder_quantity=2, storage_location="Crib C - Rack 06", supplier_id=sup3.id)
        p_nozzle = SparePart(part_number="VLV-FIL-36", name="Rotary Filling Valve Seal Kit", manufacturer="Krones", category="Filling & Rinsing", unit_cost=190.0, current_stock=8, reserved_quantity=0, minimum_stock=4, reorder_quantity=8, storage_location="Crib D - Rack 01", supplier_id=sup4.id)
        p_chuck = SparePart(part_number="CHU-CAP-28", name="28mm PCO Capping Chuck Insert Set", manufacturer="Arol", category="Capping", unit_cost=165.0, current_stock=6, reserved_quantity=0, minimum_stock=3, reorder_quantity=6, storage_location="Crib D - Rack 02", supplier_id=sup4.id)
        p_ir = SparePart(part_number="HTR-IR-2KW", name="PET Preform IR Quartz Heating Lamp", manufacturer="Sidel", category="Blow Molding", unit_cost=110.0, current_stock=14, reserved_quantity=0, minimum_stock=6, reorder_quantity=12, storage_location="Crib D - Rack 04", supplier_id=sup4.id)
        p_blade = SparePart(part_number="BLD-LBL-01", name="Sleeve Label Cutter Blade Set", manufacturer="Krones", category="Labeling & Packaging", unit_cost=95.0, current_stock=10, reserved_quantity=0, minimum_stock=4, reorder_quantity=8, storage_location="Crib D - Rack 06", supplier_id=sup4.id)
        db.add_all([p_brg, p_seal, p_belt, p_ro, p_uv, p_cart, p_oz, p_nozzle, p_chuck, p_ir, p_blade])
        db.flush()

        compat_map = {
            "P-104": [p_brg, p_seal],
            "P-103": [p_brg, p_seal],
            "M-208": [p_brg],
            "M-204": [p_brg, p_belt],
            "M-209": [p_brg],
            "C-310": [p_seal, p_belt],
            "DRY-301": [p_seal],
            "RO-V34": [p_ro, p_seal],
            "RO-E35": [p_ro],
            "RO-SK36": [p_ro],
            "UV-49": [p_uv],
            "O3-50": [p_oz],
            "O3-53": [p_oz],
            "PT-CF30": [p_cart],
            "RO-CF37": [p_cart],
            "FT-54": [p_cart],
            "FT-55": [p_cart],
            "G-401": [p_brg, p_nozzle],
            "FL-78": [p_nozzle],
            "RN-74": [p_nozzle],
            "CP-86": [p_chuck],
            "BM-63": [p_ir],
            "LB-91": [p_blade],
            "LB-92": [p_blade],
        }
        for acode, plist in compat_map.items():
            mobj = db.query(Machine).filter(Machine.asset_code == acode).first()
            if mobj:
                for pobj in plist:
                    db.add(MachinePartCompatibility(machine_id=mobj.id, part_id=pobj.id))

        p104 = db.query(Machine).filter(Machine.asset_code == "P-104").first()
        m204 = db.query(Machine).filter(Machine.asset_code == "M-204").first()
        c310 = db.query(Machine).filter(Machine.asset_code == "C-310").first()
        ro_v34 = db.query(Machine).filter(Machine.asset_code == "RO-V34").first()
        uv49 = db.query(Machine).filter(Machine.asset_code == "UV-49").first()
        if ro_v34:
            db.add(MaintenancePlan(machine_id=ro_v34.id, title="RO Membrane CIP Chemical Flush & Differential Pressure Check", maintenance_type="preventive", frequency="monthly", interval_days=30, next_due=now + timedelta(days=9), assigned_role="technician", checklist=["Verify permeate TDS < 50 mg/L", "Run CIP caustic/acid cycle if ΔP > 1.8 bar"]))
        if uv49:
            db.add(MaintenancePlan(machine_id=uv49.id, title="UV-C Quartz Sleeve Cleaning & Intensity Verification", maintenance_type="calibration", frequency="monthly", interval_days=30, next_due=now + timedelta(days=11), assigned_role="technician", checklist=["Check UV irradiance ≥ 40 mW/cm²", "Inspect quartz sleeve clarity"]))

        # Work Orders & Maintenance Plans (matching Maintenance Queue in reference)
        if p104:
            wo1 = WorkOrder(
                work_order_number="WO-2026-0101",
                machine_id=p104.id,
                priority="high",
                maintenance_type="predictive",
                title="Bearing Inspection – P-104",
                description="Inspect drive-end bearing assembly on Centrifugal Pump P-104 due to elevated vibration RMS and rising bearing temperature.",
                assigned_user_id=users["tech"].id,
                created_by=users["engineer"].id,
                approved_by=users["supervisor"].id,
                status="scheduled",
                planned_start=now + timedelta(days=2),
                due_date=now + timedelta(days=2),
                estimated_duration_hours=3.5,
            )
            db.add(wo1)
            db.flush()
            db.add_all(
                [
                    WorkOrderTask(work_order_id=wo1.id, task_description="Apply LOTO isolation on P-104 motor starter"),
                    WorkOrderTask(work_order_id=wo1.id, task_description="Inspect drive-end bearing clearance and lubrication oil film"),
                    WorkOrderTask(work_order_id=wo1.id, task_description="Verify shaft laser alignment and log post-inspection vibration"),
                ]
            )
            db.add(
                MaintenancePlan(
                    machine_id=p104.id,
                    title="Quarterly Bearing Lubrication & Alignment Check",
                    maintenance_type="preventive",
                    frequency="quarterly",
                    interval_days=90,
                    next_due=now + timedelta(days=14),
                    assigned_role="technician",
                    checklist=["Verify grease grade", "Check coupling alignment", "Inspect mechanical seal"],
                )
            )
            db.add(
                MaintenanceHistory(
                    machine_id=p104.id,
                    maintenance_type="preventive",
                    description="Scheduled impeller seal inspection and bearing grease replenishment",
                    downtime_hours=2.5,
                    cost=420.0,
                    was_failure=False,
                    completed_at=now - timedelta(days=24),
                )
            )

        if m204:
            wo2 = WorkOrder(
                work_order_number="WO-2026-0102",
                machine_id=m204.id,
                priority="critical",
                maintenance_type="corrective",
                title="Drive Bearing Replacement – M-204",
                description="Replace degraded drive bearing and verify rotor balance on Conveyor Drive Motor M-204.",
                assigned_user_id=users["tech"].id,
                created_by=users["supervisor"].id,
                approved_by=users["manager"].id,
                status="assigned",
                planned_start=now + timedelta(days=3),
                due_date=now + timedelta(days=3),
                estimated_duration_hours=4.0,
            )
            db.add(wo2)
            db.flush()
            db.add(WorkOrderTask(work_order_id=wo2.id, task_description="Replace bearing 6312-2Z and test insulation resistance on Filler Carousel Drive M-204"))
            db.add(
                MaintenanceHistory(
                    machine_id=m204.id,
                    maintenance_type="corrective",
                    description="Coupling keyway wear repair on bottling carousel drive after overload trip",
                    downtime_hours=4.2,
                    cost=860.0,
                    was_failure=True,
                    completed_at=now - timedelta(days=18),
                )
            )

        if c310:
            db.add(
                MaintenancePlan(
                    machine_id=c310.id,
                    title="40-Bar Sterile Blow-Air Filter & Intercooler Calibration",
                    maintenance_type="calibration",
                    frequency="monthly",
                    interval_days=30,
                    next_due=now + timedelta(days=6),
                    assigned_role="technician",
                    checklist=["Inspect sterile coalescing filter ΔP", "Calibrate 40-bar PET blow pressure transmitter"],
                )
            )

        # Ingestion Job record & Industrial Connectors (honestly disconnected until tested against real broker)
        db.add(
            IngestionJob(
                source_type="configured_plant_baseline",
                source_name="nellai_plant_historian_sync.csv",
                status="completed",
                records_received=len(created_machines) * 4 * 24,
                records_accepted=len(created_machines) * 4 * 24,
                records_rejected=0,
                submitted_by=users["admin"].id,
                completed_at=now,
            )
        )
        db.add_all(
            [
                ConnectorConfig(
                    name="Plant MQTT Edge Broker",
                    protocol="mqtt",
                    endpoint="",
                    config_json={"topics": ["kinetriona/nmp01/+/telemetry"], "qos": 1},
                    enabled=False,
                    connection_status="disconnected",
                    last_error="Endpoint not configured.",
                ),
                ConnectorConfig(
                    name="Plant OPC UA Server",
                    protocol="opcua",
                    endpoint="",
                    config_json={"security_mode": "SignAndEncrypt", "namespace": "ns=2;s=PlantLine02"},
                    enabled=False,
                    connection_status="disconnected",
                    last_error="Endpoint not configured.",
                ),
                ConnectorConfig(
                    name="Pump House Modbus TCP Gateway",
                    protocol="modbus_tcp",
                    endpoint="",
                    config_json={"unit_id": 1, "register_map": "holding_40001_40020"},
                    enabled=False,
                    connection_status="disconnected",
                    last_error="Endpoint not configured.",
                ),
                ConnectorConfig(
                    name="ERP / CMMS Maintenance Webhook",
                    protocol="cmms",
                    endpoint="",
                    config_json={"sync_work_orders": True, "sync_parts": True},
                    enabled=False,
                    connection_status="disconnected",
                    last_error="Endpoint not configured.",
                ),
            ]
        )

        # Create real CSV telemetry file for direct upload verification
        sample_csv_path = Path(settings.DATASET_DIR) / "pump_telemetry_upload.csv"
        with open(sample_csv_path, "w", newline="", encoding="utf-8") as f:
            writer = csv.writer(f)
            writer.writerow(["sensor_code", "timestamp", "value", "unit"])
            base_t = now.replace(second=0, microsecond=0) + timedelta(minutes=5)
            writer.writerow(["P-104-VIB", base_t.isoformat(), 4.35, "mm/s"])
            writer.writerow(["P-104-TMP", base_t.isoformat(), 84.6, "°C"])
            writer.writerow(["P-104-CUR", base_t.isoformat(), 69.2, "A"])
            writer.writerow(["P-104-PRS", base_t.isoformat(), 4.42, "bar"])

        db.commit()
        print("[SUCCESS] KINETRIONA models trained and industrial plant database initialized.", flush=True)
    finally:
        db.close()


if __name__ == "__main__":
    main()
