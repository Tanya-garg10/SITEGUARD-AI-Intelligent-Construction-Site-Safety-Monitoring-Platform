import { CheckCircle2, HardHat, ShieldAlert } from 'lucide-react';
import type { WorkerRecord } from '../../types/siteguard';

interface WorkerTrackerProps {
  workers: WorkerRecord[];
  loading?: boolean;
}

export function WorkerTracker({ workers, loading }: WorkerTrackerProps) {
  if (loading) {
    return (
      <div className="spatial-surface p-8 text-center text-sm text-slate-400">
        Loading tracked worker records...
      </div>
    );
  }

  if (workers.length === 0) {
    return (
      <div className="spatial-surface p-10 text-center space-y-2">
        <HardHat className="h-8 w-8 text-slate-500 mx-auto" />
        <p className="text-sm text-slate-300">
          No tracked workers recorded for this filter.
        </p>
      </div>
    );
  }

  return (
    <div className="spatial-surface overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#0E1016] border-b border-white/8 text-slate-400 text-[11px]">
            <tr>
              <th className="px-4 py-3 font-medium">Track ID</th>
              <th className="px-4 py-3 font-medium">PPE Status</th>
              <th className="px-4 py-3 font-medium">Helmet</th>
              <th className="px-4 py-3 font-medium">Reflective Vest</th>
              <th className="px-4 py-3 font-medium text-right">Confidence</th>
              <th className="px-4 py-3 font-medium text-right">Last Timestamp</th>
              <th className="px-4 py-3 font-medium text-right">Violations</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/8 text-slate-200">
            {workers.map((w) => (
              <tr
                key={`${w.session_id}-${w.tracking_id}`}
                className="hover:bg-white/[0.03] transition-colors h-11"
              >
                <td className="px-4 py-3 font-mono font-semibold text-[#C8FF45]">
                  {w.tracking_id}
                </td>
                <td className="px-4 py-3">
                  {w.compliance_status === 'compliant' ? (
                    <span className="inline-flex items-center gap-1.5 text-[#5EEAD4] font-medium">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Compliant
                    </span>
                  ) : (
                    <span
                      className={`inline-flex items-center gap-1.5 font-medium ${
                        w.zone_intrusion ? 'text-[#FF4F5E]' : 'text-[#F59E0B]'
                      }`}
                    >
                      <ShieldAlert className="h-3.5 w-3.5" />
                      {w.zone_intrusion ? 'Zone + PPE Alert' : 'Missing PPE'}
                    </span>
                  )}
                </td>
                <td className="px-4 py-3">
                  <span className={w.has_helmet ? 'text-[#5EEAD4]' : 'text-[#FF4F5E]'}>
                    {w.has_helmet ? 'Verified' : 'Missing'}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <span className={w.has_vest ? 'text-[#5EEAD4]' : 'text-[#F59E0B]'}>
                    {w.has_vest ? 'Verified' : 'Missing'}
                  </span>
                </td>
                <td className="px-4 py-3 text-right font-mono tabular-nums">
                  {(w.confidence * 100).toFixed(0)}%
                </td>
                <td className="px-4 py-3 text-right font-mono tabular-nums">
                  {w.last_detection_timestamp.toFixed(1)}s
                </td>
                <td className="px-4 py-3 text-right font-mono tabular-nums">
                  {w.associated_violations}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
