from __future__ import annotations

import csv
import io
from datetime import datetime, timezone
from typing import Any

import openpyxl
from reportlab.lib import colors
from reportlab.lib.pagesizes import landscape, letter
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
from sqlalchemy.orm import Session

from app.models.assets import Machine
from app.models.inventory import SparePart
from app.models.maintenance import MaintenanceHistory, WorkOrder
from app.models.ml import MachineHealthHistory, Prediction
from app.models.sensors import Sensor
from app.services.analytics_service import calculate_reliability_kpis


REPORT_TYPES = [
    ("plant_reliability", "Plant Reliability Report"),
    ("machine_health", "Machine Health Report"),
    ("sensor_performance", "Sensor Performance Report"),
    ("failure_prediction", "Failure Prediction Report"),
    ("remaining_useful_life", "Remaining Useful Life Report"),
    ("maintenance_compliance", "Maintenance Compliance Report"),
    ("work_orders", "Work Order Report"),
    ("downtime_analysis", "Downtime Analysis"),
    ("spare_parts", "Spare Parts Report"),
    ("pdm_effectiveness", "Predictive Maintenance Effectiveness Report"),
]


def build_report_dataset(
    db: Session,
    report_type: str,
    *,
    plant_id: int | None = None,
    days: int = 30,
) -> dict[str, Any]:
    m_q = db.query(Machine)
    if plant_id is not None:
        m_q = m_q.filter(Machine.plant_id == plant_id)
    machines = m_q.order_by(Machine.asset_code.asc()).all()
    m_ids = [m.id for m in machines]
    m_map = {m.id: m for m in machines}

    kpis = calculate_reliability_kpis(db, plant_id=plant_id, days=days)
    rows: list[dict[str, Any]] = []
    title = dict(REPORT_TYPES).get(report_type, "KINETRIONA Industrial Report")

    if report_type == "plant_reliability":
        for m in machines:
            m_kpi = calculate_reliability_kpis(db, machine_id=m.id, days=days)
            rows.append(
                {
                    "Asset Code": m.asset_code,
                    "Machine Name": m.name,
                    "Type": m.machine_type,
                    "Status": m.operating_status,
                    "Operating Hours": round(m.operating_hours, 1),
                    "Availability (%)": m_kpi["availability_pct"],
                    "Downtime (hrs)": m_kpi["total_downtime_hours"],
                    "MTBF (hrs)": m_kpi["mtbf_hours"] if m_kpi["mtbf_hours"] is not None else "N/A",
                    "MTTR (hrs)": m_kpi["mttr_hours"] if m_kpi["mttr_hours"] is not None else "N/A",
                    "Maintenance Cost": m_kpi["total_maintenance_cost"],
                }
            )
    elif report_type == "machine_health":
        for m in machines:
            h = (
                db.query(MachineHealthHistory)
                .filter(MachineHealthHistory.machine_id == m.id)
                .order_by(MachineHealthHistory.calculated_at.desc())
                .first()
            )
            rows.append(
                {
                    "Asset Code": m.asset_code,
                    "Machine Name": m.name,
                    "Condition": m.operating_status,
                    "Health Index": h.health_index if h else "Unavailable",
                    "Previous Health": h.previous_health if h and h.previous_health is not None else "N/A",
                    "Data Sufficiency": h.data_sufficiency if h else "unavailable",
                    "Calculated At": h.calculated_at.isoformat() if h else "N/A",
                }
            )
    elif report_type == "sensor_performance":
        sensors = db.query(Sensor).filter(Sensor.machine_id.in_(m_ids)).all() if m_ids else []
        for s in sensors:
            m = m_map.get(s.machine_id)
            rows.append(
                {
                    "Sensor Code": s.sensor_code,
                    "Sensor Name": s.name,
                    "Machine": m.asset_code if m else str(s.machine_id),
                    "Type": s.sensor_type,
                    "Unit": s.unit,
                    "Last Value": s.last_value if s.last_value is not None else "N/A",
                    "Warning": s.warning_threshold,
                    "Critical": s.critical_threshold,
                    "Status": s.status,
                    "Data Quality": s.data_quality_status,
                    "Source": s.source_type,
                }
            )
    elif report_type in ("failure_prediction", "remaining_useful_life"):
        for m in machines:
            p = (
                db.query(Prediction)
                .filter(Prediction.machine_id == m.id)
                .order_by(Prediction.created_at.desc())
                .first()
            )
            if report_type == "remaining_useful_life":
                rows.append(
                    {
                        "Asset Code": m.asset_code,
                        "Machine Name": m.name,
                        "RUL Supported": "Yes" if (p and p.rul_supported) else "No",
                        "Estimated RUL (days)": p.estimated_rul if (p and p.rul_supported) else "Not Supported",
                        "Uncertainty (+/- days)": p.rul_uncertainty if (p and p.rul_supported) else "N/A",
                        "Risk Category": p.risk_category if p else "N/A",
                        "Timestamp": p.created_at.isoformat() if p else "N/A",
                    }
                )
            else:
                rows.append(
                    {
                        "Asset Code": m.asset_code,
                        "Machine Name": m.name,
                        "Failure Probability (%)": round(p.failure_probability * 100, 1) if p else "N/A",
                        "Model Confidence (%)": round(p.confidence * 100, 1) if p else "N/A",
                        "Risk Category": p.risk_category if p else "N/A",
                        "Predicted Fault": p.predicted_fault if p else "N/A",
                        "Recommended Action": p.recommended_action if p else "N/A",
                    }
                )
    elif report_type in ("maintenance_compliance", "work_orders"):
        wos = (
            db.query(WorkOrder)
            .filter(WorkOrder.machine_id.in_(m_ids))
            .order_by(WorkOrder.created_at.desc())
            .all()
            if m_ids
            else []
        )
        for w in wos:
            m = m_map.get(w.machine_id)
            rows.append(
                {
                    "WO Number": w.work_order_number,
                    "Machine": m.asset_code if m else str(w.machine_id),
                    "Title": w.title,
                    "Type": w.maintenance_type,
                    "Priority": w.priority,
                    "Status": w.status,
                    "Due Date": w.due_date.date().isoformat() if w.due_date else "N/A",
                    "Est Hours": w.estimated_duration_hours,
                }
            )
    elif report_type == "downtime_analysis":
        hist = (
            db.query(MaintenanceHistory)
            .filter(MaintenanceHistory.machine_id.in_(m_ids))
            .order_by(MaintenanceHistory.completed_at.desc())
            .all()
            if m_ids
            else []
        )
        for h in hist:
            m = m_map.get(h.machine_id)
            rows.append(
                {
                    "Machine": m.asset_code if m else str(h.machine_id),
                    "Maintenance Type": h.maintenance_type,
                    "Was Failure": "Yes" if h.was_failure else "No",
                    "Downtime (hrs)": h.downtime_hours,
                    "Cost": h.cost,
                    "Description": h.description,
                    "Completed At": h.completed_at.date().isoformat(),
                }
            )
    elif report_type == "spare_parts":
        parts = db.query(SparePart).order_by(SparePart.part_number.asc()).all()
        for pt in parts:
            rows.append(
                {
                    "Part Number": pt.part_number,
                    "Name": pt.name,
                    "Category": pt.category,
                    "Stock": pt.current_stock,
                    "Reserved": pt.reserved_quantity,
                    "Available": pt.available_quantity,
                    "Min Stock": pt.minimum_stock,
                    "Reorder Qty": pt.reorder_quantity,
                    "Unit Cost": pt.unit_cost,
                    "Location": pt.storage_location,
                }
            )
    elif report_type == "pdm_effectiveness":
        pdm_wos = (
            db.query(WorkOrder)
            .filter(WorkOrder.machine_id.in_(m_ids), WorkOrder.maintenance_type == "predictive")
            .all()
            if m_ids
            else []
        )
        for w in pdm_wos:
            m = m_map.get(w.machine_id)
            rows.append(
                {
                    "WO Number": w.work_order_number,
                    "Machine": m.asset_code if m else str(w.machine_id),
                    "Title": w.title,
                    "Priority": w.priority,
                    "Status": w.status,
                    "Alert Linked": "Yes" if w.alert_id else "No",
                    "Created": w.created_at.date().isoformat(),
                }
            )

    return {
        "report_type": report_type,
        "title": title,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "summary_kpis": kpis,
        "columns": list(rows[0].keys()) if rows else [],
        "rows": rows,
    }


