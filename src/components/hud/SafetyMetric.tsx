import { useEffect, useState } from 'react';

interface SafetyMetricProps {
  label: string;
  value: number;
  suffix?: string;
  sublabel?: string;
  tone?: 'volt' | 'mint' | 'amber' | 'coral' | 'neutral';
  variant?: 'dark' | 'paper';
}

const DARK_TONES = {
  volt: 'text-[#C8FF45]',
  mint: 'text-[#5EEAD4]',
  amber: 'text-[#F59E0B]',
  coral: 'text-[#FF4F5E]',
  neutral: 'text-white',
};

const PAPER_TONES = {
  volt: 'text-[#11141B]',
  mint: 'text-teal-700',
  amber: 'text-amber-700',
  coral: 'text-[#DC2626]',
  neutral: 'text-[#11141B]',
};

export function SafetyMetric({
  label,
  value,
  suffix = '',
  sublabel,
  tone = 'neutral',
  variant = 'dark',
}: SafetyMetricProps) {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setDisplay(value);
      return;
    }

    let frame = 0;
    const start = performance.now();
    const duration = 420;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(value * eased));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);

  const isPaper = variant === 'paper';

  return (
    <div
      className={
        isPaper
          ? 'editorial-surface p-4 sm:p-5'
          : 'spatial-surface p-4 sm:p-5'
      }
    >
      <p
        className={`text-xs font-medium ${
          isPaper ? 'text-neutral-500' : 'text-slate-400'
        }`}
      >
        {label}
      </p>
      <p
        className={`font-display text-2xl sm:text-[26px] font-bold mt-1.5 tabular-nums tracking-tight ${
          isPaper ? PAPER_TONES[tone] : DARK_TONES[tone]
        }`}
      >
        {display}
        {suffix}
      </p>
      {sublabel && (
        <p
          className={`text-[11px] mt-1 truncate ${
            isPaper ? 'text-neutral-500' : 'text-slate-500'
          }`}
        >
          {sublabel}
        </p>
      )}
    </div>
  );
}
