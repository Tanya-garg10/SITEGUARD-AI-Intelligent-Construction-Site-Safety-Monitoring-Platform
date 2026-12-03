import React, { useEffect, useRef, useState } from 'react';
import { Plus, Trash2, Upload } from 'lucide-react';
import { ZoneEditor } from '../components/hud/ZoneEditor';
import { SeverityIndicator } from '../components/SeverityText';
import { api } from '../services/api';
import type { Point2D, RestrictedZone, SeverityLevel, Site } from '../types/siteguard';

function pointInPolygonClient(pt: Point2D, poly: Point2D[]): boolean {
  if (poly.length < 3) return false;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect =
      yi > pt.y !== yj > pt.y && pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function RestrictedZonesPage({
  onToast,
}: {
  onToast?: (msg: string, tone?: 'volt' | 'amber' | 'coral') => void;
}) {
  const [sites, setSites] = useState<Site[]>([]);
  const [selectedSiteId, setSelectedSiteId] = useState<string>('');
  const [zones, setZones] = useState<RestrictedZone[]>([]);
  const [draftPoints, setDraftPoints] = useState<Point2D[]>([]);
  const [zoneName, setZoneName] = useState('');
  const [severity, setSeverity] = useState<SeverityLevel>('CRITICAL');
  const [customImage, setCustomImage] = useState<string | null>(null);
  const [testMode, setTestMode] = useState(false);
  const [testPoint, setTestPoint] = useState<Point2D | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [newSiteOpen, setNewSiteOpen] = useState(false);
  const [newSiteName, setNewSiteName] = useState('');
  const [newSiteLocation, setNewSiteLocation] = useState('');

  const imgInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api.getSites().then((res) => {
      setSites(res.sites);
      if (res.sites.length > 0) setSelectedSiteId(res.sites[0].id);
    });
  }, []);

  useEffect(() => {
    if (selectedSiteId) {
      api.getZones(selectedSiteId).then((res) => setZones(res.zones));
      setDraftPoints([]);
      setTestPoint(null);
      setCustomImage(null);
    }
  }, [selectedSiteId]);

  const activeSite = sites.find((s) => s.id === selectedSiteId) ?? sites[0];
  const displayImage =
    customImage ||
    zones[0]?.image_source ||
    activeSite?.preview_image ||
    '/src/assets/images/zone_trench_perimeter_1796234535200.jpg';

  const handleSaveZone = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!selectedSiteId || !zoneName.trim() || draftPoints.length < 3) {
      setError('Enter a zone name and place at least 3 blueprint vertices.');
      return;
    }
    setSaving(true);
    try {
      const res = await api.createZone({
        site_id: selectedSiteId,
        zone_name: zoneName.trim(),
        polygon_coordinates: draftPoints,
        severity,
        image_source:
          customImage ||
          activeSite?.preview_image ||
          '/src/assets/images/zone_hoist_bay_1796234535312.jpg',
      });
      setZones((prev) => [res.zone, ...prev]);
      setZoneName('');
      setDraftPoints([]);
      onToast?.(`Saved restricted zone "${res.zone.zone_name}".`, 'volt');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save zone');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteZone = async (id: string) => {
    await api.deleteZone(id);
    setZones((prev) => prev.filter((z) => z.id !== id));
    onToast?.('Restricted zone removed.', 'amber');
  };

  const handleCreateSite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSiteName.trim() || !newSiteLocation.trim()) return;
    const res = await api.createSite({
      site_name: newSiteName.trim(),
      location: newSiteLocation.trim(),
      description: 'Configured construction zone sector',
    });
    setSites((prev) => [res.site, ...prev]);
    setSelectedSiteId(res.site.id);
    setNewSiteName('');
    setNewSiteLocation('');
    setNewSiteOpen(false);
    onToast?.(`Created site "${res.site.site_name}".`, 'volt');
  };

  const handleUploadCustomImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setCustomImage(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const matchedTestZone = testPoint
    ? zones.find((z) => pointInPolygonClient(testPoint, z.polygon_coordinates))
    : undefined;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#D9F3F0]">Perimeter Geometry</p>
          <h1 className="font-display text-2xl font-bold text-white tracking-tight">
            Zone Designer
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={imgInputRef}
            type="file"
            accept="image/*"
            onChange={handleUploadCustomImage}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => imgInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[12px] bg-[#11141B] hover:bg-white/5 border border-white/12 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5 text-[#D9F3F0]" />
            Upload Site Image
          </button>
          <button
            type="button"
            onClick={() => setNewSiteOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[12px] bg-[#C8FF45] hover:bg-[#d7ff70] text-[#0B0D11] text-xs font-semibold transition-colors whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            New Site
          </button>
        </div>
      </div>

      {newSiteOpen && (
        <form
          onSubmit={handleCreateSite}
          className="spatial-surface p-5 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
        >
          <div>
            <label className="block text-xs text-slate-400 mb-1.5">Site Name</label>
            <input
              type="text"
              required
              value={newSiteName}
              onChange={(e) => setNewSiteName(e.target.value)}
              placeholder="South Crane Corridor"
              className="w-full px-3 py-2 rounded-[10px] bg-[#0E1016] border border-white/12 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1.5">Location</label>
            <input
              type="text"
              required
              value={newSiteLocation}
              onChange={(e) => setNewSiteLocation(e.target.value)}
              placeholder="Gate A · Foundation Slab"
              className="w-full px-3 py-2 rounded-[10px] bg-[#0E1016] border border-white/12 text-xs text-white"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="px-4 py-2 rounded-[10px] bg-[#C8FF45] hover:bg-[#d7ff70] text-[#0B0D11] text-xs font-semibold"
            >
              Save Site
            </button>
            <button
              type="button"
              onClick={() => setNewSiteOpen(false)}
              className="px-3 py-2 rounded-[10px] bg-white/10 text-xs text-slate-300"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {error && (
        <div className="p-3.5 rounded-[12px] bg-[#FF4F5E]/10 border border-[#FF4F5E]/35 text-xs text-red-200">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8">
          <ZoneEditor
            sites={sites}
            selectedSiteId={selectedSiteId}
            onSiteChange={setSelectedSiteId}
            displayImage={displayImage}
            zones={zones}
            draftPoints={draftPoints}
            onAddPoint={(pt) => setDraftPoints((p) => [...p, pt])}
            onUndoPoint={() => setDraftPoints((p) => p.slice(0, -1))}
            testMode={testMode}
            onToggleTestMode={() => {
              setTestMode((v) => !v);
              setTestPoint(null);
            }}
            testPoint={testPoint}
            onSetTestPoint={setTestPoint}
            matchedTestZone={matchedTestZone}
          />
        </div>

        <div className="lg:col-span-4 space-y-5">
          <form onSubmit={handleSaveZone} className="spatial-surface p-5 space-y-4">
            <h2 className="font-display text-sm font-semibold text-white">
              Save Restricted Polygon
            </h2>
            <div>
              <label className="block text-xs text-slate-400 mb-1.5">Zone Name</label>
              <input
                type="text"
                value={zoneName}
                onChange={(e) => setZoneName(e.target.value)}
                placeholder="e.g. Crane Swing Perimeter"
                className="w-full px-3 py-2 rounded-[10px] bg-[#0E1016] border border-white/12 text-xs text-white"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1.5">Risk Severity</label>
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value as SeverityLevel)}
                className="w-full px-3 py-2 rounded-[10px] bg-[#0E1016] border border-white/12 text-xs text-white"
              >
                <option value="CRITICAL">CRITICAL</option>
                <option value="HIGH">HIGH</option>
                <option value="MEDIUM">MEDIUM</option>
                <option value="LOW">LOW</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={saving || draftPoints.length < 3}
                className="flex-1 py-2.5 px-4 rounded-[12px] bg-[#C8FF45] hover:bg-[#d7ff70] disabled:opacity-50 text-[#0B0D11] text-xs font-semibold transition-colors"
              >
                {saving ? 'Saving...' : 'Save Zone'}
              </button>
              <button
                type="button"
                onClick={() => setDraftPoints([])}
                className="py-2.5 px-3.5 rounded-[12px] bg-white/10 hover:bg-white/15 text-xs text-slate-300"
              >
                Clear
              </button>
            </div>
          </form>

          <div className="spatial-surface p-5 space-y-3">
            <h2 className="font-display text-sm font-semibold text-white">
              Active Site Polygons ({zones.length})
            </h2>
            {zones.length === 0 ? (
              <p className="text-xs text-slate-400">No restricted polygons configured for this site.</p>
            ) : (
              <div className="divide-y divide-white/8">
                {zones.map((z) => (
                  <div key={z.id} className="py-3 flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium text-white">{z.zone_name}</p>
                      <div className="flex items-center gap-2 mt-1 text-[11px] text-slate-400">
                        <SeverityIndicator level={z.severity} />
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{z.polygon_coordinates.length} vertices</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteZone(z.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-[#FF4F5E] hover:bg-[#FF4F5E]/10 transition-colors"
                      aria-label={`Delete ${z.zone_name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
