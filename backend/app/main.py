from __future__ import annotations

import asyncio
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.config import ROOT_DIR, settings
from app.routers import (
    assets_router,
    auth_router,
    inventory_reports_router,
    ml_router,
    operations_router,
    plants_router,
    sensors_router,
    twin_router,
)
from app.services.digital_twin_engine import twin_engine
from app.services.realtime import ws_manager


@asynccontextmanager
async def lifespan(_app: FastAPI):
    stop_event = asyncio.Event()

    async def _sim_loop():
        while not stop_event.is_set():
            try:
                twin_engine.step(dt=1.0)
            except Exception:
                pass
            try:
                await asyncio.wait_for(stop_event.wait(), timeout=1.0)
            except asyncio.TimeoutError:
                pass

    task = asyncio.create_task(_sim_loop())
    try:
        yield
    finally:
        stop_event.set()
        task.cancel()
        try:
            await task
        except asyncio.CancelledError:
            pass


app = FastAPI(
    title="KINETRIONA Industrial Asset Reliability & Predictive Maintenance API",
    version="1.0.0",
    docs_url="/api/docs",
    redoc_url="/api/redoc",
    openapi_url="/api/openapi.json",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router.router)
app.include_router(plants_router.router)
app.include_router(assets_router.router)
app.include_router(sensors_router.router)
app.include_router(ml_router.router)
app.include_router(operations_router.router)
app.include_router(inventory_reports_router.router)
app.include_router(twin_router.router)


@app.get("/api/health")
def health_check():
    return {"status": "ok", "service": "KINETRIONA", "version": "1.0.0"}


@app.websocket("/ws/telemetry")
async def telemetry_websocket(websocket: WebSocket):
    await ws_manager.connect(websocket)
    try:
        while True:
            try:
                msg = await asyncio.wait_for(websocket.receive_text(), timeout=25.0)
                if msg == "ping":
                    await websocket.send_json({"event": "pong"})
            except asyncio.TimeoutError:
                await websocket.send_json({"event": "heartbeat"})
    except WebSocketDisconnect:
        ws_manager.disconnect(websocket)
    except Exception:
        ws_manager.disconnect(websocket)


FRONTEND_DIST = ROOT_DIR / "frontend" / "dist"
if FRONTEND_DIST.exists():
    static_dir = FRONTEND_DIST / "static"
    if static_dir.exists():
        app.mount("/static", StaticFiles(directory=str(static_dir)), name="frontend-static")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str):
        candidate = FRONTEND_DIST / full_path
        if full_path and candidate.exists() and candidate.is_file():
            return FileResponse(str(candidate))
        return FileResponse(str(FRONTEND_DIST / "index.html"))
