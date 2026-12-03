import { useEffect, useState } from 'react';
import { AlertOctagon, AlertTriangle, CheckCircle2, Info, ShieldAlert } from 'lucide-react';
import type { SeverityLevel } from '../types/siteguard';

export function SeverityIndicator({
  level,
  theme = 'dark',
}: {
  level: SeverityLevel;
  theme?: 'dark' | 'light';
}) {
  switch (level) {
    case 'CRITICAL':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#FF4F5E] tabular-nums">
          <AlertOctagon className="h-3.5 w-3.5 shrink-0" />
          Critical
        </span>
      );
    case 'HIGH':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#F59E0B] tabular-nums">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          High
        </span>
      );
    case 'MEDIUM':
      return (
        <span
          className={`inline-flex items-center gap-1.5 text-xs font-medium tabular-nums ${
            theme === 'light' ? 'text-amber-700' : 'text-amber-300'
          }`}
        >
          <Info className="h-3.5 w-3.5 shrink-0" />
          Medium
        </span>
      );
    default:
      return (
        <span
          className={`inline-flex items-center gap-1.5 text-xs font-medium tabular-nums ${
            theme === 'light' ? 'text-teal-700' : 'text-[#5EEAD4]'
          }`}
        >
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          Low
        </span>
      );
  }
}

export function SiteImage({
  src,
  alt,
  className = '',
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (failed || !src) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#161A23] text-slate-400 border border-white/10 ${className}`}
      >
        <ShieldAlert className="h-7 w-7 text-[#C8FF45]/80 mb-2" />
        <span className="text-xs font-medium text-slate-300 px-3 text-center">{alt}</span>
      </div>
    );
  }

  return (
    <img
      key={src}
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
