from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from database import get_db
from models import Order, Process, Worker, Inventory

router = APIRouter(prefix="/api/stats", tags=["stats"])


@router.get("/summary")
def stats_summary(db: Session = Depends(get_db)):
    total_orders = db.query(Order).count()
    active_orders = db.query(Order).filter(Order.status == "in_progress").count()
    pending_orders = db.query(Order).filter(Order.status == "pending").count()
    completed_orders = db.query(Order).filter(Order.status == "completed").count()

    total_processes = db.query(Process).count()
    in_progress = db.query(Process).filter(Process.status == "in_progress").count()
    pending_proc = db.query(Process).filter(Process.status == "pending").count()

    busy_workers = db.query(Worker).filter(Worker.status == "busy").count()
    idle_workers = db.query(Worker).filter(Worker.status == "idle").count()

    low_stock = db.query(Inventory).filter(Inventory.quantity <= Inventory.min_quantity).count()

    return {
        "orders": {
            "total": total_orders,
            "active": active_orders,
            "pending": pending_orders,
            "completed": completed_orders,
        },
        "processes": {
            "total": total_processes,
            "in_progress": in_progress,
            "pending": pending_proc,
        },
        "workers": {
            "busy": busy_workers,
            "idle": idle_workers,
        },
        "low_stock_count": low_stock,
    }
