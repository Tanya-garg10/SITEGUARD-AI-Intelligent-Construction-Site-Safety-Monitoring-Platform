import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Shield } from 'lucide-react';

interface OpeningSequenceProps {
  onComplete: () => void;
}

export function OpeningSequence({ onComplete }: OpeningSequenceProps) {
  const [step, setStep] = useState(0);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      onComplete();
      return;
    }

    const t1 = setTimeout(() => setStep(1), 260);
    const t2 = setTimeout(() => setStep(2), 620);
    const tDone = setTimeout(onComplete, 1350);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(tDone);
    };
  }, [onComplete]);

  return (
    <motion.div
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.3 } }}
      className="fixed inset-0 z-50 bg-[#0B0D11] subtle-dot-grid flex flex-col items-center justify-center px-6"
    >
      <div className="max-w-md w-full spatial-surface p-7 space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-[10px] bg-[#C8FF45]/15 border border-[#C8FF45]/35 flex items-center justify-center">
              <Shield className="h-4 w-4 text-[#C8FF45]" />
            </div>
            <div>
              <h1 className="font-display text-base font-bold tracking-tight text-white">
                SITEGUARD AI
              </h1>
              <p className="text-xs text-slate-400">Intelligent Construction Operations</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onComplete}
            className="text-xs font-medium text-slate-400 hover:text-white transition-colors whitespace-nowrap"
          >
            Skip
          </button>
        </div>

        <svg viewBox="0 0 380 110" className="w-full h-24">
          <motion.rect
            x="24"
            y="18"
            width="136"
            height="74"
            rx="8"
            fill="rgba(217, 243, 240, 0.04)"
            stroke="rgba(217, 243, 240, 0.45)"
            strokeWidth="1.25"
            initial={{ pathLength: 0, opacity: 0 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: 0.55 }}
          />
          <motion.rect
            x="184"
            y="26"
            width="172"
            height="66"
            rx="8"
            fill="rgba(200, 255, 69, 0.05)"
            stroke="#C8FF45"
            strokeWidth="1.25"
            strokeDasharray="6 4"
            initial={{ pathLength: 0, opacity: 0 }}
            animate={{ pathLength: 1, opacity: step >= 1 ? 1 : 0 }}
            transition={{ duration: 0.45 }}
          />
          {[
            { cx: 34, cy: 28 },
            { cx: 150, cy: 28 },
            { cx: 346, cy: 36 },
          ].map((pt, i) => (
            <motion.circle
              key={i}
              cx={pt.cx}
              cy={pt.cy}
              r="4.5"
              fill="#C8FF45"
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: step >= 2 ? 1 : 0, opacity: step >= 2 ? 1 : 0 }}
              transition={{ delay: i * 0.06, duration: 0.2 }}
            />
          ))}
        </svg>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>
              {step === 0
                ? 'Loading site geometry...'
                : step === 1
                  ? 'Aligning camera sectors...'
                  : 'Ready'}
            </span>
            <span className="font-mono text-[#C8FF45] tabular-nums">
              {step === 0 ? '35%' : step === 1 ? '75%' : '100%'}
            </span>
          </div>
          <div className="h-1 bg-white/10 rounded-full overflow-hidden">
            <motion.div
              className="h-full bg-[#C8FF45]"
              initial={{ width: '15%' }}
              animate={{ width: step === 0 ? '35%' : step === 1 ? '75%' : '100%' }}
              transition={{ duration: 0.3 }}
            />
          </div>
        </div>
      </div>
    </motion.div>
  );
}
