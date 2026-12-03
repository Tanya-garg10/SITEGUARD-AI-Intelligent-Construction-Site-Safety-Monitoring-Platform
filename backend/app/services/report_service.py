from datetime import datetime, timezone
from pathlib import Path
from typing import List
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas


def generate_pdf_report(
    output_path: Path,
    site_name: str,
    total_sessions: int,
    total_workers: int,
    compliance_rate: int,
    alerts: List[dict],
) -> None:
    c = canvas.Canvas(str(output_path), pagesize=A4)
    _, height = A4

    c.setFillColorRGB(0.03, 0.07, 0.12)
    c.rect(0, height - 80, 600, 80, fill=1, stroke=0)
    c.setFillColorRGB(0.13, 0.83, 0.93)
    c.setFont("Helvetica-Bold", 16)
    c.drawString(40, height - 38, "SITEGUARD AI — Safety Compliance Report")
    c.setFillColorRGB(0.85, 0.9, 0.95)
    c.setFont("Helvetica", 10)
    c.drawString(40, height - 58, f"Site: {site_name}  |  Generated: {datetime.now(timezone.utc).isoformat()}")

    c.setFillColorRGB(0.1, 0.14, 0.2)
    c.setFont("Helvetica-Bold", 11)
    c.drawString(40, height - 115, f"Monitoring Sessions: {total_sessions}   |   Workers Detected: {total_workers}   |   PPE Compliance: {compliance_rate}%")

    y = height - 150
    c.setFont("Helvetica-Bold", 11)
    c.drawString(40, y, f"Recorded Violations ({len(alerts)})")
    y -= 20
    c.setFont("Helvetica", 9)
    for al in alerts[:20]:
        c.drawString(45, y, f"[{al.get('severity')}] {al.get('timestamp')}s — {al.get('description', '')[:88]}")
        y -= 15
        if y < 60:
            c.showPage()
            y = height - 50

    c.save()
