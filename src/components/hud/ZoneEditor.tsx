import React, { useRef, useState } from 'react';
import { Camera, CheckCircle2, Crosshair, RotateCcw } from 'lucide-react';
import { SiteImage } from '../SeverityText';
import type { Point2D, RestrictedZone, Site } from '../../types/siteguard';

interface ZoneEditorProps {
  sites: Site[];
  selectedSiteId: string;
  onSiteChange: (id: string) => void;
  displayImage: string;
  zones: RestrictedZone[];
  draftPoints: Point2D[];
  onAddPoint: (pt: Point2D) => void;
  onUndoPoint: () => void;
  testMode: boolean;
  onToggleTestMode: () => void;
  testPoint: Point2D | null;
  onSetTestPoint: (pt: Point2D) => void;
  matchedTestZone?: RestrictedZone;
}

const CAMERA_CONES = [
  { id: 'CAM-01', x: 90, y: 110, path: 'M 90 110 L 340 220 L 240 420 Z' },
  { id: 'CAM-02', x: 910, y: 120, path: 'M 910 120 L 620 260 L 720 470 Z' },
  { id: 'CAM-03', x: 110, y: 860, path: 'M 110 860 L 380 650 L 290 480 Z' },
];

export function ZoneEditor({
  sites,
  selectedSiteId,
  onSiteChange,
  displayImage,
  zones,
  draftPoints,
  onAddPoint,
  onUndoPoint,
  testMode,
  onToggleTestMode,
  testPoint,
  onSetTestPoint,
  matchedTestZone,
}: ZoneEditorProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [showCameraCones, setShowCameraCones] = useState(true);

  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    if (testMode) {
      onSetTestPoint({ x, y });
    } else {
      onAddPoint({ x, y });
    }
  };

  return (
    <div className="spatial-surface overflow-hidden">
      <div className="px-4 sm:px-5 py-3.5 border-b border-white/8 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="font-mono text-xs text-[#C8FF45]">ZONE DESIGNER</span>
          <select
            value={selectedSiteId}
            onChange={(e) => onSiteChange(e.target.value)}
            className="px-3 py-1.5 rounded-[10px] bg-[#0E1016] border border-white/12 text-xs text-white"
          >
            {sites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.site_name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowCameraCones((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] text-xs font-medium border transition-colors whitespace-nowrap ${
              showCameraCones
                ? 'bg-[#D9F3F0]/15 text-[#D9F3F0] border-[#D9F3F0]/35'
                : 'bg-[#0E1016] text-slate-400 border-white/12 hover:text-white'
            }`}
          >
            <Camera className="h-3.5 w-3.5" />
            Camera Coverage
          </button>

          <button
            type="button"
            onClick={onToggleTestMode}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] text-xs font-medium border transition-colors whitespace-nowrap ${
              testMode
                ? 'bg-[#C8FF45] text-[#0B0D11] border-[#C8FF45] font-semibold'
                : 'bg-[#0E1016] text-slate-300 border-white/12 hover:text-white'
            }`}
          >
            <Crosshair className="h-3.5 w-3.5" />
            {testMode ? 'Testing Ground Point' : 'Test Ground Point'}
          </button>

          <button
            type="button"
            disabled={draftPoints.length === 0}
            onClick={onUndoPoint}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[10px] bg-[#0E1016] border border-white/12 text-xs text-slate-300 disabled:opacity-40 whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Undo
          </button>
        </div>
      </div>

      <div
        ref={containerRef}
        onClick={handleClick}
        className="relative aspect-video bg-[#08090C] subtle-dot-grid cursor-crosshair select-none"
      >
        <SiteImage
          src={displayImage}
          alt="Site camera blueprint reference"
          className="w-full h-full object-cover opacity-80"
        />

        <svg
          viewBox="0 0 1000 1000"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full pointer-events-none"
        >
          {/* Optional Camera Coverage Cones */}
          {showCameraCones &&
            CAMERA_CONES.map((cam) => (
              <g key={cam.id}>
                <path
                  d={cam.path}
                  fill="rgba(217, 243, 240, 0.12)"
                  stroke="rgba(217, 243, 240, 0.45)"
                  strokeWidth="1.5"
                  strokeDasharray="6 4"
                />
                <circle cx={cam.x} cy={cam.y} r="10" fill="#D9F3F0" stroke="#0B0D11" strokeWidth="2.5" />
                <text x={cam.x + 14} y={cam.y + 5} fill="#D9F3F0" fontSize="16" fontWeight="600">
                  {cam.id}
                </text>
              </g>
            ))}

          {zones.map((z) => {
            const isCrit = z.severity === 'CRITICAL';
            return (
              <g key={z.id}>
                <polygon
                  points={z.polygon_coordinates
                    .map((p) => `${p.x * 1000},${p.y * 1000}`)
                    .join(' ')}
                  fill={isCrit ? 'rgba(255, 79, 94, 0.22)' : 'rgba(245, 158, 11, 0.18)'}
                  stroke={isCrit ? '#FF4F5E' : '#F59E0B'}
                  strokeWidth="3"
                />
                {z.polygon_coordinates[0] && (
                  <text
                    x={z.polygon_coordinates[0].x * 1000 + 8}
                    y={Math.max(24, z.polygon_coordinates[0].y * 1000 + 22)}
                    fill="#FFFFFF"
                    fontSize="18"
                    fontWeight="700"
                  >
                    {z.zone_name}
                  </text>
                )}
              </g>
            );
          })}

          {draftPoints.length > 0 && (
            <g>
              <polygon
                points={draftPoints.map((p) => `${p.x * 1000},${p.y * 1000}`).join(' ')}
                fill="rgba(200, 255, 69, 0.18)"
                stroke="#C8FF45"
                strokeWidth="3"
                strokeDasharray="8 6"
              />
              {draftPoints.map((p, idx) => (
                <circle
                  key={idx}
                  cx={p.x * 1000}
                  cy={p.y * 1000}
                  r="8"
                  fill="#C8FF45"
                  stroke="#0B0D11"
                  strokeWidth="2"
                />
              ))}
            </g>
          )}

          {testPoint && (
            <circle
              cx={testPoint.x * 1000}
              cy={testPoint.y * 1000}
              r="11"
              fill={matchedTestZone ? '#FF4F5E' : '#C8FF45'}
              stroke="#FFFFFF"
              strokeWidth="3"
            />
          )}
        </svg>
      </div>

      <div className="px-4 sm:px-5 py-3 border-t border-white/8 text-xs text-slate-300 bg-[#11141B]">
        {testMode ? (
          testPoint ? (
            matchedTestZone ? (
              <span className="text-[#FF4F5E] font-medium">
                Intrusion detected inside "{matchedTestZone.zone_name}" ({matchedTestZone.severity}) at ({testPoint.x.toFixed(2)}, {testPoint.y.toFixed(2)}).
              </span>
            ) : (
              <span className="text-[#5EEAD4] font-medium inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Ground point ({testPoint.x.toFixed(2)}, {testPoint.y.toFixed(2)}) is outside all restricted polygons.
              </span>
            )
          ) : (
            <span>Click anywhere on the site frame to test worker ground-contact coordinates.</span>
          )
        ) : (
          <span>
            Polygon vertices placed: <strong className="font-mono text-[#C8FF45]">{draftPoints.length}</strong> (minimum 3 required)
          </span>
        )}
      </div>
    </div>
  );
}
