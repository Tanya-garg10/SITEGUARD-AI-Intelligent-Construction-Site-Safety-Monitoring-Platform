import fs from 'fs';
import path from 'path';
import type {
  AnalysisMode,
  ComplianceReport,
  Detection,
  HazardAlert,
  MonitoringSession,
  RestrictedZone,
  Site,
} from '../src/types/siteguard.ts';

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  role: 'safety_officer' | 'site_manager' | 'admin';
  created_at: string;
}

export interface SiteguardDatabase {
  users: UserRecord[];
  sites: Site[];
  monitoring_sessions: MonitoringSession[];
  detections: Detection[];
  hazard_alerts: HazardAlert[];
  restricted_zones: RestrictedZone[];
  reports: ComplianceReport[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'siteguard_db.json');

function ensureDirs() {
  for (const dir of [
    DATA_DIR,
    path.join(DATA_DIR, 'evidence'),
    path.resolve(process.cwd(), 'uploads'),
    path.resolve(process.cwd(), 'outputs'),
    path.resolve(process.cwd(), 'sample-data'),
  ]) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
}

function buildInitialSeed(): SiteguardDatabase {
  const now = new Date();
  const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600_000).toISOString();

  const sites: Site[] = [
    {
      id: 'site-north-tower',
      site_name: 'North Tower Structural Steel',
      location: 'Sector 4 · Downtown Core',
      description: 'Multi-level steel erection and poured concrete deck with elevated tower crane coverage.',
      preview_image: '/src/assets/images/cctv_zone_scaffolding_1796224179299.jpg',
      created_at: hoursAgo(72),
    },
    {
      id: 'site-west-yard',
      site_name: 'West Excavation & Crane Yard',
      location: 'Gate B · Heavy Equipment Bay',
      description: 'Active excavator trenching and fenced restricted equipment perimeter.',
      preview_image: '/src/assets/images/cctv_zone_crane_1796224179439.jpg',
      created_at: hoursAgo(96),
    },
    {
      id: 'site-east-perimeter',
      site_name: 'East Material Staging & Access',
      location: 'Perimeter C · Logistics Corridor',
      description: 'Commercial foundation, crane pad, and pedestrian safety corridor.',
      preview_image: '/src/assets/images/site_aerial_perimeter_1796224180162.jpg',
      created_at: hoursAgo(120),
    },
  ];

  const restricted_zones: RestrictedZone[] = [
    {
      id: 'zone-excavator-swing',
      site_id: 'site-west-yard',
      zone_name: 'Excavator Swing & Trench Exclusion',
      polygon_coordinates: [
        { x: 0.34, y: 0.34 },
        { x: 0.78, y: 0.34 },
        { x: 0.78, y: 0.69 },
        { x: 0.34, y: 0.69 },
      ],
      severity: 'CRITICAL',
      image_source: '/src/assets/images/zone_trench_perimeter_1796234535200.jpg',
      created_at: hoursAgo(48),
    },
    {
      id: 'zone-steel-beam-drop',
      site_id: 'site-north-tower',
      zone_name: 'Overhead Steel Beam Hoist Perimeter',
      polygon_coordinates: [
        { x: 0.25, y: 0.34 },
        { x: 0.44, y: 0.34 },
        { x: 0.44, y: 0.66 },
        { x: 0.25, y: 0.66 },
      ],
      severity: 'HIGH',
      image_source: '/src/assets/images/zone_hoist_bay_1796234535312.jpg',
      created_at: hoursAgo(40),
    },
  ];

  // Clearly labeled DEMO MODE sessions and sample detections (never mixed with real user uploads)
  const demoSession1: MonitoringSession = {
    id: 'demo-session-scaffolding-01',
    site_id: 'site-north-tower',
    filename: 'site_demo_scaffolding.mp4',
    original_name: 'Sample_Deck_CAM02.mp4',
    start_time: hoursAgo(5),
    end_time: hoursAgo(4.95),
    status: 'completed',
    mode: 'demo',
    model_id: 'ppe-yolov8m-demo-sample',
    confidence_threshold: 0.55,
    video_path: 'sample-data/site_demo_scaffolding.mp4',
    output_video_path: 'sample-data/site_demo_annotated.mp4',
    duration_sec: 6,
    width: 1280,
    height: 720,
    fps: 25,
    frames_processed: 6,
    total_frames: 6,
    progress: 100,
    error_message: null,
    summary: {
      workers_detected: 4,
      compliant_workers: 3,
      ppe_compliance_rate: 75,
      total_violations: 2,
      critical_alerts: 1,
      risk_score: 65,
      risk_level: 'HIGH',
    },
  };

