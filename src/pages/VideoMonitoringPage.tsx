import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Film,
  Loader2,
  Play,
  Sliders,
  Upload,
} from 'lucide-react';
import { EventTimeline } from '../components/hud/EventTimeline';
import { PPEComplianceRing } from '../components/hud/PPEComplianceRing';
import { VisionMonitor } from '../components/hud/VisionMonitor';
import { SeverityIndicator } from '../components/SeverityText';
import type { SocketEvent } from '../hooks/useSiteguardSocket';
import { api } from '../services/api';
import type {
  AnalysisMode,
  Detection,
  HazardAlert,
  MonitoringSession,
  RestrictedZone,
  Site,
} from '../types/siteguard';

interface VideoMonitoringPageProps {
  mode: AnalysisMode;
  onModeChange: (mode: AnalysisMode) => void;
  lastSocketEvent: SocketEvent | null;
  onToast?: (msg: string, tone?: 'volt' | 'amber' | 'coral') => void;
}

export function VideoMonitoringPage({
  mode,
  onModeChange,
  lastSocketEvent,
  onToast,
}: VideoMonitoringPageProps) {
  const [sites, setSites] = useState<Site[]>([]);
  const [selectedSiteId, setSelectedSiteId] = useState<string>('');
  const [sessions, setSessions] = useState<MonitoringSession[]>([]);
  const [activeSession, setActiveSession] = useState<MonitoringSession | null>(null);
  const [detections, setDetections] = useState<Detection[]>([]);
  const [alerts, setAlerts] = useState<HazardAlert[]>([]);
  const [zones, setZones] = useState<RestrictedZone[]>([]);

  const [modelId, setModelId] = useState<string>('gemini-4-hydrogen-ppe-cv');
  const [confidenceThreshold, setConfidenceThreshold] = useState<number>(0.55);
  const [uploading, setUploading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [stageLabel, setStageLabel] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [videoView, setVideoView] = useState<'annotated' | 'original'>('annotated');
  const [showOverlayBoxes, setShowOverlayBoxes] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const loadSessions = async (targetMode: AnalysisMode) => {
    const res = await api.getSessions(targetMode);
    setSessions(res.sessions);
    if (res.sessions.length > 0 && (!activeSession || activeSession.mode !== targetMode)) {
      const first = res.sessions[0];
      setActiveSession(first);
      setVideoView(first.output_video_path ? 'annotated' : 'original');
      if (first.status === 'completed') {
        const detail = await api.getSessionResults(first.id);
        setDetections(detail.detections);
        setAlerts(detail.alerts);
        setZones(detail.zones);
      } else {
        setDetections([]);
        setAlerts([]);
      }
    } else if (res.sessions.length === 0) {
      setActiveSession(null);
      setDetections([]);
      setAlerts([]);
    }
  };

  useEffect(() => {
    api.getSites().then((res) => {
      setSites(res.sites);
      if (res.sites.length > 0 && !selectedSiteId) {
        setSelectedSiteId(res.sites[0].id);
      }
    });
  }, []);

  useEffect(() => {
    loadSessions(mode);
    setModelId(mode === 'demo' ? 'ppe-yolov8m-demo-sample' : 'gemini-4-hydrogen-ppe-cv');
  }, [mode]);

  useEffect(() => {
    if (!lastSocketEvent || !activeSession) return;
    if (lastSocketEvent.sessionId !== activeSession.id) return;

    const payload = lastSocketEvent.payload ?? {};
    if (lastSocketEvent.type === 'analysis:progress') {
      const pct = Number(payload.progress ?? activeSession.progress);
      setActiveSession((prev) => (prev ? { ...prev, progress: pct, status: 'processing' } : prev));
      if (payload.stage) setStageLabel(String(payload.stage));
    } else if (lastSocketEvent.type === 'analysis:detection') {
      const frameDets = (payload.detections as Detection[]) || [];
      setDetections((prev) => [...prev, ...frameDets]);
    } else if (lastSocketEvent.type === 'analysis:alert') {
      const alert = payload.alert as HazardAlert | undefined;
      if (alert) {
        setAlerts((prev) => [alert, ...prev]);
        onToast?.(
          `${alert.severity}: ${alert.category.replace(/_/g, ' ')}`,
          alert.severity === 'CRITICAL' ? 'coral' : 'amber',
        );
      }
    } else if (lastSocketEvent.type === 'analysis:complete') {
      setAnalyzing(false);
      setStageLabel('Analysis complete');
      onToast?.('Video safety analysis completed.', 'volt');
      api.getSessionResults(activeSession.id).then((res) => {
        setActiveSession(res.session);
        setDetections(res.detections);
        setAlerts(res.alerts);
        setZones(res.zones);
        setVideoView('annotated');
      });
      loadSessions(mode);
    } else if (lastSocketEvent.type === 'analysis:error') {
      setAnalyzing(false);
      setError(String(payload.error || 'Video analysis failed'));
      api.getSessionStatus(activeSession.id).then((res) => setActiveSession(res.session));
    }
  }, [lastSocketEvent]);

  useEffect(() => {
    if (!analyzing || !activeSession) return;
    const timer = setInterval(async () => {
      try {
        const res = await api.getSessionStatus(activeSession.id);
        setActiveSession(res.session);
        if (res.session.status === 'completed') {
          setAnalyzing(false);
          const detail = await api.getSessionResults(res.session.id);
          setDetections(detail.detections);
          setAlerts(detail.alerts);
          setZones(detail.zones);
          setVideoView('annotated');
          loadSessions(mode);
        } else if (res.session.status === 'failed') {
          setAnalyzing(false);
          setError(res.session.error_message || 'Video analysis failed');
        }
      } catch {
        // Ignore transient poll errors
      }
    }, 1800);
    return () => clearInterval(timer);
  }, [analyzing, activeSession?.id]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      if (mode === 'demo') onModeChange('real');
      const res = await api.uploadMedia(file, selectedSiteId || 'site-north-tower');
      setActiveSession(res.session);
      setDetections([]);
      setAlerts([]);
      setVideoView('original');
      setSessions((prev) => [res.session, ...prev]);
      onToast?.(`Uploaded ${file.name} for analysis.`, 'volt');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleUseSample = async (sample: 'scaffolding' | 'crane') => {
    setError(null);
    setUploading(true);
    try {
      const targetSite = sample === 'crane' ? 'site-west-yard' : 'site-north-tower';
      setSelectedSiteId(targetSite);
      const res = await api.useSampleMedia(sample, mode, targetSite);
      setActiveSession(res.session);
      setDetections([]);
      setAlerts([]);
      setVideoView('original');
      setSessions((prev) => [res.session, ...prev]);
      onToast?.(`Loaded ${res.session.original_name}`, 'volt');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load sample media');
    } finally {
      setUploading(false);
    }
  };

  const handleStartAnalysis = async () => {
    if (!activeSession) return;
    setError(null);
    setAnalyzing(true);
    setDetections([]);
    setAlerts([]);
    setStageLabel('Initializing vision pipeline...');
    try {
      const res = await api.startAnalysis({
        session_id: activeSession.id,
        model_id: modelId,
        confidence_threshold: confidenceThreshold,
        mode,
        site_id: selectedSiteId || activeSession.site_id,
      });
      setActiveSession(res.session);
    } catch (err) {
      setAnalyzing(false);
      setError(err instanceof Error ? err.message : 'Failed to start analysis');
    }
  };

  const selectExistingSession = async (sess: MonitoringSession) => {
    setError(null);
    setActiveSession(sess);
    setVideoView(sess.output_video_path ? 'annotated' : 'original');
    const detail = await api.getSessionResults(sess.id);
    setDetections(detail.detections);
    setAlerts(detail.alerts);
    setZones(detail.zones);
  };

  const seekToTime = (timestamp: number) => {
    setCurrentTime(timestamp);
    if (videoRef.current) {
      videoRef.current.currentTime = Math.max(0, timestamp - 0.3);
      videoRef.current.play().catch(() => {});
    }
  };

  const visibleDetections = useMemo(() => {
    const personDets = detections.filter((d) => d.class_name === 'person');
    if (personDets.length === 0) return [];
    const nearTime = personDets.filter((d) => Math.abs(d.timestamp - currentTime) <= 1.2);
    if (nearTime.length > 0) return nearTime;
    const firstFrame = personDets[0]?.frame_index ?? 1;
    return personDets.filter((d) => d.frame_index === firstFrame);
  }, [detections, currentTime]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#D9F3F0]">Computer Vision Workspace</p>
          <h1 className="font-display text-2xl font-bold text-white tracking-tight">
            Vision Studio
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".mp4,.avi,.mov,.mkv,.webm,.jpg,.jpeg,.png"
            onChange={handleFileUpload}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploading || analyzing}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-[12px] bg-[#C8FF45] hover:bg-[#d7ff70] disabled:opacity-50 text-[#0B0D11] text-xs font-semibold transition-colors whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5" />
            {uploading ? 'Uploading...' : 'Upload Video / Image'}
          </button>
          <button
            type="button"
            disabled={uploading || analyzing}
            onClick={() => handleUseSample('scaffolding')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[12px] bg-[#11141B] hover:bg-white/5 border border-white/12 text-slate-200 text-xs font-medium transition-colors whitespace-nowrap"
          >
            <Film className="h-3.5 w-3.5 text-[#D9F3F0]" />
            Sample Deck
          </button>
          <button
            type="button"
            disabled={uploading || analyzing}
            onClick={() => handleUseSample('crane')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[12px] bg-[#11141B] hover:bg-white/5 border border-white/12 text-slate-200 text-xs font-medium transition-colors whitespace-nowrap"
          >
            <Film className="h-3.5 w-3.5 text-[#F59E0B]" />
            Sample Crane Yard
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-[14px] bg-[#FF4F5E]/10 border border-[#FF4F5E]/35 text-sm text-red-200 flex items-start gap-3">
          <AlertTriangle className="h-4 w-4 text-[#FF4F5E] shrink-0 mt-0.5" />
          <div>{error}</div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 space-y-5">
          <VisionMonitor
            session={activeSession}
            videoView={videoView}
            onVideoViewChange={setVideoView}
            showOverlay={showOverlayBoxes}
            onToggleOverlay={() => setShowOverlayBoxes((v) => !v)}
            detections={visibleDetections}
            zones={zones}
            currentTime={currentTime}
            onTimeUpdate={setCurrentTime}
            videoRef={videoRef}
            analyzing={analyzing}
            stageLabel={stageLabel}
          />

          <EventTimeline
            alerts={alerts}
            durationSec={activeSession?.duration_sec || 6}
            currentTime={currentTime}
            onSeek={seekToTime}
          />

          <div className="spatial-surface p-5">
            <h2 className="font-display text-sm font-semibold text-white mb-3">
              Active Violation Events ({alerts.length})
            </h2>
            {alerts.length === 0 ? (
              <p className="text-xs text-slate-400">
                {activeSession?.status === 'completed'
                  ? 'No violations crossed the configured confidence threshold.'
                  : 'Run safety analysis to populate timestamped violations.'}
              </p>
            ) : (
              <div className="divide-y divide-white/8">
                {alerts.map((al) => (
                  <div key={al.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs text-slate-400 mb-0.5">
                        <SeverityIndicator level={al.severity} />
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-[#C8FF45] tabular-nums">
                          {al.timestamp.toFixed(1)}s
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{(al.confidence * 100).toFixed(0)}% conf</span>
                      </div>
                      <p className="text-xs text-slate-200">{al.description}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => seekToTime(al.timestamp)}
                      className="px-3 py-1.5 rounded-[10px] bg-[#0E1016] border border-white/12 text-[11px] font-mono text-[#D9F3F0] hover:border-[#C8FF45] transition-colors shrink-0"
                    >
                      Seek {al.timestamp.toFixed(1)}s
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Side Controls & Detection Inspector */}
        <div className="lg:col-span-4 space-y-5">
          <div className="spatial-surface p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Sliders className="h-4 w-4 text-[#C8FF45]" />
              <h2 className="font-display text-sm font-semibold text-white">
                Detection Parameters
              </h2>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1.5">Site & Restricted Zones</label>
              <select
                value={selectedSiteId}
                onChange={(e) => setSelectedSiteId(e.target.value)}
                className="w-full px-3 py-2 rounded-[10px] bg-[#0E1016] border border-white/12 text-xs text-white"
              >
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.site_name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1.5">Detection Model</label>
              <select
                value={modelId}
                onChange={(e) => setModelId(e.target.value)}
                className="w-full px-3 py-2 rounded-[10px] bg-[#0E1016] border border-white/12 text-xs text-white"
              >
                {mode === 'demo' ? (
                  <option value="ppe-yolov8m-demo-sample">
                    ppe-yolov8m-demo-sample (Demo Dataset)
                  </option>
                ) : (
                  <>
                    <option value="gemini-4-hydrogen-ppe-cv">
                      PPE Vision Fast (gemini-4-hydrogen)
                    </option>
                    <option value="gemini-4-neon-ppe-cv">
                      PPE Vision High-Accuracy (gemini-4-neon)
                    </option>
                  </>
                )}
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <label className="text-slate-400">Confidence Threshold</label>
                <span className="font-mono text-[#C8FF45] tabular-nums">
                  {Math.round(confidenceThreshold * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.35}
                max={0.85}
                step={0.05}
                value={confidenceThreshold}
                onChange={(e) => setConfidenceThreshold(Number(e.target.value))}
                className="w-full accent-[#C8FF45]"
              />
            </div>

            <button
              type="button"
              disabled={!activeSession || analyzing || uploading}
              onClick={handleStartAnalysis}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-[12px] bg-[#C8FF45] hover:bg-[#d7ff70] disabled:opacity-50 text-[#0B0D11] text-xs font-semibold transition-colors"
            >
              {analyzing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Analyzing Frames...
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" />
                  Run Vision Pipeline
                </>
              )}
            </button>
          </div>

          {activeSession?.summary && (
            <div className="spatial-surface p-5">
              <PPEComplianceRing
                percentage={activeSession.summary.ppe_compliance_rate}
                compliantCount={activeSession.summary.compliant_workers}
                totalCount={activeSession.summary.workers_detected}
                size={96}
              />
            </div>
          )}

          <div className="spatial-surface p-5 space-y-2.5">
            <h2 className="font-display text-sm font-semibold text-white">
              Detected Workers ({visibleDetections.length})
            </h2>
            {visibleDetections.length === 0 ? (
              <p className="text-xs text-slate-400">No worker detections loaded for current frame.</p>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {visibleDetections.map((d) => {
                  const ok =
                    (d.ppe_status?.missing_items?.length ?? 0) === 0 && !d.zone_violation;
                  return (
                    <div
                      key={d.id}
                      className="p-3 rounded-[10px] bg-[#0E1016] border border-white/8 text-xs flex items-center justify-between gap-2"
                    >
                      <div>
                        <span className="font-mono text-white font-medium">
                          {d.tracking_id ?? 'WRK'}
                        </span>
                        <span className="text-slate-400 ml-2 tabular-nums">
                          {(d.confidence * 100).toFixed(0)}%
                        </span>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          {ok
                            ? 'Helmet & vest verified'
                            : [
                                ...(d.ppe_status?.missing_items || []).map(
                                  (m) => `Missing ${m.replace('_', ' ')}`,
                                ),
                                ...(d.zone_violation ? [`Zone: ${d.zone_violation}`] : []),
                              ].join(' · ')}
                        </p>
                      </div>
                      {ok ? (
                        <CheckCircle2 className="h-4 w-4 text-[#5EEAD4] shrink-0" />
                      ) : (
                        <AlertTriangle className="h-4 w-4 text-[#FF4F5E] shrink-0" />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {sessions.length > 0 && (
            <div className="spatial-surface p-5 space-y-2.5">
              <h2 className="font-display text-xs font-semibold text-slate-400">
                {mode === 'demo' ? 'Demo Sessions' : 'Real Sessions'}
              </h2>
              <div className="space-y-1.5 max-h-44 overflow-y-auto">
                {sessions.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => selectExistingSession(s)}
                    className={`w-full text-left px-3 py-2 rounded-[10px] text-xs transition-colors flex items-center justify-between gap-2 ${
                      activeSession?.id === s.id
                        ? 'bg-[#C8FF45]/15 text-[#C8FF45] border border-[#C8FF45]/35'
                        : 'bg-[#0E1016] text-slate-300 hover:bg-white/5 border border-transparent'
                    }`}
                  >
                    <span className="truncate">{s.original_name}</span>
                    <span className="font-mono text-[11px] capitalize shrink-0">{s.status}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
