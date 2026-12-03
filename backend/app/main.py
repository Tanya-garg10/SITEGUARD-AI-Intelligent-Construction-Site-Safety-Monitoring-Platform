import logging
import re
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import List

from fastapi import Depends, FastAPI, File, Form, HTTPException, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.core.config import settings
from app.database.models import Detection, HazardAlert, MonitoringSession, Report, RestrictedZone, Site
from app.database.session import get_db, init_db
from app.schemas.schemas import (
    AlertStatusPatch,
    AnalyzeStartRequest,
    ReportGenerateRequest,
    SiteCreateRequest,
    ZoneCreateRequest,
)
from app.services.report_service import generate_pdf_report
from app.vision.ppe_detector import PPEDetector
from app.vision.video_processor import process_video_stream

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("siteguard")

ALLOWED_EXTENSIONS = {".mp4", ".avi", ".mov", ".mkv", ".webm", ".jpg", ".jpeg", ".png"}

app = FastAPI(
    title="SITEGUARD AI API",
    description="AI-Powered Construction Site Safety Monitoring Backend",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in settings.CORS_ORIGINS.split(",")],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class ConnectionManager:
    def __init__(self):
        self.active: List[WebSocket] = []

    async def connect(self, ws: WebSocket):
        await ws.accept()
        self.active.append(ws)

    def disconnect(self, ws: WebSocket):
        if ws in self.active:
            self.active.remove(ws)

    async def broadcast(self, payload: dict):
        for ws in list(self.active):
            try:
                await ws.send_json(payload)
            except Exception:
                self.disconnect(ws)


ws_manager = ConnectionManager()


@app.on_event("startup")
def on_startup():
    init_db()