  const demoSession2: MonitoringSession = {
    id: 'demo-session-crane-02',
    site_id: 'site-west-yard',
    filename: 'site_demo_crane.mp4',
    original_name: 'Sample_Crane_CAM04.mp4',
    start_time: hoursAgo(18),
    end_time: hoursAgo(17.92),
    status: 'completed',
    mode: 'demo',
    model_id: 'ppe-yolov8m-demo-sample',
    confidence_threshold: 0.55,
    video_path: 'sample-data/site_demo_crane.mp4',
    output_video_path: 'sample-data/site_demo_crane.mp4',
    duration_sec: 6,
    width: 1280,
    height: 720,
    fps: 25,
    frames_processed: 6,
    total_frames: 6,
    progress: 100,
    error_message: null,
    summary: {
      workers_detected: 4,
      compliant_workers: 4,
      ppe_compliance_rate: 100,
      total_violations: 0,
      critical_alerts: 0,
      risk_score: 10,
      risk_level: 'LOW',
    },
  };

  const detections: Detection[] = [
    {
      id: 'demo-det-1',
      session_id: demoSession1.id,
      frame_index: 1,
      class_name: 'person',
      confidence: 0.94,
      bounding_box: { x1: 0.305, y1: 0.37, x2: 0.365, y2: 0.58 },
      timestamp: 1.0,
      tracking_id: 'TRK-D01',
      ppe_status: {
        has_helmet: false,
        has_vest: false,
        helmet_confidence: null,
        vest_confidence: null,
        missing_items: ['helmet', 'safety_vest'],
      },
      zone_violation: 'Overhead Steel Beam Hoist Perimeter',
      risk_score: 85,
      mode: 'demo',
    },
    {
      id: 'demo-det-2',
      session_id: demoSession1.id,
      frame_index: 1,
      class_name: 'person',
      confidence: 0.96,
      bounding_box: { x1: 0.48, y1: 0.43, x2: 0.54, y2: 0.65 },
      timestamp: 1.0,
      tracking_id: 'TRK-D02',
      ppe_status: {
        has_helmet: true,
        has_vest: true,
        helmet_confidence: 0.91,
        vest_confidence: 0.93,
        missing_items: [],
      },
      zone_violation: null,
      risk_score: 0,
      mode: 'demo',
    },
    {
      id: 'demo-det-3',
      session_id: demoSession1.id,
      frame_index: 1,
      class_name: 'person',
      confidence: 0.92,
      bounding_box: { x1: 0.595, y1: 0.4, x2: 0.65, y2: 0.61 },
      timestamp: 1.0,
      tracking_id: 'TRK-D03',
      ppe_status: {
        has_helmet: true,
        has_vest: true,
        helmet_confidence: 0.89,
        vest_confidence: 0.92,
        missing_items: [],
      },
      zone_violation: null,
      risk_score: 0,
      mode: 'demo',
    },
    {
      id: 'demo-det-4',
      session_id: demoSession1.id,
      frame_index: 1,
      class_name: 'person',
      confidence: 0.95,
      bounding_box: { x1: 0.65, y1: 0.56, x2: 0.725, y2: 0.81 },
      timestamp: 1.0,
      tracking_id: 'TRK-D04',
      ppe_status: {
        has_helmet: true,
        has_vest: true,
        helmet_confidence: 0.9,
        vest_confidence: 0.94,
        missing_items: [],
      },
      zone_violation: null,
      risk_score: 0,
      mode: 'demo',
    },
    {
      id: 'demo-det-5',
      session_id: demoSession2.id,
      frame_index: 2,
      class_name: 'person',
      confidence: 0.93,
      bounding_box: { x1: 0.2, y1: 0.56, x2: 0.25, y2: 0.75 },
      timestamp: 2.0,
      tracking_id: 'TRK-D05',
      ppe_status: {
        has_helmet: true,
        has_vest: true,
        helmet_confidence: 0.88,
        vest_confidence: 0.91,
        missing_items: [],
      },
      zone_violation: null,
      risk_score: 0,
      mode: 'demo',
    },
    {
      id: 'demo-det-6',
      session_id: demoSession2.id,
      frame_index: 2,
      class_name: 'person',
      confidence: 0.95,
      bounding_box: { x1: 0.33, y1: 0.65, x2: 0.39, y2: 0.89 },
      timestamp: 2.0,
      tracking_id: 'TRK-D06',
      ppe_status: {
        has_helmet: true,
        has_vest: true,
        helmet_confidence: 0.92,
        vest_confidence: 0.95,
        missing_items: [],
      },
      zone_violation: null,
      risk_score: 0,
      mode: 'demo',
    },
  ];

