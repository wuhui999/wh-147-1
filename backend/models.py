from sqlalchemy import Column, Integer, String, Float, DateTime, ForeignKey, Text, Boolean
from sqlalchemy.orm import relationship
from datetime import datetime
from database import Base


class Order(Base):
    __tablename__ = "orders"

    id = Column(Integer, primary_key=True, index=True)
    customer = Column(String(100), nullable=False)
    style = Column(String(100), nullable=False)
    quantity = Column(Integer, nullable=False)
    delivery_date = Column(String(20), nullable=False)
    priority = Column(String(20), default="normal")
    status = Column(String(20), default="pending")
    created_at = Column(String(30), default=lambda: datetime.now().strftime("%Y-%m-%d %H:%M:%S"))
    rework_count = Column(Integer, default=0)

    processes = relationship("Process", back_populates="order", cascade="all, delete-orphan")
    materials = relationship("OrderMaterial", back_populates="order", cascade="all, delete-orphan")


class Process(Base):
    __tablename__ = "processes"

    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, ForeignKey("orders.id"), nullable=False)
    process_type = Column(String(20), nullable=False)
    sequence = Column(Integer, nullable=False)
    status = Column(String(20), default="pending")
    worker_id = Column(Integer, ForeignKey("workers.id"), nullable=True)
    started_at = Column(String(30), nullable=True)
    completed_at = Column(String(30), nullable=True)
    rework_count = Column(Integer, default=0)
    estimated_hours = Column(Float, default=0)
    actual_hours = Column(Float, default=0)
    is_rework = Column(Boolean, default=False)

    order = relationship("Order", back_populates="processes")
    worker = relationship("Worker", back_populates="processes")


class Worker(Base):
    __tablename__ = "workers"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(50), nullable=False)
    skills = Column(String(200), nullable=False)
    status = Column(String(20), default="idle")
    current_task = Column(String(200), nullable=True)

    processes = relationship("Process", back_populates="worker")


class Inventory(Base):
    __tablename__ = "inventory"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    category = Column(String(20), nullable=False)
    quantity = Column(Float, default=0)
    unit = Column(String(20), nullable=False)
    min_quantity = Column(Float, default=0)


class OrderMaterial(Base):
    __tablename__ = "order_materials"

    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, ForeignKey("orders.id"), nullable=False)
    inventory_id = Column(Integer, ForeignKey("inventory.id"), nullable=False)
    process_type = Column(String(20), nullable=False)
    unit_quantity = Column(Float, nullable=False)
    total_quantity = Column(Float, nullable=False)

    order = relationship("Order", back_populates="materials")
    inventory = relationship("Inventory")


class MaterialLog(Base):
    __tablename__ = "material_logs"

    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, nullable=False)
    inventory_id = Column(Integer, nullable=False)
    quantity = Column(Float, nullable=False)
    action = Column(String(20), nullable=False)
    created_at = Column(String(30), default=lambda: datetime.now().strftime("%Y-%m-%d %H:%M:%S"))


class RiskAlert(Base):
    __tablename__ = "risk_alerts"

    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, nullable=False)
    alert_type = Column(String(50), nullable=False)
    level = Column(String(20), nullable=False)
    message = Column(Text, nullable=False)
    is_resolved = Column(Boolean, default=False)
    created_at = Column(String(30), default=lambda: datetime.now().strftime("%Y-%m-%d %H:%M:%S"))
