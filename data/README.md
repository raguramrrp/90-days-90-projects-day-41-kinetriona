# KINETRIONA Datasets & Provenance

## 1. UCI AI4I 2020 Predictive Maintenance Dataset
- **File**: `data/datasets/ai4i2020.csv`
- **Origin**: UCI Machine Learning Repository (Dataset ID 601 — Stephan Matzka, HTW Berlin)
- **Records**: 10,000 rows, 14 columns (`Air temperature [K]`, `Process temperature [K]`, `Rotational speed [rpm]`, `Torque [Nm]`, `Tool wear [min]`, `Machine failure`, `TWF`, `HDF`, `PWF`, `OSF`, `RNF`)
- **Usage**: Trains and benchmarks `ai4i_failure_classifier` (`GradientBoostingClassifier`, `RandomForestClassifier`, `XGBClassifier`, `LogisticRegression`) and `telemetry_anomaly_detector` (`IsolationForest`).
- **License**: CC BY 4.0

## 2. NASA C-MAPSS Turbofan Degradation Dataset (FD001)
- **File**: `data/datasets/cmapss_train_FD001.txt`
- **Origin**: NASA Ames Prognostics Center of Excellence (Saxena & Goebel)
- **Records**: 100 run-to-failure turbofan engine trajectories (20,631 cycle observations, 3 operational settings, 21 sensors)
- **Usage**: Trains `cmapss_rul_regressor` (`XGBRegressor`) using equipment-separated `GroupShuffleSplit` (`80` training engines / `20` unseen test engines) with piece-wise capped RUL (`min(125, max_cycle - cycle)`).
- **License**: Public Domain (NASA Open Data)

## 3. Telemetry Upload Batch
- **File**: `data/datasets/pump_telemetry_upload.csv`
- **Usage**: Ready-to-upload CSV file matching KINETRIONA ingestion schema (`sensor_code,timestamp,value,unit`) for verifying CSV parsing, unit checking, and prediction triggers.
