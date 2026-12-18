# KINETRIONA — Development Notes & Engineering Decisions

1. **Zero Target Leakage in ML Evaluation**:
   - `ai4i_failure_classifier` uses stratified 80/20 holdout + 5-fold CV across `LogisticRegression`, `RandomForestClassifier`, `GradientBoostingClassifier`, and `XGBClassifier`.
   - `cmapss_rul_regressor` uses `GroupShuffleSplit` grouped strictly by `unit_id` (80 training engines vs. 20 unseen test engines) so cycle observations from the same engine never appear in both train and test sets.
2. **SPA Asset Prefix Safety**:
   - Vite builds static JS/CSS bundles under `dist/static/` (`assetsDir: 'static'`) so FastAPI never intercepts the React `/assets` and `/assets/:id` routes.
3. **Database Portability**:
   - SQLAlchemy 2.0 models and Alembic (`render_as_batch=True` for SQLite) run identically on PostgreSQL 16 (Docker/production) and SQLite WAL (local Windows).
4. **Honest Telemetry & Connectivity**:
   - Sensor charts set `connectNulls={false}` with explicit gap insertion when intervals exceed `3 × sampling_interval`.
   - Industrial protocol connectors only report `connected` after a successful socket handshake.
   - OEE is omitted unless both production performance and quality yield ratios are supplied.
