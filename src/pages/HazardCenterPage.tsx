import { useEffect, useState } from 'react';
import { IncidentFeed } from '../components/hud/IncidentFeed';
import type { SocketEvent } from '../hooks/useSiteguardSocket';
import { api } from '../services/api';
import type { AlertStatus, AnalysisMode, HazardAlert } from '../types/siteguard';

export function HazardCenterPage({
  mode,
  lastSocketEvent,
  onToast,
}: {
  mode: AnalysisMode;
  lastSocketEvent: SocketEvent | null;
  onToast?: (msg: string, tone?: 'volt' | 'amber' | 'coral') => void;
}) {
  const [alerts, setAlerts] = useState<HazardAlert[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | AlertStatus>('all');
  const [severityFilter, setSeverityFilter] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [explainingId, setExplainingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAlerts = async () => {
    setLoading(true);
    try {
      const res = await api.getAlerts({
        mode,
        status: statusFilter,
        severity: severityFilter,
      });
      setAlerts(res.alerts);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAlerts();
  }, [mode, statusFilter, severityFilter]);

  useEffect(() => {
    if (!lastSocketEvent) return;
    if (lastSocketEvent.type === 'analysis:alert' || lastSocketEvent.type === 'alert:updated') {
      loadAlerts();
    }
  }, [lastSocketEvent]);

  const handleStatusChange = async (id: string, status: AlertStatus) => {
    const res = await api.updateAlertStatus(id, status);
    setAlerts((prev) => prev.map((a) => (a.id === id ? res.alert : a)));
    onToast?.(`Alert ${id} marked ${status}.`, status === 'resolved' ? 'volt' : 'amber');
  };

  const handleExplain = async (id: string) => {
    setError(null);
    setExplainingId(id);
    try {
      const res = await api.explainAlert(id);
      setAlerts((prev) => prev.map((a) => (a.id === id ? res.alert : a)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to summarize hazard');
    } finally {
      setExplainingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#D9F3F0]">Alert Triage Console</p>
          <h1 className="font-display text-2xl font-bold text-white tracking-tight">
            Incident Center
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | AlertStatus)}
            className="px-3 py-2 rounded-[10px] bg-[#11141B] border border-white/12 text-xs text-white"
          >
            <option value="all">All Statuses</option>
            <option value="new">New</option>
            <option value="acknowledged">Acknowledged</option>
            <option value="resolved">Resolved</option>
          </select>

          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="px-3 py-2 rounded-[10px] bg-[#11141B] border border-white/12 text-xs text-white"
          >
            <option value="all">All Severities</option>
            <option value="CRITICAL">Critical</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-[12px] bg-[#FF4F5E]/10 border border-[#FF4F5E]/35 text-xs text-red-200">
          {error}
        </div>
      )}

      {loading ? (
        <div className="spatial-surface p-8 text-center text-sm text-slate-400">
          Loading incident stream...
        </div>
      ) : (
        <IncidentFeed
          alerts={alerts}
          onUpdateStatus={handleStatusChange}
          onExplain={handleExplain}
          explainingId={explainingId}
        />
      )}
    </div>
  );
}
