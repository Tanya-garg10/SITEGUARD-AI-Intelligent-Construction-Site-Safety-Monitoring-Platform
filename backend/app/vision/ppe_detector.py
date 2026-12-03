"""
PPE Detection & Geometric Association Engine using Ultralytics YOLO.

Class Mappings (documented for custom PPE weights):
  Expected PPE-trained model classes (configurable via CLASS_MAP):
    - person / worker -> "person"
    - helmet / hardhat -> "helmet"
    - vest / safety_vest / high_vis_vest -> "safety_vest"
    - no_helmet / no-hardhat -> "no_helmet" (explicit violation class if trained)
    - no_vest / no-safety-vest -> "no_vest" (explicit violation class if trained)
"""

from dataclasses import dataclass
from pathlib import Path
from typing import Dict, List, Optional, Tuple
import numpy as np

try:
    from ultralytics import YOLO
except ImportError:  # pragma: no cover
    YOLO = None


DEFAULT_CLASS_MAP: Dict[str, str] = {
    "person": "person",
    "worker": "person",
    "helmet": "helmet",
    "hardhat": "helmet",
    "safety_helmet": "helmet",
    "vest": "safety_vest",
    "safety_vest": "safety_vest",
    "safety vest": "safety_vest",
    "no-hardhat": "no_helmet",
    "no_helmet": "no_helmet",
    "no-safety vest": "no_vest",
    "no_vest": "no_vest",
}


@dataclass
class BoxDetection:
    class_name: str
    confidence: float
    bbox: Tuple[float, float, float, float]  # normalized x1, y1, x2, y2
    tracking_id: Optional[str] = None


def box_center(b: Tuple[float, float, float, float]) -> Tuple[float, float]:
    return ((b[0] + b[2]) / 2.0, (b[1] + b[3]) / 2.0)


def compute_iou(a: Tuple[float, float, float, float], b: Tuple[float, float, float, float]) -> float:
    xa, ya = max(a[0], b[0]), max(a[1], b[1])
    xb, yb = min(a[2], b[2]), min(a[3], b[3])
    inter = max(0.0, xb - xa) * max(0.0, yb - ya)
    area_a = max(0.0, a[2] - a[0]) * max(0.0, a[3] - a[1])
    area_b = max(0.0, b[2] - b[0]) * max(0.0, b[3] - b[1])
    denom = area_a + area_b - inter
    return inter / denom if denom > 0 else 0.0


class PPEDetector:
    def __init__(self, weights_path: str, confidence_threshold: float = 0.55):
        self.weights_path = Path(weights_path)
        self.confidence_threshold = confidence_threshold
        self.model = None
        if YOLO is not None and self.weights_path.exists():
            self.model = YOLO(str(self.weights_path))

    @property
    def is_ready(self) -> bool:
        return self.model is not None

    def detect_and_track_frame(
        self, frame_bgr: np.ndarray, width: int, height: int
    ) -> List[BoxDetection]:
        if self.model is None:
            raise RuntimeError(
                f"PPE YOLO weights not found at '{self.weights_path}'. "
                "See docs/MODEL_SETUP.md or enable Demo Mode."
            )

        # Use Ultralytics built-in ByteTrack / BoT-SORT tracker for session-scoped tracking IDs
        results = self.model.track(
            frame_bgr,
            persist=True,
            conf=self.confidence_threshold,
            verbose=False,
        )
        detections: List[BoxDetection] = []
        if not results:
            return detections

        res = results[0]
        names = res.names or {}
        if res.boxes is None:
            return detections

        for box in res.boxes:
            cls_idx = int(box.cls.item())
            raw_label = str(names.get(cls_idx, "")).lower().strip()
            mapped = DEFAULT_CLASS_MAP.get(raw_label)
            if not mapped:
                continue

            conf = float(box.conf.item())
            x1, y1, x2, y2 = box.xyxy[0].tolist()
            norm_box = (
                max(0.0, min(1.0, x1 / width)),
                max(0.0, min(1.0, y1 / height)),
                max(0.0, min(1.0, x2 / width)),
                max(0.0, min(1.0, y2 / height)),
            )
            trk_id = (
                f"TRK-{int(box.id.item()):03d}"
                if box.id is not None and mapped == "person"
                else None
            )
            detections.append(
                BoxDetection(
                    class_name=mapped,
                    confidence=conf,
                    bbox=norm_box,
                    tracking_id=trk_id,
                )
            )
        return detections

    def associate_ppe(
        self, detections: List[BoxDetection], min_person_conf: float
    ) -> List[dict]:
        """
        Associates detected helmets and vests with each tracked worker using
        head (top 40%) and torso (15%-78%) bounding-box geometry.
        """
        persons = [d for d in detections if d.class_name == "person" and d.confidence >= min_person_conf]
        helmets = [d for d in detections if d.class_name == "helmet"]
        vests = [d for d in detections if d.class_name == "safety_vest"]

        worker_states = []
        for p in persons:
            x1, y1, x2, y2 = p.bbox
            w, h = x2 - x1, y2 - y1
            head_box = (max(0.0, x1 - 0.15 * w), max(0.0, y1 - 0.12 * h), min(1.0, x2 + 0.15 * w), min(1.0, y1 + 0.40 * h))
            torso_box = (max(0.0, x1 - 0.08 * w), min(1.0, y1 + 0.15 * h), min(1.0, x2 + 0.08 * w), min(1.0, y1 + 0.78 * h))

            has_helmet = any(
                (head_box[0] <= box_center(hm.bbox)[0] <= head_box[2] and head_box[1] <= box_center(hm.bbox)[1] <= head_box[3])
                or compute_iou(head_box, hm.bbox) > 0.08
                for hm in helmets
            )
            has_vest = any(
                (torso_box[0] <= box_center(vs.bbox)[0] <= torso_box[2] and torso_box[1] <= box_center(vs.bbox)[1] <= torso_box[3])
                or compute_iou(torso_box, vs.bbox) > 0.12
                for vs in vests
            )
            worker_states.append(
                {
                    "tracking_id": p.tracking_id,
                    "confidence": p.confidence,
                    "bbox": p.bbox,
                    "has_helmet": has_helmet,
                    "has_vest": has_vest,
                }
            )
        return worker_states
