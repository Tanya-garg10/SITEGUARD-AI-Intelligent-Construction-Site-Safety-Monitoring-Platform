from typing import Dict, List


def score_hazard_event(
    missing_helmet: bool,
    missing_vest: bool,
    in_restricted_zone: bool,
) -> Dict:
    """
    Prototype risk-prioritization score (not a scientifically validated accident prediction model).
    """
    points = 0
    categories: List[str] = []
    if missing_helmet:
        points += 30
        categories.append("missing_helmet")
    if missing_vest:
        points += 20
        categories.append("missing_vest")
    if in_restricted_zone:
        points += 40
        categories.append("restricted_zone_entry")
    if len(categories) > 1:
        points += 15

    capped = min(100, points)
    if capped >= 75:
        severity = "CRITICAL"
    elif capped >= 50:
        severity = "HIGH"
    elif capped >= 25:
        severity = "MEDIUM"
    else:
        severity = "LOW"

    return {"score": capped, "severity": severity, "categories": categories}
