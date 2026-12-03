# Deployment Instructions

## 1. Integrated Full-Stack Deployment (Node.js + Express + Vite)
Build the frontend bundle and launch the unified server on port `3000`:
```bash
npm install
npm run build
npm start
```
Set environment variables:
- `GEMINI_API_KEY`: Required for Real Analysis vision detection and optional hazard explanations.
- `MAX_UPLOAD_MB`: Upload size ceiling (default `150`).
- `CONFIDENCE_THRESHOLD`: Default detection threshold (`0.55`).

## 2. Split Deployment (Vercel Frontend + Render Python FastAPI Backend)

### Backend on Render (Python 3.11)
1. Root directory: `backend/`
2. Build command:
   ```bash
   pip install -r requirements.txt
   ```
3. Start command:
   ```bash
   uvicorn app.main:app --host 0.0.0.0 --port $PORT
   ```
4. Environment variables:
   - `YOLO_PPE_MODEL_PATH=./models/ppe_yolov8m.pt`
   - `YOLO_CONFIDENCE=0.55`
   - `CORS_ORIGINS=https://your-vercel-domain.vercel.app`
   - `DATABASE_URL=sqlite:///./siteguard.db` (or PostgreSQL connection string)

### Frontend on Vercel
1. Build command: `npm run build`
2. Output directory: `dist`
3. Configure API rewrite / proxy to your Render backend URL.
