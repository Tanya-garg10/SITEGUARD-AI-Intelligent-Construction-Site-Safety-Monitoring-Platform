# SITEGUARD AI

**See Hazards Before They Become Accidents.**

SITEGUARD AI is an AI-powered construction site safety monitoring platform built for **LaunchPad Hacks 2026**. It converts construction site video footage into structured PPE compliance checks, restricted-zone intrusion alerts, session worker tracking, safety analytics, and downloadable PDF/CSV compliance reports.

---

## Core Capabilities
- **AI Video Monitoring**: Upload MP4/AVI/MOV/WebM/JPG/PNG footage, tune confidence thresholds, track real-time frame progress over WebSockets, inspect bounding boxes, and download annotated video output.
- **PPE Association Engine**: Associates detected `helmet` and `safety_vest` objects to each `person` bounding box using head and torso geometry while filtering low-confidence predictions.
- **Restricted Zone Polygons**: Draw multi-vertex exclusion zones on site camera views and evaluate worker entry using center-bottom ground-contact coordinates (`ray-casting` point-in-polygon).
- **Worker Monitoring**: Displays session-scoped visual tracking IDs (`TRK-*`), PPE compliance state, and violation counts without claiming personal identity recognition.
- **Hazard Center**: Triage alerts (`New` -> `Acknowledged` -> `Resolved`) with captured evidence frames and optional Gemini hazard summaries.
- **Safety Analytics & Compliance Reports**: Filter metrics by site/date, export CSV violation logs, and generate downloadable PDF compliance reports.
- **Strict Real vs. Demo Mode Separation**: Real Analysis metrics and Demo Mode sample records are kept strictly isolated.

---

## Quick Start (Integrated Full-Stack Preview)

```bash
npm install
npm run dev
```
Open `http://localhost:3000`.

To enable Real Analysis on uploaded footage, set `GEMINI_API_KEY` in your environment (or use **Demo Mode** to explore bundled sample footage and pre-generated records).

## Python FastAPI + Ultralytics YOLO Backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```
Interactive Swagger documentation is available at `http://localhost:8000/docs`. See `docs/MODEL_SETUP.md` for custom PPE weights and class mappings, and `docs/DEPLOYMENT.md` for Vercel + Render deployment instructions.

---

## Prototype Disclaimers
- The Risk Intelligence Score (missing helmet: 30 pts, missing vest: 20 pts, restricted-zone entry: 40 pts, simultaneous violations: +15 pts) is a prototype prioritization heuristic, not a scientifically validated accident prediction model.
- Automated visual monitoring assists safety supervisors and does not guarantee accident prevention.
