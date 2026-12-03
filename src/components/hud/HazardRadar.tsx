import { useState } from 'react';
import { SeverityIndicator } from '../SeverityText';
import type { HazardAlert, RestrictedZone } from '../../types/siteguard';

interface HazardRadarProps {
  alerts: HazardAlert[];
  zones: RestrictedZone[];
  onSelectAlert?: (alert: HazardAlert) => void;
  variant?: 'dark' | 'paper';
}

const SECTOR_ANGLES: Record<string, number> = {
  missing_helmet: 35,
  missing_vest: 125,
  restricted_zone_entry: 215,
  multiple_violations: 280,
  machinery_proximity: 325,
};

const SEVERITY_RADIUS: Record<string, number> = {
  CRITICAL: 32,
  HIGH: 64,
  MEDIUM: 94,
  LOW: 118,
};

const SEVERITY_COLOR: Record<string, string> = {
  CRITICAL: '#FF4F5E',
  HIGH: '#F59E0B',
  MEDIUM: '#EAB308',
  LOW: '#5EEAD4',
};

export function HazardRadar({
  alerts,
  zones,
  onSelectAlert,
  variant = 'dark',
}: HazardRadarProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selectedAlert = alerts.find((a) => a.id === selectedId) ?? alerts[0] ?? null;
  const isPaper = variant === 'paper';

  const blips = alerts.slice(0, 16).map((al, idx) => {
    const baseAngle = SECTOR_ANGLES[al.category] ?? 45;
    const spread = ((idx % 5) - 2) * 11;
    const rad = ((baseAngle + spread) * Math.PI) / 180;
    const dist = SEVERITY_RADIUS[al.severity] ?? 80;
    return {
      alert: al,
      cx: 150 + Math.cos(rad) * dist,
      cy: 150 + Math.sin(rad) * dist,
      color: SEVERITY_COLOR[al.severity] || '#C8FF45',
    };
  });

  return (
    <div className={isPaper ? 'editorial-surface p-5 sm:p-6 space-y-4' : 'spatial-surface p-5 space-y-4'}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className={`text-xs font-medium ${isPaper ? 'text-neutral-500' : 'text-[#D9F3F0]'}`}>
            Spatial Risk Distribution
          </p>
          <h3 className={`font-display text-base font-semibold ${isPaper ? 'text-[#11141B]' : 'text-white'}`}>
            Recorded Alert Concentration
          </h3>
        </div>
        <span className={`font-mono text-xs tabular-nums ${isPaper ? 'text-neutral-500' : 'text-slate-400'}`}>
          {alerts.length} alerts · {zones.length} zones
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
        <div className="md:col-span-6 flex justify-center">
          <svg viewBox="0 0 300 300" className="w-60 h-60">
            {[36, 68, 100, 132].map((r, i) => (
              <circle
                key={r}
                cx="150"
                cy="150"
                r={r}
                fill="none"
                stroke={
                  i === 0
                    ? 'rgba(255, 79, 94, 0.4)'
                    : isPaper
                      ? 'rgba(17, 20, 27, 0.12)'
                      : 'rgba(217, 243, 240, 0.14)'
                }
                strokeDasharray={i % 2 === 1 ? '4 4' : undefined}
              />
            ))}

            <line
              x1="150"
              y1="16"
              x2="150"
              y2="284"
              stroke={isPaper ? 'rgba(17, 20, 27, 0.08)' : 'rgba(255, 255, 255, 0.08)'}
            />
            <line
              x1="16"
              y1="150"
              x2="284"
              y2="150"
              stroke={isPaper ? 'rgba(17, 20, 27, 0.08)' : 'rgba(255, 255, 255, 0.08)'}
            />

            <g className="radar-sweep-arm" style={{ transformOrigin: '150px 150px' }}>
              <path
                d="M150,150 L150,16 A134,134 0 0,1 245,55 Z"
                fill={isPaper ? 'rgba(15, 118, 110, 0.07)' : 'rgba(200, 255, 69, 0.08)'}
              />
              <line
                x1="150"
                y1="150"
                x2="150"
                y2="16"
                stroke={isPaper ? 'rgba(15, 118, 110, 0.45)' : 'rgba(200, 255, 69, 0.55)'}
                strokeWidth="1.5"
              />
            </g>

            <text x="208" y="34" fill={isPaper ? '#6B7280' : '#94A3B8'} fontSize="9" fontFamily="JetBrains Mono, monospace">
              HELMET
            </text>
            <text x="210" y="272" fill={isPaper ? '#6B7280' : '#94A3B8'} fontSize="9" fontFamily="JetBrains Mono, monospace">
              VEST
            </text>
            <text x="24" y="272" fill={isPaper ? '#6B7280' : '#94A3B8'} fontSize="9" fontFamily="JetBrains Mono, monospace">
              ZONE
            </text>
            <text x="24" y="34" fill={isPaper ? '#6B7280' : '#94A3B8'} fontSize="9" fontFamily="JetBrains Mono, monospace">
              MULTI
            </text>

            {blips.map((b) => {
              const active = selectedAlert?.id === b.alert.id;
              return (
                <g
                  key={b.alert.id}
                  onClick={() => {
                    setSelectedId(b.alert.id);
                    onSelectAlert?.(b.alert);
                  }}
                  className="cursor-pointer"
                >
                  {active && (
                    <circle
                      cx={b.cx}
                      cy={b.cy}
                      r="11"
                      fill="none"
                      stroke={isPaper ? '#11141B' : '#C8FF45'}
                      strokeWidth="1.5"
                    />
                  )}
                  <circle
                    cx={b.cx}
                    cy={b.cy}
                    r="5.5"
                    fill={b.color}
                    stroke={isPaper ? '#FFFFFF' : '#0B0D11'}
                    strokeWidth="1.5"
                  />
                </g>
              );
            })}
          </svg>
        </div>

        <div className="md:col-span-6 space-y-3">
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            {(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'] as const).map((lvl) => {
              const count = alerts.filter((a) => a.severity === lvl).length;
              return (
                <div
                  key={lvl}
                  className={`p-3 rounded-[14px] border ${
                    isPaper
                      ? 'bg-[#F6F5F1] border-[#E5E3DC]'
                      : 'bg-[#0E1016] border-white/8'
                  }`}
                >
                  <SeverityIndicator level={lvl} theme={isPaper ? 'light' : 'dark'} />
                  <p
                    className={`font-mono text-base font-semibold mt-1 tabular-nums ${
                      isPaper ? 'text-[#11141B]' : 'text-white'
                    }`}
                  >
                    {count}
                  </p>
                </div>
              );
            })}
          </div>

          {selectedAlert ? (
            <div
              className={`p-3.5 rounded-[14px] border space-y-1 ${
                isPaper
                  ? 'bg-[#F6F5F1] border-[#E5E3DC]'
                  : 'bg-[#0E1016] border-white/10'
              }`}
            >
              <div className="flex items-center justify-between text-[11px]">
                <span className={`font-mono font-semibold ${isPaper ? 'text-[#11141B]' : 'text-[#C8FF45]'}`}>
                  {selectedAlert.id}
                </span>
                <span className={`tabular-nums ${isPaper ? 'text-neutral-500' : 'text-slate-400'}`}>
                  {selectedAlert.timestamp.toFixed(1)}s
                </span>
              </div>
              <p className={`text-xs leading-snug ${isPaper ? 'text-neutral-700' : 'text-slate-200'}`}>
                {selectedAlert.description}
              </p>
            </div>
          ) : (
            <p className={`text-xs ${isPaper ? 'text-neutral-500' : 'text-slate-400'}`}>
              No recorded alerts in the current mode. Run video analysis to populate risk distribution.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
