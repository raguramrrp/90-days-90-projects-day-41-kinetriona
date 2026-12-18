from __future__ import annotations

from dataclasses import dataclass, field


@dataclass(frozen=True)
class ZoneSpec:
    code: str
    name: str
    description: str
    label_x: float
    label_y: float
    bay_group: str  # 'water', 'packaging', 'utilities'


@dataclass(frozen=True)
class EquipmentCatalogItem:
    seq: int
    code: str
    name: str
    machine_type: str
    archetype_3d: str
    zone_code: str
    layout_x: float
    layout_y: float
    rated_power_kw: float
    criticality: str
    upstream_codes: tuple[str, ...] = field(default_factory=tuple)
    category: str = "process"  # pump, tank, filter, valve, sensor_unit, ro, disinfection, blow_molder, filler, capper, labeler, packager, conveyor, robot, vehicle, utility, electrical
    db_seed_full_history: bool = False


ZONE_CATALOG: list[ZoneSpec] = [
    ZoneSpec("ZONE 01", "ZONE 01: Raw Water Intake", "Intake pumping, borewell supply, storage & pipeline valving", 9.0, 14.0, "water"),
    ZoneSpec("ZONE 02", "ZONE 02: Pretreatment", "Coagulation, multimedia/carbon/iron/softener & cartridge filtration", 26.0, 14.0, "water"),
    ZoneSpec("ZONE 03", "ZONE 03: RO Purification", "High-pressure RO membrane array, permeate/reject & CIP skid", 46.0, 14.0, "water"),
    ZoneSpec("ZONE 04", "ZONE 04: UV and Ozone Treatment", "UV sterilization, ozone injection, contact & polishing", 64.0, 14.0, "water"),
    ZoneSpec("ZONE 05", "ZONE 05: Treated Water Storage", "Sanitary product storage & hygienic filling feed header", 79.0, 14.0, "water"),
    ZoneSpec("ZONE 06", "ZONE 06: PET Bottle Manufacturing", "Preform feeding, stretch-blow molding, HP/LP air & cooling", 12.0, 52.0, "packaging"),
    ZoneSpec("ZONE 07", "ZONE 07: Bottle Rinsing", "Unscrambling, rotary rinsing, washing & star-wheel transfer", 28.0, 52.0, "packaging"),
    ZoneSpec("ZONE 08", "ZONE 08: Water Filling", "Multi-head rotary water filling converging water & bottles", 41.0, 52.0, "packaging"),
    ZoneSpec("ZONE 09", "ZONE 09: Capping", "Cap feeding/sorting, torque capping, neck & fill inspection", 54.0, 52.0, "packaging"),
    ZoneSpec("ZONE 10", "ZONE 10: Labeling and Coding", "Sleeve labeling, batch inkjet/laser coding & camera QC", 67.0, 52.0, "packaging"),
    ZoneSpec("ZONE 11", "ZONE 11: Shrink Wrapping and Carton Packaging", "Bottle grouping, shrink tunnel, carton erector/packer & robot", 80.0, 52.0, "packaging"),
    ZoneSpec("ZONE 12", "ZONE 12: Palletizing", "Finish goods conveyor, palletizing robot & pallet wrapper", 67.0, 82.0, "packaging"),
    ZoneSpec("ZONE 13", "ZONE 13: Finished Goods Storage", "Automated pallet racking bay & electric forklift shuttle", 80.0, 82.0, "packaging"),
    ZoneSpec("ZONE 14", "ZONE 14: Dispatch", "Truck loading dock & dispatch tracking terminal", 92.0, 82.0, "packaging"),
    ZoneSpec("ZONE 15", "ZONE 15: Utilities and Electrical Infrastructure", "Cooling tower, chillers, MCC/VFD/PLC panels, UPS & drainage", 32.0, 84.0, "utilities"),
]


