import fs from 'fs';
import path from 'path';
import PDFDocument from 'pdfkit';
import type {
  AnalysisMode,
  ComplianceReport,
  HazardAlert,
  MonitoringSession,
  Site,
} from '../src/types/siteguard.ts';
import { RISK_METHODOLOGY_NOTICE, generateSafetyRecommendations } from './riskEngine.ts';

export async function generateCompliancePdfReport(params: {
  reportId: string;
  site: Site;
  sessions: MonitoringSession[];
  alerts: HazardAlert[];
  mode: AnalysisMode;
  executiveSummary?: string | null;
}): Promise<ComplianceReport> {
  const { reportId, site, sessions, alerts, mode, executiveSummary } = params;
  const filename = `siteguard_report_${reportId}.pdf`;
  const relPath = path.join('outputs', filename);
  const absPath = path.resolve(process.cwd(), relPath);

  fs.mkdirSync(path.dirname(absPath), { recursive: true });

  const totalWorkers = sessions.reduce((acc, s) => acc + (s.summary?.workers_detected ?? 0), 0);
  const compliantWorkers = sessions.reduce((acc, s) => acc + (s.summary?.compliant_workers ?? 0), 0);
  const ppeRate = totalWorkers > 0 ? Math.round((compliantWorkers / totalWorkers) * 100) : 100;

  const missingHelmet = alerts.filter((a) => a.category === 'missing_helmet' || a.category === 'multiple_violations').length;
  const missingVest = alerts.filter((a) => a.category === 'missing_vest' || a.category === 'multiple_violations').length;
  const restrictedZone = alerts.filter((a) => a.category === 'restricted_zone_entry' || a.category === 'multiple_violations').length;
  const machineryProximity = alerts.filter((a) => a.category === 'machinery_proximity').length;

  const sevCounts = {
    CRITICAL: alerts.filter((a) => a.severity === 'CRITICAL').length,
    HIGH: alerts.filter((a) => a.severity === 'HIGH').length,
    MEDIUM: alerts.filter((a) => a.severity === 'MEDIUM').length,
    LOW: alerts.filter((a) => a.severity === 'LOW').length,
  };

  const overallRisk =
    sevCounts.CRITICAL > 0
      ? 'CRITICAL'
      : sevCounts.HIGH > 0
        ? 'HIGH'
        : sevCounts.MEDIUM > 0
          ? 'MEDIUM'
          : 'LOW';

  const recommendations = generateSafetyRecommendations({
    missingHelmet,
    missingVest,
    restrictedZone,
    machineryProximity,
  });

  await new Promise<void>((resolve, reject) => {
    const doc = new PDFDocument({ margin: 48, size: 'A4' });
    const stream = fs.createWriteStream(absPath);
    doc.pipe(stream);

    // Header band
    doc.rect(0, 0, doc.page.width, 84).fill('#07111F');
    doc.fillColor('#22D3EE').fontSize(18).font('Helvetica-Bold').text('SITEGUARD AI', 48, 24);
    doc
      .fillColor('#CBD5E1')
      .fontSize(10)
      .font('Helvetica')
      .text('Construction Site Safety & PPE Compliance Report', 48, 48);

    doc
      .fillColor(mode === 'demo' ? '#FACC15' : '#22C55E')
      .fontSize(9)
      .font('Helvetica-Bold')
      .text(mode === 'demo' ? 'DATA MODE: DEMO SAMPLE' : 'DATA MODE: REAL ANALYSIS', 390, 32, {
        align: 'right',
        width: 155,
      });

    doc.moveDown(3);
    doc.fillColor('#0F172A').fontSize(14).font('Helvetica-Bold').text(site.site_name, 48, 104);
    doc
      .fillColor('#475569')
      .fontSize(10)
      .font('Helvetica')
      .text(`Location: ${site.location}   |   Generated: ${new Date().toISOString().replace('T', ' ').slice(0, 19)} UTC`, 48, 124);

    // KPI Grid
    const yKpi = 152;
    const kpis = [
      { label: 'Monitoring Sessions', value: String(sessions.length) },
      { label: 'Workers Detected', value: String(totalWorkers) },
      { label: 'PPE Compliance', value: `${ppeRate}%` },
      { label: 'Total Violations', value: String(alerts.length) },
    ];
    kpis.forEach((k, idx) => {
      const x = 48 + idx * 126;
      doc.rect(x, yKpi, 118, 54).fillAndStroke('#F8FAFC', '#CBD5E1');
      doc.fillColor('#64748B').fontSize(8).font('Helvetica').text(k.label, x + 10, yKpi + 10);
      doc.fillColor('#0F172A').fontSize(16).font('Helvetica-Bold').text(k.value, x + 10, yKpi + 26);
    });

    // Executive Summary (if Gemini explanation was provided)
    let cursorY = 226;
    if (executiveSummary) {
      doc.fillColor('#0F172A').fontSize(11).font('Helvetica-Bold').text('Executive Summary', 48, cursorY);
      cursorY += 16;
      doc.fillColor('#334155').fontSize(9.5).font('Helvetica').text(executiveSummary, 48, cursorY, {
        width: 498,
      });
      cursorY = doc.y + 14;
    }

    // Violation & Severity Breakdown
    doc.fillColor('#0F172A').fontSize(11).font('Helvetica-Bold').text('Violation Breakdown', 48, cursorY);
    cursorY += 16;
    doc
      .fillColor('#334155')
      .fontSize(9.5)
      .font('Helvetica')
      .text(
        `Missing Helmet: ${missingHelmet}   |   Missing Safety Vest: ${missingVest}   |   Restricted Zone Intrusion: ${restrictedZone}   |   Machinery Proximity: ${machineryProximity}`,
        48,
        cursorY,
      );
    cursorY += 20;

    doc.fillColor('#0F172A').fontSize(11).font('Helvetica-Bold').text('Severity Distribution', 48, cursorY);
    cursorY += 16;
    doc
      .fillColor('#334155')
      .fontSize(9.5)
      .font('Helvetica')
      .text(
        `CRITICAL: ${sevCounts.CRITICAL}   |   HIGH: ${sevCounts.HIGH}   |   MEDIUM: ${sevCounts.MEDIUM}   |   LOW: ${sevCounts.LOW}   |   Overall Risk Tier: ${overallRisk}`,
        48,
        cursorY,
      );
    cursorY += 24;

    // Recommendations
    doc.fillColor('#0F172A').fontSize(11).font('Helvetica-Bold').text('Recommended Corrective Actions', 48, cursorY);
    cursorY += 16;
    for (const rec of recommendations) {
      doc.fillColor('#334155').fontSize(9.5).font('Helvetica').text(`• ${rec}`, 52, cursorY, { width: 492 });
      cursorY = doc.y + 6;
    }

    // Evidence Thumbnails
    const evidenceAlerts = alerts.filter((a) => a.evidence_path).slice(0, 2);
    if (evidenceAlerts.length > 0 && cursorY < 620) {
      cursorY += 10;
      doc.fillColor('#0F172A').fontSize(11).font('Helvetica-Bold').text('Evidence Snapshots', 48, cursorY);
      cursorY += 16;

      let imgX = 48;
      for (const al of evidenceAlerts) {
        if (!al.evidence_path) continue;
        const candidate = al.evidence_path.startsWith('/api/evidence/')
          ? path.resolve(process.cwd(), 'data', 'evidence', path.basename(al.evidence_path))
          : path.resolve(process.cwd(), al.evidence_path.replace(/^\//, ''));
        if (fs.existsSync(candidate)) {
          try {
            doc.image(candidate, imgX, cursorY, { width: 235, height: 132 });
            doc
              .fillColor('#475569')
              .fontSize(8)
              .text(`${al.id} (${al.severity}) · ${al.timestamp.toFixed(1)}s`, imgX, cursorY + 136, {
                width: 235,
              });
            imgX += 255;
          } catch {
            // Skip unreadable thumbnail
          }
        }
      }
      cursorY += 160;
    }

    // Methodology Disclaimer
    doc
      .fillColor('#64748B')
      .fontSize(8)
      .font('Helvetica')
      .text(
        `${RISK_METHODOLOGY_NOTICE} Automated visual monitoring supports safety supervision and does not replace certified site safety inspections or guarantee accident prevention.`,
        48,
        Math.min(cursorY + 12, 748),
        { width: 498 },
      );

    doc.end();
    stream.on('finish', resolve);
    stream.on('error', reject);
  });

  return {
    id: reportId,
    site_id: site.id,
    session_id: sessions[0]?.id ?? null,
    report_path: relPath,
    generated_at: new Date().toISOString(),
    title: `${site.site_name} Safety Compliance Report`,
    mode,
    summary_metrics: {
      total_sessions: sessions.length,
      total_workers: totalWorkers,
      ppe_compliance_rate: ppeRate,
      total_violations: alerts.length,
      risk_level: overallRisk,
    },
  };
}