def sanitize_filename(filename: str) -> str:
    clean = re.sub(r"[^a-zA-Z0-9._-]", "_", Path(filename).name)
    return clean[:120] or "upload.mp4"


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await ws_manager.connect(websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        ws_manager.disconnect(websocket)


@app.post("/api/analyze/upload")
async def upload_video(
    file: UploadFile = File(...),
    site_id: str = Form("default-site"),
    db: Session = Depends(get_db),
):
    ext = Path(file.filename or "").suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=400, detail=f"Unsupported file format '{ext}'.")

    safe_name = f"{uuid.uuid4().hex[:8]}_{sanitize_filename(file.filename or 'video.mp4')}"
    dest_path = settings.UPLOAD_DIR / safe_name

    size_bytes = 0
    max_bytes = settings.MAX_UPLOAD_MB * 1024 * 1024
    with dest_path.open("wb") as out:
        while chunk := await file.read(1024 * 1024):
            size_bytes += len(chunk)
            if size_bytes > max_bytes:
                dest_path.unlink(missing_ok=True)
                raise HTTPException(status_code=413, detail=f"File exceeds {settings.MAX_UPLOAD_MB} MB limit.")
            out.write(chunk)

    session = MonitoringSession(
        id=f"sess-{uuid.uuid4().hex[:10]}",
        site_id=site_id,
        filename=safe_name,
        status="uploaded",
        mode="real",
        video_path=str(dest_path),
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    return {"session": {"id": session.id, "filename": session.filename, "status": session.status}}


@app.post("/api/analyze/start")
def start_analysis(req: AnalyzeStartRequest, db: Session = Depends(get_db)):
    session = db.query(MonitoringSession).filter(MonitoringSession.id == req.session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")

    if req.mode == "real":
        detector = PPEDetector(settings.YOLO_PPE_MODEL_PATH, req.confidence_threshold)
        if not detector.is_ready:
            raise HTTPException(
                status_code=503,
                detail=f"PPE YOLO weights not found at {settings.YOLO_PPE_MODEL_PATH}. Configure weights or use Demo Mode.",
            )
        zones = [
            {"zone_name": z.zone_name, "polygon_coordinates": z.polygon_coordinates}
            for z in db.query(RestrictedZone).filter(RestrictedZone.site_id == session.site_id).all()
        ]
        output_path = settings.OUTPUT_DIR / f"annotated_{session.id}.mp4"
        result = process_video_stream(
            Path(session.video_path),
            output_path,
            detector,
            zones,
            req.confidence_threshold,
        )
        session.output_video_path = str(output_path)
        session.status = "completed"
        session.progress = 100
        session.end_time = datetime.now(timezone.utc)
        db.commit()
        return {"session_id": session.id, "status": "completed", "events": result["events"]}

    session.status = "completed"
    session.mode = "demo"
    session.progress = 100
    db.commit()
    return {"session_id": session.id, "status": "completed", "mode": "demo"}


@app.get("/api/analyze/status/{session_id}")
def get_status(session_id: str, db: Session = Depends(get_db)):
    session = db.query(MonitoringSession).filter(MonitoringSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    return {"id": session.id, "status": session.status, "progress": session.progress}


@app.get("/api/analyze/results/{session_id}")
def get_results(session_id: str, db: Session = Depends(get_db)):
    session = db.query(MonitoringSession).filter(MonitoringSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    detections = db.query(Detection).filter(Detection.session_id == session_id).all()
    alerts = db.query(HazardAlert).filter(HazardAlert.session_id == session_id).all()
    return {"session_id": session.id, "detections": detections, "alerts": alerts}


@app.get("/api/analyze/video/{session_id}")
def get_video(session_id: str, db: Session = Depends(get_db)):
    session = db.query(MonitoringSession).filter(MonitoringSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    target = Path(session.output_video_path or session.video_path)
    if not target.exists():
        raise HTTPException(status_code=404, detail="Video file not found")
    return FileResponse(target, media_type="video/mp4")


@app.get("/api/dashboard/overview")
def dashboard_overview(mode: str = "all", db: Session = Depends(get_db)):
    q_sessions = db.query(MonitoringSession)
    q_alerts = db.query(HazardAlert)
    if mode in ("real", "demo"):
        q_sessions = q_sessions.filter(MonitoringSession.mode == mode)
    return {
        "monitoring_sessions": q_sessions.count(),
        "total_safety_violations": q_alerts.count(),
    }


@app.get("/api/dashboard/analytics")
def dashboard_analytics(db: Session = Depends(get_db)):
    alerts = db.query(HazardAlert).all()
    return {"hazard_frequency": len(alerts), "alerts": alerts}


@app.get("/api/alerts")
def list_alerts(db: Session = Depends(get_db)):
    return {"alerts": db.query(HazardAlert).all()}


@app.patch("/api/alerts/{alert_id}")
def patch_alert(alert_id: str, body: AlertStatusPatch, db: Session = Depends(get_db)):
    alert = db.query(HazardAlert).filter(HazardAlert.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    alert.status = body.status
    db.commit()
    return {"alert": alert}


@app.get("/api/workers")
def list_workers(db: Session = Depends(get_db)):
    dets = db.query(Detection).filter(Detection.class_name == "person").all()
    return {"workers": dets}


@app.get("/api/sites")
def list_sites(db: Session = Depends(get_db)):
    return {"sites": db.query(Site).all()}


@app.post("/api/sites")
def create_site(body: SiteCreateRequest, db: Session = Depends(get_db)):
    site = Site(
        id=f"site-{uuid.uuid4().hex[:8]}",
        site_name=body.site_name,
        location=body.location,
        description=body.description,
    )
    db.add(site)
    db.commit()
    return {"site": site}


@app.get("/api/zones")
def list_zones(site_id: str = "", db: Session = Depends(get_db)):
    q = db.query(RestrictedZone)
    if site_id:
        q = q.filter(RestrictedZone.site_id == site_id)
    return {"zones": q.all()}


@app.post("/api/zones")
def create_zone(body: ZoneCreateRequest, db: Session = Depends(get_db)):
    zone = RestrictedZone(
        id=f"zone-{uuid.uuid4().hex[:8]}",
        site_id=body.site_id,
        zone_name=body.zone_name,
        polygon_coordinates=[p.model_dump() for p in body.polygon_coordinates],
        severity=body.severity,
    )
    db.add(zone)
    db.commit()
    return {"zone": zone}


@app.delete("/api/zones/{zone_id}")
def delete_zone(zone_id: str, db: Session = Depends(get_db)):
    zone = db.query(RestrictedZone).filter(RestrictedZone.id == zone_id).first()
    if not zone:
        raise HTTPException(status_code=404, detail="Zone not found")
    db.delete(zone)
    db.commit()
    return {"deleted": True}


@app.post("/api/reports/generate")
def generate_report(body: ReportGenerateRequest, db: Session = Depends(get_db)):
    report_id = f"RPT-{uuid.uuid4().hex[:8].upper()}"
    out_path = settings.OUTPUT_DIR / f"report_{report_id}.pdf"
    alerts = db.query(HazardAlert).all()
    generate_pdf_report(
        output_path=out_path,
        site_name=body.site_id or "All Active Sites",
        total_sessions=db.query(MonitoringSession).count(),
        total_workers=db.query(Detection).filter(Detection.class_name == "person").count(),
        compliance_rate=100 if not alerts else 75,
        alerts=[{"severity": a.severity, "timestamp": a.timestamp, "description": a.description} for a in alerts],
    )
    report = Report(id=report_id, site_id=body.site_id or "default-site", report_path=str(out_path))
    db.add(report)
    db.commit()
    return {"report_id": report.id, "download_url": f"/api/reports/download/{report.id}"}


@app.get("/api/reports")
def list_reports(db: Session = Depends(get_db)):
    return {"reports": db.query(Report).all()}


@app.get("/api/reports/download/{report_id}")
def download_report(report_id: str, db: Session = Depends(get_db)):
    report = db.query(Report).filter(Report.id == report_id).first()
    if not report or not Path(report.report_path).exists():
        raise HTTPException(status_code=404, detail="Report not found")
    return FileResponse(report.report_path, media_type="application/pdf", filename=Path(report.report_path).name)
