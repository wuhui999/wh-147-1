from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime


class OrderCreate(BaseModel):
    customer: str
    style: str
    quantity: int
    delivery_date: str
    priority: str = "normal"


class OrderUpdate(BaseModel):
    customer: Optional[str] = None
    style: Optional[str] = None
    quantity: Optional[int] = None
    delivery_date: Optional[str] = None
    priority: Optional[str] = None
    status: Optional[str] = None


class OrderOut(BaseModel):
    id: int
    customer: str
    style: str
    quantity: int
    delivery_date: str
    priority: str
    status: str
    created_at: str
    rework_count: int

    class Config:
        from_attributes = True


class ProcessCreate(BaseModel):
    order_id: int
    process_type: str
    sequence: int
    estimated_hours: float = 0


class ProcessReport(BaseModel):
    worker_id: Optional[int] = None
    actual_hours: float = 0
    is_rework: bool = False


class ProcessOut(BaseModel):
    id: int
    order_id: int
    process_type: str
    sequence: int
    status: str
    worker_id: Optional[int] = None
    started_at: Optional[str] = None
    completed_at: Optional[str] = None
    rework_count: int
    estimated_hours: float
    actual_hours: float
    is_rework: bool

    class Config:
        from_attributes = True


class WorkerCreate(BaseModel):
    name: str
    skills: str
    status: str = "idle"


class WorkerOut(BaseModel):
    id: int
    name: str
    skills: str
    status: str
    current_task: Optional[str] = None

    class Config:
        from_attributes = True


class InventoryCreate(BaseModel):
    name: str
    category: str
    quantity: float
    unit: str
    min_quantity: float = 0


class InventoryUpdate(BaseModel):
    name: Optional[str] = None
    quantity: Optional[float] = None
    min_quantity: Optional[float] = None


class InventoryOut(BaseModel):
    id: int
    name: str
    category: str
    quantity: float
    unit: str
    min_quantity: float

    class Config:
        from_attributes = True


class OrderMaterialCreate(BaseModel):
    inventory_id: int
    process_type: str
    unit_quantity: float


class OrderMaterialOut(BaseModel):
    id: int
    order_id: int
    inventory_id: int
    process_type: str
    unit_quantity: float
    total_quantity: float
    inventory_name: Optional[str] = None
    inventory_category: Optional[str] = None
    inventory_unit: Optional[str] = None
    stock_quantity: Optional[float] = None

    class Config:
        from_attributes = True


class OrderWithMaterials(OrderOut):
    materials: List[OrderMaterialOut] = []

    class Config:
        from_attributes = True


class ProcessStartWithMaterials(ProcessReport):
    materials: Optional[List[dict]] = None


class MaterialLogCreate(BaseModel):
    order_id: int
    inventory_id: int
    quantity: float
    action: str = "deduct"


class RiskAlertOut(BaseModel):
    id: int
    order_id: int
    alert_type: str
    level: str
    message: str
    is_resolved: bool
    created_at: str

    class Config:
        from_attributes = True


class OrderWithRisk(BaseModel):
    order: OrderOut
    processes: List[ProcessOut]
    risk_level: str
    risk_reasons: List[str]
    remaining_hours: float
    days_until_delivery: float


class ProcessWithOrder(BaseModel):
    process: ProcessOut
    order_customer: str
    order_style: str
    order_quantity: int
    order_delivery_date: str
    order_priority: str
    worker_name: Optional[str] = None
