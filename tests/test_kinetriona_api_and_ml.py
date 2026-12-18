from __future__ import annotations

import io
import os
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

import openpyxl
import pytest
from fastapi.testclient import TestClient

ROOT_DIR = Path(__file__).resolve().parent.parent
BACKEND_DIR = ROOT_DIR / "backend"
sys.path.insert(0, str(BACKEND_DIR))

from app.main import app  # noqa: E402
from app.database import SessionLocal  # noqa: E402
from app.models.assets import Machine  # noqa: E402
from app.models.sensors import Sensor  # noqa: E402


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def _login(client: TestClient, email: str, password: str = "Kinetriona#2026") -> dict[str, str]:
    res = client.post("/api/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200, res.text
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_health_and_dashboard_overview(client: TestClient):
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"

    dash = client.get("/api/dashboard?range_key=24h")
    assert dash.status_code == 200
    payload = dash.json()
    assert payload["plant"]["name"] == "Nellai Drinking Water Bottling Plant"
    assert payload["status_counts"]["healthy"] >= 1
    assert len(payload["machines"]) >= 4
    assert payload["selected_machine"] is not None
    assert len(payload["telemetry_charts"]) == 4
    assert len(payload["sensor_health"]) >= 4


def test_rbac_enforcement(client: TestClient):
    # Unauthenticated write rejected
    r_unauth = client.post("/api/machines", json={"plant_id": 1, "asset_code": "X-999", "name": "Unauthorized Pump", "machine_type": "Pump"})
    assert r_unauth.status_code == 401

    # Viewer cannot register machine or approve work orders
    viewer_hdrs = _login(client, "viewer@kinetriona.io")
    r_viewer = client.post(
        "/api/machines",
        headers=viewer_hdrs,
        json={"plant_id": 1, "asset_code": "X-998", "name": "Viewer Pump", "machine_type": "Pump"},
    )
    assert r_viewer.status_code == 403


def test_workflow_a_asset_component_sensor_registration(client: TestClient):
    admin_hdrs = _login(client, "admin@kinetriona.io")
    code = f"P-{int(datetime.now().timestamp()) % 10000}"
    m_res = client.post(
        "/api/machines",
        headers=admin_hdrs,
        json={
            "plant_id": 1,
            "asset_code": code,
            "name": f"Auxiliary Pump {code}",
            "machine_type": "Centrifugal Pump",
            "manufacturer": "Flowserve",
            "model": "FX-400",
            "serial_number": f"SN-{code}",
            "criticality": "high",
            "layout_x": 35.0,
            "layout_y": 60.0,
        },
    )
    assert m_res.status_code == 201, m_res.text
    mid = m_res.json()["id"]

    c_res = client.post(
        f"/api/machines/{mid}/components",
        headers=admin_hdrs,
        json={"component_code": f"{code}-BRG", "name": "Drive Bearing", "component_type": "Bearing"},
    )
    assert c_res.status_code == 201

    s_res = client.post(
        "/api/sensors",
        headers=admin_hdrs,
        json={
            "machine_id": mid,
            "component_id": c_res.json()["id"],
            "sensor_code": f"{code}-VIB",
            "name": "Vibration Probe",
            "sensor_type": "vibration",
            "unit": "mm/s",
            "warning_threshold": 4.2,
            "critical_threshold": 5.5,
        },
    )
    assert s_res.status_code == 201

    detail = client.get(f"/api/machines/{mid}")
    assert detail.status_code == 200
    assert detail.json()["machine"]["asset_code"] == code
    assert len(detail.json()["components"]) == 1
    assert len(detail.json()["sensors"]) == 1


def test_workflow_b_ingestion_validation_csv_xlsx_rest(client: TestClient):
    eng_hdrs = _login(client, "engineer@kinetriona.io")
    now = datetime.now(timezone.utc).replace(second=0, microsecond=0)
    ts_valid = (now + timedelta(minutes=1)).isoformat()
    ts_future = (now + timedelta(hours=2)).isoformat()

    # CSV with 1 valid row, 1 invalid unit, 1 out-of-range, 1 clock skew, 1 invalid numeric
    csv_body = (
        "sensor_code,timestamp,value,unit\n"
        f"P-104-VIB,{ts_valid},4.45,mm/s\n"
        f"P-104-VIB,{ts_valid},not_a_number,mm/s\n"
        f"P-104-VIB,{ts_valid},9999.0,mm/s\n"
        f"P-104-VIB,{ts_future},2.5,mm/s\n"
        f"P-104-PRS,{ts_valid},65.0,psi\n"
    ).encode("utf-8")

    up_res = client.post(
        "/api/ingestion/upload",
        headers=eng_hdrs,
        files={"file": ("validation_batch.csv", csv_body, "text/csv")},
        data={"column_map_json": "{}", "run_ml_after": "true"},
    )
    assert up_res.status_code == 200, up_res.text
    job = up_res.json()
    assert job["records_received"] == 5
    # P-104-VIB valid + P-104-PRS converted from psi to bar = 2 accepted, 3 rejected
    assert job["records_accepted"] == 2
    assert job["records_rejected"] == 3
    assert len(job["error_details"]) == 3

    # XLSX upload verification
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.append(["sensor_code", "timestamp", "value", "unit"])
    ws.append(["M-208-VIB", (now + timedelta(minutes=2)).isoformat(), 1.92, "mm/s"])
    xlsx_buf = io.BytesIO()
    wb.save(xlsx_buf)
    xlsx_res = client.post(
        "/api/ingestion/upload",
        headers=eng_hdrs,
        files={"file": ("batch.xlsx", xlsx_buf.getvalue(), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
        data={"column_map_json": "{}", "run_ml_after": "false"},
    )
    assert xlsx_res.status_code == 200
    assert xlsx_res.json()["records_accepted"] == 1

    # REST endpoint ingestion
    rest_res = client.post(
        "/api/ingestion/rest",
        headers=eng_hdrs,
        json={
            "source_name": "edge_gateway_test",
            "run_ml_after": False,
            "readings": [
                {"sensor_code": "C-310-PRS", "timestamp": (now + timedelta(minutes=3)).isoformat(), "value": 4.22, "unit": "bar"}
            ],
        },
    )
    assert rest_res.status_code == 200
    assert rest_res.json()["records_accepted"] == 1


def test_workflow_c_ml_inference_and_connector_honesty(client: TestClient):
    eng_hdrs = _login(client, "engineer@kinetriona.io")
    admin_hdrs = _login(client, "admin@kinetriona.io")

    models_res = client.get("/api/ml/models")
    assert models_res.status_code == 200
    models = models_res.json()["models"]
    assert len(models) >= 3
    clf = next(m for m in models if m["task_type"] == "classification")
    assert clf["evaluation_metrics"]["roc_auc"] > 0.90

    # Run inference on P-104 (id=1)
    pred_res = client.post("/api/ml/predict/1", headers=eng_hdrs)
    assert pred_res.status_code == 200, pred_res.text
    p = pred_res.json()
    assert 0.0 < p["failure_probability"] < 1.0
    assert 0.0 < p["confidence"] <= 1.0
    assert p["failure_probability"] != p["confidence"]
    assert len(p["evidence"]["feature_contributions"]) > 0

    # Connector test against unreachable localhost port must honestly report disconnected
    conns = client.get("/api/connectors").json()
    assert len(conns) >= 3
    client.post(
        "/api/connectors",
        headers=admin_hdrs,
        json={"name": conns[0]["name"], "protocol": conns[0]["protocol"], "endpoint": "127.0.0.1:19999", "enabled": True},
    )
    test_conn = client.post(f"/api/connectors/{conns[0]['id']}/test", headers=admin_hdrs)
    assert test_conn.status_code == 200
    assert test_conn.json()["connection_status"] == "disconnected"
    assert "Connection failed" in test_conn.json()["last_error"]


def test_workflows_d_e_f_alerts_work_orders_and_parts(client: TestClient):
    eng_hdrs = _login(client, "engineer@kinetriona.io")
    sup_hdrs = _login(client, "supervisor@kinetriona.io")
    tech_hdrs = _login(client, "tech@kinetriona.io")

    # Alert transition
    alerts = client.get("/api/alerts").json()
    assert len(alerts) > 0
    aid = alerts[0]["id"]
    if alerts[0]["status"] == "new":
        t_res = client.post(
            f"/api/alerts/{aid}/transition",
            headers=eng_hdrs,
            json={"status": "acknowledged", "notes": "Reviewed telemetry drift"},
        )
        assert t_res.status_code == 200

    # Work order created by engineer enters pending_approval
    wo_create = client.post(
        "/api/work-orders",
        headers=eng_hdrs,
        json={
            "machine_id": 1,
            "alert_id": aid,
            "priority": "high",
            "maintenance_type": "predictive",
            "title": "Bearing Vibration Inspection",
            "description": "Inspect drive-end bearing on P-104",
        },
    )
    assert wo_create.status_code == 201
    wo_id = wo_create.json()["id"]
    assert wo_create.json()["status"] == "pending_approval"

    # Technician cannot approve work order
    tech_approve = client.post(
        f"/api/work-orders/{wo_id}/transition",
        headers=tech_hdrs,
        json={"status": "approved"},
    )
    assert tech_approve.status_code == 403

    # Invalid jump from pending_approval -> completed rejected
    bad_jump = client.post(
        f"/api/work-orders/{wo_id}/transition",
        headers=sup_hdrs,
        json={"status": "completed"},
    )
    assert bad_jump.status_code == 400

    # Valid full lifecycle: approved -> in_progress -> completed -> verified -> closed
    for st in ("approved", "in_progress"):
        res = client.post(f"/api/work-orders/{wo_id}/transition", headers=sup_hdrs, json={"status": st})
        assert res.status_code == 200

    # Technician logs labor & consumes 1 part
    lab = client.post(f"/api/work-orders/{wo_id}/labor", headers=tech_hdrs, json={"hours": 2.0, "notes": "Bearing alignment"})
    assert lab.status_code == 201
    parts = client.get("/api/spare-parts").json()
    part_id = parts[0]["id"]
    cons = client.post(f"/api/work-orders/{wo_id}/consume-part", headers=tech_hdrs, json={"part_id": part_id, "quantity": 1})
    assert cons.status_code == 201

    # Complete -> Verify -> Close
    comp = client.post(f"/api/work-orders/{wo_id}/transition", headers=tech_hdrs, json={"status": "completed"})
    assert comp.status_code == 200
    ver = client.post(f"/api/work-orders/{wo_id}/transition", headers=sup_hdrs, json={"status": "verified", "downtime_hours": 1.2})
    assert ver.status_code == 200
    cls = client.post(f"/api/work-orders/{wo_id}/transition", headers=sup_hdrs, json={"status": "closed"})
    assert cls.status_code == 200


def test_workflow_h_reliability_kpis_and_report_exports(client: TestClient):
    kpi_no_oee = client.get("/api/reports/kpis?days=30").json()
    assert kpi_no_oee["oee_pct"] is None
    assert kpi_no_oee["availability_pct"] is not None

    kpi_with_oee = client.get("/api/reports/kpis?days=30&performance_ratio=0.92&quality_ratio=0.98").json()
    assert kpi_with_oee["oee_pct"] is not None

    for fmt, expected_ct in [("csv", "text/csv"), ("xlsx", "spreadsheetml"), ("pdf", "application/pdf")]:
        r = client.get(f"/api/reports/plant_reliability/export?format={fmt}")
        assert r.status_code == 200
        assert expected_ct in r.headers["content-type"]
        assert len(r.content) > 50


def test_digital_twin_15_zones_mass_balance_faults_and_estop(client: TestClient):
    state = client.get("/api/twin/state")
    assert state.status_code == 200
    data = state.json()
    assert len(data["zones"]) == 15
    assert data["kpis"]["total_machines"] >= 135
    assert len(data["fault_catalog"]) == 22

    # Verify RO mass balance consistency: permeate + reject == feed
    ro_feed = data["kpis"]["ro_feed_volume_l"]
    perm = data["kpis"]["permeate_volume_l"]
    rej = data["kpis"]["reject_volume_l"]
    assert abs((perm + rej) - ro_feed) < 0.5

    # Inject UV lamp failure -> verify water quality interlock stops filling (BPM -> 0)
    eng_hdrs = _login(client, "engineer@kinetriona.io")
    inj = client.post("/api/twin/faults/inject", headers=eng_hdrs, json={"fault_type": "uv_lamp_failure"})
    assert inj.status_code == 200
    after_uv = client.get("/api/twin/state").json()
    assert after_uv["kpis"]["water_quality_compliant"] is False
    assert after_uv["kpis"]["bottles_per_minute"] == 0.0

    # Clear UV fault -> verify water quality compliance & filling resume
    clr = client.post("/api/twin/faults/clear", headers=eng_hdrs, json={"machine_code": "UV-49"})
    assert clr.status_code == 200
    after_clear = client.get("/api/twin/state").json()
    assert after_clear["kpis"]["water_quality_compliant"] is True
    assert after_clear["kpis"]["bottles_per_minute"] > 0.0

    # Emergency Stop latches equipment; starting before explicit reset must be rejected (409)
    est = client.post("/api/twin/estop", headers=eng_hdrs)
    assert est.status_code == 200
    bad_start = client.post("/api/twin/machines/P-104/control", headers=eng_hdrs, json={"action": "start"})
    assert bad_start.status_code == 409

    # Explicit reset restores operation cleanly
    rst = client.post("/api/twin/reset-all", headers=eng_hdrs)
    assert rst.status_code == 200
    resumed = client.get("/api/twin/state").json()
    assert resumed["global_estop"] is False
    assert resumed["kpis"]["bottles_per_minute"] > 0.0

    # Forklift shuttle cycle moves real-time stock from WH-113 rack to DP-115 dispatch dock
    trips_before = resumed["kpis"]["forklift_trips"]
    disp_before = resumed["kpis"]["pallets_dispatched"]
    for _ in range(10):
        client.post("/api/twin/step?dt=1.6")
    after_trip = client.get("/api/twin/state").json()
    assert after_trip["kpis"]["forklift_trips"] > trips_before
    assert after_trip["kpis"]["pallets_dispatched"] > disp_before
    assert after_trip["kpis"]["forklift_cases_carried"] >= 40
    assert after_trip["kpis"]["forklift_bottles_carried"] >= 960
