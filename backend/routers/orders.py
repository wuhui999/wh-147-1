from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from database import get_db
from models import Order, Process, RiskAlert, OrderMaterial, Inventory
from schemas import OrderCreate, OrderUpdate, OrderOut, OrderWithRisk, ProcessOut, OrderMaterialCreate, OrderMaterialOut, OrderWithMaterials
from typing import List, Optional
from datetime import datetime

router = APIRouter(prefix="/api/orders", tags=["orders"])

PROCESS_TYPES = ["破篾", "染色", "编织", "质检"]
PROCESS_HOURS = {"破篾": 8, "染色": 6, "编织": 16, "质检": 2}

PROCESS_MATERIAL_CATEGORIES = {
    "破篾": [{"category": "竹材", "unit_quantity": 0.5}],
    "染色": [{"category": "染料", "unit_quantity": 0.2}],
    "编织": [{"category": "半成品", "unit_quantity": 0.3}],
    "质检": [],
}


@router.get("/", response_model=List[OrderOut])
def list_orders(db: Session = Depends(get_db)):
    return db.query(Order).order_by(Order.id.desc()).all()


@router.post("/", response_model=OrderOut)
def create_order(data: dict, db: Session = Depends(get_db)):
    order_data = OrderCreate(**{k: v for k, v in data.items() if k != 'materials'})
    materials_data = data.get('materials', [])

    order = Order(
        customer=order_data.customer,
        style=order_data.style,
        quantity=order_data.quantity,
        delivery_date=order_data.delivery_date,
        priority=order_data.priority,
        status="pending",
    )
    db.add(order)
    db.commit()
    db.refresh(order)

    qty_factor = order_data.quantity / 10.0
    for i, pt in enumerate(PROCESS_TYPES):
        est = PROCESS_HOURS.get(pt, 8) * qty_factor
        proc = Process(
            order_id=order.id,
            process_type=pt,
            sequence=i + 1,
            estimated_hours=round(est, 1),
        )
        db.add(proc)

    for mat in materials_data:
        inv = db.query(Inventory).filter(Inventory.id == mat['inventory_id']).first()
        if inv:
            unit_qty = float(mat.get('unit_quantity', 0))
            total_qty = round(unit_qty * order_data.quantity, 2)
            order_mat = OrderMaterial(
                order_id=order.id,
                inventory_id=mat['inventory_id'],
                process_type=mat.get('process_type', ''),
                unit_quantity=unit_qty,
                total_quantity=total_qty,
            )
            db.add(order_mat)

    db.commit()
    return order


@router.get("/{order_id}", response_model=OrderOut)
def get_order(order_id: int, db: Session = Depends(get_db)):
    order = db.query(Order).filter(Order.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="订单不存在")
    return order


@router.put("/{order_id}", response_model=OrderOut)
def update_order(order_id: int, data: OrderUpdate, db: Session = Depends(get_db)):
    order = db.query(Order).filter(Order.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="订单不存在")
    for k, v in data.model_dump(exclude_unset=True).items():
        setattr(order, k, v)
    db.commit()
    db.refresh(order)
    return order


@router.delete("/{order_id}")
def delete_order(order_id: int, db: Session = Depends(get_db)):
    order = db.query(Order).filter(Order.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="订单不存在")
    db.query(Process).filter(Process.order_id == order_id).delete()
    db.query(RiskAlert).filter(RiskAlert.order_id == order_id).delete()
    db.delete(order)
    db.commit()
    return {"ok": True}


