from typing import List, Literal, Optional
from pydantic import BaseModel, Field


class Point2D(BaseModel):
    x: float = Field(..., ge=0.0, le=1.0)
    y: float = Field(..., ge=0.0, le=1.0)


class AnalyzeStartRequest(BaseModel):
    session_id: str
    mode: Literal["real", "demo"] = "real"
    model_id: str = "ppe_yolov8m"
    confidence_threshold: float = Field(0.55, ge=0.25, le=0.95)
    site_id: Optional[str] = None


class AlertStatusPatch(BaseModel):
    status: Literal["new", "acknowledged", "resolved"]


class SiteCreateRequest(BaseModel):
    site_name: str = Field(..., min_length=2, max_length=160)
    location: str = Field(..., min_length=2, max_length=160)
    description: str = ""


class ZoneCreateRequest(BaseModel):
    site_id: str
    zone_name: str = Field(..., min_length=2, max_length=160)
    polygon_coordinates: List[Point2D] = Field(..., min_length=3)
    severity: Literal["LOW", "MEDIUM", "HIGH", "CRITICAL"] = "HIGH"


class ReportGenerateRequest(BaseModel):
    site_id: Optional[str] = None
    mode: Literal["real", "demo"] = "real"
