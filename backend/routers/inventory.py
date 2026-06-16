from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from database import get_db
from models import Inventory, MaterialLog
from schemas import InventoryCreate, InventoryUpdate, InventoryOut, MaterialLogCreate
from typing import List, Optional

router = APIRouter(prefix="/api/inventory", tags=["inventory"])


@router.get("/", response_model=List[InventoryOut])
def list_inventory(category: Optional[str] = None, db: Session = Depends(get_db)):
    q = db.query(Inventory)
    if category:
        q = q.filter(Inventory.category == category)
    return q.all()


@router.post("/", response_model=InventoryOut)
def create_inventory(data: InventoryCreate, db: Session = Depends(get_db)):
    inv = Inventory(
        name=data.name,
        category=data.category,
        quantity=data.quantity,
        unit=data.unit,
        min_quantity=data.min_quantity,
    )
    db.add(inv)
    db.commit()
    db.refresh(inv)
    return inv


@router.put("/{inv_id}", response_model=InventoryOut)
def update_inventory(inv_id: int, data: InventoryUpdate, db: Session = Depends(get_db)):
    inv = db.query(Inventory).filter(Inventory.id == inv_id).first()
    if not inv:
        raise HTTPException(status_code=404, detail="库存项不存在")
    for k, v in data.model_dump(exclude_unset=True).items():
        setattr(inv, k, v)
    db.commit()
    db.refresh(inv)
    return inv


@router.delete("/{inv_id}")
def delete_inventory(inv_id: int, db: Session = Depends(get_db)):
    inv = db.query(Inventory).filter(Inventory.id == inv_id).first()
    if not inv:
        raise HTTPException(status_code=404, detail="库存项不存在")
    db.delete(inv)
    db.commit()
    return {"ok": True}


@router.post("/deduct")
def deduct_material(data: MaterialLogCreate, db: Session = Depends(get_db)):
    inv = db.query(Inventory).filter(Inventory.id == data.inventory_id).first()
    if not inv:
        raise HTTPException(status_code=404, detail="库存项不存在")
    if inv.quantity < data.quantity:
        raise HTTPException(status_code=400, detail=f"库存不足：当前{inv.quantity}{inv.unit}，需要{data.quantity}{inv.unit}")
    inv.quantity = round(inv.quantity - data.quantity, 2)
    log = MaterialLog(
        order_id=data.order_id,
        inventory_id=data.inventory_id,
        quantity=data.quantity,
        action="deduct",
    )
    db.add(log)
    db.commit()
    return {"ok": True, "remaining": inv.quantity}


@router.post("/restock")
def restock_material(data: MaterialLogCreate, db: Session = Depends(get_db)):
    inv = db.query(Inventory).filter(Inventory.id == data.inventory_id).first()
    if not inv:
        raise HTTPException(status_code=404, detail="库存项不存在")
    inv.quantity = round(inv.quantity + data.quantity, 2)
    log = MaterialLog(
        order_id=data.order_id or 0,
        inventory_id=data.inventory_id,
        quantity=data.quantity,
        action="restock",
    )
    db.add(log)
    db.commit()
    return {"ok": True, "current": inv.quantity}


@router.get("/logs")
def material_logs(order_id: Optional[int] = None, db: Session = Depends(get_db)):
    q = db.query(MaterialLog)
    if order_id:
        q = q.filter(MaterialLog.order_id == order_id)
    return q.order_by(MaterialLog.id.desc()).limit(100).all()


@router.get("/low-stock")
def low_stock(db: Session = Depends(get_db)):
    items = db.query(Inventory).filter(Inventory.quantity <= Inventory.min_quantity).all()
    return [
        {
            "id": i.id,
            "name": i.name,
            "category": i.category,
            "quantity": i.quantity,
            "unit": i.unit,
            "min_quantity": i.min_quantity,
            "shortage": round(i.min_quantity - i.quantity, 2),
        }
        for i in items
    ]
