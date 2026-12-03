import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import http from 'http';
import multer from 'multer';
import path from 'path';
import { WebSocket, WebSocketServer } from 'ws';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import type {
  AnalysisMode,
  DashboardOverview,
  MonitoringSession,
  RestrictedZone,
  SeverityLevel,
  Site,
  WorkerRecord,
} from './src/types/siteguard.ts';
import { db } from './server/db.ts';
import {
  RISK_METHODOLOGY_NOTICE,
  generateSafetyRecommendations,
  mapScoreToSeverity,
} from './server/riskEngine.ts';
import {
  probeMediaMetadata,
  runDemoPlaybackAnalysis,
  runRealVideoAnalysis,
} from './server/visionEngine.ts';
import { generateCompliancePdfReport } from './server/reportGenerator.ts';

const PORT = Number(process.env.PORT) || 3000;
const MAX_UPLOAD_MB = Number(process.env.MAX_UPLOAD_MB) || 150;
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
const OUTPUTS_DIR = path.resolve(process.cwd(), 'outputs');
const EVIDENCE_DIR = path.resolve(process.cwd(), 'data', 'evidence');
const SAMPLE_DIR = path.resolve(process.cwd(), 'sample-data');

const ALLOWED_EXTENSIONS = new Set(['.mp4', '.avi', '.mov', '.mkv', '.webm', '.jpg', '.jpeg', '.png']);

function sanitizeFilename(name: string): string {
  const base = path.basename(name).replace(/[^a-zA-Z0-9._-]/g, '_');
  return base.slice(0, 120) || `upload_${Date.now()}.mp4`;
}