def export_report_csv(report: dict[str, Any]) -> bytes:
    buf = io.StringIO()
    cols = report["columns"]
    writer = csv.DictWriter(buf, fieldnames=cols) if cols else None
    if writer:
        writer.writeheader()
        for row in report["rows"]:
            writer.writerow(row)
    else:
        buf.write("No records found for selected criteria.\n")
    return buf.getvalue().encode("utf-8")


def export_report_xlsx(report: dict[str, Any]) -> bytes:
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Report"
    ws.append([report["title"], f"Generated: {report['generated_at']}"])
    ws.append([])
    cols = report["columns"]
    if cols:
        ws.append(cols)
        for row in report["rows"]:
            ws.append([row.get(c, "") for c in cols])
    else:
        ws.append(["No records found for selected criteria."])
    out = io.BytesIO()
    wb.save(out)
    return out.getvalue()


def export_report_pdf(report: dict[str, Any]) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=landscape(letter), leftMargin=24, rightMargin=24, topMargin=24, bottomMargin=24)
    styles = getSampleStyleSheet()
    elements = [
        Paragraph(f"<b>KINETRIONA — {report['title']}</b>", styles["Title"]),
        Paragraph(f"Generated: {report['generated_at']}", styles["Normal"]),
        Spacer(1, 12),
    ]
    cols = report["columns"]
    if cols and report["rows"]:
        table_data = [cols] + [[str(r.get(c, ""))[:40] for c in cols] for r in report["rows"][:100]]
        table = Table(table_data, repeatRows=1)
        table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#111E30")),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("FONTSIZE", (0, 0), (-1, -1), 8),
                    ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#263B54")),
                    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F1F5F9")]),
                ]
            )
        )
        elements.append(table)
    else:
        elements.append(Paragraph("No records matched the report filters.", styles["Normal"]))
    doc.build(elements)
    return buf.getvalue()