def _make_catalog() -> list[EquipmentCatalogItem]:
    items: list[EquipmentCatalogItem] = [
        # --- ZONE 01: A. RAW WATER INTAKE AND COLLECTION (1..13) ---
        EquipmentCatalogItem(1, "RW-P01", "Raw Water Intake Pump", "Centrifugal Pump", "centrifugal_pump", "ZONE 01", 4.5, 19.0, 18.5, "critical", (), "pump", True),
        EquipmentCatalogItem(2, "RW-P02", "Submersible Borewell Pump", "Submersible Pump", "submersible_pump", "ZONE 01", 4.5, 25.0, 15.0, "high", (), "pump", False),
        EquipmentCatalogItem(3, "RW-P03", "Raw Water Transfer Pump", "Centrifugal Pump", "centrifugal_pump", "ZONE 01", 11.5, 25.0, 15.0, "high", ("RW-T04",), "pump", False),
        EquipmentCatalogItem(4, "TK-101", "Raw Water Storage Tank", "Industrial Tank", "storage_tank", "ZONE 01", 8.0, 19.0, 2.0, "critical", ("RW-P01", "RW-P02"), "tank", True),
        EquipmentCatalogItem(5, "RW-T05", "Raw Water Collection Tank", "Industrial Tank", "storage_tank", "ZONE 01", 8.0, 26.0, 1.5, "high", ("RW-P02",), "tank", False),
        EquipmentCatalogItem(6, "RW-LC06", "Automatic Water Level Controller", "PLC Controller", "instrument_box", "ZONE 01", 8.0, 31.0, 0.4, "medium", ("TK-101",), "sensor_unit", False),
        EquipmentCatalogItem(7, "RW-LN07", "Raw Water Pipeline Network", "Sanitary Pipeline", "manifold_header", "ZONE 01", 10.0, 21.5, 0.2, "high", ("RW-P01",), "valve", False),
        EquipmentCatalogItem(8, "RW-V08", "Motorized Isolation Valve", "Actuated Valve", "motorized_valve", "ZONE 01", 6.2, 22.0, 0.5, "medium", ("RW-P01",), "valve", False),
        EquipmentCatalogItem(9, "RW-V09", "Non-Return Valve", "Check Valve", "motorized_valve", "ZONE 01", 9.8, 22.5, 0.1, "medium", ("RW-V08",), "valve", False),
        EquipmentCatalogItem(10, "RW-V10", "Flow Control Valve", "Control Valve", "motorized_valve", "ZONE 01", 13.0, 22.0, 0.4, "medium", ("RW-P03",), "valve", False),
        EquipmentCatalogItem(11, "RW-S11", "Basket Strainer", "Inline Strainer", "cartridge_filter", "ZONE 01", 13.0, 18.5, 0.1, "medium", ("RW-P01",), "filter", False),
        EquipmentCatalogItem(12, "RW-FM12", "Raw Water Flow Meter", "Flow Instrument", "instrument_box", "ZONE 01", 14.5, 22.0, 0.2, "medium", ("RW-S11",), "sensor_unit", False),
        EquipmentCatalogItem(13, "RW-PG13", "Raw Water Pressure Gauge", "Pressure Instrument", "instrument_box", "ZONE 01", 14.5, 26.0, 0.1, "low", ("RW-P03",), "sensor_unit", False),

        # --- ZONE 02: B. RAW WATER PRETREATMENT (14..31) ---
        EquipmentCatalogItem(14, "P-101", "Raw Water Feed Pump", "Centrifugal Pump", "centrifugal_pump", "ZONE 02", 18.0, 20.0, 22.0, "critical", ("TK-101", "RW-P03"), "pump", True),
        EquipmentCatalogItem(15, "PT-MX15", "Static Mixer", "Inline Mixer", "manifold_header", "ZONE 02", 19.5, 24.5, 0.8, "medium", ("P-101",), "filter", False),
        EquipmentCatalogItem(16, "PT-DS16", "Chemical Dosing Skid", "Dosing Skid", "chemical_dosing", "ZONE 02", 18.0, 30.0, 2.2, "high", (), "chemical", False),
        EquipmentCatalogItem(17, "PT-DP17", "Sodium Hypochlorite Dosing Pump", "Dosing Pump", "chemical_dosing", "ZONE 02", 20.5, 30.0, 0.75, "high", ("PT-DS16",), "chemical", False),
        EquipmentCatalogItem(18, "PT-DP18", "Coagulant Dosing Pump", "Dosing Pump", "chemical_dosing", "ZONE 02", 22.5, 30.0, 0.75, "high", ("PT-DS16",), "chemical", False),
        EquipmentCatalogItem(19, "PT-TK19", "Flocculation Tank", "Agitated Tank", "mixing_tank", "ZONE 02", 21.5, 20.0, 3.0, "high", ("PT-MX15",), "tank", False),
        EquipmentCatalogItem(20, "PT-TK20", "Clarification Tank", "Clarifier Vessel", "storage_tank", "ZONE 02", 21.5, 25.5, 1.5, "high", ("PT-TK19",), "tank", False),
        EquipmentCatalogItem(21, "PT-F21", "Multimedia Sand Filter", "Pressure Vessel", "pressure_filter", "ZONE 02", 24.5, 19.0, 1.2, "critical", ("PT-TK20",), "filter", True),
        EquipmentCatalogItem(22, "PT-F22", "Activated Carbon Filter", "Pressure Vessel", "pressure_filter", "ZONE 02", 27.0, 19.0, 1.2, "critical", ("PT-F21",), "filter", True),
        EquipmentCatalogItem(23, "PT-F23", "Pressure Sand Filter", "Pressure Vessel", "pressure_filter", "ZONE 02", 24.5, 25.0, 1.0, "high", ("PT-F21",), "filter", False),
        EquipmentCatalogItem(24, "PT-F24", "Dual Media Filter", "Pressure Vessel", "pressure_filter", "ZONE 02", 27.0, 25.0, 1.0, "high", ("PT-F23",), "filter", False),
        EquipmentCatalogItem(25, "PT-F25", "Iron Removal Filter", "Pressure Vessel", "pressure_filter", "ZONE 02", 29.5, 19.0, 1.0, "medium", ("PT-F22",), "filter", False),
        EquipmentCatalogItem(26, "PT-F26", "Water Softener", "Ion Exchange Vessel", "pressure_filter", "ZONE 02", 29.5, 25.0, 1.5, "high", ("PT-F25",), "filter", False),
        EquipmentCatalogItem(27, "PT-BW27", "Automatic Backwash System", "Backwash Skid", "manifold_header", "ZONE 02", 32.0, 29.5, 4.5, "medium", ("PT-F21",), "filter", False),
        EquipmentCatalogItem(28, "PT-TK28", "Brine Tank", "Chemical Tank", "storage_tank", "ZONE 02", 26.5, 30.5, 0.5, "low", (), "tank", False),
        EquipmentCatalogItem(29, "PT-P29", "Brine Transfer Pump", "Centrifugal Pump", "centrifugal_pump", "ZONE 02", 29.0, 30.5, 2.2, "medium", ("PT-TK28",), "pump", False),
        EquipmentCatalogItem(30, "PT-CF30", "Cartridge Filter Housing", "Microfiltration", "cartridge_filter", "ZONE 02", 32.5, 21.0, 0.8, "critical", ("PT-F26",), "filter", False),
        EquipmentCatalogItem(31, "PT-DP31", "Filter Differential Pressure Monitoring System", "DP Instrument", "instrument_box", "ZONE 02", 32.5, 25.5, 0.2, "high", ("PT-CF30",), "sensor_unit", False),

        # --- ZONE 03: C. REVERSE OSMOSIS WATER PURIFICATION (32..48) ---
        EquipmentCatalogItem(32, "P-104", "RO High-Pressure Feed Pump", "Centrifugal Pump", "centrifugal_pump", "ZONE 03", 37.5, 19.0, 37.0, "critical", ("PT-CF30",), "pump", True),
        EquipmentCatalogItem(33, "M-208", "RO Booster Pump Drive Motor", "Electric Motor", "electric_motor", "ZONE 03", 35.5, 28.0, 30.0, "high", ("TX-101",), "pump", True),
        EquipmentCatalogItem(34, "RO-V34", "RO Membrane Pressure Vessels", "RO Vessel Bank", "ro_skid", "ZONE 03", 44.5, 20.0, 4.0, "critical", ("P-104", "RO-CF37"), "ro", True),
        EquipmentCatalogItem(35, "RO-E35", "RO Membrane Elements", "RO Module Array", "ro_skid", "ZONE 03", 44.5, 25.5, 2.0, "critical", ("RO-V34",), "ro", False),
        EquipmentCatalogItem(36, "RO-SK36", "RO Skid Assembly", "RO Skid Frame", "ro_skid", "ZONE 03", 49.0, 20.0, 8.5, "critical", ("RO-V34",), "ro", False),
        EquipmentCatalogItem(37, "RO-CF37", "RO Feed Water Cartridge Filter", "Guard Filter", "cartridge_filter", "ZONE 03", 41.2, 18.0, 0.6, "high", ("P-104",), "filter", False),
        EquipmentCatalogItem(38, "RO-CV38", "RO Concentrate Control Valve", "Control Valve", "motorized_valve", "ZONE 03", 49.0, 25.5, 0.5, "high", ("RO-SK36",), "valve", False),
        EquipmentCatalogItem(39, "RO-FM39", "RO Permeate Flow Meter", "Flow Meter", "instrument_box", "ZONE 03", 52.0, 18.5, 0.2, "high", ("RO-SK36",), "sensor_unit", False),
        EquipmentCatalogItem(40, "RO-FM40", "RO Reject Flow Meter", "Flow Meter", "instrument_box", "ZONE 03", 52.0, 23.0, 0.2, "medium", ("RO-CV38",), "sensor_unit", False),
        EquipmentCatalogItem(41, "P-103", "RO Recirculation Booster Pump", "Centrifugal Pump", "centrifugal_pump", "ZONE 03", 41.2, 27.5, 28.0, "high", ("M-208",), "pump", True),
        EquipmentCatalogItem(42, "RO-CIP42", "RO Cleaning-in-Place (CIP) System", "CIP Skid", "chemical_dosing", "ZONE 03", 41.5, 32.0, 6.0, "medium", (), "chemical", False),
        EquipmentCatalogItem(43, "RO-CIP43", "CIP Chemical Tank", "Chemical Tank", "storage_tank", "ZONE 03", 44.5, 31.0, 0.5, "medium", ("RO-CIP42",), "tank", False),
        EquipmentCatalogItem(44, "RO-CIP44", "CIP Transfer Pump", "Centrifugal Pump", "centrifugal_pump", "ZONE 03", 47.5, 31.0, 4.5, "medium", ("RO-CIP43",), "pump", False),
        EquipmentCatalogItem(45, "RO-CIP45", "CIP Heater", "Heat Exchanger", "heat_exchanger", "ZONE 03", 50.5, 31.0, 12.0, "medium", ("RO-CIP44",), "utility", False),
        EquipmentCatalogItem(46, "RO-CIP46", "CIP Return Pipeline", "Sanitary Return", "manifold_header", "ZONE 03", 53.0, 28.5, 0.1, "low", ("RO-V34",), "valve", False),
        EquipmentCatalogItem(47, "RO-V47", "Automatic RO Control Valve", "Control Valve", "motorized_valve", "ZONE 03", 54.0, 19.5, 0.5, "high", ("RO-FM39",), "valve", False),
        EquipmentCatalogItem(48, "RO-V48", "RO Pressure Relief Valve", "Safety Valve", "motorized_valve", "ZONE 03", 54.0, 24.5, 0.1, "high", ("RO-V34",), "valve", False),

        # --- ZONE 04: D. FINAL WATER TREATMENT AND DISINFECTION (49..55) ---
        EquipmentCatalogItem(49, "UV-49", "UV Water Sterilization System", "UV Disinfection", "uv_sterilizer", "ZONE 04", 58.5, 20.0, 4.8, "critical", ("RO-SK36",), "disinfection", True),
        EquipmentCatalogItem(50, "O3-50", "Ozone Generator", "Ozone Disinfection", "ozone_system", "ZONE 04", 61.5, 25.5, 6.5, "critical", (), "disinfection", True),
        EquipmentCatalogItem(51, "O3-51", "Ozone Injection System", "Venturi Injector", "manifold_header", "ZONE 04", 61.5, 20.0, 1.8, "critical", ("UV-49", "O3-50"), "disinfection", False),
        EquipmentCatalogItem(52, "O3-52", "Ozone Contact Tank", "Stainless Contact Tank", "storage_tank", "ZONE 04", 65.0, 20.5, 1.0, "critical", ("O3-51",), "tank", False),
        EquipmentCatalogItem(53, "O3-53", "Ozone Destruction Unit", "Catalytic Destruct", "ozone_system", "ZONE 04", 65.0, 26.5, 2.2, "high", ("O3-52",), "disinfection", False),
        EquipmentCatalogItem(54, "FT-54", "Final Polishing Filter", "Carbon/Polishing", "cartridge_filter", "ZONE 04", 68.5, 19.5, 0.8, "critical", ("O3-52",), "filter", False),
        EquipmentCatalogItem(55, "FT-55", "Micron Cartridge Filter", "0.2 Micron Filter", "cartridge_filter", "ZONE 04", 68.5, 24.5, 0.8, "critical", ("FT-54",), "filter", False),

        # --- ZONE 05: TREATED WATER STORAGE (56..59) ---
        EquipmentCatalogItem(56, "TW-T56", "Treated Water Storage Tank", "Sanitary SS Tank", "storage_tank", "ZONE 05", 74.5, 20.5, 2.0, "critical", ("FT-55",), "tank", True),
        EquipmentCatalogItem(57, "P-102", "Product Water Transfer Pump", "Centrifugal Pump", "centrifugal_pump", "ZONE 05", 78.5, 20.5, 18.5, "critical", ("TW-T56",), "pump", True),
        EquipmentCatalogItem(58, "TW-LN58", "Sanitary Stainless-Steel Pipeline", "SS316L Header", "manifold_header", "ZONE 05", 82.0, 20.5, 0.2, "critical", ("P-102",), "valve", False),
        EquipmentCatalogItem(59, "TW-V59", "Automatic Hygienic Valve System", "Sanitary Valve", "motorized_valve", "ZONE 05", 82.0, 25.5, 0.6, "high", ("TW-LN58",), "valve", False),

        # --- ZONE 06: E. BOTTLE MANUFACTURING AND PREPARATION (60..72) ---
        EquipmentCatalogItem(60, "BM-60", "PET Preform Hopper", "Preform Bin", "hopper_bin", "ZONE 06", 4.5, 48.0, 1.2, "high", (), "blow_molder", False),
        EquipmentCatalogItem(61, "BM-61", "Preform Elevator", "Inclined Elevator", "elevator_conveyor", "ZONE 06", 6.8, 48.0, 2.5, "high", ("BM-60",), "blow_molder", False),
        EquipmentCatalogItem(62, "BM-62", "Preform Feeding System", "Rotary Unscrambler", "blow_molder", "ZONE 06", 9.0, 48.0, 3.0, "high", ("BM-61",), "blow_molder", False),
        EquipmentCatalogItem(63, "BM-63", "PET Stretch Blow Molding Machine", "Rotary Blow Molder", "blow_molder", "ZONE 06", 12.5, 48.0, 68.0, "critical", ("BM-62", "C-310", "TK-301"), "blow_molder", True),
        EquipmentCatalogItem(64, "C-310", "High-Pressure Air Compressor", "40-Bar Compressor", "compressor_skid", "ZONE 06", 7.0, 60.0, 55.0, "critical", ("TX-101",), "utility", True),
        EquipmentCatalogItem(65, "C-311", "Low-Pressure Air Compressor", "Screw Compressor", "compressor_skid", "ZONE 06", 11.5, 60.0, 45.0, "high", ("TX-101",), "utility", False),
        EquipmentCatalogItem(66, "DRY-301", "Air Dryer", "Refrigerated Dryer", "hvac_unit", "ZONE 06", 15.5, 60.0, 12.0, "high", ("C-310", "C-311"), "utility", True),
        EquipmentCatalogItem(67, "TK-301", "Compressed Air Receiver Tank", "HP Air Receiver", "storage_tank", "ZONE 06", 15.5, 54.0, 1.5, "critical", ("C-310",), "tank", True),
        EquipmentCatalogItem(68, "AF-68", "Air Filtration System", "Sterile Air Filter", "cartridge_filter", "ZONE 06", 18.0, 54.0, 0.8, "high", ("DRY-301",), "filter", False),
        EquipmentCatalogItem(69, "BC-69", "Bottle Cooling System", "Cooling Platen", "heat_exchanger", "ZONE 06", 16.0, 48.0, 8.0, "high", ("BM-63", "CH-119"), "utility", False),
        EquipmentCatalogItem(70, "BT-70", "Bottle Transfer Conveyor", "Air Conveyor", "conveyor_line", "ZONE 06", 19.0, 48.0, 5.5, "high", ("BM-63",), "conveyor", False),
        EquipmentCatalogItem(71, "BI-71", "Automatic Bottle Inspection System", "Vision Camera", "instrument_box", "ZONE 06", 21.0, 48.0, 1.2, "high", ("BT-70",), "sensor_unit", False),
        EquipmentCatalogItem(72, "BA-72", "Empty Bottle Accumulation Conveyor", "Accumulation Table", "conveyor_line", "ZONE 06", 23.2, 48.0, 4.5, "high", ("BI-71",), "conveyor", False),

        # --- ZONE 07: F1. BOTTLE RINSING (73..77) ---
        EquipmentCatalogItem(73, "RN-73", "Automatic Bottle Unscrambler", "Bowl Unscrambler", "capper_sorter", "ZONE 07", 26.2, 48.0, 4.0, "high", ("BA-72",), "conveyor", False),
        EquipmentCatalogItem(74, "RN-74", "Bottle Rinser", "Rotary Rinser", "rotary_filler", "ZONE 07", 28.8, 48.0, 7.5, "critical", ("RN-73", "TW-T56"), "filler", False),
        EquipmentCatalogItem(75, "RN-75", "Automatic Bottle Washing Machine", "Sanitary Washer", "rotary_filler", "ZONE 07", 28.8, 54.5, 9.0, "high", ("RN-73",), "filler", False),
        EquipmentCatalogItem(76, "RN-76", "Bottle Air Rinsing System", "Ionized Air Rinser", "blow_molder", "ZONE 07", 31.2, 54.5, 4.2, "medium", ("AF-68",), "disinfection", False),
        EquipmentCatalogItem(77, "RN-77", "Bottle Transfer Star Wheel", "Neck-Grip Starwheel", "starwheel", "ZONE 07", 33.2, 48.0, 2.2, "critical", ("RN-74",), "conveyor", False),

        # --- ZONE 08: F2. WATER FILLING (78..82) ---
        EquipmentCatalogItem(78, "FL-78", "Automatic Water Filling Machine", "Isobaric Filler", "rotary_filler", "ZONE 08", 36.8, 48.0, 14.0, "critical", ("RN-77", "FP-82"), "filler", False),
        EquipmentCatalogItem(79, "G-401", "Multi-Head Rotary Filling Machine", "Rotary Monoblock Filler", "rotary_filler", "ZONE 08", 41.0, 48.0, 24.0, "critical", ("RN-77", "FL-81", "M-204"), "filler", True),
        EquipmentCatalogItem(80, "FL-80", "Filling Nozzles", "36-Valve Nozzle Bank", "manifold_header", "ZONE 08", 41.0, 54.0, 0.5, "critical", ("G-401",), "filler", False),
        EquipmentCatalogItem(81, "FL-81", "Filling Product Tank", "Pressurized Bowl Tank", "storage_tank", "ZONE 08", 38.5, 39.5, 1.8, "critical", ("FP-82",), "tank", False),
        EquipmentCatalogItem(82, "FP-82", "Filling Pump", "Sanitary Feed Pump", "centrifugal_pump", "ZONE 08", 35.0, 39.5, 15.0, "critical", ("TW-T56", "P-102"), "pump", True),

        # --- ZONE 09: F3. CAPPING & INSPECTION (83..90) ---
        EquipmentCatalogItem(83, "CP-83", "Automatic Cap Feeder", "Vibratory Cap Hopper", "capper_sorter", "ZONE 09", 47.0, 41.5, 1.8, "high", (), "capper", False),
        EquipmentCatalogItem(84, "CP-84", "Cap Elevator", "Vertical Cap Chute", "elevator_conveyor", "ZONE 09", 49.0, 41.5, 1.5, "high", ("CP-83",), "capper", False),
        EquipmentCatalogItem(85, "CP-85", "Cap Sorting Machine", "Rotary Cap Sorter", "capper_sorter", "ZONE 09", 51.0, 41.5, 2.2, "high", ("CP-84",), "capper", False),
        EquipmentCatalogItem(86, "CP-86", "Automatic Bottle Capping Machine", "Multi-Head Capper", "capper_sorter", "ZONE 09", 50.5, 48.0, 11.0, "critical", ("G-401", "CP-85"), "capper", True),
        EquipmentCatalogItem(87, "CP-87", "Cap Torque Monitoring System", "Torque Sensor Array", "instrument_box", "ZONE 09", 53.5, 48.0, 0.3, "high", ("CP-86",), "sensor_unit", False),
        EquipmentCatalogItem(88, "CP-88", "Bottle Neck Inspection System", "Neck Vision Sensor", "instrument_box", "ZONE 09", 55.2, 48.0, 0.4, "high", ("CP-87",), "sensor_unit", False),
        EquipmentCatalogItem(89, "CP-89", "Fill-Level Inspection System", "X-Ray/Optical Check", "instrument_box", "ZONE 09", 56.8, 48.0, 0.6, "high", ("CP-88",), "sensor_unit", False),
        EquipmentCatalogItem(90, "CP-90", "Automatic Reject Mechanism", "Pneumatic Pusher", "conveyor_line", "ZONE 09", 56.8, 55.5, 1.2, "high", ("CP-89",), "conveyor", False),

        # --- ZONE 10: G1. LABELING AND CODING (91..99) ---
        EquipmentCatalogItem(91, "LB-91", "Bottle Labeling Machine", "Rotary BOPP Labeler", "labeler_coder", "ZONE 10", 61.5, 48.0, 12.5, "critical", ("CP-89",), "labeler", True),
        EquipmentCatalogItem(92, "LB-92", "Automatic Sleeve Label Applicator", "Sleeve Applicator", "labeler_coder", "ZONE 10", 64.5, 48.0, 9.0, "high", ("LB-91",), "labeler", False),
        EquipmentCatalogItem(93, "LB-93", "Label Roll Holder", "Dual Unwind Stand", "labeler_coder", "ZONE 10", 61.5, 41.5, 0.4, "medium", (), "labeler", False),
        EquipmentCatalogItem(94, "LB-94", "Label Printing System", "Thermal Transfer Unit", "instrument_box", "ZONE 10", 64.5, 41.5, 0.9, "medium", ("LB-93",), "labeler", False),
        EquipmentCatalogItem(95, "LB-95", "Date and Batch Coding Machine", "Coding Station", "labeler_coder", "ZONE 10", 67.5, 41.5, 1.2, "high", ("LB-92",), "labeler", False),
        EquipmentCatalogItem(96, "LB-96", "Inkjet Coding Machine", "CIJ Printer", "instrument_box", "ZONE 10", 67.5, 55.0, 0.8, "high", ("LB-92",), "labeler", False),
        EquipmentCatalogItem(97, "LB-97", "Laser Coding System", "CO2 Laser Marker", "instrument_box", "ZONE 10", 69.5, 55.0, 2.4, "high", ("LB-92",), "labeler", False),
        EquipmentCatalogItem(98, "LB-98", "Label Inspection Camera", "360° VisionQC", "instrument_box", "ZONE 10", 70.5, 48.0, 0.5, "high", ("LB-92",), "sensor_unit", False),
        EquipmentCatalogItem(99, "CV-501", "Bottle Conveyor", "Conveyor System", "conveyor_line", "ZONE 10", 73.5, 48.0, 14.0, "critical", ("LB-98",), "conveyor", True),

        # --- ZONE 11: G2. SHRINK WRAPPING AND CARTON PACKAGING (100..108) ---
        EquipmentCatalogItem(100, "PK-100", "Shrink Wrapping Machine", "Film Bundler", "shrink_tunnel", "ZONE 11", 78.5, 48.0, 16.0, "critical", ("CV-501",), "packager", True),
        EquipmentCatalogItem(101, "TRB-601", "Shrink Tunnel", "Heated Shrink Tunnel", "shrink_tunnel", "ZONE 11", 83.0, 48.0, 42.0, "critical", ("PK-100",), "packager", True),
        EquipmentCatalogItem(102, "PK-102", "Heat Tunnel Conveyor", "Mesh Belt Conveyor", "conveyor_line", "ZONE 11", 83.0, 55.0, 5.5, "high", ("PK-100",), "conveyor", False),
        EquipmentCatalogItem(103, "PK-103", "Automatic Bottle Grouping System", "Lane Divider", "conveyor_line", "ZONE 11", 76.0, 55.0, 3.8, "high", ("CV-501",), "conveyor", False),
        EquipmentCatalogItem(104, "PK-104", "Carton Erecting Machine", "Case Erector", "packager_station", "ZONE 11", 87.5, 41.5, 6.5, "high", (), "packager", False),
        EquipmentCatalogItem(105, "PK-105", "Carton Packing Machine", "Drop Case Packer", "packager_station", "ZONE 11", 87.5, 48.0, 11.0, "critical", ("TRB-601", "PK-104"), "packager", False),
        EquipmentCatalogItem(106, "PK-106", "Case Sealing Machine", "Taper Sealer", "packager_station", "ZONE 11", 91.5, 48.0, 4.5, "high", ("PK-105",), "packager", False),
        EquipmentCatalogItem(107, "PK-107", "Automatic Case Packing Robot", "4-Axis Delta Packer", "robot_arm", "ZONE 11", 91.5, 55.5, 14.0, "high", ("PK-105",), "robot", False),
        EquipmentCatalogItem(108, "PK-108", "Finished Goods Conveyor", "Infeed Line", "conveyor_line", "ZONE 11", 91.5, 63.0, 6.0, "high", ("PK-106",), "conveyor", False),

        # --- ZONE 12: H1. PALLETIZING (109..112) ---
        EquipmentCatalogItem(109, "PL-109", "Finished Goods Dispatch Conveyor", "Case Accumulation", "conveyor_line", "ZONE 12", 62.5, 76.0, 6.0, "high", ("PK-108",), "conveyor", False),
        EquipmentCatalogItem(110, "PL-110", "Automatic Palletizing Robot", "Articulated Robot", "robot_arm", "ZONE 12", 67.5, 76.0, 19.5, "critical", ("PL-109",), "robot", True),
        EquipmentCatalogItem(111, "PL-111", "Pallet Conveyor", "Heavy Roller Bed", "conveyor_line", "ZONE 12", 72.5, 76.0, 7.5, "high", ("PL-110",), "conveyor", False),
        EquipmentCatalogItem(112, "PL-112", "Pallet Wrapping Machine", "Stretch Turntable", "pallet_wrapper", "ZONE 12", 76.5, 76.0, 8.2, "high", ("PL-111",), "packager", False),

        # --- ZONE 13: H2. FINISHED GOODS STORAGE (113..114) ---
        EquipmentCatalogItem(113, "WH-113", "Finished Goods Storage Area", "Pallet Rack Bay", "storage_rack", "ZONE 13", 82.5, 76.0, 1.5, "medium", ("PL-112",), "vehicle", False),
        EquipmentCatalogItem(114, "WH-114", "Forklift", "Electric Counterbalance", "forklift", "ZONE 13", 86.5, 83.0, 18.0, "medium", ("WH-113",), "vehicle", False),

        # --- ZONE 14: H3. DISPATCH (115..116) ---
        EquipmentCatalogItem(115, "DP-115", "Loading Bay", "Dispatch Dock Door", "loading_bay", "ZONE 14", 93.0, 76.0, 3.5, "high", ("WH-113", "WH-114"), "vehicle", False),
        EquipmentCatalogItem(116, "DP-116", "Dispatch Tracking System", "RFID Dock Gate", "instrument_box", "ZONE 14", 93.0, 84.5, 0.8, "high", ("DP-115",), "sensor_unit", False),

        # --- ZONE 15: I. UTILITIES AND ELECTRICAL INFRASTRUCTURE (117..135) ---
        EquipmentCatalogItem(117, "UT-117", "Industrial Air Compressor", "Plant Utility Air", "compressor_skid", "ZONE 15", 8.0, 76.0, 48.0, "high", ("TX-101",), "utility", False),
        EquipmentCatalogItem(118, "UT-118", "Cooling Tower", "Induced Draft Tower", "cooling_tower", "ZONE 15", 13.5, 76.0, 26.0, "critical", ("TX-101",), "utility", True),
        EquipmentCatalogItem(119, "CH-119", "Chiller Unit", "Water-Cooled Chiller", "hvac_unit", "ZONE 15", 19.0, 76.0, 52.0, "critical", ("UT-118",), "utility", False),
        EquipmentCatalogItem(120, "UT-120", "Industrial Water Circulation Pump", "Condenser Pump", "centrifugal_pump", "ZONE 15", 24.0, 76.0, 18.5, "high", ("UT-118",), "pump", False),
        EquipmentCatalogItem(121, "UT-121", "Air Receiver", "Utility Buffer Vessel", "storage_tank", "ZONE 15", 8.0, 84.0, 1.0, "medium", ("UT-117",), "tank", False),
        EquipmentCatalogItem(122, "EL-122", "Electrical Distribution Panel", "Main Switchgear", "electrical_panel", "ZONE 15", 30.0, 75.5, 5.0, "critical", ("TX-101",), "electrical", False),
        EquipmentCatalogItem(123, "EL-123", "Main LT Panel", "Low Tension Busbar", "electrical_panel", "ZONE 15", 33.5, 75.5, 3.0, "critical", ("EL-122",), "electrical", False),
        EquipmentCatalogItem(124, "EL-124", "Motor Control Centre (MCC)", "MCC Starter Bay", "electrical_panel", "ZONE 15", 37.0, 75.5, 4.0, "critical", ("EL-123",), "electrical", False),
        EquipmentCatalogItem(125, "EL-125", "Variable Frequency Drive (VFD) Panel", "VFD Cabinet", "electrical_panel", "ZONE 15", 40.5, 75.5, 3.5, "high", ("EL-124",), "electrical", False),
        EquipmentCatalogItem(126, "EL-126", "Programmable Logic Controller (PLC) Panel", "Main Automation PLC", "electrical_panel", "ZONE 15", 44.0, 75.5, 1.5, "critical", ("EL-128",), "electrical", True),
        EquipmentCatalogItem(127, "EL-127", "Industrial Control Cabinet", "Control Marshalling", "electrical_panel", "ZONE 15", 47.5, 75.5, 1.2, "high", ("EL-126",), "electrical", False),
        EquipmentCatalogItem(128, "EL-128", "UPS System", "Online Double-Conv UPS", "electrical_panel", "ZONE 15", 30.0, 84.0, 15.0, "critical", ("EL-122",), "electrical", False),
        EquipmentCatalogItem(129, "GEN-01", "Generator", "DG Standby Power", "generator", "ZONE 15", 13.5, 84.5, 160.0, "critical", (), "electrical", True),
        EquipmentCatalogItem(130, "TX-101", "Power Distribution Network", "Step-Down Transformer", "transformer", "ZONE 15", 19.0, 84.5, 250.0, "critical", (), "electrical", True),
        EquipmentCatalogItem(131, "F-112", "Industrial Exhaust System", "Industrial Fan", "exhaust_fan", "ZONE 15", 51.5, 76.0, 26.0, "high", ("EL-124",), "utility", True),
        EquipmentCatalogItem(132, "HVAC-01", "HVAC System", "Bottling Cleanroom AHU", "hvac_unit", "ZONE 15", 35.0, 84.5, 45.0, "high", ("CH-119",), "utility", True),
        EquipmentCatalogItem(133, "UT-133", "Fire Protection System", "Hydrant & Sprinkler Skid", "centrifugal_pump", "ZONE 15", 41.0, 84.5, 30.0, "critical", ("TK-101",), "utility", False),
        EquipmentCatalogItem(134, "UT-134", "Emergency Stop Stations", "Safety E-Stop Loop", "instrument_box", "ZONE 15", 46.5, 84.5, 0.2, "critical", ("EL-126",), "electrical", False),
        EquipmentCatalogItem(135, "UT-135", "Industrial Drainage System", "Effluent Trench & Sump", "submersible_pump", "ZONE 15", 52.0, 84.5, 7.5, "medium", (), "utility", False),
        # Also include M-204 & M-209 so legacy bottleneck/coupling chains keep running cleanly
        EquipmentCatalogItem(136, "M-204", "Rotary Filler Main Drive Motor M-204", "Electric Motor", "electric_motor", "ZONE 08", 39.2, 54.0, 22.0, "high", ("EL-125",), "pump", True),
        EquipmentCatalogItem(137, "M-209", "Sanitary Transfer Drive Motor M-209", "Electric Motor", "electric_motor", "ZONE 05", 76.5, 25.5, 37.0, "high", ("EL-124",), "pump", True),
        EquipmentCatalogItem(138, "HX-101", "Product Water Cooling Plate Heat Exchanger HX-101", "Heat Exchanger", "heat_exchanger", "ZONE 05", 74.5, 26.5, 6.0, "high", ("P-102", "CH-119"), "utility", True),
        EquipmentCatalogItem(139, "F-115", "Shrink Tunnel Steam Exhaust Blower F-115", "Industrial Fan", "exhaust_fan", "ZONE 11", 85.0, 39.5, 24.0, "high", ("TRB-601",), "utility", True),
    ]
    return items


EQUIPMENT_CATALOG: list[EquipmentCatalogItem] = _make_catalog()
EQUIPMENT_BY_CODE: dict[str, EquipmentCatalogItem] = {item.code: item for item in EQUIPMENT_CATALOG}
ZONE_BY_CODE: dict[str, ZoneSpec] = {z.code: z for z in ZONE_CATALOG}
