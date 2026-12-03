export type AnalysisMode = 'real' | 'demo';

export type SeverityLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export type AlertStatus = 'new' | 'acknowledged' | 'resolved';

export type SessionStatus = 'uploaded' | 'queued' | 'processing' | 'completed' | 'failed';

export type HazardCategory =
  | 'missing_helmet'
  | 'missing_vest'
  | 'restricted_zone_entry'
  | 'machinery_proximity'
  | 'multiple_violations';

export interface BoundingBox {
  x1: number; // normalized 0..1
  y1: number; // normalized 0..1
  x2: number; // normalized 0..1
  y2: number; // normalized 0..1
}

export interface Point2D {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
}

export interface Site {
  id: string;
  site_name: string;
  location: string;
  description: string;
  preview_image: string;
  created_at: string;
}

export interface MonitoringSession {
  id: string;
  site_id: string;
  filename: string;
  original_name: string;
  start_time: string;
  end_time: string | null;
  status: SessionStatus;
  mode: AnalysisMode;
  model_id: string;
  confidence_threshold: number;
  video_path: string;
  output_video_path: string | null;
  duration_sec: number;
  width: number;
  height: number;
  fps: number;
  frames_processed: number;
  total_frames: number;
  progress: number;
  error_message: string | null;
  summary: {
    workers_detected: number;
    compliant_workers: number;
    ppe_compliance_rate: number;
    total_violations: number;
    critical_alerts: number;
    risk_score: number;
    risk_level: SeverityLevel;
  } | null;
}

export interface Detection {
  id: string;
  session_id: string;
  frame_index: number;
  class_name: 'person' | 'helmet' | 'safety_vest' | 'machinery';
  confidence: number;
  bounding_box: BoundingBox;
  timestamp: number; // seconds into video
  tracking_id: string | null;
  ppe_status?: {
    has_helmet: boolean;
    has_vest: boolean;
    helmet_confidence: number | null;
    vest_confidence: number | null;
    missing_items: string[];
  };
  zone_violation?: string | null;
  risk_score?: number;
  mode: AnalysisMode;
}

export interface HazardAlert {
  id: string;
  session_id: string;
  site_id: string;
  category: HazardCategory;
  severity: SeverityLevel;
  description: string;
  evidence_path: string | null;
  timestamp: number;
  status: AlertStatus;
  worker_tracking_id: string | null;
  confidence: number;
  camera_source: string;
  risk_points: number;
  ai_explanation?: string | null;
  mode: AnalysisMode;
  created_at: string;
}

export interface RestrictedZone {
  id: string;
  site_id: string;
  zone_name: string;
  polygon_coordinates: Point2D[];
  severity: SeverityLevel;
  image_source: string;
  created_at: string;
}

export interface WorkerRecord {
  tracking_id: string;
  session_id: string;
  site_id: string;
  compliance_status: 'compliant' | 'non_compliant' | 'partial';
  has_helmet: boolean;
  has_vest: boolean;
  confidence: number;
  last_detection_timestamp: number;
  last_seen_at: string;
  associated_violations: number;
  zone_intrusion: boolean;
  mode: AnalysisMode;
}

export interface ComplianceReport {
  id: string;
  site_id: string;
  session_id: string | null;
  report_path: string;
  generated_at: string;
  title: string;
  mode: AnalysisMode;
  summary_metrics: {
    total_sessions: number;
    total_workers: number;
    ppe_compliance_rate: number;
    total_violations: number;
    risk_level: SeverityLevel;
  };
}

export interface DashboardOverview {
  mode: AnalysisMode | 'all';
  total_workers_detected: number;
  ppe_compliance_rate: number;
  total_safety_violations: number;
  critical_hazard_alerts: number;
  monitoring_sessions: number;
  risk_score: number;
  risk_level: SeverityLevel;
  compliance_trend: Array<{
    label: string;
    compliance_rate: number;
    violations: number;
    workers: number;
  }>;
  violation_categories: Array<{
    category: string;
    count: number;
    severity: SeverityLevel;
  }>;
  risk_distribution: Array<{
    level: SeverityLevel;
    count: number;
  }>;
  recent_alerts: HazardAlert[];
  latest_sessions: MonitoringSession[];
  recommendations: string[];
}
