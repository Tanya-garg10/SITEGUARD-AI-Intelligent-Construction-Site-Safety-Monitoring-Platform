# SITEGUARD AI

**See Hazards Before They Become Accidents.**

SITEGUARD AI is an AI-powered construction site safety monitoring platform built for **LaunchPad Hacks 2026**. It converts construction site video footage into structured PPE compliance checks, restricted-zone intrusion alerts, session worker tracking, safety analytics, and downloadable PDF/CSV compliance reports.

## Features

- **AI Video Monitoring** — Upload MP4/AVI/MOV/WebM/JPG/PNG footage, tune confidence thresholds, track real-time frame progress over WebSockets, inspect bounding boxes, and download annotated video output.
- **PPE Association Engine** — Associates detected `helmet` and `safety_vest` objects to each `person` bounding box using head and torso geometry while filtering low-confidence predictions.
- **Restricted Zone Polygons** — Draw multi-vertex exclusion zones on site camera views and evaluate worker entry using center-bottom ground-contact coordinates (`ray-casting` point-in-polygon).
- **Worker Monitoring** — Displays session-scoped visual tracking IDs (`TRK-*`), PPE compliance state, and violation counts without claiming personal identity recognition.
- **Hazard Center** — Triage alerts (`New` → `Acknowledged` → `Resolved`) with captured evidence frames and optional Gemini hazard summaries.
- **Safety Analytics & Compliance Reports** — Filter metrics by site/date, export CSV violation logs, and generate downloadable PDF compliance reports.
- **3D Site Twin** — Interactive three.js visualization of the monitored site, zones, workers, and live hazard state.
- **Strict Real vs. Demo Mode Separation** — Real Analysis metrics and Demo Mode sample records are kept strictly isolated.

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4 |
| Visualization | Three.js (3D site twin), Recharts (analytics), Motion (animations) |
| Server | Node.js + Express + `ws` WebSockets (`server.ts`) |
| Vision Backend | Python FastAPI + Ultralytics YOLO (`backend/`) |
| AI | Google Gemini (`@google/genai`) for hazard explanations |
| Reports | PDFKit (PDF), CSV exports |
| Storage | Multer uploads, local session/evidence storage |

## Quick Start

### Prerequisites

- Node.js 20+ (project uses `tsx` to run TypeScript directly)
- Python 3.10+ (only needed for the YOLO vision backend)
- Optional: a Gemini API key for AI hazard summaries

### 1. Install & run the full-stack app

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

### 2. Environment variables

Copy `.env.example` to `.env` and configure:

| Variable | Description |
|---|---|
| `GEMINI_API_KEY` | Gemini API key for hazard summaries (optional — Demo Mode works without it) |
| `APP_URL` | Public URL of the deployed app |
| `MAX_UPLOAD_MB` | Max video upload size (default `150`) |
| `CONFIDENCE_THRESHOLD` | Detection confidence threshold (default `0.55`) |
| `YOLO_PPE_MODEL_PATH` | Path to custom PPE weights (default `./models/ppe_yolov8m.pt`) |
| `YOLO_CONFIDENCE` | YOLO confidence threshold |
| `CORS_ORIGINS` | Allowed CORS origins |
| `VISION_API_KEY` | Optional fallback vision API key (OpenAI-compatible: Groq, OpenRouter, etc.) |
| `VISION_API_BASE_URL` | Fallback API base URL, e.g. `https://api.groq.com/openai/v1` |
| `VISION_MODEL` | Fallback vision model name, e.g. `meta-llama/llama-4-scout-17b-16e-instruct` |

### 3. Demo Mode

No API key or Python backend required — use **Demo Mode** to explore the bundled sample footage (`sample-data/`) and pre-generated records.

## Python FastAPI + Ultralytics YOLO Backend

For real computer-vision analysis on uploaded footage:

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Interactive Swagger docs: `http://localhost:8000/docs`.

See [`docs/MODEL_SETUP.md`](docs/MODEL_SETUP.md) for custom PPE weights and class mappings, and [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) for Vercel + Render deployment instructions.

## Project Structure

```
├── server.ts               # Express + WebSocket server (API, uploads, sessions)
├── server/                 # Vision engine, risk engine, DB, report generator
├── src/
│   ├── pages/              # Dashboard, Video Monitoring, Hazard Center, Analytics, etc.
│   ├── components/hud/     # Real-time HUD widgets (worker tracker, radar, feeds)
│   ├── components/spatial/ # 3D site twin
│   ├── layouts/            # Workspace shell
│   ├── hooks/              # WebSocket client hook
│   └── services/           # API client
├── backend/                # FastAPI + YOLO vision microservice
│   └── app/                # vision/, services/, schemas/, database/
├── sample-data/            # Bundled demo videos
├── docs/                   # Model setup & deployment guides
└── metadata.json           # App metadata
```

## API Overview

| Endpoint | Method | Description |
|---|---|---|
| `/api/health` | GET | Server health check |
| `/api/analyze/upload` | POST | Upload video/image for analysis |
| `/api/analyze/use-sample` | POST | Start analysis on bundled sample footage |
| `/api/analyze/start` | POST | Start an analysis session |
| `/api/analyze/status/:sessionId` | GET | Session progress |
| `/api/analyze/results/:sessionId` | GET | Detected events & metrics |
| `/api/analyze/video/:sessionId` | GET | Annotated output video |
| `/api/evidence/:filename` | GET | Evidence frame images |
| `/ws` | WebSocket | Real-time analysis frame stream |
| `/api/dashboard/overview` | GET | Aggregated dashboard metrics |
| `/api/dashboard/analytics` | GET | Analytics time-series |
| `/api/alerts` | GET / PATCH | List & triage alerts |
| `/api/alerts/:alertId/explain` | POST | Gemini hazard explanation |
| `/api/workers` | GET | Tracked workers |
| `/api/sites` | GET / POST | Manage sites |
| `/api/zones` | GET / POST / DELETE | Restricted zone polygons |
| `/api/reports` | GET | List reports |
| `/api/reports/generate` | POST | Generate PDF/CSV report |
| `/api/reports/download/:reportId` | GET | Download report |
| `/api/sessions` | GET | Past analysis sessions |

## NPM Scripts

| Script | Description |
|---|---|
| `npm run dev` | Start dev server (`tsx server.ts`) on port 3000 |
| `npm run build` | Production Vite build |
| `npm start` | Start production server |
| `npm run preview` | Preview production build |
| `npm run lint` | TypeScript typecheck (`tsc --noEmit`) |

## Prototype Disclaimers

- The Risk Intelligence Score (missing helmet: 30 pts, missing vest: 20 pts, restricted-zone entry: 40 pts, simultaneous violations: +15 pts) is a prototype prioritization heuristic, **not** a scientifically validated accident prediction model.
- Automated visual monitoring **assists** safety supervisors and does not guarantee accident prevention.
- Worker tracking uses session-scoped visual IDs only — it is not personal identity recognition.
