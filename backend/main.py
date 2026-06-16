from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from database import engine, Base, SessionLocal
from models import Order, Process, Worker, Inventory, MaterialLog, RiskAlert, OrderMaterial
from routers import orders, processes, workers, inventory, risks, stats

Base.metadata.create_all(bind=engine)

app = FastAPI(title="竹编工坊生产管理系统", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(orders.router)
app.include_router(processes.router)
app.include_router(workers.router)
app.include_router(inventory.router)
app.include_router(risks.router)
app.include_router(stats.router)


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.on_event("startup")
def seed_data():
    db = SessionLocal()
    try:
        if db.query(Worker).count() == 0:
            workers_data = [
                Worker(name="张师傅", skills="破篾,编织", status="idle"),
                Worker(name="李师傅", skills="染色,质检", status="idle"),
                Worker(name="王师傅", skills="破篾,染色,编织,质检", status="idle"),
                Worker(name="赵师傅", skills="编织", status="idle"),
                Worker(name="陈师傅", skills="破篾,染色", status="idle"),
            ]
            db.add_all(workers_data)

        if db.query(Inventory).count() == 0:
            inv_data = [
                Inventory(name="竹材", category="竹材", quantity=500, unit="根", min_quantity=100),
                Inventory(name="毛竹", category="竹材", quantity=300, unit="根", min_quantity=50),
                Inventory(name="染料-原色", category="染料", quantity=50, unit="桶", min_quantity=10),
                Inventory(name="染料-深棕", category="染料", quantity=30, unit="桶", min_quantity=5),
                Inventory(name="染料-黑色", category="染料", quantity=20, unit="桶", min_quantity=5),
                Inventory(name="半成品-篾片", category="半成品", quantity=200, unit="把", min_quantity=30),
                Inventory(name="半成品-染色篾片", category="半成品", quantity=100, unit="把", min_quantity=20),
            ]
            db.add_all(inv_data)

        db.commit()
    finally:
        db.close()
