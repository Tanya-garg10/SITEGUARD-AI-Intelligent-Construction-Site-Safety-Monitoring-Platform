from typing import Dict, List, Tuple


def get_ground_contact_point(bbox: Tuple[float, float, float, float]) -> Tuple[float, float]:
    """Center-bottom point of a detected worker bounding box."""
    x1, _, x2, y2 = bbox
    return ((x1 + x2) / 2.0, y2)


def is_point_in_polygon(point: Tuple[float, float], polygon: List[Dict[str, float]]) -> bool:
    if len(polygon) < 3:
        return False
    px, py = point
    inside = False
    j = len(polygon) - 1
    for i in range(len(polygon)):
        xi, yi = polygon[i]["x"], polygon[i]["y"]
        xj, yj = polygon[j]["x"], polygon[j]["y"]
        intersect = ((yi > py) != (yj > py)) and (
            px < (xj - xi) * (py - yi) / ((yj - yi) + 1e-9) + xi
        )
        if intersect:
            inside = not inside
        j = i
    return inside
