# KINETRIONA — Project Overview

## Problem & Goals
Industrial manufacturing plants depend on continuous availability of rotating equipment (centrifugal pumps, electric motors, air compressors, industrial fans, gearboxes, and conveyors). KINETRIONA provides unified asset reliability monitoring, predictive failure intelligence, and maintenance workflow execution.

## Core Scope
- **Decision-Support Only**: KINETRIONA monitors equipment health and advises maintenance; it does not send actuator/control commands to PLCs.
- **Equipment Hierarchy**: `Plant → Production Area → Production Line → Machine → Component → Sensor`.
- **RBAC Security**: Six enforced roles (`administrator`, `plant_manager`, `reliability_engineer`, `maintenance_supervisor`, `technician`, `viewer`).
- **Provenance Transparency**: Dataset baselines, uploaded CSV/XLSX/JSON files, REST streams, and physical gateway connections are tracked separately in `ingestion_jobs` and `connector_configs`.