function isPathInside(targetPath: string, baseDir: string): boolean {
  const resolvedTarget = path.resolve(targetPath);
  const resolvedBase = path.resolve(baseDir);
  return resolvedTarget === resolvedBase || resolvedTarget.startsWith(resolvedBase + path.sep);
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const safe = sanitizeFilename(file.originalname);
    cb(null, `${Date.now()}_${safe}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_UPLOAD_MB * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      cb(
        new Error(
          `Unsupported file format "${ext}". Allowed formats: ${Array.from(ALLOWED_EXTENSIONS).join(', ')}`,
        ),
      );
      return;
    }
    cb(null, true);
  },
});

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  // CORS middleware constrained by env
  const allowedOrigin = process.env.CORS_ORIGINS || '*';
  app.use((req, res, next) => {
    if (allowedOrigin === '*') {
      res.setHeader('Access-Control-Allow-Origin', '*');
    } else if (req.headers.origin && allowedOrigin.split(',').includes(req.headers.origin)) {
      res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  const broadcastWs = (event: Record<string, unknown>) => {
    const data = JSON.stringify(event);
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(data);
      }
    }
  };

  // Health & config info
  app.get('/api/health', (_req, res) => {
    const hasGemini = Boolean(
      process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY',
    );
    res.json({
      status: 'ok',
      engine: 'siteguard-node-cv-bridge',
      vision_provider_configured: hasGemini,
      max_upload_mb: MAX_UPLOAD_MB,
      risk_methodology_notice: RISK_METHODOLOGY_NOTICE,
    });
  });

  // Upload media for real analysis
  app.post('/api/analyze/upload', (req, res) => {
    upload.single('file')(req, res, async (err) => {
      if (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Upload failed' });
        return;
      }
      if (!req.file) {
        res.status(400).json({ error: 'No video or image file was provided under field "file".' });
        return;
      }

      const siteId = String(req.body?.site_id || db.getSites()[0]?.id || 'site-north-tower');
      const metadata = await probeMediaMetadata(req.file.path);
      const sessionId = `sess-${Date.now().toString(36)}`;
      const relPath = path.relative(process.cwd(), req.file.path);

      const session: MonitoringSession = {
        id: sessionId,
        site_id: siteId,
        filename: req.file.filename,
        original_name: req.file.originalname,
        start_time: new Date().toISOString(),
        end_time: null,
        status: 'uploaded',
        mode: 'real',
        model_id: 'gemini-4-hydrogen-ppe-cv',
        confidence_threshold: Number(process.env.CONFIDENCE_THRESHOLD) || 0.55,
        video_path: relPath,
        output_video_path: null,
        duration_sec: metadata.duration_sec,
        width: metadata.width,
        height: metadata.height,
        fps: metadata.fps,
        frames_processed: 0,
        total_frames: Math.min(6, Math.max(1, Math.round(metadata.duration_sec))),
        progress: 0,
        error_message: null,
        summary: null,
      };
      db.upsertSession(session);
      res.status(201).json({ session });
    });
  });

  // Load built-in sample footage into a real or demo session
  app.post('/api/analyze/use-sample', async (req, res) => {
    const sampleName =
      req.body?.sample === 'crane' ? 'site_demo_crane.mp4' : 'site_demo_scaffolding.mp4';
    const samplePath = path.join(SAMPLE_DIR, sampleName);
    if (!fs.existsSync(samplePath)) {
      res.status(404).json({ error: 'Sample video file not found.' });
      return;
    }

    const mode: AnalysisMode = req.body?.mode === 'demo' ? 'demo' : 'real';
    const siteId = String(
      req.body?.site_id || (req.body?.sample === 'crane' ? 'site-west-yard' : 'site-north-tower'),
    );
    const metadata = await probeMediaMetadata(samplePath);
    const sessionId = `${mode === 'demo' ? 'demo' : 'sess'}-${Date.now().toString(36)}`;

    const session: MonitoringSession = {
      id: sessionId,
      site_id: siteId,
      filename: sampleName,
      original_name: sampleName,
      start_time: new Date().toISOString(),
      end_time: null,
      status: 'uploaded',
      mode,
      model_id: mode === 'demo' ? 'ppe-yolov8m-demo-sample' : 'gemini-4-hydrogen-ppe-cv',
      confidence_threshold: Number(process.env.CONFIDENCE_THRESHOLD) || 0.55,
      video_path: path.relative(process.cwd(), samplePath),
      output_video_path: mode === 'demo' ? 'sample-data/site_demo_annotated.mp4' : null,
      duration_sec: metadata.duration_sec,
      width: metadata.width,
      height: metadata.height,
      fps: metadata.fps,
      frames_processed: 0,
      total_frames: 6,
      progress: 0,
      error_message: null,
      summary: null,
    };
    db.upsertSession(session);
    res.status(201).json({ session });
  });

  // Start analysis job
  app.post('/api/analyze/start', async (req, res) => {
    const { session_id, model_id, confidence_threshold, mode, site_id } = req.body ?? {};
    if (!session_id) {
      res.status(400).json({ error: 'session_id is required.' });
      return;
    }

    const session = db.getSessionById(String(session_id));
    if (!session) {
      res.status(404).json({ error: 'Monitoring session not found.' });
      return;
    }

    const targetMode: AnalysisMode = mode === 'demo' ? 'demo' : session.mode;
    const updated: MonitoringSession = {
      ...session,
      mode: targetMode,
      site_id: site_id ? String(site_id) : session.site_id,
      model_id: model_id ? String(model_id) : session.model_id,
      confidence_threshold:
        typeof confidence_threshold === 'number'
          ? Math.max(0.25, Math.min(0.95, confidence_threshold))
          : session.confidence_threshold,
      status: 'queued',
      progress: 2,
      error_message: null,
    };
    db.upsertSession(updated);

    const zones = db.getZones(updated.site_id);

    // Launch background async pipeline
    setImmediate(() => {
      if (targetMode === 'demo') {
        void runDemoPlaybackAnalysis(updated, broadcastWs);
      } else {
        void runRealVideoAnalysis(updated, zones, broadcastWs);
      }
    });

    res.json({ session: updated, message: 'Analysis started' });
  });

  app.get('/api/analyze/status/:sessionId', (req, res) => {
    const session = db.getSessionById(req.params.sessionId);
    if (!session) {
      res.status(404).json({ error: 'Session not found' });
      return;
    }
    res.json({ session });
  });

  app.get('/api/analyze/results/:sessionId', (req, res) => {
    const session = db.getSessionById(req.params.sessionId);
    if (!session) {
      res.status(404).json({ error: 'Session not found' });
      return;
    }
    const detections = db.getDetections({ sessionId: session.id });
    const alerts = db.getAlerts().filter((a) => a.session_id === session.id);
    const zones = db.getZones(session.site_id);
    res.json({ session, detections, alerts, zones });
  });

  app.get('/api/analyze/video/:sessionId', (req, res) => {
    const session = db.getSessionById(req.params.sessionId);
    if (!session) {
      res.status(404).json({ error: 'Session not found' });
      return;
    }
    const variant = req.query.variant === 'original' ? 'original' : 'annotated';
    const relTarget =
      variant === 'annotated' && session.output_video_path
        ? session.output_video_path
        : session.video_path;
    const absTarget = path.resolve(process.cwd(), relTarget);

    if (
      !isPathInside(absTarget, UPLOADS_DIR) &&
      !isPathInside(absTarget, OUTPUTS_DIR) &&
      !isPathInside(absTarget, SAMPLE_DIR)
    ) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }
    if (!fs.existsSync(absTarget)) {
      res.status(404).json({ error: 'Video file not found on disk' });
      return;
    }

    if (req.query.download === '1') {
      res.download(absTarget, `siteguard_${session.id}_${path.basename(absTarget)}`);
      return;
    }

    const stat = fs.statSync(absTarget);
    const ext = path.extname(absTarget).toLowerCase();
    const contentType =
      ext === '.jpg' || ext === '.jpeg'
        ? 'image/jpeg'
        : ext === '.png'
          ? 'image/png'
          : ext === '.webm'
            ? 'video/webm'
            : 'video/mp4';

    const range = req.headers.range;
    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;
      const chunkSize = end - start + 1;
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${stat.size}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunkSize,
        'Content-Type': contentType,
      });
      fs.createReadStream(absTarget, { start, end }).pipe(res);
    } else {
      res.writeHead(200, {
        'Content-Length': stat.size,
        'Content-Type': contentType,
      });
      fs.createReadStream(absTarget).pipe(res);
    }
  });

  app.get('/api/evidence/:filename', (req, res) => {
    const safeName = path.basename(req.params.filename);
    const absPath = path.resolve(EVIDENCE_DIR, safeName);
    if (!isPathInside(absPath, EVIDENCE_DIR) || !fs.existsSync(absPath)) {
      res.status(404).json({ error: 'Evidence image not found' });
      return;
    }
    res.sendFile(absPath);
  });

  // Dashboard Overview
  app.get('/api/dashboard/overview', (req, res) => {
    const modeParam = (req.query.mode as AnalysisMode | 'all' | undefined) || 'all';
    const sessions = db.getSessions(modeParam).filter((s) => s.status === 'completed');
    const alerts = db.getAlerts({ mode: modeParam });
    const detections = db.getDetections({ mode: modeParam });

    const personTracks = new Set(
      detections.filter((d) => d.class_name === 'person').map((d) => `${d.session_id}:${d.tracking_id ?? d.id}`),
    );
    const totalWorkers =
      personTracks.size ||
      sessions.reduce((acc, s) => acc + (s.summary?.workers_detected ?? 0), 0);

    const compliantSessionsWorkers = sessions.reduce(
      (acc, s) => acc + (s.summary?.compliant_workers ?? 0),
      0,
    );
    const totalSessionsWorkers = sessions.reduce(
      (acc, s) => acc + (s.summary?.workers_detected ?? 0),
      0,
    );
    const ppeComplianceRate =
      totalSessionsWorkers > 0
        ? Math.round((compliantSessionsWorkers / totalSessionsWorkers) * 100)
        : 100;

    const criticalAlerts = alerts.filter((a) => a.severity === 'CRITICAL').length;
    const avgRisk =
      sessions.length > 0
        ? Math.round(
            sessions.reduce((acc, s) => acc + (s.summary?.risk_score ?? 0), 0) / sessions.length,
          )
        : 0;

    const complianceTrend = sessions
      .slice()
      .reverse()
      .map((s, i) => ({
        label: s.original_name.slice(0, 14) || `Run ${i + 1}`,
        compliance_rate: s.summary?.ppe_compliance_rate ?? 100,
        violations: s.summary?.total_violations ?? 0,
        workers: s.summary?.workers_detected ?? 0,
      }));

    const catMap = new Map<string, { count: number; severity: SeverityLevel }>();
    for (const a of alerts) {
      const prev = catMap.get(a.category) ?? { count: 0, severity: a.severity };
      catMap.set(a.category, { count: prev.count + 1, severity: a.severity });
    }
    const violationCategories = Array.from(catMap.entries()).map(([category, info]) => ({
      category: category.replace(/_/g, ' '),
      count: info.count,
      severity: info.severity,
    }));

    const riskDistribution: Array<{ level: SeverityLevel; count: number }> = (
      ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'] as SeverityLevel[]
    ).map((level) => ({
      level,
      count: alerts.filter((a) => a.severity === level).length,
    }));

    const overview: DashboardOverview = {
      mode: modeParam,
      total_workers_detected: totalWorkers,
      ppe_compliance_rate: ppeComplianceRate,
      total_safety_violations: alerts.length,
      critical_hazard_alerts: criticalAlerts,
      monitoring_sessions: db.getSessions(modeParam).length,
      risk_score: avgRisk,
      risk_level: mapScoreToSeverity(avgRisk),
      compliance_trend: complianceTrend,
      violation_categories: violationCategories,
      risk_distribution: riskDistribution,
      recent_alerts: alerts.slice(0, 6),
      latest_sessions: db.getSessions(modeParam).slice(0, 5),
      recommendations: generateSafetyRecommendations({
        missingHelmet: alerts.filter(
          (a) => a.category === 'missing_helmet' || a.category === 'multiple_violations',
        ).length,
        missingVest: alerts.filter(
          (a) => a.category === 'missing_vest' || a.category === 'multiple_violations',
        ).length,
        restrictedZone: alerts.filter(
          (a) => a.category === 'restricted_zone_entry' || a.category === 'multiple_violations',
        ).length,
        machineryProximity: alerts.filter((a) => a.category === 'machinery_proximity').length,
      }),
    };

    res.json(overview);
  });

  // Detailed Safety Analytics + CSV export
  app.get('/api/dashboard/analytics', (req, res) => {
    const mode = (req.query.mode as AnalysisMode | 'all' | undefined) || 'all';
    const siteId = (req.query.site_id as string | undefined) || 'all';
    const startDate = req.query.start_date ? new Date(String(req.query.start_date)).getTime() : 0;
    const endDate = req.query.end_date
      ? new Date(String(req.query.end_date)).getTime() + 86_400_000
      : Number.MAX_SAFE_INTEGER;

    const sessions = db.getSessions(mode).filter((s) => {
      if (siteId !== 'all' && s.site_id !== siteId) return false;
      const t = new Date(s.start_time).getTime();
      return t >= startDate && t <= endDate;
    });
    const sessionIds = new Set(sessions.map((s) => s.id));
    const alerts = db
      .getAlerts({ mode, siteId })
      .filter((a) => sessionIds.has(a.session_id) || siteId === 'all');

    if (req.query.format === 'csv') {
      const header = [
        'Alert ID',
        'Session ID',
        'Mode',
        'Category',
        'Severity',
        'Status',
        'Worker Track',
        'Timestamp (s)',
        'Confidence',
        'Risk Points',
        'Description',
        'Created At',
      ].join(',');

      const rows = alerts.map((a) =>
        [
          a.id,
          a.session_id,
          a.mode,
          a.category,
          a.severity,
          a.status,
          a.worker_tracking_id ?? '',
          a.timestamp.toFixed(1),
          a.confidence.toFixed(2),
          a.risk_points,
          `"${a.description.replace(/"/g, '""')}"`,
          a.created_at,
        ].join(','),
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="siteguard_analytics.csv"');
      res.send([header, ...rows].join('\n'));
      return;
    }

    const totalWorkers = sessions.reduce((acc, s) => acc + (s.summary?.workers_detected ?? 0), 0);
    const compliantWorkers = sessions.reduce(
      (acc, s) => acc + (s.summary?.compliant_workers ?? 0),
      0,
    );

    res.json({
      mode,
      total_sessions: sessions.length,
      ppe_compliance_percentage:
        totalWorkers > 0 ? Math.round((compliantWorkers / totalWorkers) * 100) : 100,
      helmet_violations: alerts.filter(
        (a) => a.category === 'missing_helmet' || a.category === 'multiple_violations',
      ).length,
      vest_violations: alerts.filter(
        (a) => a.category === 'missing_vest' || a.category === 'multiple_violations',
      ).length,
      restricted_zone_violations: alerts.filter(
        (a) => a.category === 'restricted_zone_entry' || a.category === 'multiple_violations',
      ).length,
      hazard_frequency: alerts.length,
      daily_trends: sessions.map((s) => ({
        date: s.start_time.slice(0, 10),
        session: s.original_name,
        compliance_rate: s.summary?.ppe_compliance_rate ?? 100,
        violations: s.summary?.total_violations ?? 0,
      })),
      repeated_categories: [
        {
          category: 'Missing Helmet',
          count: alerts.filter((a) => a.category === 'missing_helmet').length,
        },
        {
          category: 'Missing Safety Vest',
          count: alerts.filter((a) => a.category === 'missing_vest').length,
        },
        {
          category: 'Restricted Zone Entry',
          count: alerts.filter((a) => a.category === 'restricted_zone_entry').length,
        },
        {
          category: 'Multiple Simultaneous Violations',
          count: alerts.filter((a) => a.category === 'multiple_violations').length,
        },
      ],
      alerts,
    });
  });

  // Alerts endpoints
  app.get('/api/alerts', (req, res) => {
    const alerts = db.getAlerts({
      mode: (req.query.mode as AnalysisMode | 'all' | undefined) || 'all',
      status: req.query.status ? String(req.query.status) : 'all',
      severity: req.query.severity ? String(req.query.severity) : 'all',
      siteId: req.query.site_id ? String(req.query.site_id) : 'all',
    });
    res.json({ alerts });
  });

  app.patch('/api/alerts/:alertId', (req, res) => {
    const { status } = req.body ?? {};
    if (!['new', 'acknowledged', 'resolved'].includes(status)) {
      res.status(400).json({ error: 'Invalid status. Must be new, acknowledged, or resolved.' });
      return;
    }
    const updated = db.updateAlert(req.params.alertId, { status });
    if (!updated) {
      res.status(404).json({ error: 'Alert not found' });
      return;
    }
    broadcastWs({ type: 'alert:updated', payload: { alert: updated } });
    res.json({ alert: updated });
  });

  // Optional Gemini explanation of an ALREADY-DETECTED CV hazard (never fabricates detections)
  app.post('/api/alerts/:alertId/explain', async (req, res) => {
    const alert = db.getAlertById(req.params.alertId);
    if (!alert) {
      res.status(404).json({ error: 'Alert not found' });
      return;
    }
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured in server secrets.',
      });
      return;
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `You are a construction safety compliance advisor. Based strictly on this already-detected computer vision alert record, provide a concise 2-sentence explanation of the hazard risk and 2 concrete corrective actions for the site supervisor.\n\nAlert Category: ${alert.category}\nSeverity: ${alert.severity}\nConfidence: ${(alert.confidence * 100).toFixed(0)}%\nDescription: ${alert.description}`,
      });
      const explanation = response.text?.trim() || 'Unable to generate explanation.';
      const updated = db.updateAlert(alert.id, { ai_explanation: explanation });
      res.json({ alert: updated, explanation });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to generate hazard summary',
      });
    }
  });

  // Workers aggregated from detections
  app.get('/api/workers', (req, res) => {
    const mode = (req.query.mode as AnalysisMode | 'all' | undefined) || 'all';
    const detections = db.getDetections({ mode }).filter((d) => d.class_name === 'person');
    const alerts = db.getAlerts({ mode });
    const sessionsById = new Map(db.getSessions().map((s) => [s.id, s]));

    const grouped = new Map<string, WorkerRecord>();
    for (const d of detections) {
      const key = `${d.session_id}:${d.tracking_id ?? d.id}`;
      const session = sessionsById.get(d.session_id);
      const missingCount = d.ppe_status?.missing_items?.length ?? 0;
      const isZone = Boolean(d.zone_violation);
      const status: WorkerRecord['compliance_status'] =
        missingCount === 0 && !isZone
          ? 'compliant'
          : missingCount === 2 || isZone
            ? 'non_compliant'
            : 'partial';

      const prev = grouped.get(key);
      const assocAlerts = alerts.filter(
        (a) => a.session_id === d.session_id && a.worker_tracking_id === d.tracking_id,
      ).length;

      if (!prev || d.timestamp >= prev.last_detection_timestamp) {
        grouped.set(key, {
          tracking_id: d.tracking_id ?? 'UNTRACKED',
          session_id: d.session_id,
          site_id: session?.site_id ?? 'unknown',
          compliance_status: status,
          has_helmet: d.ppe_status?.has_helmet ?? false,
          has_vest: d.ppe_status?.has_vest ?? false,
          confidence: d.confidence,
          last_detection_timestamp: d.timestamp,
          last_seen_at: session?.start_time ?? new Date().toISOString(),
          associated_violations: assocAlerts,
          zone_intrusion: isZone || Boolean(prev?.zone_intrusion),
          mode: d.mode,
        });
      }
    }

    res.json({
      workers: Array.from(grouped.values()),
      privacy_notice:
        'Tracking IDs (TRK-*) represent temporary visual bounding-box tracks within a video session and do not establish personal worker identity.',
    });
  });

  // Sites & Restricted Zones
  app.get('/api/sites', (_req, res) => {
    res.json({ sites: db.getSites() });
  });

  app.post('/api/sites', (req, res) => {
    const { site_name, location, description, preview_image } = req.body ?? {};
    if (!site_name || !location) {
      res.status(400).json({ error: 'site_name and location are required.' });
      return;
    }
    const siteImagePool = [
      '/src/assets/images/site_aerial_perimeter_1796224180162.jpg',
      '/src/assets/images/vision_deck_camera_1796234534601.jpg',
      '/src/assets/images/zone_hoist_bay_1796234535312.jpg',
      '/src/assets/images/zone_trench_perimeter_1796234535200.jpg',
    ];
    const fallbackSiteImg = siteImagePool[db.getSites().length % siteImagePool.length];
    const site: Site = {
      id: `site-${Date.now().toString(36)}`,
      site_name: String(site_name).trim(),
      location: String(location).trim(),
      description: String(description || '').trim(),
      preview_image:
        typeof preview_image === 'string' && preview_image.startsWith('/src/assets/')
          ? preview_image
          : fallbackSiteImg,
      created_at: new Date().toISOString(),
    };
    db.addSite(site);
    res.status(201).json({ site });
  });

  app.get('/api/zones', (req, res) => {
    const siteId = req.query.site_id ? String(req.query.site_id) : undefined;
    res.json({ zones: db.getZones(siteId) });
  });

  app.post('/api/zones', (req, res) => {
    const { site_id, zone_name, polygon_coordinates, severity, image_source } = req.body ?? {};
    if (!site_id || !zone_name || !Array.isArray(polygon_coordinates) || polygon_coordinates.length < 3) {
      res.status(400).json({
        error: 'site_id, zone_name, and polygon_coordinates with at least 3 vertices are required.',
      });
      return;
    }

    const zone: RestrictedZone = {
      id: `zone-${Date.now().toString(36)}`,
      site_id: String(site_id),
      zone_name: String(zone_name).trim(),
      polygon_coordinates: polygon_coordinates.map((pt: { x: number; y: number }) => ({
        x: Math.max(0, Math.min(1, Number(pt.x))),
        y: Math.max(0, Math.min(1, Number(pt.y))),
      })),
      severity: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].includes(severity) ? severity : 'HIGH',
      image_source: String(image_source || '/src/assets/images/zone_hoist_bay_1796234535312.jpg'),
      created_at: new Date().toISOString(),
    };
    db.addZone(zone);
    res.status(201).json({ zone });
  });

  app.delete('/api/zones/:zoneId', (req, res) => {
    const deleted = db.deleteZone(req.params.zoneId);
    if (!deleted) {
      res.status(404).json({ error: 'Restricted zone not found' });
      return;
    }
    res.json({ deleted: true });
  });

  // Compliance Reports
  app.get('/api/reports', (req, res) => {
    const mode = (req.query.mode as AnalysisMode | 'all' | undefined) || 'all';
    res.json({ reports: db.getReports(mode) });
  });

  app.post('/api/reports/generate', async (req, res) => {
    const { site_id, mode, include_ai_summary } = req.body ?? {};
    const targetMode: AnalysisMode = mode === 'demo' ? 'demo' : 'real';
    const site =
      (site_id ? db.getSiteById(String(site_id)) : undefined) ||
      db.getSites()[0];

    if (!site) {
      res.status(404).json({ error: 'No site found for report generation.' });
      return;
    }

    const sessions = db
      .getSessions(targetMode)
      .filter((s) => s.status === 'completed' && (!site_id || s.site_id === site.id));
    const alerts = db.getAlerts({
      mode: targetMode,
      siteId: site_id ? site.id : 'all',
    });

    let executiveSummary: string | null = null;
    if (
      include_ai_summary &&
      process.env.GEMINI_API_KEY &&
      process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
    ) {
      try {
        const ai = new GoogleGenAI({
          apiKey: process.env.GEMINI_API_KEY,
          httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
        });
        const resp = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Write a crisp 3-sentence executive safety compliance summary for "${site.site_name}" based strictly on these metrics: ${sessions.length} monitoring sessions, ${alerts.length} detected safety alerts (${alerts.filter((a) => a.severity === 'CRITICAL').length} critical). Do not invent numbers.`,
        });
        executiveSummary = resp.text?.trim() || null;
      } catch {
        executiveSummary = null;
      }
    }

    const reportId = `RPT-${Date.now().toString(36).toUpperCase()}`;
    const report = await generateCompliancePdfReport({
      reportId,
      site,
      sessions,
      alerts,
      mode: targetMode,
      executiveSummary,
    });
    db.addReport(report);
    res.status(201).json({ report });
  });

  app.get('/api/reports/download/:reportId', (req, res) => {
    const report = db.getReportById(req.params.reportId);
    if (!report) {
      res.status(404).json({ error: 'Report not found' });
      return;
    }
    const absPath = path.resolve(process.cwd(), report.report_path);
    if (!isPathInside(absPath, OUTPUTS_DIR) || !fs.existsSync(absPath)) {
      res.status(404).json({ error: 'PDF file not found on disk' });
      return;
    }
    res.download(absPath, path.basename(absPath));
  });

  // Sessions list endpoint for UI selector
  app.get('/api/sessions', (req, res) => {
    const mode = (req.query.mode as AnalysisMode | 'all' | undefined) || 'all';
    res.json({ sessions: db.getSessions(mode) });
  });

  // Mount Vite middleware in development, static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`SITEGUARD AI server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
