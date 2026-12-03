from pathlib import Path
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    APP_NAME: str = "SITEGUARD AI Backend"
    API_PREFIX: str = "/api"
    CORS_ORIGINS: str = "http://localhost:3000,http://localhost:5173"
    DATABASE_URL: str = "sqlite:///./siteguard.db"

    # Computer Vision Model Configuration
    # Standard COCO weights only detect 'person' and do not include 'helmet' or 'safety_vest'.
    # Point YOLO_PPE_MODEL_PATH to custom PPE-trained YOLOv8 weights (e.g. Roboflow Construction-PPE).
    YOLO_PPE_MODEL_PATH: str = "./models/ppe_yolov8m.pt"
    YOLO_CONFIDENCE: float = 0.55
    SAMPLE_FPS: float = 1.0

    # Storage & Limits
    UPLOAD_DIR: Path = Path("uploads")
    OUTPUT_DIR: Path = Path("outputs")
    EVIDENCE_DIR: Path = Path("evidence")
    MAX_UPLOAD_MB: int = 150

    # Optional Gemini API key for summarizing already-detected hazards
    GEMINI_API_KEY: str = ""

    class Config:
        env_file = ".env"
        extra = "ignore"


settings = Settings()
for directory in (settings.UPLOAD_DIR, settings.OUTPUT_DIR, settings.EVIDENCE_DIR):
    directory.mkdir(parents=True, exist_ok=True)
