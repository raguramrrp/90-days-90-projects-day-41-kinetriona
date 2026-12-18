from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import DateTime, Float, ForeignKey, Index, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class ModelVersion(Base):
    __tablename__ = "model_versions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    model_name: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    version: Mapped[str] = mapped_column(String(48), nullable=False)
    task_type: Mapped[str] = mapped_column(String(48), nullable=False)  # classification, anomaly_detection, rul_regression
    algorithm: Mapped[str] = mapped_column(String(80), nullable=False)
    dataset_reference: Mapped[str] = mapped_column(String(200), nullable=False)
    validation_method: Mapped[str] = mapped_column(String(120), default="stratified_split", nullable=False)
    feature_schema: Mapped[list | dict] = mapped_column(JSON, nullable=False)
    evaluation_metrics: Mapped[dict] = mapped_column(JSON, nullable=False)
    artifact_location: Mapped[str] = mapped_column(String(400), nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="staged", nullable=False, index=True)  # staged, active, archived, failed
    limitations: Mapped[str] = mapped_column(Text, default="", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    __table_args__ = (
        Index("uq_model_name_version", "model_name", "version", unique=True),
    )


class Prediction(Base):
    __tablename__ = "predictions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    machine_id: Mapped[int] = mapped_column(ForeignKey("machines.id", ondelete="CASCADE"), nullable=False, index=True)
    model_version_id: Mapped[int | None] = mapped_column(
        ForeignKey("model_versions.id", ondelete="SET NULL"), nullable=True
    )
    prediction_type: Mapped[str] = mapped_column(String(48), nullable=False)  # failure_risk, rul, anomaly
    failure_probability: Mapped[float] = mapped_column(Float, nullable=False)
    risk_category: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    confidence: Mapped[float] = mapped_column(Float, nullable=False)
    predicted_fault: Mapped[str | None] = mapped_column(String(120), nullable=True)
    estimated_rul: Mapped[float | None] = mapped_column(Float, nullable=True)
    rul_uncertainty: Mapped[float | None] = mapped_column(Float, nullable=True)
    rul_supported: Mapped[bool] = mapped_column(default=False, nullable=False)
    prediction_horizon: Mapped[str] = mapped_column(String(64), default="7 days", nullable=False)
    evidence: Mapped[dict] = mapped_column(JSON, nullable=False)
    recommended_action: Mapped[str] = mapped_column(Text, default="", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)

    machine = relationship("Machine", back_populates="predictions")
    model_version = relationship("ModelVersion")


class MachineHealthHistory(Base):
    __tablename__ = "machine_health_history"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    machine_id: Mapped[int] = mapped_column(ForeignKey("machines.id", ondelete="CASCADE"), nullable=False, index=True)
    health_index: Mapped[float] = mapped_column(Float, nullable=False)
    previous_health: Mapped[float | None] = mapped_column(Float, nullable=True)
    data_sufficiency: Mapped[str] = mapped_column(String(32), default="sufficient", nullable=False)
    contributing_factors: Mapped[dict] = mapped_column(JSON, nullable=False)
    calculated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)

    machine = relationship("Machine", back_populates="health_history")


class AnomalyEvent(Base):
    __tablename__ = "anomaly_events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    machine_id: Mapped[int] = mapped_column(ForeignKey("machines.id", ondelete="CASCADE"), nullable=False, index=True)
    sensor_id: Mapped[int | None] = mapped_column(ForeignKey("sensors.id", ondelete="SET NULL"), nullable=True, index=True)
    anomaly_type: Mapped[str] = mapped_column(String(64), nullable=False)
    severity: Mapped[str] = mapped_column(String(32), nullable=False)
    observed_value: Mapped[float] = mapped_column(Float, nullable=False)
    expected_range: Mapped[str] = mapped_column(String(80), nullable=False)
    evidence: Mapped[dict] = mapped_column(JSON, nullable=False)
    detected_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)