  const hazard_alerts: HazardAlert[] = [
    {
      id: 'DEMO-ALT-101',
      session_id: demoSession1.id,
      site_id: 'site-north-tower',
      category: 'multiple_violations',
      severity: 'CRITICAL',
      description:
        '[DEMO SAMPLE] Worker TRK-D01 detected without safety helmet or reflective vest inside Overhead Steel Beam Hoist Perimeter.',
      evidence_path: '/src/assets/images/alert_evidence_beam_1796234535710.jpg',
      timestamp: 1.0,
      status: 'new',
      worker_tracking_id: 'TRK-D01',
      confidence: 0.94,
      camera_source: 'Sample_Deck_CAM02.mp4',
      risk_points: 85,
      ai_explanation: null,
      mode: 'demo',
      created_at: hoursAgo(4.9),
    },
    {
      id: 'DEMO-ALT-102',
      session_id: demoSession1.id,
      site_id: 'site-north-tower',
      category: 'missing_helmet',
      severity: 'HIGH',
      description:
        '[DEMO SAMPLE] Missing hard hat detected near structural steel framing column.',
      evidence_path: '/src/assets/images/ppe_inspection_closeup_1796224180643.jpg',
      timestamp: 3.0,
      status: 'acknowledged',
      worker_tracking_id: 'TRK-D01',
      confidence: 0.91,
      camera_source: 'Sample_Deck_CAM02.mp4',
      risk_points: 30,
      ai_explanation: null,
      mode: 'demo',
      created_at: hoursAgo(4.8),
    },
  ];

  return {
    users: [
      {
        id: 'usr-safety-lead',
        name: 'Site Safety Lead',
        email: 'safety@siteguard.local',
        role: 'safety_officer',
        created_at: hoursAgo(168),
      },
    ],
    sites,
    monitoring_sessions: [demoSession1, demoSession2],
    detections,
    hazard_alerts,
    restricted_zones,
    reports: [],
  };
}

class SiteguardStore {
  private data: SiteguardDatabase;
  private sessionsById = new Map<string, MonitoringSession>();
  private alertsById = new Map<string, HazardAlert>();
  private zonesById = new Map<string, RestrictedZone>();

  constructor() {
    ensureDirs();
    if (fs.existsSync(DB_PATH)) {
      try {
        const raw = fs.readFileSync(DB_PATH, 'utf-8');
        this.data = JSON.parse(raw) as SiteguardDatabase;
        this.syncDistinctDemoImages();
      } catch {
        this.data = buildInitialSeed();
        this.save();
      }
    } else {
      this.data = buildInitialSeed();
      this.save();
    }
    this.rebuildIndexes();
  }

  private syncDistinctDemoImages() {
    let changed = false;
    const zoneImageById: Record<string, string> = {
      'zone-excavator-swing': '/src/assets/images/zone_trench_perimeter_1796234535200.jpg',
      'zone-steel-beam-drop': '/src/assets/images/zone_hoist_bay_1796234535312.jpg',
    };
    for (const z of this.data.restricted_zones) {
      const target = zoneImageById[z.id];
      if (target && z.image_source !== target) {
        z.image_source = target;
        changed = true;
      }
    }
    const alertImageById: Record<string, string> = {
      'DEMO-ALT-101': '/src/assets/images/alert_evidence_beam_1796234535710.jpg',
      'DEMO-ALT-102': '/src/assets/images/ppe_inspection_closeup_1796224180643.jpg',
    };
    for (const a of this.data.hazard_alerts) {
      const target = alertImageById[a.id];
      if (target && a.evidence_path !== target) {
        a.evidence_path = target;
        changed = true;
      }
    }
    if (changed) this.save();
  }

  private rebuildIndexes() {
    this.sessionsById.clear();
    for (const s of this.data.monitoring_sessions) {
      this.sessionsById.set(s.id, s);
    }
    this.alertsById.clear();
    for (const a of this.data.hazard_alerts) {
      this.alertsById.set(a.id, a);
    }
    this.zonesById.clear();
    for (const z of this.data.restricted_zones) {
      this.zonesById.set(z.id, z);
    }
  }

