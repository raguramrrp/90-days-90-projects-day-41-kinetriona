from __future__ import annotations

from datetime import date, datetime, timezone

from sqlalchemy import Date, DateTime, Float, ForeignKey, Index, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Machine(Base):
    __tablename__ = "machines"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    plant_id: Mapped[int] = mapped_column(ForeignKey("plants.id", ondelete="CASCADE"), nullable=False, index=True)
    production_line_id: Mapped[int | None] = mapped_column(
        ForeignKey("production_lines.id", ondelete="SET NULL"), nullable=True, index=True
    )
    parent_asset_id: Mapped[int | None] = mapped_column(
        ForeignKey("machines.id", ondelete="SET NULL"), nullable=True
    )
    asset_code: Mapped[str] = mapped_column(String(40), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    machine_type: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    manufacturer: Mapped[str] = mapped_column(String(120), default="", nullable=False)
    model: Mapped[str] = mapped_column(String(120), default="", nullable=False)
    serial_number: Mapped[str] = mapped_column(String(120), default="", nullable=False)
    installation_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    commissioning_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    criticality: Mapped[str] = mapped_column(String(32), default="high", nullable=False, index=True)
    operating_status: Mapped[str] = mapped_column(String(32), default="healthy", nullable=False, index=True)
    operating_hours: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    layout_x: Mapped[float | None] = mapped_column(Float, nullable=True)
    layout_y: Mapped[float | None] = mapped_column(Float, nullable=True)
    flow_stage: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    flow_order: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    upstream_asset_code: Mapped[str | None] = mapped_column(String(40), nullable=True)
    rated_power_kw: Mapped[float] = mapped_column(Float, default=15.0, nullable=False)
    department: Mapped[str] = mapped_column(String(80), default="", nullable=False)
    notes: Mapped[str] = mapped_column(Text, default="", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    plant = relationship("Plant", back_populates="machines")
    production_line = relationship("ProductionLine", back_populates="machines")
    components = relationship("Component", back_populates="machine", cascade="all, delete-orphan")
    sensors = relationship("Sensor", back_populates="machine", cascade="all, delete-orphan")
    documents = relationship("AssetDocument", back_populates="machine", cascade="all, delete-orphan")
    predictions = relationship("Prediction", back_populates="machine", cascade="all, delete-orphan")
    health_history = relationship("MachineHealthHistory", back_populates="machine", cascade="all, delete-orphan")
    alerts = relationship("Alert", back_populates="machine", cascade="all, delete-orphan")
    work_orders = relationship("WorkOrder", back_populates="machine", cascade="all, delete-orphan")
    maintenance_plans = relationship("MaintenancePlan", back_populates="machine", cascade="all, delete-orphan")


class Component(Base):
    __tablename__ = "components"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    machine_id: Mapped[int] = mapped_column(ForeignKey("machines.id", ondelete="CASCADE"), nullable=False, index=True)
    component_code: Mapped[str] = mapped_column(String(64), nullable=False)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    component_type: Mapped[str] = mapped_column(String(80), nullable=False)
    manufacturer: Mapped[str] = mapped_column(String(120), default="", nullable=False)
    model: Mapped[str] = mapped_column(String(120), default="", nullable=False)
    installation_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    status: Mapped[str] = mapped_column(String(32), default="operational", nullable=False)

    __table_args__ = (
        Index("ix_component_machine_code", "machine_id", "component_code", unique=True),
    )

    machine = relationship("Machine", back_populates="components")
    sensors = relationship("Sensor", back_populates="component")


class AssetDocument(Base):
    __tablename__ = "asset_documents"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    machine_id: Mapped[int] = mapped_column(ForeignKey("machines.id", ondelete="CASCADE"), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    document_type: Mapped[str] = mapped_column(String(64), nullable=False)
    file_location: Mapped[str] = mapped_column(String(500), nullable=False)
    file_size_bytes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    mime_type: Mapped[str] = mapped_column(String(120), default="application/octet-stream", nullable=False)
    uploaded_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    machine = relationship("Machine", back_populates="documents")