@router.get("/{order_id}/risk", response_model=OrderWithRisk)
def get_order_risk(order_id: int, db: Session = Depends(get_db)):
    order = db.query(Order).filter(Order.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="订单不存在")

    processes = db.query(Process).filter(Process.order_id == order_id).order_by(Process.sequence).all()

    now = datetime.now()
    try:
        delivery_dt = datetime.strptime(order.delivery_date, "%Y-%m-%d")
    except ValueError:
        delivery_dt = now

    days_left = max((delivery_dt - now).total_seconds() / 86400, 0)
    working_hours_left = days_left * 8

    remaining_hours = 0.0
    completed_count = 0
    for p in processes:
        if p.status == "completed":
            completed_count += 1
        elif p.status == "in_progress":
            remaining_hours += max(p.estimated_hours - p.actual_hours, 0)
        else:
            remaining_hours += p.estimated_hours

    rework_total = sum(p.rework_count for p in processes)

    risk_level = "safe"
    risk_reasons = []

    if remaining_hours > working_hours_left:
        risk_level = "danger"
        risk_reasons.append(f"剩余工时({remaining_hours:.1f}h)超过剩余工作时长({working_hours_left:.1f}h)")
    elif remaining_hours > working_hours_left * 0.7:
        risk_level = "warning"
        risk_reasons.append(f"剩余工时({remaining_hours:.1f}h)接近剩余工作时长({working_hours_left:.1f}h)")

    if rework_total > 0:
        extra_level = "danger" if rework_total >= 3 else "warning"
        if extra_level == "danger" or risk_level == "safe":
            risk_level = extra_level if risk_level == "safe" else "danger"
        risk_reasons.append(f"累计返工{rework_total}次，影响交期")

    if days_left <= 1 and completed_count < len(processes):
        risk_level = "danger"
        risk_reasons.append("交期临近，工序未完成")

    if order.priority == "urgent" and risk_level == "safe":
        risk_level = "warning"
        risk_reasons.append("加急订单需重点关注")

    return OrderWithRisk(
        order=OrderOut.model_validate(order),
        processes=[ProcessOut.model_validate(p) for p in processes],
        risk_level=risk_level,
        risk_reasons=risk_reasons,
        remaining_hours=round(remaining_hours, 1),
        days_until_delivery=round(days_left, 1),
    )


@router.get("/{order_id}/materials", response_model=List[OrderMaterialOut])
def get_order_materials(order_id: int, db: Session = Depends(get_db)):
    order = db.query(Order).filter(Order.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="订单不存在")

    materials = db.query(OrderMaterial).filter(OrderMaterial.order_id == order_id).all()
    result = []
    for m in materials:
        inv = db.query(Inventory).filter(Inventory.id == m.inventory_id).first()
        out = OrderMaterialOut.model_validate(m)
        if inv:
            out.inventory_name = inv.name
            out.inventory_category = inv.category
            out.inventory_unit = inv.unit
            out.stock_quantity = inv.quantity
        result.append(out)
    return result


@router.get("/materials/recommend")
def recommend_materials(quantity: int = 10, style: Optional[str] = None, db: Session = Depends(get_db)):
    result = []
    for process_type, categories in PROCESS_MATERIAL_CATEGORIES.items():
        for cat in categories:
            inv_items = (
                db.query(Inventory)
                .filter(Inventory.category == cat['category'], Inventory.quantity > 0)
                .order_by(Inventory.quantity.desc())
                .all()
            )
            for inv in inv_items:
                unit_qty = cat['unit_quantity']
                total_qty = round(unit_qty * quantity, 2)
                result.append({
                    'process_type': process_type,
                    'inventory_id': inv.id,
                    'inventory_name': inv.name,
                    'category': inv.category,
                    'unit': inv.unit,
                    'unit_quantity': unit_qty,
                    'total_quantity': total_qty,
                    'stock_quantity': inv.quantity,
                    'is_enough': inv.quantity >= total_qty,
                })
    return result


@router.put("/{order_id}/materials")
def update_order_materials(order_id: int, materials: List[dict], db: Session = Depends(get_db)):
    order = db.query(Order).filter(Order.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="订单不存在")

    db.query(OrderMaterial).filter(OrderMaterial.order_id == order_id).delete()

    for mat in materials:
        inv = db.query(Inventory).filter(Inventory.id == mat['inventory_id']).first()
        if inv:
            unit_qty = float(mat.get('unit_quantity', 0))
            total_qty = round(unit_qty * order.quantity, 2)
            order_mat = OrderMaterial(
                order_id=order_id,
                inventory_id=mat['inventory_id'],
                process_type=mat.get('process_type', ''),
                unit_quantity=unit_qty,
                total_quantity=total_qty,
            )
            db.add(order_mat)

    db.commit()
    return {"ok": True, "message": "原材料配置已更新"}
