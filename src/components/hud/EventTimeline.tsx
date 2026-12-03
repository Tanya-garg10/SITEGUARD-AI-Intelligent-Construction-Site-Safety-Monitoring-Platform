import type { HazardAlert } from '../../types/siteguard';

interface EventTimelineProps {
  alerts: HazardAlert[];
  durationSec: number;
  currentTime?: number;
  onSeek?: (timestamp: number) => void;
}

export function EventTimeline({
  alerts,
  durationSec,
  currentTime = 0,
  onSeek,
}: EventTimelineProps) {
  const safeDuration = Math.max(1, durationSec);
  const playheadPct = Math.min(100, Math.max(0, (currentTime / safeDuration) * 100));

  return (
    <div className="spatial-surface p-4 sm:p-5 space-y-3">
      <div className="flex items-center justify-between text-xs">
        <div>
          <span className="font-medium text-white block">Incident Timeline</span>
          <span className="text-slate-400">
            Select a timestamp marker to jump directly to the event
          </span>
        </div>
        <span className="font-mono text-xs text-slate-300 tabular-nums">
          {currentTime.toFixed(1)}s / {safeDuration.toFixed(1)}s
        </span>
      </div>

      <div className="relative h-11 bg-[#0E1016] border border-white/8 rounded-[10px] px-3 flex items-center">
        <div className="w-full h-1 bg-white/10 rounded-full relative">
          <div
            className="absolute top-1/2 -translate-y-1/2 w-0.5 h-6 bg-[#C8FF45] pointer-events-none"
            style={{ left: `${playheadPct}%` }}
          />

          {alerts.map((al) => {
            const pct = Math.min(98, Math.max(2, (al.timestamp / safeDuration) * 100));
            const color =
              al.severity === 'CRITICAL'
                ? 'bg-[#FF4F5E]'
                : al.severity === 'HIGH'
                  ? 'bg-[#F59E0B]'
                  : 'bg-[#5EEAD4]';
            return (
              <button
                key={al.id}
                type="button"
                title={`${al.timestamp.toFixed(1)}s · ${al.category.replace(/_/g, ' ')}`}
                onClick={() => onSeek?.(al.timestamp)}
                style={{ left: `${pct}%` }}
                className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 h-3.5 w-3.5 rounded-full ${color} border-2 border-[#0B0D11] hover:scale-125 transition-transform`}
                aria-label={`Jump to ${al.timestamp.toFixed(1)}s`}
              />
            );
          })}
        </div>
      </div>

      {alerts.length > 0 && (
        <div className="flex flex-wrap gap-3 text-[11px] text-slate-400">
          {alerts.slice(0, 6).map((al) => (
            <button
              key={al.id}
              type="button"
              onClick={() => onSeek?.(al.timestamp)}
              className="font-mono hover:text-[#C8FF45] transition-colors tabular-nums"
            >
              {al.timestamp.toFixed(1)}s · {al.worker_tracking_id ?? al.category}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
