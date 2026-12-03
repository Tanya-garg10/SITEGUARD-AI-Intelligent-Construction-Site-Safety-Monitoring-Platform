import { useEffect, useState } from 'react';
import { FileText, MapPin, Video } from 'lucide-react';
import { EventTimeline } from '../components/hud/EventTimeline';
import { HazardRadar } from '../components/hud/HazardRadar';
import { IncidentFeed } from '../components/hud/IncidentFeed';
import { PPEComplianceRing } from '../components/hud/PPEComplianceRing';
import { SafetyMetric } from '../components/hud/SafetyMetric';
import { SystemHealthPanel } from '../components/hud/SystemHealthPanel';
import { SiteTwin3D } from '../components/spatial/SiteTwin3D';
import type { WorkspacePage } from '../layouts/WorkspaceLayout';
import { api } from '../services/api';
import type {
  AlertStatus,
  AnalysisMode,
  DashboardOverview,
  HazardAlert,
  RestrictedZone,
  Site,
  WorkerRecord,
} from '../types/siteguard';

interface DashboardPageProps {
  mode: AnalysisMode;
  selectedSiteId: string;
  sites: Site[];
  wsConnected: boolean;
  visionConfigured: boolean | null;
  onNavigate: (page: WorkspacePage) => void;
  onSwitchMode: (mode: AnalysisMode) => void;
}

