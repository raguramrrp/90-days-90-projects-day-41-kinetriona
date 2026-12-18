from __future__ import annotations

import math
import threading
from collections import deque
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any

from app.services.plant_catalog import (
    EQUIPMENT_BY_CODE,
    EQUIPMENT_CATALOG,
    EquipmentCatalogItem,
    ZONE_CATALOG,
)

MACHINE_STATES = (
    "OFFLINE",
    "STARTING",
    "RUNNING",
    "IDLE",
    "WARNING",
    "FAULT",
    "MAINTENANCE",
    "EMERGENCY_STOP",
)

FAULT_CATALOG: dict[str, dict[str, Any]] = {
    "pump_overheating": {
        "label": "Pump overheating",
        "default_code": "P-104",
        "severity": "critical",
        "recommendation": "Check mechanical seal cooling flush and impeller clearance.",
    },
    "pump_abnormal_vibration": {
        "label": "Pump abnormal vibration",
        "default_code": "P-104",
        "severity": "warning",
        "recommendation": "Perform shaft laser alignment and check anchor bolts.",
    },
    "pump_bearing_fault": {
        "label": "Pump bearing fault",
        "default_code": "P-103",
        "severity": "critical",
        "recommendation": "Schedule drive-end bearing replacement (SKF 6312-2Z) and grease flush.",
    },
    "motor_overload": {
        "label": "Motor overload",
        "default_code": "M-204",
        "severity": "critical",
        "recommendation": "Verify VFD thermal relay trip curve and mechanical load torque.",
    },
    "motor_electrical_fault": {
        "label": "Motor electrical fault",
        "default_code": "M-208",
        "severity": "critical",
        "recommendation": "Inspect stator winding insulation (megger test) and MCC contactor.",
    },
    "pipeline_leakage": {
        "label": "Pipeline leakage",
        "default_code": "RW-LN07",
        "severity": "critical",
        "recommendation": "Isolate motorized valve section and inspect sanitary flange gaskets.",
    },
    "low_inlet_pressure": {
        "label": "Low inlet pressure",
        "default_code": "RW-P01",
        "severity": "warning",
        "recommendation": "Inspect raw water tank suction level and basket strainer ΔP.",
    },
    "high_discharge_pressure": {
        "label": "High discharge pressure",
        "default_code": "P-104",
        "severity": "critical",
        "recommendation": "Verify downstream RO pressure relief valve and control valve position.",
    },
    "filter_blockage": {
        "label": "Filter blockage",
        "default_code": "PT-F21",
        "severity": "warning",
        "recommendation": "Initiate automatic media backwash cycle and replace cartridge elements.",
    },
    "ro_membrane_fouling": {
        "label": "RO membrane fouling",
        "default_code": "RO-V34",
        "severity": "critical",
        "recommendation": "Schedule RO Cleaning-in-Place (CIP) chemical flush to restore recovery.",
    },
    "uv_lamp_failure": {
        "label": "UV lamp failure",
        "default_code": "UV-49",
        "severity": "critical",
        "recommendation": "Halt filling diversion and replace UV quartz sleeve lamp assembly.",
    },
    "ozone_generator_failure": {
        "label": "Ozone generator failure",
        "default_code": "O3-50",
        "severity": "critical",
        "recommendation": "Inspect ozone dielectric cell cooling and oxygen concentrator feed.",
    },
    "low_compressed_air_pressure": {
        "label": "Low compressed air pressure",
        "default_code": "C-310",
        "severity": "critical",
        "recommendation": "Inspect 40-bar HP compressor unloader valve and receiver air leaks.",
    },
    "conveyor_blockage": {
        "label": "Conveyor blockage",
        "default_code": "CV-501",
        "severity": "critical",
        "recommendation": "Clear bottle jam on guide rail and inspect downstream accumulation sensor.",
    },
    "filling_nozzle_malfunction": {
        "label": "Filling nozzle malfunction",
        "default_code": "G-401",
        "severity": "warning",
        "recommendation": "Inspect rotary fill valve O-ring seat and electropneumatic actuator.",
    },
    "bottle_shortage": {
        "label": "Bottle shortage",
        "default_code": "BM-63",
        "severity": "warning",
        "recommendation": "Check PET preform hopper level and blow molder transfer elevator.",
    },
    "cap_feeder_malfunction": {
        "label": "Cap feeder malfunction",
        "default_code": "CP-83",
        "severity": "warning",
        "recommendation": "Clear jammed bottle cap chute on rotary sorter and verify air blast.",
    },
    "labeling_machine_fault": {
        "label": "Labeling machine fault",
        "default_code": "LB-91",
        "severity": "warning",
        "recommendation": "Splice new BOPP label roll and clean optical registration camera.",
    },
    "shrink_tunnel_overheating": {
        "label": "Shrink tunnel overheating",
        "default_code": "TRB-601",
        "severity": "critical",
        "recommendation": "Check PID heater SSR contactors and shrink-tunnel exhaust fan F-115.",
    },
    "plc_communication_loss": {
        "label": "PLC communication loss",
        "default_code": "EL-126",
        "severity": "critical",
        "recommendation": "Verify industrial Ethernet ring switch and PLC Profinet link.",
    },
    "sensor_malfunction": {
        "label": "Sensor malfunction",
        "default_code": "PT-DP31",
        "severity": "warning",
        "recommendation": "Check 4-20 mA transmitter loop wiring and recalibrate zero offset.",
    },
    "power_supply_interruption": {
        "label": "Power supply interruption",
        "default_code": "TX-101",
        "severity": "critical",
        "recommendation": "Transfer critical cleanroom load to Standby Generator GEN-01 & UPS EL-128.",
    },
}


