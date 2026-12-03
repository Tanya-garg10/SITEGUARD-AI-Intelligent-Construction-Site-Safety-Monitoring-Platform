import { AnimatePresence, motion } from 'motion/react';
import { Check, CheckCheck, Sparkles } from 'lucide-react';
import { SeverityIndicator, SiteImage } from '../SeverityText';
import type { AlertStatus, HazardAlert } from '../../types/siteguard';

interface IncidentFeedProps {
  alerts: HazardAlert[];
  onUpdateStatus?: (id: string, status: AlertStatus) => void;
  onExplain?: (id: string) => void;
  explainingId?: string | null;
  compact?: boolean;
}

const FALLBACK_EVIDENCE_IMAGES = [
  '/src/assets/images/alert_evidence_beam_1796234535710.jpg',
  '/src/assets/images/ppe_inspection_closeup_1796224180643.jpg',
  '/src/assets/images/cctv_zone_crane_1796224179439.jpg',
  '/src/assets/images/zone_hoist_bay_1796234535312.jpg',
];

export function IncidentFeed({
  alerts,
  onUpdateStatus,
  onExplain,
  explainingId,
  compact = false,
}: IncidentFeedProps) {
  if (alerts.length === 0) {
    return (
      <div className="spatial-surface p-6 text-center text-xs text-slate-400">
        No hazard incidents recorded for the active mode and filter.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <AnimatePresence initial={false}>
        {alerts.map((al, idx) => {
          const isCritical = al.severity === 'CRITICAL';
          const fallbackImg = FALLBACK_EVIDENCE_IMAGES[idx % FALLBACK_EVIDENCE_IMAGES.length];
          return (
            <motion.div
              key={al.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className={`spatial-surface p-4 transition-colors ${
                isCritical ? 'border-[#FF4F5E]/40' : ''
              }`}
            >
              <div className={compact ? 'space-y-2' : 'flex flex-col sm:flex-row items-start gap-4'}>
                {!compact && (
                  <div className="w-full sm:w-44 aspect-video rounded-[10px] overflow-hidden border border-white/10 shrink-0 bg-[#0E1016]">
                    <SiteImage
                      src={al.evidence_path || fallbackImg}
                      alt={`Evidence frame for ${al.id}`}
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}

                <div className="flex-1 min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 text-slate-400">
                      <span className="font-mono text-white font-medium">{al.id}</span>
                      <span aria-hidden="true">·</span>
                      <SeverityIndicator level={al.severity} />
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{al.timestamp.toFixed(1)}s</span>
                    </div>
                    <span className="text-[11px] font-medium capitalize text-slate-300">
                      {al.status}
                    </span>
                  </div>

                  <p className="text-xs sm:text-[13px] text-slate-200 leading-relaxed">
                    {al.description}
                  </p>

                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                    <span>{al.camera_source}</span>
                    {al.worker_tracking_id && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-[#D9F3F0]">{al.worker_tracking_id}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">Conf {(al.confidence * 100).toFixed(0)}%</span>
                  </div>

                  {al.ai_explanation && (
                    <div className="mt-2 p-3 rounded-[10px] bg-[#0E1016] border border-white/10 text-xs text-slate-200 leading-relaxed">
                      <span className="text-[#C8FF45] font-medium block mb-0.5">
                        Safety Advisory Summary
                      </span>
                      {al.ai_explanation}
                    </div>
                  )}

                  {(onUpdateStatus || onExplain) && (
                    <div className="pt-1 flex flex-wrap items-center gap-2">
                      {onUpdateStatus && al.status === 'new' && (
                        <button
                          type="button"
                          onClick={() => onUpdateStatus(al.id, 'acknowledged')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] bg-[#F59E0B] hover:bg-amber-400 text-[#0B0D11] text-[11px] font-semibold transition-colors whitespace-nowrap"
                        >
                          <Check className="h-3 w-3" />
                          Acknowledge
                        </button>
                      )}
                      {onUpdateStatus && al.status !== 'resolved' && (
                        <button
                          type="button"
                          onClick={() => onUpdateStatus(al.id, 'resolved')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] bg-[#C8FF45] hover:bg-[#d7ff70] text-[#0B0D11] text-[11px] font-semibold transition-colors whitespace-nowrap"
                        >
                          <CheckCheck className="h-3 w-3" />
                          Resolve
                        </button>
                      )}
                      {onExplain && (
                        <button
                          type="button"
                          disabled={explainingId === al.id}
                          onClick={() => onExplain(al.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] bg-[#0E1016] hover:bg-white/10 border border-white/12 text-[11px] font-medium text-[#D9F3F0] transition-colors disabled:opacity-50 whitespace-nowrap"
                        >
                          <Sparkles className="h-3 w-3 text-[#C8FF45]" />
                          {explainingId === al.id ? 'Summarizing...' : 'Summarize'}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
