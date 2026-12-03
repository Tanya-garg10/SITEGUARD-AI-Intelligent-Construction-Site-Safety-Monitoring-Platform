import type {
  AlertStatus,
  AnalysisMode,
  ComplianceReport,
  DashboardOverview,
  Detection,
  HazardAlert,
  MonitoringSession,
  Point2D,
  RestrictedZone,
  SeverityLevel,
  Site,
  WorkerRecord,
} from '../types/siteguard';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, options);
  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : await res.text();
  if (!res.ok) {
    const msg =
      typeof data === 'object' && data && 'error' in data
        ? String((data as { error: unknown }).error)
        : `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return data as T;
}

export const api = {
  getHealth: () =>
    request<{
      status: string;
      engine: string;
      vision_provider_configured: boolean;
      max_upload_mb: number;
      risk_methodology_notice: string;
    }>('/api/health'),

  getDashboardOverview: (mode: AnalysisMode | 'all') =>
    request<DashboardOverview>(`/api/dashboard/overview?mode=${encodeURIComponent(mode)}`),

  getAnalytics: (params: {
    mode: AnalysisMode | 'all';
    siteId?: string;
    startDate?: string;
    endDate?: string;
  }) => {
    const q = new URLSearchParams({ mode: params.mode });
    if (params.siteId) q.set('site_id', params.siteId);
    if (params.startDate) q.set('start_date', params.startDate);
    if (params.endDate) q.set('end_date', params.endDate);
    return request<{
      mode: AnalysisMode | 'all';
      total_sessions: number;
      ppe_compliance_percentage: number;
      helmet_violations: number;
      vest_violations: number;
      restricted_zone_violations: number;
      hazard_frequency: number;
      daily_trends: Array<{
        date: string;
        session: string;
        compliance_rate: number;
        violations: number;
      }>;
      repeated_categories: Array<{ category: string; count: number }>;
      alerts: HazardAlert[];
    }>(`/api/dashboard/analytics?${q.toString()}`);
  },

  getAnalyticsCsvUrl: (params: {
    mode: AnalysisMode | 'all';
    siteId?: string;
    startDate?: string;
    endDate?: string;
  }) => {
    const q = new URLSearchParams({ mode: params.mode, format: 'csv' });
    if (params.siteId) q.set('site_id', params.siteId);
    if (params.startDate) q.set('start_date', params.startDate);
    if (params.endDate) q.set('end_date', params.endDate);
    return `/api/dashboard/analytics?${q.toString()}`;
  },

  uploadMedia: async (file: File, siteId: string): Promise<{ session: MonitoringSession }> => {
    const form = new FormData();
    form.append('file', file);
    form.append('site_id', siteId);
    return request<{ session: MonitoringSession }>('/api/analyze/upload', {
      method: 'POST',
      body: form,
    });
  },

  useSampleMedia: (sample: 'scaffolding' | 'crane', mode: AnalysisMode, siteId: string) =>
    request<{ session: MonitoringSession }>('/api/analyze/use-sample', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sample, mode, site_id: siteId }),
    }),

  startAnalysis: (payload: {
    session_id: string;
    model_id: string;
    confidence_threshold: number;
    mode: AnalysisMode;
    site_id: string;
  }) =>
    request<{ session: MonitoringSession; message: string }>('/api/analyze/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  getSessionStatus: (sessionId: string) =>
    request<{ session: MonitoringSession }>(`/api/analyze/status/${encodeURIComponent(sessionId)}`),

  getSessionResults: (sessionId: string) =>
    request<{
      session: MonitoringSession;
      detections: Detection[];
      alerts: HazardAlert[];
      zones: RestrictedZone[];
    }>(`/api/analyze/results/${encodeURIComponent(sessionId)}`),

  getSessions: (mode: AnalysisMode | 'all') =>
    request<{ sessions: MonitoringSession[] }>(`/api/sessions?mode=${encodeURIComponent(mode)}`),

  getAlerts: (params?: {
    mode?: AnalysisMode | 'all';
    status?: string;
    severity?: string;
    siteId?: string;
  }) => {
    const q = new URLSearchParams();
    if (params?.mode) q.set('mode', params.mode);
    if (params?.status) q.set('status', params.status);
    if (params?.severity) q.set('severity', params.severity);
    if (params?.siteId) q.set('site_id', params.siteId);
    return request<{ alerts: HazardAlert[] }>(`/api/alerts?${q.toString()}`);
  },

  updateAlertStatus: (alertId: string, status: AlertStatus) =>
    request<{ alert: HazardAlert }>(`/api/alerts/${encodeURIComponent(alertId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    }),

  explainAlert: (alertId: string) =>
    request<{ alert: HazardAlert; explanation: string }>(
      `/api/alerts/${encodeURIComponent(alertId)}/explain`,
      { method: 'POST' },
    ),

  getWorkers: (mode: AnalysisMode | 'all') =>
    request<{ workers: WorkerRecord[]; privacy_notice: string }>(
      `/api/workers?mode=${encodeURIComponent(mode)}`,
    ),

  getSites: () => request<{ sites: Site[] }>('/api/sites'),

  createSite: (payload: { site_name: string; location: string; description: string }) =>
    request<{ site: Site }>('/api/sites', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  getZones: (siteId?: string) =>
    request<{ zones: RestrictedZone[] }>(
      siteId ? `/api/zones?site_id=${encodeURIComponent(siteId)}` : '/api/zones',
    ),

  createZone: (payload: {
    site_id: string;
    zone_name: string;
    polygon_coordinates: Point2D[];
    severity: SeverityLevel;
    image_source: string;
  }) =>
    request<{ zone: RestrictedZone }>('/api/zones', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  deleteZone: (zoneId: string) =>
    request<{ deleted: boolean }>(`/api/zones/${encodeURIComponent(zoneId)}`, {
      method: 'DELETE',
    }),

  getReports: (mode: AnalysisMode | 'all') =>
    request<{ reports: ComplianceReport[] }>(`/api/reports?mode=${encodeURIComponent(mode)}`),

  generateReport: (payload: {
    site_id?: string;
    mode: AnalysisMode;
    include_ai_summary?: boolean;
  }) =>
    request<{ report: ComplianceReport }>('/api/reports/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
};