@dataclass
class SensorPointSpec:
    sensor_id: str
    name: str
    sensor_type: str
    unit: str
    value: float
    normal_min: float
    normal_max: float
    warning_threshold: float
    critical_threshold: float
    status: str = "valid"
    history: deque[tuple[str, float]] = field(default_factory=lambda: deque(maxlen=60))


@dataclass
class MachineSimState:
    item: EquipmentCatalogItem
    state: str = "RUNNING"
    command_enabled: bool = True
    start_timer: float = 0.0
    estop_latched: bool = False
    idle_reason: str = ""
    active_faults: list[str] = field(default_factory=list)
    health_score: float = 96.0
    health_status: str = "Healthy"
    risk_level: str = "low"
    abnormality: str = ""
    recommendation: str = "Nominal automated operation."
    operating_hours: float = 1240.0
    rpm: float = 1480.0
    live_power_kw: float = 0.0
    energy_kwh: float = 0.0
    sensors: dict[str, SensorPointSpec] = field(default_factory=dict)


def _health_label(score: float, state: str) -> str:
    if state in ("OFFLINE", "EMERGENCY_STOP", "MAINTENANCE"):
        return "Offline"
    if score >= 90:
        return "Healthy"
    if score >= 78:
        return "Normal"
    if score >= 62:
        return "Attention Required"
    if score >= 45:
        return "Warning"
    return "Critical"


def _build_applicable_sensors(item: EquipmentCatalogItem) -> dict[str, SensorPointSpec]:
    """Generate engineering-appropriate sensors tailored to each equipment category."""
    s: dict[str, SensorPointSpec] = {}
    code = item.code

    def add(suffix: str, name: str, stype: str, unit: str, val: float, nmin: float, nmax: float, warn: float, crit: float):
        s[suffix] = SensorPointSpec(
            sensor_id=f"{code}-{suffix}",
            name=name,
            sensor_type=stype,
            unit=unit,
            value=round(val, 2),
            normal_min=nmin,
            normal_max=nmax,
            warning_threshold=warn,
            critical_threshold=crit,
        )

    cat = item.category
    # Common electrical measurements on powered units
    if item.rated_power_kw >= 0.5:
        nom_cur = round(item.rated_power_kw * 1.65, 1)
        add("PWR", "Active Power", "power", "kW", item.rated_power_kw * 0.72, 0.2, item.rated_power_kw * 0.95, item.rated_power_kw * 1.05, item.rated_power_kw * 1.2)
        add("CUR", "Motor Current", "motor_current", "A", nom_cur * 0.74, 1.0, nom_cur * 0.95, nom_cur * 1.08, nom_cur * 1.22)
        add("VLT", "Supply Voltage", "voltage", "V", 415.0, 395.0, 430.0, 440.0, 455.0)

    if cat in ("pump", "blow_molder", "filler", "capper", "labeler", "packager", "conveyor", "robot", "utility"):
        add("RPM", "Drive Speed", "rpm", "RPM", 1480.0, 1200.0, 1520.0, 1650.0, 1750.0)
        add("VIB", "Vibration RMS", "vibration", "mm/s", 1.65, 0.3, 3.2, 4.2, 5.5)
        add("TMP", "Motor / Bearing Temp", "bearing_temperature", "°C", 54.0, 28.0, 70.0, 78.0, 88.0)

    if cat == "pump":
        base_out = 14.5 if item.code in ("P-104", "P-103") else 4.4
        add("PRS_IN", "Inlet Pressure", "pressure", "bar", 1.8, 0.8, 3.2, 4.0, 5.0)
        add("PRS", "Discharge Pressure", "pressure", "bar", base_out, base_out * 0.7, base_out * 1.15, base_out * 1.28, base_out * 1.45)
        add("FLOW", "Flow Rate", "flow_rate", "L/min", 320.0, 220.0, 420.0, 460.0, 520.0)
    elif cat == "tank":
        add("LVL", "Tank Level", "tank_level", "%", 74.0, 25.0, 92.0, 95.0, 98.5)
        add("TMP", "Water / Fluid Temp", "temperature", "°C", 18.5 if item.code == "TW-T56" else 24.0, 8.0, 32.0, 38.0, 45.0)
    elif cat == "filter":
        add("DP", "Differential Pressure", "differential_pressure", "bar", 0.42, 0.1, 1.1, 1.5, 2.1)
        add("FLOW", "Filter Flow Rate", "flow_rate", "L/min", 310.0, 200.0, 400.0, 440.0, 500.0)
        add("TRB", "Outlet Turbidity", "turbidity", "NTU", 0.25, 0.05, 1.0, 1.5, 2.0)
    elif cat == "ro":
        add("PRS_IN", "RO Feed Pressure", "pressure", "bar", 14.2, 10.0, 16.5, 18.0, 20.0)
        add("DP", "Membrane ΔP", "differential_pressure", "bar", 1.15, 0.4, 2.2, 2.8, 3.5)
        add("PERM", "Permeate Flow", "flow_rate", "L/min", 225.0, 160.0, 280.0, 310.0, 340.0)
        add("REJ", "Reject Flow", "flow_rate", "L/min", 85.0, 50.0, 120.0, 150.0, 180.0)
        add("REC", "RO Recovery", "recovery_pct", "%", 72.5, 62.0, 78.0, 82.0, 86.0)
        add("TDS", "Permeate TDS", "tds", "mg/L", 46.0, 15.0, 150.0, 320.0, 500.0)
        add("COND", "Conductivity", "conductivity", "µS/cm", 92.0, 30.0, 300.0, 640.0, 1000.0)
    elif cat == "disinfection":
        if "UV" in item.name:
            add("UV", "UV Intensity", "uv_intensity", "mW/cm²", 56.0, 40.0, 75.0, 38.0, 30.0)
            add("LMP", "UV Lamp Hours", "operating_hours", "hrs", 2150.0, 0.0, 8000.0, 8500.0, 9500.0)
        else:
            add("O3", "Dissolved Ozone", "ozone", "mg/L", 0.24, 0.1, 0.4, 0.45, 0.6)
        add("TDS", "Treated TDS", "tds", "mg/L", 44.0, 15.0, 150.0, 320.0, 500.0)
        add("PH", "Water pH", "ph", "pH", 7.2, 6.5, 8.5, 8.6, 9.0)
    elif cat in ("filler", "capper"):
        add("BPM", "Line Speed", "production_rate", "BPM", 240.0, 140.0, 280.0, 300.0, 320.0)
        add("PRS", "Manifold Pressure", "pressure", "bar", 3.4, 2.2, 4.5, 5.2, 6.0)
    elif cat == "conveyor":
        add("SPD", "Belt Speed", "conveyor_speed", "m/min", 38.0, 20.0, 48.0, 54.0, 60.0)
    elif cat == "compressor_skid" or "Compressor" in item.name:
        add("PRS", "Air Pressure", "pressure", "bar", 38.5 if "High" in item.name else 7.2, 6.0, 40.5, 42.0, 45.0)
    else:
        add("PRS", "Line / System Pressure", "pressure", "bar", 4.1, 2.5, 5.2, 5.8, 6.5)

    return s


