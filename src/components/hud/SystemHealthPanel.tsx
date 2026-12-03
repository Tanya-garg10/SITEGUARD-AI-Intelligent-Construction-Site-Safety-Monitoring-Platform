import { Cpu, Radio, ShieldCheck } from 'lucide-react';
import type { AnalysisMode } from '../../types/siteguard';

interface SystemHealthPanelProps {
  wsConnected: boolean;
  visionConfigured: boolean | null;
  mode: AnalysisMode;
  maxUploadMb?: number;
}

export function SystemHealthPanel({
  wsConnected,
  visionConfigured,
  mode,
  maxUploadMb = 150,
}: SystemHealthPanelProps) {
  return (
    <div className="spatial-surface p-4 sm:p-5 space-y-3 h-full flex flex-col justify-between">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-slate-400">Monitoring Status</span>
        <span className="text-xs font-medium text-[#C8FF45]">
          {mode === 'demo' ? 'Demo Mode' : 'Real Pipeline'}
        </span>
      </div>

      <div className="space-y-2 text-xs">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-2 text-slate-300">
            <Radio className="h-3.5 w-3.5 text-[#D9F3F0]" />
            Event Stream
          </span>
          <span
            className={`font-mono text-[11px] ${
              wsConnected ? 'text-[#5EEAD4]' : 'text-[#F59E0B]'
            }`}
          >
            {wsConnected ? 'Connected' : 'Reconnecting'}
          </span>
        </div>

        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-2 text-slate-300">
            <Cpu className="h-3.5 w-3.5 text-[#D9F3F0]" />
            Vision Engine
          </span>
          <span
            className={`font-mono text-[11px] ${
              visionConfigured === null
                ? 'text-slate-400'
                : visionConfigured
                  ? 'text-[#5EEAD4]'
                  : 'text-[#F59E0B]'
            }`}
          >
            {visionConfigured === null
              ? 'Checking'
              : visionConfigured
                ? 'Ready'
                : 'Key Required'}
          </span>
        </div>

        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-2 text-slate-300">
            <ShieldCheck className="h-3.5 w-3.5 text-[#D9F3F0]" />
            Max Media Size
          </span>
          <span className="font-mono text-[11px] text-slate-200 tabular-nums">
            {maxUploadMb} MB
          </span>
        </div>
      </div>
    </div>
  );
}
