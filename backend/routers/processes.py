from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from database import get_db
from models import Process, Order, Worker, Inventory, MaterialLog, RiskAlert, OrderMaterial
from schemas import ProcessCreate, ProcessReport, ProcessOut, ProcessWithOrder
from typing import List
from datetime import datetime

router = APIRouter(prefix="/api/processes", tags=["processes"])

PROCESS_MATERIALS = {
    "破篾": [{"category": "竹材", "quantity": 5}],
    "染色": [{"category": "染料", "quantity": 2}],
    "编织": [{"category": "半成品", "quantity": 3}],
    "质检": [],
}


def _find_inventory_by_category(category: str, db: Session):
    return (
        db.query(Inventory)
        .filter(Inventory.category == category, Inventory.quantity > 0)
        .order_by(Inventory.quantity.desc())
        .first()
    )


def check_predecessor(process: Process, db: Session) -> bool:
    if process.sequence <= 1:
        return True
    predecessor = (
        db.query(Process)
        .filter(Process.order_id == process.order_id, Process.sequence == process.sequence - 1)
        .first()
    )
    if not predecessor:
        return False
    return predecessor.status == "completed"


def check_inventory(order_id: int, process_type: str, db: Session) -> tuple:
    materials = PROCESS_MATERIALS.get(process_type, [])
    for mat in materials:
        inv = _find_inventory_by_category(mat["category"], db)
        if not inv or inv.quantity < mat["quantity"]:
            current = inv.quantity if inv else 0
            return False, f"物料分类【{mat['category']}】库存不足，当前库存: {current}，需要: {mat['quantity']}"
    return True, ""


def deduct_inventory(order_id: int, process_type: str, db: Session):
    materials = PROCESS_MATERIALS.get(process_type, [])
    for mat in materials:
        inv = _find_inventory_by_category(mat["category"], db)
        if inv:
            inv.quantity = round(inv.quantity - mat["quantity"], 2)
            log = MaterialLog(order_id=order_id, inventory_id=inv.id, quantity=mat["quantity"], action="deduct")
            db.add(log)


@router.get("/", response_model=List[ProcessWithOrder])
def list_processes(order_id: int = None, db: Session = Depends(get_db)):
    q = db.query(Process)
    if order_id:
        q = q.filter(Process.order_id == order_id)
    processes = q.order_by(Process.sequence).all()

    result = []
    for p in processes:
        order = db.query(Order).filter(Order.id == p.order_id).first()
        worker = db.query(Worker).filter(Worker.id == p.worker_id).first() if p.worker_id else None
        result.append(
            ProcessWithOrder(
                process=ProcessOut.model_validate(p),
                order_customer=order.customer if order else "",
                order_style=order.style if order else "",
                order_quantity=order.quantity if order else 0,
                order_delivery_date=order.delivery_date if order else "",
                order_priority=order.priority if order else "",
                worker_name=worker.name if worker else None,
            )
        )
    return result


@router.post("/", response_model=ProcessOut)
def create_process(data: ProcessCreate, db: Session = Depends(get_db)):
    order = db.query(Order).filter(Order.id == data.order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="订单不存在")
    proc = Process(
        order_id=data.order_id,
        process_type=data.process_type,
        sequence=data.sequence,
        estimated_hours=data.estimated_hours,
    )
    db.add(proc)
    db.commit()
    db.refresh(proc)
    return proc


