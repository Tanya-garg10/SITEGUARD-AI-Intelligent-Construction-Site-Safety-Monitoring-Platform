# SITEGUARD AI

**Hazards ko accidents banne se pehle dekho.**

SITEGUARD AI ek AI-powered construction site safety monitoring platform hai, jo **LaunchPad Hacks 2026** ke liye banaya gaya hai. Ye construction site ki video footage ko analyze karke PPE compliance checks, restricted-zone intrusion alerts, worker tracking, safety analytics, aur downloadable PDF/CSV compliance reports generate karta hai.

---

## Features

- **AI Video Monitoring** — MP4/AVI/MOV/WebM/JPG/PNG footage upload karo, confidence thresholds tune karo, WebSockets ke through real-time frame progress dekho, bounding boxes inspect karo, aur annotated video download karo.
- **PPE Association Engine** — Detect kiye gaye `helmet` aur `safety_vest` objects ko head aur torso geometry ke through har `person` bounding box se jodta hai, low-confidence predictions filter karta hai.
- **Restricted Zone Polygons** — Site camera views pe multi-vertex exclusion zones draw karo aur center-bottom ground-contact coordinates (`ray-casting` point-in-polygon) se worker entry detect karo.
- **Worker Monitoring** — Session-scoped visual tracking IDs (`TRK-*`), PPE compliance state, aur violation counts dikhata hai — personal identity recognition claim nahi karta.
- **Hazard Center** — Alerts ko triage karo (`New` → `Acknowledged` → `Resolved`) captured evidence frames aur optional Gemini hazard summaries ke saath.
- **Safety Analytics & Compliance Reports** — Site/date ke hisaab se metrics filter karo, CSV violation logs export karo, aur downloadable PDF compliance reports generate karo.
- **3D Site Twin** — Three.js se interactive 3D visualization of monitored site, zones, workers, aur live hazard state.
- **Strict Real vs. Demo Mode Separation** — Real Analysis metrics aur Demo Mode sample records strictly isolated hain.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4 |
| Visualization | Three.js (3D site twin), Recharts (analytics), Motion (animations) |
| Server | Node.js + Express + `ws` WebSockets (`server.ts`) |
| Vision Backend | Python FastAPI + Ultralytics YOLO (`backend/`) |
| AI | Google Gemini (`@google/genai`) hazard explanations ke liye |
| Reports | PDFKit (PDF), CSV exports |
| Storage | Multer uploads, local session/evidence storage |

---

## Quick Start

### Requirements

- Node.js 20+ (project `tsx` use karta hai TypeScript directly run karne ke liye)
- Python 3.10+ (sirf YOLO vision backend ke liye chahiye)
- Optional: Gemini API key AI hazard summaries ke liye

### Step 1 — App install karke run karo

```bash
npm install
npm run dev
```

Browser mein kholo: `http://localhost:3000`

### Step 2 — Environment variables

`.env.example` ko copy karke `.env` banao aur configure karo:

| Variable | Description |
|---|---|
| `GEMINI_API_KEY` | Gemini API key hazard summaries ke liye (optional — bina iske bhi Demo Mode chalega) |
| `APP_URL` | Deployed app ka public URL |
| `MAX_UPLOAD_MB` | Max video upload size (default `150`) |
| `CONFIDENCE_THRESHOLD` | Detection confidence threshold (default `0.55`) |
| `YOLO_PPE_MODEL_PATH` | Custom PPE weights ka path (default `./models/ppe_yolov8m.pt`) |
| `YOLO_CONFIDENCE` | YOLO confidence threshold |
| `CORS_ORIGINS` | Allowed CORS origins |

### Step 3 — Demo Mode

Koi API key ya Python backend nahi chahiye — **Demo Mode** use karke bundled sample footage (`sample-data/`) aur pre-generated records explore karo.

---

## Python FastAPI + Ultralytics YOLO Backend

Real computer-vision analysis uploaded footage pe chalane ke liye:

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Interactive Swagger docs: `http://localhost:8000/docs`

Custom PPE weights aur class mappings ke liye [`docs/MODEL_SETUP.md`](docs/MODEL_SETUP.md) dekho, aur Vercel + Render deployment ke liye [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

---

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

---

## API Overview

| Endpoint | Method | Description |
|---|---|---|
| `/api/health` | GET | Server health check |
| `/api/analyze/upload` | POST | Analysis ke liye video/image upload |
| `/api/analyze/use-sample` | POST | Bundled sample footage pe analysis start |
| `/api/analyze/start` | POST | Analysis session start |
| `/api/analyze/status/:sessionId` | GET | Session progress |
| `/api/analyze/results/:sessionId` | GET | Detected events & metrics |
| `/api/analyze/video/:sessionId` | GET | Annotated output video |
| `/api/evidence/:filename` | GET | Evidence frame images |
| `/ws` | WebSocket | Real-time analysis frame stream |
| `/api/dashboard/overview` | GET | Aggregated dashboard metrics |
| `/api/dashboard/analytics` | GET | Analytics time-series |
| `/api/alerts` | GET / PATCH | Alerts list & triage |
| `/api/alerts/:alertId/explain` | POST | Gemini hazard explanation |
| `/api/workers` | GET | Tracked workers |
| `/api/sites` | GET / POST | Sites manage karo |
| `/api/zones` | GET / POST / DELETE | Restricted zone polygons |
| `/api/reports` | GET | Reports list |
| `/api/reports/generate` | POST | PDF/CSV report generate |
| `/api/reports/download/:reportId` | GET | Report download |
| `/api/sessions` | GET | Past analysis sessions |

---

## NPM Scripts

| Script | Description |
|---|---|
| `npm run dev` | Dev server start (`tsx server.ts`) port 3000 pe |
| `npm run build` | Production Vite build |
| `npm start` | Production server start |
| `npm run preview` | Production build preview |
| `npm run lint` | TypeScript typecheck (`tsc --noEmit`) |

---

## Important Disclaimers

- Risk Intelligence Score (missing helmet: 30 pts, missing vest: 20 pts, restricted-zone entry: 40 pts, simultaneous violations: +15 pts) ek **prototype prioritization heuristic** hai — scientifically validated accident prediction model **nahi** hai.
- Automated visual monitoring safety supervisors ki **madad** karta hai, accident prevention guarantee nahi karta.
- Worker tracking sirf session-scoped visual IDs use karta hai — personal identity recognition **nahi** hai.
