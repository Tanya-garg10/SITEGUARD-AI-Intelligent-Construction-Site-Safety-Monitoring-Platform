import { useEffect, useState } from 'react';
import { WorkerTracker } from '../components/hud/WorkerTracker';
import { api } from '../services/api';
import type { AnalysisMode, WorkerRecord } from '../types/siteguard';

export function WorkerMonitoringPage({ mode }: { mode: AnalysisMode }) {
  const [workers, setWorkers] = useState<WorkerRecord[]>([]);
  const [privacyNotice, setPrivacyNotice] = useState('');
  const [filter, setFilter] = useState<'all' | 'compliant' | 'non_compliant'>('all');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api
      .getWorkers(mode)
      .then((res) => {
        setWorkers(res.workers);
        setPrivacyNotice(res.privacy_notice);
      })
      .finally(() => setLoading(false));
  }, [mode]);

  const filtered = workers.filter((w) => {
    if (filter === 'all') return true;
    if (filter === 'compliant') return w.compliance_status === 'compliant';
    return w.compliance_status !== 'compliant';
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#D9F3F0]">Session Tracking Telemetry</p>
          <h1 className="font-display text-2xl font-bold text-white tracking-tight">
            Worker Roster
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            {privacyNotice ||
              'Tracking IDs represent temporary visual bounding-box tracks and do not establish personal identity.'}
          </p>
        </div>

        <div className="flex items-center p-0.5 rounded-[12px] bg-[#11141B] border border-white/10 self-start">
          {(
            [
              { id: 'all', label: `All (${workers.length})` },
              {
                id: 'compliant',
                label: `Compliant (${workers.filter((w) => w.compliance_status === 'compliant').length})`,
              },
              {
                id: 'non_compliant',
                label: `Violations (${workers.filter((w) => w.compliance_status !== 'compliant').length})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-[10px] transition-colors whitespace-nowrap ${
                filter === tab.id
                  ? 'bg-[#C8FF45] text-[#0B0D11] font-semibold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <WorkerTracker workers={filtered} loading={loading} />
    </div>
  );
}