@router.post("/{process_id}/start")
def start_process(process_id: int, data: dict, db: Session = Depends(get_db)):
    proc = db.query(Process).filter(Process.id == process_id).first()
    if not proc:
        raise HTTPException(status_code=404, detail="工序不存在")
    if proc.status == "completed":
        raise HTTPException(status_code=400, detail="工序已完成，不可重复开工")

    if not check_predecessor(proc, db):
        prev_type = PROCESS_TYPES[proc.sequence - 2] if proc.sequence > 1 else ""
        raise HTTPException(status_code=400, detail=f"前置工序【{prev_type}】未完成，不可开工")

    materials = data.get('materials', [])
    worker_id = data.get('worker_id')

    if materials and len(materials) > 0:
        for mat in materials:
            inv = db.query(Inventory).filter(Inventory.id == mat['inventory_id']).first()
            if not inv:
                raise HTTPException(status_code=400, detail=f"物料ID {mat['inventory_id']} 不存在")
            qty = float(mat.get('quantity', 0))
            if qty <= 0:
                continue
            if inv.quantity < qty:
                raise HTTPException(status_code=400, detail=f"物料【{inv.name}】库存不足，当前库存: {inv.quantity}{inv.unit}，需要: {qty}{inv.unit}")

        for mat in materials:
            inv = db.query(Inventory).filter(Inventory.id == mat['inventory_id']).first()
            qty = float(mat.get('quantity', 0))
            if qty > 0 and inv:
                inv.quantity = round(inv.quantity - qty, 2)
                log = MaterialLog(
                    order_id=proc.order_id,
                    inventory_id=inv.id,
                    quantity=qty,
                    action="deduct",
                )
                db.add(log)
    else:
        order_materials = (
            db.query(OrderMaterial)
            .filter(OrderMaterial.order_id == proc.order_id, OrderMaterial.process_type == proc.process_type)
            .all()
        )
        if order_materials:
            for om in order_materials:
                inv = db.query(Inventory).filter(Inventory.id == om.inventory_id).first()
                if inv and inv.quantity < om.total_quantity:
                    raise HTTPException(
                        status_code=400,
                        detail=f"物料【{inv.name}】库存不足，当前库存: {inv.quantity}{inv.unit}，需要: {om.total_quantity}{inv.unit}"
                    )
            for om in order_materials:
                inv = db.query(Inventory).filter(Inventory.id == om.inventory_id).first()
                if inv:
                    inv.quantity = round(inv.quantity - om.total_quantity, 2)
                    log = MaterialLog(
                        order_id=proc.order_id,
                        inventory_id=inv.id,
                        quantity=om.total_quantity,
                        action="deduct",
                    )
                    db.add(log)
        else:
            inv_ok, inv_msg = check_inventory(proc.order_id, proc.process_type, db)
            if not inv_ok:
                raise HTTPException(status_code=400, detail=inv_msg)
            deduct_inventory(proc.order_id, proc.process_type, db)

    proc.status = "in_progress"
    proc.started_at = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    if worker_id:
        proc.worker_id = worker_id
        worker = db.query(Worker).filter(Worker.id == worker_id).first()
        if worker:
            worker.status = "busy"
            worker.current_task = f"订单{proc.order_id}-{proc.process_type}"

    order = db.query(Order).filter(Order.id == proc.order_id).first()
    if order and order.status == "pending":
        order.status = "in_progress"

    db.commit()
    _check_and_create_risks(proc.order_id, db)

    return {"ok": True, "message": "工序已开工", "process_id": proc.id}


@router.post("/{process_id}/complete")
def complete_process(process_id: int, data: ProcessReport, db: Session = Depends(get_db)):
    proc = db.query(Process).filter(Process.id == process_id).first()
    if not proc:
        raise HTTPException(status_code=404, detail="工序不存在")
    if proc.status != "in_progress":
        raise HTTPException(status_code=400, detail="工序未开工，不可完工")

    proc.status = "completed"
    proc.completed_at = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    proc.actual_hours = data.actual_hours

    if data.is_rework:
        proc.rework_count += 1
        order = db.query(Order).filter(Order.id == proc.order_id).first()
        if order:
            order.rework_count += 1

    if proc.worker_id:
        worker = db.query(Worker).filter(Worker.id == proc.worker_id).first()
        if worker:
            worker.status = "idle"
            worker.current_task = None

    all_procs = db.query(Process).filter(Process.order_id == proc.order_id).all()
    if all(p.status == "completed" for p in all_procs):
        order = db.query(Order).filter(Order.id == proc.order_id).first()
        if order:
            order.status = "completed"

    db.commit()

    _check_and_create_risks(proc.order_id, db)

    return {"ok": True, "message": "工序已完工"}


@router.post("/{process_id}/rework")
def rework_process(process_id: int, data: ProcessReport, db: Session = Depends(get_db)):
    proc = db.query(Process).filter(Process.id == process_id).first()
    if not proc:
        raise HTTPException(status_code=404, detail="工序不存在")
    if proc.status != "completed":
        raise HTTPException(status_code=400, detail="只有已完工的工序才可返工")

    proc.status = "in_progress"
    proc.completed_at = None
    proc.rework_count += 1
    proc.is_rework = True

    order = db.query(Order).filter(Order.id == proc.order_id).first()
    if order:
        order.rework_count += 1
        if order.status == "completed":
            order.status = "in_progress"

    for later_proc in db.query(Process).filter(
        Process.order_id == proc.order_id, Process.sequence > proc.sequence
    ).all():
        if later_proc.status != "pending":
            later_proc.status = "pending"
            later_proc.completed_at = None

    db.commit()

    alert = RiskAlert(
        order_id=proc.order_id,
        alert_type="rework",
        level="warning",
        message=f"订单{proc.order_id}的【{proc.process_type}】工序返工，后续工序已重置",
    )
    db.add(alert)
    db.commit()

    _check_and_create_risks(proc.order_id, db)

    return {"ok": True, "message": "工序已标记返工，后续工序已重置"}


PROCESS_TYPES = ["破篾", "染色", "编织", "质检"]


