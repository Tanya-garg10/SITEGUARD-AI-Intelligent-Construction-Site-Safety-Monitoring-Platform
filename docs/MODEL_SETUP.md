# PPE Model Setup & Class Mappings

## Important Limitation of Standard COCO Models
Standard Ultralytics COCO weights (`yolov8n.pt`, `yolov8m.pt`) only detect `person` and machinery classes — they **do not** detect `helmet`, `safety_vest`, `no_helmet`, or `no_vest`.

For PPE compliance detection in the Python FastAPI + YOLO backend (`backend/app/vision/ppe_detector.py`), configure custom PPE-trained weights via `YOLO_PPE_MODEL_PATH`.

## Recommended PPE Datasets & Weights
1. **Construction Site Safety (Roboflow Universe)** — classes: `Hardhat`, `NO-Hardhat`, `Safety Vest`, `NO-Safety Vest`, `Person`, `Machinery`.
2. **SHEL5K / Hardhat-Vest YOLOv8 Weights** — train or export `best.pt` to `backend/models/ppe_yolov8m.pt`.

## Class Mapping Table
`backend/app/vision/ppe_detector.py` normalizes model labels via `DEFAULT_CLASS_MAP`:

| Raw Model Label | Normalized Class | Role in Compliance Engine |
|---|---|---|
| `person`, `worker` | `person` | Worker bounding box + ByteTrack tracking ID |
| `helmet`, `hardhat`, `safety_helmet` | `helmet` | Associated against top 40% head region |
| `vest`, `safety_vest`, `safety vest` | `safety_vest` | Associated against 15%–78% torso region |
| `no-hardhat`, `no_helmet` | `no_helmet` | Explicit missing-helmet violation signal |
| `no-safety vest`, `no_vest` | `no_vest` | Explicit missing-vest violation signal |

## Integrated Preview Runtime (Node.js + FFmpeg + Gemini Vision)
When running the integrated full-stack app (`npm run dev`), `server/visionEngine.ts` extracts sampled frames via `ffmpeg` and runs structured object bounding-box detection (`person`, `helmet`, `safety_vest`, `machinery`) through server-side `GEMINI_API_KEY`, followed by deterministic geometric PPE association, IoU worker tracking, and ray-casting restricted-zone evaluation.