export function DashboardPage({
  mode,
  selectedSiteId,
  sites,
  wsConnected,
  visionConfigured,
  onNavigate,
  onSwitchMode,
}: DashboardPageProps) {
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [zones, setZones] = useState<RestrictedZone[]>([]);
  const [workers, setWorkers] = useState<WorkerRecord[]>([]);
  const [alerts, setAlerts] = useState<HazardAlert[]>([]);
  const [centerTab, setCenterTab] = useState<'twin' | 'radar'>('twin');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadCommandData = async () => {
    setLoading(true);
    setError(null);
    try {
      const siteQuery = selectedSiteId === 'all' ? undefined : selectedSiteId;
      const [ov, zn, wk, al] = await Promise.all([
        api.getDashboardOverview(mode),
        api.getZones(siteQuery),
        api.getWorkers(mode),
        api.getAlerts({ mode, siteId: selectedSiteId }),
      ]);
      setOverview(ov);
      setZones(zn.zones);
      setWorkers(
        selectedSiteId === 'all'
          ? wk.workers
          : wk.workers.filter((w) => w.site_id === selectedSiteId),
      );
      setAlerts(al.alerts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load command center');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCommandData();
  }, [mode, selectedSiteId]);

  const handleStatusChange = async (id: string, status: AlertStatus) => {
    const res = await api.updateAlertStatus(id, status);
    setAlerts((prev) => prev.map((a) => (a.id === id ? res.alert : a)));
  };

  if (loading) {
    return (
      <div className="space-y-5">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 spatial-surface h-[520px] animate-pulse" />
          <div className="lg:col-span-4 spatial-surface h-[520px] animate-pulse" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="spatial-surface h-28 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="spatial-surface p-6 text-sm text-[#FF4F5E]">
        Command Center error: {error}
      </div>
    );
  }

  if (!overview || (overview.monitoring_sessions === 0 && mode === 'real')) {
    return (
      <div className="spatial-surface p-8 max-w-2xl mx-auto mt-8 text-center space-y-4">
        <Video className="h-10 w-10 text-[#C8FF45] mx-auto" />
        <h2 className="font-display text-xl font-semibold text-white">
          Real Analysis Pipeline Ready — Awaiting Footage
        </h2>
        <p className="text-sm text-slate-300 leading-relaxed">
          Real Analysis data stays strictly isolated from Demo Mode sample records. Upload construction footage in Vision Studio (or run our bundled sample video through the real computer vision pipeline) to populate the 3D digital twin.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => onNavigate('monitoring')}
            className="px-4 py-2.5 rounded-[12px] bg-[#C8FF45] hover:bg-[#d7ff70] text-[#0B0D11] text-xs font-semibold transition-colors"
          >
            Open Vision Studio
          </button>
          <button
            type="button"
            onClick={() => onSwitchMode('demo')}
            className="px-4 py-2.5 rounded-[12px] bg-[#0E1016] hover:bg-white/5 border border-white/12 text-[#D9F3F0] text-xs font-medium transition-colors"
          >
            Inspect Demo Mode 3D Site
          </button>
        </div>
      </div>
    );
  }

  const activeSite = sites.find((s) => s.id === selectedSiteId) ?? sites[0] ?? null;
  const compliantCount = workers.filter((w) => w.compliance_status === 'compliant').length;

  return (
    <div className="space-y-5">
      {/* Header + Quick Ops */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#D9F3F0]">
            {mode === 'demo' ? 'Demo Operations Dataset' : 'Live Processed Telemetry'}
          </p>
          <h1 className="font-display text-2xl font-bold text-white tracking-tight">
            Spatial Safety Command Center
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('monitoring')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[12px] bg-[#C8FF45] hover:bg-[#d7ff70] text-[#0B0D11] text-xs font-semibold transition-colors whitespace-nowrap"
          >
            <Video className="h-3.5 w-3.5" />
            Open Vision Studio
          </button>
          <button
            type="button"
            onClick={() => onNavigate('zones')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[12px] bg-[#11141B] hover:bg-white/5 border border-white/12 text-slate-200 text-xs font-medium transition-colors whitespace-nowrap"
          >
            <MapPin className="h-3.5 w-3.5 text-[#D9F3F0]" />
            Zone Designer
          </button>
          <button
            type="button"
            onClick={() => onNavigate('reports')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[12px] bg-[#11141B] hover:bg-white/5 border border-white/12 text-slate-200 text-xs font-medium transition-colors whitespace-nowrap"
          >
            <FileText className="h-3.5 w-3.5 text-[#D9F3F0]" />
            Reports
          </button>
        </div>
      </div>

      {/* HERO CANVAS: Large Interactive 3D Digital Twin (Left 8 cols) + Live AI Activity Stream (Right 4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center p-0.5 rounded-[12px] bg-[#11141B] border border-white/10">
              <button
                type="button"
                onClick={() => setCenterTab('twin')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-[10px] transition-colors ${
                  centerTab === 'twin'
                    ? 'bg-[#C8FF45] text-[#0B0D11] font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                3D Digital Twin
              </button>
              <button
                type="button"
                onClick={() => setCenterTab('radar')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-[10px] transition-colors ${
                  centerTab === 'radar'
                    ? 'bg-[#C8FF45] text-[#0B0D11] font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Risk Radar
              </button>
            </div>

            <span className="font-mono text-xs text-slate-400 tabular-nums">
              {overview.monitoring_sessions} session{overview.monitoring_sessions === 1 ? '' : 's'} · Risk {overview.risk_score}/100
            </span>
          </div>

          <div className={centerTab === 'twin' ? 'block' : 'hidden'}>
            <SiteTwin3D
              site={activeSite}
              zones={zones}
              workers={workers}
              alerts={alerts}
              heightClass="h-[480px] lg:h-[540px]"
              onSelectCamera={() => onNavigate('monitoring')}
              onSelectAlert={() => onNavigate('alerts')}
            />
          </div>
          {centerTab === 'radar' && <HazardRadar alerts={alerts} zones={zones} />}
        </div>

        {/* Right Side Panel: Live AI Activity Stream */}
        <div className="lg:col-span-4 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-[#D9F3F0]">Live AI Activity Stream</p>
              <h2 className="font-display text-base font-semibold text-white">
                Priority Incidents ({alerts.length})
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('alerts')}
              className="text-xs font-medium text-[#C8FF45] hover:underline"
            >
              View All
            </button>
          </div>

          <IncidentFeed
            alerts={alerts.slice(0, 4)}
            onUpdateStatus={handleStatusChange}
            compact
          />

          <div className="spatial-surface p-4 space-y-2">
            <p className="text-xs font-medium text-[#F59E0B]">Recommended Actions</p>
            <ul className="space-y-1.5 text-xs text-slate-300 leading-relaxed">
              {overview.recommendations.map((rec, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="font-mono text-[#C8FF45]">{i + 1}.</span>
                  <span>{rec}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* BOTTOM BAND: PPE Compliance, Compact Telemetry & Incident Timeline */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-12 gap-4 items-stretch">
        <div className="xl:col-span-4 spatial-surface p-4 sm:p-5 flex items-center">
          <PPEComplianceRing
            percentage={overview.ppe_compliance_rate}
            compliantCount={compliantCount}
            totalCount={workers.length}
            size={96}
          />
        </div>
        <div className="xl:col-span-2">
          <SafetyMetric
            label="Workers Tracked"
            value={overview.total_workers_detected}
            sublabel="Across active sessions"
            tone="mint"
          />
        </div>
        <div className="xl:col-span-2">
          <SafetyMetric
            label="Safety Violations"
            value={overview.total_safety_violations}
            sublabel="Threshold-verified"
            tone={overview.total_safety_violations > 0 ? 'amber' : 'volt'}
          />
        </div>
        <div className="xl:col-span-2">
          <SafetyMetric
            label="Critical Alerts"
            value={overview.critical_hazard_alerts}
            sublabel="Immediate triage"
            tone={overview.critical_hazard_alerts > 0 ? 'coral' : 'mint'}
          />
        </div>
        <div className="xl:col-span-2">
          <SystemHealthPanel
            wsConnected={wsConnected}
            visionConfigured={visionConfigured}
            mode={mode}
          />
        </div>
      </div>

      <EventTimeline
        alerts={alerts}
        durationSec={Math.max(6, ...alerts.map((a) => a.timestamp + 1))}
        onSeek={() => onNavigate('monitoring')}
      />
    </div>
  );
}
