"""
Memory-efficient streaming OpenCV video processor.
Reads frames sequentially via cv2.VideoCapture without buffering the entire video into RAM.
"""

from pathlib import Path
from typing import Callable, Dict, List, Optional
import cv2
from app.vision.ppe_detector import PPEDetector
from app.vision.zone_detector import get_ground_contact_point, is_point_in_polygon


def process_video_stream(
    input_path: Path,
    output_path: Path,
    detector: PPEDetector,
    zones: List[Dict],
    confidence_threshold: float,
    on_progress: Optional[Callable[[int, int], None]] = None,
) -> Dict:
    cap = cv2.VideoCapture(str(input_path))
    if not cap.isOpened():
        raise RuntimeError(f"Failed to open video file: {input_path}")

    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)) or 1280
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT)) or 720
    fps = cap.get(cv2.CAP_PROP_FPS) or 25.0
    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT)) or 1

    fourcc = cv2.VideoWriter_fourcc(*"mp4v")
    writer = cv2.VideoWriter(str(output_path), fourcc, fps, (width, height))

    frame_idx = 0
    events: List[Dict] = []

    try:
        while True:
            ret, frame = cap.read()
            if not ret:
                break

            frame_idx += 1
            timestamp = round(frame_idx / fps, 2)

            # Draw active restricted zones on every frame
            for z in zones:
                pts = [
                    (int(p["x"] * width), int(p["y"] * height))
                    for p in z.get("polygon_coordinates", [])
                ]
                if len(pts) >= 3:
                    for i in range(len(pts)):
                        cv2.line(frame, pts[i], pts[(i + 1) % len(pts)], (0, 215, 255), 2)

            detections = detector.detect_and_track_frame(frame, width, height)
            workers = detector.associate_ppe(detections, confidence_threshold)

            for w in workers:
                x1, y1, x2, y2 = w["bbox"]
                px1, py1, px2, py2 = int(x1 * width), int(y1 * height), int(x2 * width), int(y2 * height)
                ground = get_ground_contact_point(w["bbox"])
                violated_zones = [
                    z["zone_name"]
                    for z in zones
                    if is_point_in_polygon(ground, z.get("polygon_coordinates", []))
                ]
                has_violation = (not w["has_helmet"]) or (not w["has_vest"]) or bool(violated_zones)
                color = (0, 0, 235) if has_violation else (40, 200, 60)

                cv2.rectangle(frame, (px1, py1), (px2, py2), color, 2)
                label = f"{w['tracking_id'] or 'WRK'} {'VIOLATION' if has_violation else 'PPE OK'}"
                cv2.putText(
                    frame,
                    label,
                    (px1, max(18, py1 - 8)),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    0.55,
                    color,
                    2,
                )

                if has_violation:
                    events.append(
                        {
                            "frame_index": frame_idx,
                            "timestamp": timestamp,
                            "tracking_id": w["tracking_id"],
                            "confidence": round(w["confidence"], 3),
                            "has_helmet": w["has_helmet"],
                            "has_vest": w["has_vest"],
                            "zones": violated_zones,
                        }
                    )

            writer.write(frame)
            if on_progress and frame_idx % 10 == 0:
                on_progress(frame_idx, total_frames)
    finally:
        cap.release()
        writer.release()

    return {"frames_processed": frame_idx, "events": events}
