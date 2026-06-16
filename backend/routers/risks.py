from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from database import get_db
from models import RiskAlert, Order, Process, Inventory
from schemas import RiskAlertOut
from typing import List, Optional
from datetime import datetime

router = APIRouter(prefix="/api/risks", tags=["risks"])


@router.get("/alerts", response_model=List[RiskAlertOut])
def list_alerts(resolved: Optional[bool] = None, db: Session = Depends(get_db)):
    q = db.query(RiskAlert)
    if resolved is not None:
        q = q.filter(RiskAlert.is_resolved == resolved)
    return q.order_by(RiskAlert.id.desc()).all()


@router.put("/{alert_id}/resolve")
def resolve_alert(alert_id: int, db: Session = Depends(get_db)):
    alert = db.query(RiskAlert).filter(RiskAlert.id == alert_id).first()
    if not alert:
        return {"ok": False}
    alert.is_resolved = True
    db.commit()
    return {"ok": True}


@router.get("/dashboard")
def risk_dashboard(db: Session = Depends(get_db)):
    orders = db.query(Order).filter(Order.status != "completed").all()
    now = datetime.now()

    at_risk = []
    behind = []
    rework_risk = []

    for order in orders:
        processes = db.query(Process).filter(Process.order_id == order.id).order_by(Process.sequence).all()
        if not processes:
            continue

        try:
            delivery_dt = datetime.strptime(order.delivery_date, "%Y-%m-%d")
            days_left = max((delivery_dt - now).total_seconds() / 86400, 0)
        except ValueError:
            days_left = 999

        working_hours_left = days_left * 8

        remaining = 0
        completed = 0
        for p in processes:
            if p.status == "completed":
                completed += 1
            elif p.status == "in_progress":
                remaining += max(p.estimated_hours - p.actual_hours, 0)
            else:
                remaining += p.estimated_hours

        total_rework = sum(p.rework_count for p in processes)
        progress = completed / len(processes) if processes else 0

        level = "safe"
        if remaining > working_hours_left:
            level = "danger"
        elif remaining > working_hours_left * 0.7:
            level = "warning"

        if days_left <= 1 and completed < len(processes):
            level = "danger"

        info = {
            "order_id": order.id,
            "customer": order.customer,
            "style": order.style,
            "delivery_date": order.delivery_date,
            "priority": order.priority,
            "days_left": round(days_left, 1),
            "remaining_hours": round(remaining, 1),
            "working_hours_left": round(working_hours_left, 1),
            "progress": round(progress * 100, 1),
            "rework_count": total_rework,
            "risk_level": level,
        }

        if level == "danger":
            behind.append(info)
        elif level == "warning":
            at_risk.append(info)

        if total_rework > 0:
            rework_risk.append(info)

    low_stock = db.query(Inventory).filter(Inventory.quantity <= Inventory.min_quantity).all()
    stock_risks = [
        {
            "id": i.id,
            "name": i.name,
            "category": i.category,
            "quantity": i.quantity,
            "min_quantity": i.min_quantity,
            "shortage": round(i.min_quantity - i.quantity, 2),
        }
        for i in low_stock
    ]

    return {
        "behind_orders": behind,
        "at_risk_orders": at_risk,
        "rework_risks": rework_risk,
        "stock_risks": stock_risks,
        "summary": {
            "total_active": len(orders),
            "danger_count": len(behind),
            "warning_count": len(at_risk),
            "rework_count": len(rework_risk),
            "low_stock_count": len(stock_risks),
        },
    }


@router.get("/scan")
def scan_risks(db: Session = Depends(get_db)):
    orders = db.query(Order).filter(Order.status != "completed").all()
    now = datetime.now()
    new_alerts = []

    for order in orders:
        processes = db.query(Process).filter(Process.order_id == order.id).order_by(Process.sequence).all()

        try:
            delivery_dt = datetime.strptime(order.delivery_date, "%Y-%m-%d")
            days_left = max((delivery_dt - now).total_seconds() / 86400, 0)
        except ValueError:
            continue

        working_hours_left = days_left * 8
        remaining = 0
        for p in processes:
            if p.status == "in_progress":
                remaining += max(p.estimated_hours - p.actual_hours, 0)
            elif p.status == "pending":
                remaining += p.estimated_hours

        if remaining > working_hours_left and days_left > 0:
            existing = (
                db.query(RiskAlert)
                .filter(
                    RiskAlert.order_id == order.id,
                    RiskAlert.alert_type == "delay",
                    RiskAlert.is_resolved == False,
                )
                .first()
            )
            if not existing:
                alert = RiskAlert(
                    order_id=order.id,
                    alert_type="delay",
                    level="danger",
                    message=f"订单{order.id}({order.customer})进度落后：剩余{remaining:.1f}h，仅剩{working_hours_left:.1f}h可用",
                )
                db.add(alert)
                new_alerts.append({"type": "delay", "order_id": order.id})

        if days_left <= 2 and any(p.status != "completed" for p in processes):
            existing = (
                db.query(RiskAlert)
                .filter(
                    RiskAlert.order_id == order.id,
                    RiskAlert.alert_type == "deadline",
                    RiskAlert.is_resolved == False,
                )
                .first()
            )
            if not existing:
                alert = RiskAlert(
                    order_id=order.id,
                    alert_type="deadline",
                    level="danger" if days_left <= 1 else "warning",
                    message=f"订单{order.id}({order.customer})交期临近（{days_left:.1f}天），尚有工序未完成",
                )
                db.add(alert)
                new_alerts.append({"type": "deadline", "order_id": order.id})

    low_stock = db.query(Inventory).filter(Inventory.quantity <= Inventory.min_quantity).all()
    for item in low_stock:
        existing = (
            db.query(RiskAlert)
            .filter(
                RiskAlert.alert_type == "stock",
                RiskAlert.message.contains(item.name),
                RiskAlert.is_resolved == False,
            )
            .first()
        )
        if not existing:
            alert = RiskAlert(
                order_id=0,
                alert_type="stock",
                level="warning",
                message=f"物料【{item.name}】库存不足：当前{item.quantity}{item.unit}，最低{item.min_quantity}{item.unit}",
            )
            db.add(alert)
            new_alerts.append({"type": "stock", "item": item.name})

    db.commit()
    return {"new_alerts": len(new_alerts), "details": new_alerts}