  public save() {
    ensureDirs();
    const tmp = `${DB_PATH}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2), 'utf-8');
    fs.renameSync(tmp, DB_PATH);
  }

  public getSites(): Site[] {
    return [...this.data.sites];
  }

  public addSite(site: Site): Site {
    this.data.sites.unshift(site);
    this.save();
    return site;
  }

  public getSiteById(id: string): Site | undefined {
    return this.data.sites.find((s) => s.id === id);
  }

  public getSessions(mode?: AnalysisMode | 'all'): MonitoringSession[] {
    const list =
      !mode || mode === 'all'
        ? this.data.monitoring_sessions
        : this.data.monitoring_sessions.filter((s) => s.mode === mode);
    return [...list].sort(
      (a, b) => new Date(b.start_time).getTime() - new Date(a.start_time).getTime(),
    );
  }

  public getSessionById(id: string): MonitoringSession | undefined {
    return this.sessionsById.get(id);
  }

  public upsertSession(session: MonitoringSession): MonitoringSession {
    const idx = this.data.monitoring_sessions.findIndex((s) => s.id === session.id);
    if (idx >= 0) {
      this.data.monitoring_sessions[idx] = session;
    } else {
      this.data.monitoring_sessions.unshift(session);
    }
    this.sessionsById.set(session.id, session);
    this.save();
    return session;
  }

  public addDetections(items: Detection[]) {
    if (items.length === 0) return;
    this.data.detections.push(...items);
    this.save();
  }

  public clearDetectionsForSession(sessionId: string) {
    this.data.detections = this.data.detections.filter((d) => d.session_id !== sessionId);
    this.data.hazard_alerts = this.data.hazard_alerts.filter((a) => a.session_id !== sessionId);
    this.rebuildIndexes();
    this.save();
  }

  public getDetections(filters?: { sessionId?: string; mode?: AnalysisMode | 'all' }): Detection[] {
    return this.data.detections.filter((d) => {
      if (filters?.sessionId && d.session_id !== filters.sessionId) return false;
      if (filters?.mode && filters.mode !== 'all' && d.mode !== filters.mode) return false;
      return true;
    });
  }

  public addAlert(alert: HazardAlert): HazardAlert {
    this.data.hazard_alerts.unshift(alert);
    this.alertsById.set(alert.id, alert);
    this.save();
    return alert;
  }

  public getAlerts(filters?: {
    mode?: AnalysisMode | 'all';
    status?: string;
    severity?: string;
    siteId?: string;
  }): HazardAlert[] {
    return this.data.hazard_alerts
      .filter((a) => {
        if (filters?.mode && filters.mode !== 'all' && a.mode !== filters.mode) return false;
        if (filters?.status && filters.status !== 'all' && a.status !== filters.status) return false;
        if (filters?.severity && filters.severity !== 'all' && a.severity !== filters.severity)
          return false;
        if (filters?.siteId && filters.siteId !== 'all' && a.site_id !== filters.siteId) return false;
        return true;
      })
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }

  public getAlertById(id: string): HazardAlert | undefined {
    return this.alertsById.get(id);
  }

  public updateAlert(id: string, patch: Partial<HazardAlert>): HazardAlert | undefined {
    const existing = this.alertsById.get(id);
    if (!existing) return undefined;
    const updated = { ...existing, ...patch };
    const idx = this.data.hazard_alerts.findIndex((a) => a.id === id);
    if (idx >= 0) {
      this.data.hazard_alerts[idx] = updated;
    }
    this.alertsById.set(id, updated);
    this.save();
    return updated;
  }

  public getZones(siteId?: string): RestrictedZone[] {
    if (!siteId || siteId === 'all') return [...this.data.restricted_zones];
    return this.data.restricted_zones.filter((z) => z.site_id === siteId);
  }

  public addZone(zone: RestrictedZone): RestrictedZone {
    this.data.restricted_zones.unshift(zone);
    this.zonesById.set(zone.id, zone);
    this.save();
    return zone;
  }

  public deleteZone(id: string): boolean {
    const idx = this.data.restricted_zones.findIndex((z) => z.id === id);
    if (idx < 0) return false;
    this.data.restricted_zones.splice(idx, 1);
    this.zonesById.delete(id);
    this.save();
    return true;
  }

  public getReports(mode?: AnalysisMode | 'all'): ComplianceReport[] {
    const list =
      !mode || mode === 'all'
        ? this.data.reports
        : this.data.reports.filter((r) => r.mode === mode);
    return [...list].sort(
      (a, b) => new Date(b.generated_at).getTime() - new Date(a.generated_at).getTime(),
    );
  }

  public getReportById(id: string): ComplianceReport | undefined {
    return this.data.reports.find((r) => r.id === id);
  }

  public addReport(report: ComplianceReport): ComplianceReport {
    this.data.reports.unshift(report);
    this.save();
    return report;
  }
}

export const db = new SiteguardStore();
