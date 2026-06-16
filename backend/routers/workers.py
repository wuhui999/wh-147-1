from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from database import get_db
from models import Worker, Process
from schemas import WorkerCreate, WorkerOut
from typing import List, Optional

router = APIRouter(prefix="/api/workers", tags=["workers"])


@router.get("/", response_model=List[WorkerOut])
def list_workers(skill: Optional[str] = None, db: Session = Depends(get_db)):
    q = db.query(Worker)
    if skill:
        q = q.filter(Worker.skills.contains(skill))
    return q.all()


@router.post("/", response_model=WorkerOut)
def create_worker(data: WorkerCreate, db: Session = Depends(get_db)):
    worker = Worker(name=data.name, skills=data.skills, status=data.status)
    db.add(worker)
    db.commit()
    db.refresh(worker)
    return worker


@router.put("/{worker_id}", response_model=WorkerOut)
def update_worker(worker_id: int, data: WorkerCreate, db: Session = Depends(get_db)):
    worker = db.query(Worker).filter(Worker.id == worker_id).first()
    if not worker:
        raise HTTPException(status_code=404, detail="师傅不存在")
    worker.name = data.name
    worker.skills = data.skills
    worker.status = data.status
    db.commit()
    db.refresh(worker)
    return worker


@router.delete("/{worker_id}")
def delete_worker(worker_id: int, db: Session = Depends(get_db)):
    worker = db.query(Worker).filter(Worker.id == worker_id).first()
    if not worker:
        raise HTTPException(status_code=404, detail="师傅不存在")
    active = db.query(Process).filter(Process.worker_id == worker_id, Process.status == "in_progress").first()
    if active:
        raise HTTPException(status_code=400, detail="该师傅有进行中的工序，无法删除")
    db.delete(worker)
    db.commit()
    return {"ok": True}


@router.get("/available")
def available_workers(process_type: str, db: Session = Depends(get_db)):
    workers = db.query(Worker).filter(Worker.skills.contains(process_type), Worker.status == "idle").all()
    return [
        {"id": w.id, "name": w.name, "skills": w.skills, "status": w.status}
        for w in workers
    ]
