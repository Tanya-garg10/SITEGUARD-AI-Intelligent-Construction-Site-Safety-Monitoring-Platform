interface PPEComplianceRingProps {
  percentage: number;
  compliantCount?: number;
  totalCount?: number;
  size?: number;
  variant?: 'dark' | 'paper';
}

export function PPEComplianceRing({
  percentage,
  compliantCount,
  totalCount,
  size = 104,
  variant = 'dark',
}: PPEComplianceRingProps) {
  const clamped = Math.max(0, Math.min(100, percentage));
  const strokeWidth = 9;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  const isPaper = variant === 'paper';
  const color =
    clamped >= 85
      ? isPaper
        ? '#0F766E'
        : '#C8FF45'
      : clamped >= 65
        ? '#F59E0B'
        : '#FF4F5E';

  return (
    <div className="flex items-center gap-4">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={isPaper ? 'rgba(17, 20, 27, 0.08)' : 'rgba(255, 255, 255, 0.08)'}
            strokeWidth={strokeWidth}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            strokeLinecap="round"
            className="transition-all duration-500"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span
            className={`font-display text-xl font-bold tabular-nums ${
              isPaper ? 'text-[#11141B]' : 'text-white'
            }`}
          >
            {clamped}%
          </span>
          <span
            className={`text-[10px] font-medium ${
              isPaper ? 'text-neutral-500' : 'text-slate-400'
            }`}
          >
            PPE Rate
          </span>
        </div>
      </div>

      <div className="space-y-1 text-xs">
        <p className={`font-display font-semibold ${isPaper ? 'text-[#11141B]' : 'text-white'}`}>
          PPE Compliance
        </p>
        <p className={`leading-snug ${isPaper ? 'text-neutral-600' : 'text-slate-400'}`}>
          Helmet + high-visibility vest verification across tracked workers.
        </p>
        {typeof totalCount === 'number' && typeof compliantCount === 'number' && (
          <p
            className={`font-mono text-[11px] tabular-nums ${
              isPaper ? 'text-teal-700' : 'text-[#D9F3F0]'
            }`}
          >
            {compliantCount} / {totalCount} compliant
          </p>
        )}
      </div>
    </div>
  );
}