class WaterPlantTwinEngine:
    """
    Central deterministic, delta-time coupled simulation engine for the 15-zone,
    135-equipment Packaged Drinking Water Manufacturing Live Process Engine.
    """

    def __init__(self) -> None:
        self._lock = threading.RLock()
        self.sim_time_sec: float = 0.0
        self.last_tick_at: datetime = datetime.now(timezone.utc)
        self.tick_count: int = 0
        self.global_estop: bool = False

        # Coupled water & bottle production buffers and cumulative counters
        self.raw_tank_l: float = 36500.0
        self.raw_tank_cap_l: float = 50000.0
        self.treated_tank_l: float = 22400.0
        self.treated_tank_cap_l: float = 30000.0
        self.empty_bottle_buffer: float = 1250.0
        self.rinsed_bottle_buffer: float = 320.0
        self.filled_bottle_buffer: float = 160.0
        self.labeled_bottle_buffer: float = 120.0
        self.carton_buffer: float = 48.0

        self.total_raw_water_l: float = 184200.0
        self.total_ro_feed_l: float = 176400.0
        self.total_permeate_l: float = 127890.0
        self.total_reject_l: float = 48510.0
        self.total_water_processed_l: float = 127890.0
        self.bottles_manufactured: int = 248400
        self.bottles_rinsed: int = 248120
        self.bottles_filled: int = 247880
        self.bottles_capped: int = 247740
        self.bottles_labeled: int = 247510
        self.bottles_rejected: int = 890
        self.packages_completed: int = 41250
        self.cartons_produced: int = 10312
        self.pallets_produced: int = 257
        self.pallets_in_storage: int = 44
        self.pallets_dispatched: int = 213
        self.forklift_trips: int = 0
        self.forklift_cases_carried: int = 0
        self.forklift_bottles_carried: int = 0
        self.forklift_phase: float = 0.0
        self.forklift_status: str = "LOADING"
        self.forklift_unloaded_this_cycle: bool = False
        self.total_energy_kwh: float = 6420.5
        self.downtime_seconds: float = 0.0
        self.current_bpm: float = 240.0
        self.ro_recovery_pct: float = 72.5
        self.water_quality_ok: bool = True

        # Configurable BIS IS 14543 / FSSAI water quality limits
        self.quality_limits: dict[str, Any] = {
            "standard": "BIS IS 14543 / FSSAI (Configurable Plant Compliance Targets)",
            "tds_max_mg_l": 500.0,
            "ph_min": 6.5,
            "ph_max": 8.5,
            "turbidity_max_ntu": 2.0,
            "uv_min_mw_cm2": 40.0,
            "dissolved_ozone_min_mg_l": 0.1,
            "dissolved_ozone_max_mg_l": 0.4,
        }

        self.alarm_log: deque[dict[str, Any]] = deque(maxlen=120)
        self.production_history: deque[dict[str, Any]] = deque(maxlen=60)
        self.machines: dict[str, MachineSimState] = {}

        self._initialize_machines()

    def _initialize_machines(self) -> None:
        for idx, item in enumerate(EQUIPMENT_CATALOG):
            ms = MachineSimState(
                item=item,
                state="RUNNING",
                command_enabled=True,
                operating_hours=round(6200.0 + idx * 95.5, 1),
                sensors=_build_applicable_sensors(item),
            )
            # Reflect P-104 realistic early bearing wear watch state cleanly at startup
            if item.code == "P-104":
                ms.state = "WARNING"
                ms.abnormality = "Drive-end bearing vibration & thermal rise"
                ms.recommendation = "Schedule bearing inspection & laser alignment (WO-2026-0101)."
                if "VIB" in ms.sensors:
                    ms.sensors["VIB"].value = 4.38
                if "TMP" in ms.sensors:
                    ms.sensors["TMP"].value = 80.5
            self.machines[item.code] = ms
        self.step(1.0)

    def _record_alarm(self, machine_code: str, severity: str, message: str) -> None:
        self.alarm_log.appendleft(
            {
                "timestamp": datetime.now(timezone.utc).isoformat(),
                "machine_code": machine_code,
                "severity": severity,
                "message": message,
            }
        )

    def control_machine(self, code: str, action: str) -> MachineSimState:
        with self._lock:
            ms = self.machines.get(code)
            if not ms:
                raise KeyError(f"Unknown machine code: {code}")
            if action == "stop":
                ms.command_enabled = False
                ms.state = "OFFLINE"
                ms.idle_reason = "Operator stopped"
            elif action == "maintenance":
                ms.command_enabled = False
                ms.state = "MAINTENANCE"
                ms.idle_reason = "Locked out for maintenance"
            elif action == "estop":
                ms.estop_latched = True
                ms.command_enabled = False
                ms.state = "EMERGENCY_STOP"
                ms.idle_reason = "Local E-Stop engaged"
                self._record_alarm(code, "critical", f"Emergency Stop triggered on {code} ({ms.item.name})")
            elif action == "reset":
                ms.estop_latched = False
                ms.active_faults.clear()
                ms.abnormality = ""
                ms.recommendation = "Reset completed; ready for authorized start."
                if ms.state in ("FAULT", "EMERGENCY_STOP", "WARNING"):
                    ms.state = "IDLE" if not ms.command_enabled else "STARTING"
                    ms.start_timer = 0.0
            elif action == "start":
                if ms.estop_latched or ms.global_estop:
                    raise ValueError("Cannot start while Emergency Stop is latched. Explicit reset required first.")
                ms.command_enabled = True
                if not ms.active_faults:
                    ms.state = "STARTING"
                    ms.start_timer = 0.0
                    ms.idle_reason = ""
            else:
                raise ValueError(f"Unsupported control action: {action}")
            return ms

    def trigger_global_estop(self) -> None:
        with self._lock:
            self.global_estop = True
            for code, ms in self.machines.items():
                ms.estop_latched = True
                ms.command_enabled = False
                ms.state = "EMERGENCY_STOP"
                ms.idle_reason = "Plant-wide Emergency Stop"
            self._record_alarm("UT-134", "critical", "PLANT-WIDE EMERGENCY STOP engaged — all rotating machinery halted safely.")

    def reset_global_estop(self) -> None:
        with self._lock:
            self.global_estop = False
            for ms in self.machines.values():
                ms.estop_latched = False
                ms.active_faults.clear()
                ms.abnormality = ""
                ms.command_enabled = True
                ms.state = "STARTING"
                ms.start_timer = 0.0
            self._record_alarm("EL-126", "info", "Authorized E-Stop reset & controlled line restart initiated.")

    def inject_fault(self, fault_type: str, machine_code: str | None = None) -> dict[str, Any]:
        with self._lock:
            meta = FAULT_CATALOG.get(fault_type)
            if not meta:
                raise ValueError(f"Unsupported fault type: {fault_type}")
            target_code = machine_code or meta["default_code"]
            ms = self.machines.get(target_code)
            if not ms:
                raise KeyError(f"Machine '{target_code}' not found")
            if fault_type not in ms.active_faults:
                ms.active_faults.append(fault_type)
            ms.state = "FAULT" if meta["severity"] == "critical" else "WARNING"
            ms.abnormality = meta["label"]
            ms.recommendation = meta["recommendation"]
            self._record_alarm(target_code, meta["severity"], f"Fault injected: {meta['label']} on {ms.item.name}")
            self.step(1.0)
            return {
                "machine_code": target_code,
                "fault_type": fault_type,
                "label": meta["label"],
                "severity": meta["severity"],
                "state": ms.state,
            }

    def clear_faults(self, machine_code: str, fault_type: str | None = None) -> MachineSimState:
        with self._lock:
            ms = self.machines.get(machine_code)
            if not ms:
                raise KeyError(f"Machine '{machine_code}' not found")
            if fault_type:
                ms.active_faults = [f for f in ms.active_faults if f != fault_type]
            else:
                ms.active_faults.clear()
            if not ms.active_faults and not ms.estop_latched and not self.global_estop:
                ms.abnormality = ""
                ms.recommendation = "Nominal automated operation."
                ms.state = "RUNNING" if ms.command_enabled else "IDLE"
            self.step(1.0)
            return ms

    def _is_operational(self, code: str) -> bool:
        ms = self.machines.get(code)
        return bool(ms and ms.state in ("RUNNING", "WARNING"))

    def _has_fault(self, fault_key: str) -> bool:
        return any(fault_key in ms.active_faults for ms in self.machines.values())

    def step(self, dt: float = 1.0) -> None:
        dt = max(0.2, min(dt, 5.0))
        with self._lock:
            self.sim_time_sec += dt
            self.tick_count += 1
            now = datetime.now(timezone.utc)
            self.last_tick_at = now
            ts_iso = now.isoformat()

            # Check global utility dependencies
            tx_state = self.machines["TX-101"].state if "TX-101" in self.machines else "RUNNING"
            power_lost = self._has_fault("power_supply_interruption") or tx_state in ("OFFLINE", "FAULT", "EMERGENCY_STOP", "MAINTENANCE")
            plc_lost = self._has_fault("plc_communication_loss")

            # Advance state machines for STARTING ramps
            for ms in self.machines.values():
                if ms.estop_latched or self.global_estop:
                    ms.state = "EMERGENCY_STOP"
                    continue
                if not ms.command_enabled:
                    if ms.state not in ("MAINTENANCE", "EMERGENCY_STOP"):
                        ms.state = "OFFLINE"
                    continue
                if ms.active_faults:
                    has_crit = any(FAULT_CATALOG.get(f, {}).get("severity") == "critical" for f in ms.active_faults)
                    ms.state = "FAULT" if has_crit else "WARNING"
                    continue
                if power_lost and ms.item.code not in ("TX-101", "GEN-01", "EL-128"):
                    ms.state = "IDLE"
                    ms.idle_reason = "Waiting for plant power bus"
                    continue
                if ms.state == "STARTING":
                    ms.start_timer += dt
                    if ms.start_timer >= 2.0:
                        ms.state = "RUNNING"
                        ms.idle_reason = ""

            # 1. WATER TREATMENT MASS BALANCE
            intake_active = self._is_operational("RW-P01") or self._is_operational("RW-P02")
            low_inlet = self._has_fault("low_inlet_pressure")
            pipe_leak = self._has_fault("pipeline_leakage")
            raw_in_lpm = 340.0 if intake_active else 0.0
            if low_inlet:
                raw_in_lpm *= 0.45
            if pipe_leak:
                raw_in_lpm *= 0.65

            filter_blocked = self._has_fault("filter_blockage")
            pretreat_active = self._is_operational("P-101") and self.raw_tank_l > 500.0
            pretreat_lpm = (325.0 if pretreat_active else 0.0) * (0.48 if filter_blocked else 1.0)

            self.raw_tank_l = max(0.0, min(self.raw_tank_cap_l, self.raw_tank_l + (raw_in_lpm - pretreat_lpm) * (dt / 60.0)))
            self.total_raw_water_l += raw_in_lpm * (dt / 60.0)

            ro_fouled = self._has_fault("ro_membrane_fouling")
            ro_active = self._is_operational("P-104") and self._is_operational("RO-V34") and pretreat_lpm > 40.0
            ro_feed_lpm = min(pretreat_lpm, 315.0) if ro_active else 0.0
            self.ro_recovery_pct = 54.0 if ro_fouled else 72.5
            permeate_lpm = ro_feed_lpm * (self.ro_recovery_pct / 100.0)
            reject_lpm = ro_feed_lpm - permeate_lpm  # Exact mass balance: permeate + reject == feed

            self.total_ro_feed_l += ro_feed_lpm * (dt / 60.0)
            self.total_permeate_l += permeate_lpm * (dt / 60.0)
            self.total_reject_l += reject_lpm * (dt / 60.0)

            # Disinfection & Quality check against configurable BIS IS 14543 / FSSAI limits
            uv_failed = self._has_fault("uv_lamp_failure") or not self._is_operational("UV-49")
            o3_failed = self._has_fault("ozone_generator_failure") or not self._is_operational("O3-50")
            tds_val = 215.0 if ro_fouled else 46.0
            uv_val = 12.0 if uv_failed else 56.5
            o3_val = 0.03 if o3_failed else 0.24
            turb_val = 1.85 if filter_blocked else 0.22
            self.water_quality_ok = (
                tds_val <= self.quality_limits["tds_max_mg_l"]
                and turb_val <= self.quality_limits["turbidity_max_ntu"]
                and uv_val >= self.quality_limits["uv_min_mw_cm2"]
                and not o3_failed
            )

            usable_inflow_lpm = permeate_lpm if (self._is_operational("P-102") or permeate_lpm > 0) and self.water_quality_ok else 0.0

            # 2. BOTTLE MANUFACTURING, FILLING CONVERGENCE & PACKAGING
            hp_air_ok = self._is_operational("C-310") and not self._has_fault("low_compressed_air_pressure")
            bottle_short = self._has_fault("bottle_shortage")
            conveyor_blocked = self._has_fault("conveyor_blockage")
            nozzle_fault = self._has_fault("filling_nozzle_malfunction")
            cap_fault = self._has_fault("cap_feeder_malfunction")
            label_fault = self._has_fault("labeling_machine_fault")
            shrink_overheat = self._has_fault("shrink_tunnel_overheating")

            blow_active = self._is_operational("BM-63") and hp_air_ok and not bottle_short and not conveyor_blocked
            blow_bpm = 245.0 if blow_active else 0.0
            if blow_active:
                self.empty_bottle_buffer = min(3000.0, self.empty_bottle_buffer + blow_bpm * (dt / 60.0))

            rinse_active = self._is_operational("RN-74") and self.empty_bottle_buffer >= 1.0 and not conveyor_blocked
            treated_pct = (self.treated_tank_l / self.treated_tank_cap_l) * 100.0

            # Convergence condition at Multi-Head Rotary Filler G-401
            filler_ms = self.machines["G-401"]
            can_fill = (
                filler_ms.command_enabled
                and not filler_ms.estop_latched
                and not filler_ms.active_faults
                and treated_pct > 4.0
                and self.water_quality_ok
                and self.empty_bottle_buffer >= 1.0
                and not conveyor_blocked
                and not power_lost
                and not cap_fault
                and not label_fault
                and not shrink_overheat
                and self._is_operational("M-204")
                and self._is_operational("CV-501")
                and self._is_operational("CP-86")
            )

            if not can_fill and not filler_ms.active_faults and not filler_ms.estop_latched and filler_ms.command_enabled:
                filler_ms.state = "IDLE"
                if not self.water_quality_ok:
                    filler_ms.idle_reason = "Waiting: Disinfection/water quality interlock"
                elif treated_pct <= 4.0:
                    filler_ms.idle_reason = "Waiting: Treated water tank low"
                elif self.empty_bottle_buffer < 1.0:
                    filler_ms.idle_reason = "Waiting: Empty PET bottle supply"
                elif conveyor_blocked:
                    filler_ms.idle_reason = "Paused: Downstream conveyor blockage"
                else:
                    filler_ms.idle_reason = "Interlocked on upstream/downstream station"
            elif can_fill and filler_ms.state == "IDLE":
                filler_ms.state = "RUNNING"
                filler_ms.idle_reason = ""

            fill_bpm = 240.0 if can_fill else 0.0
            if nozzle_fault:
                fill_bpm *= 0.65
            self.current_bpm = round(fill_bpm, 1)

            water_draw_lpm = fill_bpm * 1.0  # 1 L bottle equivalent consumption
            self.treated_tank_l = max(
                0.0,
                min(self.treated_tank_cap_l, self.treated_tank_l + (usable_inflow_lpm - water_draw_lpm) * (dt / 60.0)),
            )
            self.total_water_processed_l += usable_inflow_lpm * (dt / 60.0)

            step_bottles_blown = blow_bpm * (dt / 60.0)
            step_bottles_filled = fill_bpm * (dt / 60.0)
            if step_bottles_filled > 0:
                self.empty_bottle_buffer = max(0.0, self.empty_bottle_buffer - step_bottles_filled)
                self.bottles_manufactured += int(round(step_bottles_blown))
                self.bottles_rinsed += int(round(step_bottles_filled))
                rejects = max(0, int(round(step_bottles_filled * (0.06 if (nozzle_fault or cap_fault or label_fault) else 0.004))))
                good_filled = max(0, int(round(step_bottles_filled)) - rejects)
                self.bottles_filled += good_filled
                self.bottles_capped += good_filled
                self.bottles_labeled += good_filled
                self.bottles_rejected += rejects
                self.packages_completed += max(0, good_filled // 6)
                new_cartons = good_filled / 24.0
                self.carton_buffer += new_cartons
                if self.carton_buffer >= 1.0:
                    whole_cartons = int(self.carton_buffer)
                    self.carton_buffer -= whole_cartons
                    self.cartons_produced += whole_cartons
                    if self.cartons_produced % 40 == 0:
                        self.pallets_produced += 1
                        self.pallets_in_storage += 1
            else:
                self.downtime_seconds += dt

            # 2b. REAL-TIME FORKLIFT SHUTTLE CYCLE (WH-113 Rack -> Carry -> DP-115 Dock -> Return Empty -> Repeat)
            fork_ms = self.machines.get("WH-114")
            if fork_ms and not self.global_estop and fork_ms.state in ("RUNNING", "WARNING"):
                if self.pallets_in_storage > 0 or self.forklift_phase >= 0.12:
                    self.forklift_phase += dt / 14.0
                    if self.forklift_phase >= 1.0:
                        self.forklift_phase -= 1.0
                        self.forklift_unloaded_this_cycle = False
                    if self.forklift_phase < 0.12:
                        self.forklift_status = "LOADING"
                    elif self.forklift_phase < 0.50:
                        self.forklift_status = "CARRYING"
                    elif self.forklift_phase < 0.62:
                        self.forklift_status = "UNLOADING"
                        if not self.forklift_unloaded_this_cycle and self.pallets_in_storage > 0:
                            self.forklift_unloaded_this_cycle = True
                            self.pallets_in_storage -= 1
                            self.pallets_dispatched += 1
                            self.forklift_trips += 1
                            self.forklift_cases_carried += 40
                            self.forklift_bottles_carried += 960
                            if self.pallets_in_storage < 8:
                                # Auto-stage replenishment buffer when racks run low during continuous runs
                                self.pallets_in_storage += 12
                                self.pallets_produced += 12
                    else:
                        self.forklift_status = "RETURNING"
                else:
                    self.forklift_status = "IDLE"
            elif fork_ms:
                self.forklift_status = fork_ms.state

            # 3. UPDATE ALL 135+ SENSORS, RPM, POWER & DETERMINISTIC WEIGHTED HEALTH SCORES
            wave = math.sin(self.sim_time_sec * 0.35)
            for idx, (code, ms) in enumerate(self.machines.items()):
                local_wave = math.sin(self.sim_time_sec * 0.4 + idx * 0.37)
                running = ms.state in ("RUNNING", "WARNING")
                faulted = ms.state in ("FAULT",)

                ms.operating_hours = round(ms.operating_hours + (dt / 3600.0 if running else 0.0), 3)
                load_ratio = 0.72 + 0.06 * local_wave if running else (0.12 if ms.state == "IDLE" else 0.0)
                if "motor_overload" in ms.active_faults:
                    load_ratio = 1.18
                if ms.state in ("OFFLINE", "MAINTENANCE", "EMERGENCY_STOP"):
                    load_ratio = 0.0

                ms.live_power_kw = round(ms.item.rated_power_kw * load_ratio, 2)
                ms.energy_kwh += ms.live_power_kw * (dt / 3600.0)
                ms.rpm = round((1480.0 + 18.0 * local_wave) * (1.0 if running else (0.2 if ms.state == "STARTING" else 0.0)), 1)

                # Update each applicable sensor strictly from physical state & injected faults
                penalties = 0.0
                for s_key, sp in ms.sensors.items():
                    mid = (sp.normal_min + sp.normal_max) / 2.0
                    span = (sp.normal_max - sp.normal_min) * 0.12
                    val = mid + span * math.sin(self.sim_time_sec * 0.45 + idx + len(s_key))

                    if not running and ms.item.category not in ("tank", "sensor_unit", "electrical"):
                        if s_key in ("RPM", "FLOW", "PERM", "REJ", "SPD", "BPM"):
                            val = 0.0
                        elif s_key in ("VIB",):
                            val = 0.12
                        elif s_key in ("PWR", "CUR"):
                            val = round(sp.normal_min * (0.15 if ms.state == "IDLE" else 0.0), 2)
                        elif s_key == "TMP":
                            val = round(29.0 + 2.0 * wave, 2)

                    if s_key == "PWR":
                        val = ms.live_power_kw
                    elif s_key == "RPM":
                        val = ms.rpm
                    elif s_key == "LVL":
                        if code == "TK-101":
                            val = round((self.raw_tank_l / self.raw_tank_cap_l) * 100.0, 2)
                        elif code == "TW-T56":
                            val = round((self.treated_tank_l / self.treated_tank_cap_l) * 100.0, 2)
                    elif s_key == "FLOW":
                        if ms.item.zone_code == "ZONE 01":
                            val = raw_in_lpm if running else 0.0
                        elif ms.item.zone_code == "ZONE 02":
                            val = pretreat_lpm if running else 0.0
                        else:
                            val = permeate_lpm if running else 0.0
                    elif s_key == "PERM":
                        val = permeate_lpm
                    elif s_key == "REJ":
                        val = reject_lpm
                    elif s_key == "REC":
                        val = self.ro_recovery_pct
                    elif s_key == "TDS":
                        val = tds_val + 1.5 * local_wave
                    elif s_key == "COND":
                        val = (tds_val * 2.0) + 3.0 * local_wave
                    elif s_key == "UV":
                        val = uv_val + 0.6 * local_wave
                    elif s_key == "O3":
                        val = o3_val + 0.01 * local_wave
                    elif s_key == "TRB":
                        val = turb_val + 0.02 * local_wave
                    elif s_key == "BPM":
                        val = fill_bpm

                    # Specific fault perturbations
                    if code == "P-104" and not ms.active_faults:
                        # Preserve realistic P-104 early bearing degradation watch signature
                        if s_key == "VIB":
                            val = 4.35 + 0.14 * local_wave
                        elif s_key == "TMP":
                            val = 80.2 + 0.8 * wave
                    if "pump_overheating" in ms.active_faults or "shrink_tunnel_overheating" in ms.active_faults:
                        if s_key == "TMP":
                            val = sp.critical_threshold + 7.5 + abs(local_wave) * 2.0
                    if "pump_abnormal_vibration" in ms.active_faults or "pump_bearing_fault" in ms.active_faults:
                        if s_key == "VIB":
                            val = sp.critical_threshold + 1.8 + abs(local_wave) * 0.5
                        if s_key == "TMP":
                            val = sp.warning_threshold + 6.5
                    if "motor_overload" in ms.active_faults or "motor_electrical_fault" in ms.active_faults:
                        if s_key in ("CUR", "PWR"):
                            val = sp.critical_threshold * 1.12
                        if s_key == "TMP":
                            val = sp.critical_threshold + 4.0
                    if "filter_blockage" in ms.active_faults and s_key == "DP":
                        val = sp.critical_threshold + 0.45
                    if "ro_membrane_fouling" in ms.active_faults and s_key in ("DP", "TDS", "COND"):
                        val = sp.warning_threshold + (0.6 if s_key == "DP" else 45.0)
                    if "high_discharge_pressure" in ms.active_faults and s_key == "PRS":
                        val = sp.critical_threshold * 1.14
                    if ("low_inlet_pressure" in ms.active_faults or "low_compressed_air_pressure" in ms.active_faults or "pipeline_leakage" in ms.active_faults) and s_key in ("PRS", "PRS_IN"):
                        val = sp.normal_min * 0.38
                    if plc_lost or "sensor_malfunction" in ms.active_faults:
                        sp.status = "fault" if "sensor_malfunction" in ms.active_faults else "stale"
                    else:
                        sp.status = "valid" if ms.state not in ("OFFLINE", "EMERGENCY_STOP") else "standby"

                    sp.value = round(max(0.0, val), 2)
                    sp.history.append((ts_iso, sp.value))

                    # Health penalty from actual threshold breaches (non-random!)
                    if sp.sensor_type == "uv_intensity":
                        if sp.value < self.quality_limits["uv_min_mw_cm2"]:
                            penalties += 32.0
                    elif sp.critical_threshold > sp.normal_max and sp.value >= sp.critical_threshold:
                        penalties += 28.0
                    elif sp.warning_threshold > sp.normal_max and sp.value >= sp.warning_threshold:
                        penalties += 14.0

                if ms.active_faults:
                    penalties += 24.0 * len(ms.active_faults)
                if ms.state == "IDLE":
                    penalties += 4.0
                ms.health_score = round(max(12.0, min(99.5, 98.5 - penalties - min(4.0, ms.operating_hours / 8000.0))), 1)
                ms.health_status = _health_label(ms.health_score, ms.state)
                ms.risk_level = (
                    "critical" if ms.health_score < 50 or faulted
                    else ("warning" if ms.health_score < 76 or ms.state == "WARNING" else "low")
                )

            self.total_energy_kwh = round(sum(m.energy_kwh for m in self.machines.values()), 2)

            if self.tick_count % 2 == 0:
                self.production_history.append(
                    {
                        "timestamp": ts_iso,
                        "bottles_per_min": self.current_bpm,
                        "water_processed_l": round(self.total_water_processed_l, 1),
                        "ro_recovery_pct": self.ro_recovery_pct,
                        "energy_kw": round(sum(m.live_power_kw for m in self.machines.values()), 1),
                        "reject_rate_pct": round((self.bottles_rejected / max(1, self.bottles_manufactured)) * 100.0, 2),
                    }
                )

    def get_snapshot(self, zone_code: str | None = None) -> dict[str, Any]:
        with self._lock:
            machines_list = [
                ms for ms in self.machines.values()
                if not zone_code or ms.item.zone_code == zone_code
            ]
            all_machines = list(self.machines.values())
            state_counts = {st: 0 for st in MACHINE_STATES}
            for m in all_machines:
                state_counts[m.state] = state_counts.get(m.state, 0) + 1

            total_kw = round(sum(m.live_power_kw for m in all_machines), 1)
            avg_health = round(sum(m.health_score for m in all_machines) / max(1, len(all_machines)), 1)
            efficiency_pct = round(
                min(100.0, (self.current_bpm / 240.0) * 100.0 * (self.bottles_filled / max(1, self.bottles_filled + self.bottles_rejected))),
                1,
            )

            return {
                "timestamp": self.last_tick_at.isoformat(),
                "sim_time_sec": round(self.sim_time_sec, 1),
                "telemetry_source": "Simulated Bottling Plant (Coupled Physics Engine)",
                "global_estop": self.global_estop,
                "kpis": {
                    "total_machines": len(all_machines),
                    "running_machines": state_counts["RUNNING"],
                    "idle_machines": state_counts["IDLE"],
                    "warning_machines": state_counts["WARNING"],
                    "faulted_machines": state_counts["FAULT"] + state_counts["EMERGENCY_STOP"],
                    "offline_machines": state_counts["OFFLINE"] + state_counts["MAINTENANCE"],
                    "overall_health_score": avg_health,
                    "bottles_per_minute": self.current_bpm,
                    "bottles_per_hour": int(round(self.current_bpm * 60)),
                    "total_water_processed_l": round(self.total_water_processed_l, 1),
                    "raw_water_volume_l": round(self.total_raw_water_l, 1),
                    "ro_feed_volume_l": round(self.total_ro_feed_l, 1),
                    "permeate_volume_l": round(self.total_permeate_l, 1),
                    "reject_volume_l": round(self.total_reject_l, 1),
                    "water_recovery_pct": self.ro_recovery_pct,
                    "raw_water_tank_pct": round((self.raw_tank_l / self.raw_tank_cap_l) * 100.0, 1),
                    "treated_water_available_l": round(self.treated_tank_l, 1),
                    "treated_water_tank_pct": round((self.treated_tank_l / self.treated_tank_cap_l) * 100.0, 1),
                    "empty_bottle_buffer": int(round(self.empty_bottle_buffer)),
                    "bottles_manufactured": self.bottles_manufactured,
                    "bottles_rinsed": self.bottles_rinsed,
                    "bottles_filled": self.bottles_filled,
                    "bottles_capped": self.bottles_capped,
                    "bottles_labeled": self.bottles_labeled,
                    "bottles_rejected": self.bottles_rejected,
                    "packages_completed": self.packages_completed,
                    "cartons_produced": self.cartons_produced,
                    "pallets_produced": self.pallets_produced,
                    "pallets_in_storage": self.pallets_in_storage,
                    "pallets_dispatched": self.pallets_dispatched,
                    "cartons_in_storage": self.pallets_in_storage * 40,
                    "cartons_dispatched": self.pallets_dispatched * 40,
                    "bottles_in_storage": self.pallets_in_storage * 960,
                    "bottles_dispatched": self.pallets_dispatched * 960,
                    "forklift_status": self.forklift_status,
                    "forklift_phase": round(self.forklift_phase, 3),
                    "forklift_trips": self.forklift_trips,
                    "forklift_cases_carried": self.forklift_cases_carried,
                    "forklift_bottles_carried": self.forklift_bottles_carried,
                    "total_power_kw": total_kw,
                    "total_energy_kwh": self.total_energy_kwh,
                    "downtime_seconds": round(self.downtime_seconds, 1),
                    "production_efficiency_pct": efficiency_pct,
                    "water_quality_compliant": self.water_quality_ok,
                },
                "quality_limits": self.quality_limits,
                "zones": [
                    {
                        "code": z.code,
                        "name": z.name,
                        "description": z.description,
                        "label_x": z.label_x,
                        "label_y": z.label_y,
                        "bay_group": z.bay_group,
                        "machine_count": sum(1 for m in all_machines if m.item.zone_code == z.code),
                        "fault_count": sum(1 for m in all_machines if m.item.zone_code == z.code and m.state in ("FAULT", "EMERGENCY_STOP", "WARNING")),
                    }
                    for z in ZONE_CATALOG
                ],
                "machines": [self._serialize_machine(ms) for ms in machines_list],
                "fault_catalog": FAULT_CATALOG,
                "recent_alarms": list(self.alarm_log)[:25],
                "production_history": list(self.production_history),
            }

    def _serialize_machine(self, ms: MachineSimState) -> dict[str, Any]:
        return {
            "seq": ms.item.seq,
            "code": ms.item.code,
            "name": ms.item.name,
            "machine_type": ms.item.machine_type,
            "archetype_3d": ms.item.archetype_3d,
            "zone_code": ms.item.zone_code,
            "category": ms.item.category,
            "layout_x": ms.item.layout_x,
            "layout_y": ms.item.layout_y,
            "upstream_codes": list(ms.item.upstream_codes),
            "state": ms.state,
            "idle_reason": ms.idle_reason,
            "estop_latched": ms.estop_latched,
            "active_faults": list(ms.active_faults),
            "health_score": ms.health_score,
            "health_status": ms.health_status,
            "risk_level": ms.risk_level,
            "abnormality": ms.abnormality,
            "recommendation": ms.recommendation,
            "rpm": ms.rpm,
            "rated_power_kw": ms.item.rated_power_kw,
            "live_power_kw": ms.live_power_kw,
            "energy_kwh": round(ms.energy_kwh, 2),
            "operating_hours": ms.operating_hours,
            "sensors": [
                {
                    "sensor_id": sp.sensor_id,
                    "name": sp.name,
                    "sensor_type": sp.sensor_type,
                    "unit": sp.unit,
                    "value": sp.value,
                    "normal_min": sp.normal_min,
                    "normal_max": sp.normal_max,
                    "warning_threshold": sp.warning_threshold,
                    "critical_threshold": sp.critical_threshold,
                    "status": sp.status,
                    "history": [{"timestamp": t, "value": v} for t, v in sp.history][-20:],
                }
                for sp in ms.sensors.values()
            ],
        }


twin_engine = WaterPlantTwinEngine()