def _check_and_create_risks(order_id: int, db: Session):
    order = db.query(Order).filter(Order.id == order_id).first()
    if not order:
        return

    processes = db.query(Process).filter(Process.order_id == order_id).order_by(Process.sequence).all()
    now = datetime.now()
    try:
        delivery_dt = datetime.strptime(order.delivery_date, "%Y-%m-%d")
    except ValueError:
        return

    days_left = max((delivery_dt - now).total_seconds() / 86400, 0)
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

    is_behind = remaining > working_hours_left and days_left > 0
    is_deadline_close = days_left <= 3 and completed < len(processes)
    is_urgent = order.priority == "urgent"

    if is_behind:
        existing = (
            db.query(RiskAlert)
            .filter(RiskAlert.order_id == order_id, RiskAlert.alert_type == "delay", RiskAlert.is_resolved == False)
            .first()
        )
        if not existing:
            alert = RiskAlert(
                order_id=order_id,
                alert_type="delay",
                level="danger",
                message=f"订单{order_id}({order.customer})进度落后：剩余{remaining:.1f}h，仅剩{working_hours_left:.1f}h可用",
            )
            db.add(alert)

    if is_deadline_close:
        existing = (
            db.query(RiskAlert)
            .filter(RiskAlert.order_id == order_id, RiskAlert.alert_type == "deadline", RiskAlert.is_resolved == False)
            .first()
        )
        if not existing:
            alert = RiskAlert(
                order_id=order_id,
                alert_type="deadline",
                level="danger" if days_left <= 1 else "warning",
                message=f"订单{order_id}({order.customer})交期临近（{days_left:.1f}天），尚有工序未完成",
            )
            db.add(alert)

    if is_urgent and (is_behind or is_deadline_close):
        existing = (
            db.query(RiskAlert)
            .filter(RiskAlert.order_id == order_id, RiskAlert.alert_type == "urgent", RiskAlert.is_resolved == False)
            .first()
        )
        if not existing:
            reason = "进度落后" if is_behind else "交期临近"
            alert = RiskAlert(
                order_id=order_id,
                alert_type="urgent",
                level="danger",
                message=f"加急提醒：订单{order_id}({order.customer})为{order.priority}优先级，{reason}，需立即处理",
            )
            db.add(alert)

    if total_rework >= 2:
        existing = (
            db.query(RiskAlert)
            .filter(RiskAlert.order_id == order_id, RiskAlert.alert_type == "rework_risk", RiskAlert.is_resolved == False)
            .first()
        )
        if not existing:
            alert = RiskAlert(
                order_id=order_id,
                alert_type="rework_risk",
                level="warning" if total_rework < 3 else "danger",
                message=f"订单{order_id}({order.customer})累计返工{total_rework}次，严重影响交期",
            )
            db.add(alert)

    for inv in db.query(Inventory).filter(Inventory.quantity <= Inventory.min_quantity).all():
        existing = (
            db.query(RiskAlert)
            .filter(RiskAlert.alert_type == "stock", RiskAlert.message.contains(inv.name), RiskAlert.is_resolved == False)
            .first()
        )
        if not existing:
            alert = RiskAlert(
                order_id=0,
                alert_type="stock",
                level="warning",
                message=f"物料【{inv.name}】库存不足：当前{inv.quantity}{inv.unit}，最低{inv.min_quantity}{inv.unit}",
            )
            db.add(alert)

    db.commit()


@router.get("/{process_id}/materials")
def get_process_materials(process_id: int, db: Session = Depends(get_db)):
    proc = db.query(Process).filter(Process.id == process_id).first()
    if not proc:
        raise HTTPException(status_code=404, detail="工序不存在")

    order_materials = (
        db.query(OrderMaterial)
        .filter(OrderMaterial.order_id == proc.order_id, OrderMaterial.process_type == proc.process_type)
        .all()
    )

    result = []
    if order_materials:
        for om in order_materials:
            inv = db.query(Inventory).filter(Inventory.id == om.inventory_id).first()
            if inv:
                result.append({
                    'id': om.id,
                    'inventory_id': inv.id,
                    'inventory_name': inv.name,
                    'category': inv.category,
                    'unit': inv.unit,
                    'unit_quantity': om.unit_quantity,
                    'total_quantity': om.total_quantity,
                    'stock_quantity': inv.quantity,
                    'is_enough': inv.quantity >= om.total_quantity,
                    'source': 'order_config',
                })
    else:
        materials = PROCESS_MATERIALS.get(proc.process_type, [])
        for mat in materials:
            inv = _find_inventory_by_category(mat["category"], db)
            if inv:
                result.append({
                    'id': 0,
                    'inventory_id': inv.id,
                    'inventory_name': inv.name,
                    'category': inv.category,
                    'unit': inv.unit,
                    'unit_quantity': mat['quantity'],
                    'total_quantity': mat['quantity'],
                    'stock_quantity': inv.quantity,
                    'is_enough': inv.quantity >= mat['quantity'],
                    'source': 'default',
                })

    return result
