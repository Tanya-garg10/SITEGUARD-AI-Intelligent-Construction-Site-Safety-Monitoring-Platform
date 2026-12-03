import React, { useState } from 'react';
import { Download, Pause, Play, Upload } from 'lucide-react';
import type { Detection, MonitoringSession, RestrictedZone } from '../../types/siteguard';

interface VisionMonitorProps {
  session: MonitoringSession | null;
  videoView: 'annotated' | 'original';
  onVideoViewChange: (v: 'annotated' | 'original') => void;
  showOverlay: boolean;
  onToggleOverlay: () => void;
  detections: Detection[];
  zones: RestrictedZone[];
  currentTime: number;
  onTimeUpdate: (time: number) => void;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  analyzing: boolean;
  stageLabel: string;
}

export function VisionMonitor({
  session,
  videoView,
  onVideoViewChange,
  showOverlay,
  onToggleOverlay,
  detections,
  zones,
  currentTime,
  onTimeUpdate,
  videoRef,
  analyzing,
  stageLabel,
}: VisionMonitorProps) {
  const [playing, setPlaying] = useState(false);

  const isImageSession = session
    ? /\.(jpg|jpeg|png|webp)$/i.test(session.filename)
    : false;

  const videoUrl = session
    ? `/api/analyze/video/${session.id}?variant=${videoView}&t=${session.progress}`
    : '';

  const togglePlay = () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      el.play().catch(() => {});
      setPlaying(true);
    } else {
      el.pause();
      setPlaying(false);
    }
  };

  return (
    <div className="spatial-surface overflow-hidden">
      {/* Studio Header Bar */}
      <div className="px-4 sm:px-5 py-3.5 border-b border-white/8 flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-slate-300 flex items-center gap-2 min-w-0">
          <span className="font-mono text-[#C8FF45]">VISION STUDIO</span>
          <span aria-hidden="true">/</span>
          <span className="font-medium text-white truncate">
            {session ? session.original_name : 'No media loaded'}
          </span>
          {session && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-slate-400 tabular-nums">
                {session.width}x{session.height} · {session.duration_sec}s
              </span>
            </>
          )}
        </div>

        {session && (
          <div className="flex items-center gap-2">
            <div className="flex items-center p-0.5 rounded-[10px] bg-[#0E1016] border border-white/10">
              <button
                type="button"
                onClick={() => onVideoViewChange('original')}
                className={`px-3 py-1 text-xs rounded-[8px] transition-colors whitespace-nowrap ${
                  videoView === 'original'
                    ? 'bg-white/15 text-white font-medium'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Original
              </button>
              <button
                type="button"
                disabled={!session.output_video_path}
                onClick={() => onVideoViewChange('annotated')}
                className={`px-3 py-1 text-xs rounded-[8px] transition-colors disabled:opacity-40 whitespace-nowrap ${
                  videoView === 'annotated'
                    ? 'bg-[#C8FF45] text-[#0B0D11] font-semibold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                AI Annotated
              </button>
            </div>

            <button
              type="button"
              onClick={onToggleOverlay}
              className={`px-3 py-1.5 text-xs rounded-[10px] border transition-colors whitespace-nowrap ${
                showOverlay
                  ? 'border-[#D9F3F0]/40 bg-[#D9F3F0]/12 text-[#D9F3F0]'
                  : 'border-white/10 text-slate-400 hover:text-white'
              }`}
            >
              Detections Overlay
            </button>
          </div>
        )}
      </div>

      {/* Cinematic Viewport */}
      <div className="relative aspect-video bg-[#08090C] flex items-center justify-center">
        {!session ? (
          <div className="text-center p-8 space-y-3">
            <Upload className="h-8 w-8 text-[#C8FF45]/80 mx-auto" />
            <p className="text-sm text-slate-300">
              Upload construction footage or load a bundled sample video to run PPE and zone detection.
            </p>
          </div>
        ) : isImageSession ? (
          <img
            src={videoUrl}
            alt={session.original_name}
            className="w-full h-full object-contain"
          />
        ) : (
          <video
            ref={videoRef}
            key={videoUrl}
            src={videoUrl}
            controls
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onTimeUpdate={(e) => onTimeUpdate(e.currentTarget.currentTime)}
            className="w-full h-full object-contain"
          />
        )}

        {/* SVG Detection & Zone Overlay */}
        {session && showOverlay && (
          <svg
            viewBox="0 0 1000 1000"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 w-full h-full"
          >
            {zones.map((z) => (
              <polygon
                key={z.id}
                points={z.polygon_coordinates
                  .map((p) => `${p.x * 1000},${p.y * 1000}`)
                  .join(' ')}
                fill="rgba(245, 158, 11, 0.12)"
                stroke="#F59E0B"
                strokeWidth="2.5"
                strokeDasharray="10 6"
              />
            ))}

            {detections.map((d) => {
              const x = d.bounding_box.x1 * 1000;
              const y = d.bounding_box.y1 * 1000;
              const w = Math.max(10, (d.bounding_box.x2 - d.bounding_box.x1) * 1000);
              const h = Math.max(10, (d.bounding_box.y2 - d.bounding_box.y1) * 1000);
              const hasViolation =
                (d.ppe_status?.missing_items?.length ?? 0) > 0 || Boolean(d.zone_violation);
              const stroke = hasViolation ? '#FF4F5E' : '#C8FF45';
              const textColor = hasViolation ? '#FFFFFF' : '#0B0D11';
              const label = `${d.tracking_id ?? 'WRK'} ${(d.confidence * 100).toFixed(0)}%${
                hasViolation ? ' · VIOLATION' : ' · OK'
              }`;
              return (
                <g key={d.id}>
                  <rect
                    x={x}
                    y={y}
                    width={w}
                    height={h}
                    rx="6"
                    fill="transparent"
                    stroke={stroke}
                    strokeWidth="3"
                  />
                  <rect
                    x={x}
                    y={Math.max(0, y - 26)}
                    width={Math.min(340, label.length * 10 + 16)}
                    height="24"
                    rx="4"
                    fill={stroke}
                  />
                  <text
                    x={x + 8}
                    y={Math.max(16, y - 9)}
                    fill={textColor}
                    fontSize="14"
                    fontWeight="600"
                  >
                    {label}
                  </text>
                </g>
              );
            })}
          </svg>
        )}
      </div>

      {/* Bottom Playback & Progress Strip */}
      {session && (
        <div className="px-4 sm:px-5 py-3.5 border-t border-white/8 flex flex-wrap items-center justify-between gap-4 bg-[#11141B]">
          <div className="flex items-center gap-3 flex-1 min-w-[220px]">
            {!isImageSession && (
              <button
                type="button"
                onClick={togglePlay}
                className="p-2 rounded-[10px] bg-[#C8FF45]/15 border border-[#C8FF45]/35 text-[#C8FF45] hover:bg-[#C8FF45]/25 transition-colors"
                aria-label={playing ? 'Pause video' : 'Play video'}
              >
                {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              </button>
            )}
            <div className="flex-1">
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="text-slate-300">
                  {analyzing
                    ? stageLabel || 'Processing frames...'
                    : session.status === 'completed'
                      ? `Processed ${session.frames_processed}/${session.total_frames} frames · ${currentTime.toFixed(1)}s`
                      : `Status: ${session.status}`}
                </span>
                <span className="font-mono text-[#C8FF45] tabular-nums">
                  {session.progress}%
                </span>
              </div>
              <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#C8FF45] transition-all duration-300"
                  style={{ width: `${session.progress}%` }}
                />
              </div>
            </div>
          </div>

          {session.output_video_path && (
            <a
              href={`/api/analyze/video/${session.id}?variant=annotated&download=1`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] bg-[#0E1016] hover:bg-white/10 border border-white/12 text-xs font-medium text-[#D9F3F0] transition-colors whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5 text-[#C8FF45]" />
              Download Annotated Output
            </a>
          )}
        </div>
      )}
    </div>
  );
}
