import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { OpeningSequence } from './components/OpeningSequence';
import { useSiteguardSocket, type SocketEvent } from './hooks/useSiteguardSocket';
import { WorkspaceLayout, type WorkspacePage } from './layouts/WorkspaceLayout';
import { ComplianceReportsPage } from './pages/ComplianceReportsPage';
import { DashboardPage } from './pages/DashboardPage';
import { HazardCenterPage } from './pages/HazardCenterPage';
import { LandingPage } from './pages/LandingPage';
import { RestrictedZonesPage } from './pages/RestrictedZonesPage';
import { SafetyAnalyticsPage } from './pages/SafetyAnalyticsPage';
import { VideoMonitoringPage } from './pages/VideoMonitoringPage';
import { WorkerMonitoringPage } from './pages/WorkerMonitoringPage';
import { api } from './services/api';
import type { AnalysisMode, HazardAlert, Site } from './types/siteguard';

interface ToastItem {
  id: number;
  message: string;
  tone: 'volt' | 'amber' | 'coral';
}

export default function App() {
  const [introDone, setIntroDone] = useState(false);
  const [view, setView] = useState<'landing' | 'workspace'>('landing');
  const [activePage, setActivePage] = useState<WorkspacePage>('dashboard');
  const [mode, setMode] = useState<AnalysisMode>('demo');
  const [selectedSiteId, setSelectedSiteId] = useState<string>('all');
  const [sites, setSites] = useState<Site[]>([]);
  const [alerts, setAlerts] = useState<HazardAlert[]>([]);
  const [visionConfigured, setVisionConfigured] = useState<boolean | null>(null);
  const [lastSocketEvent, setLastSocketEvent] = useState<SocketEvent | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const pushToast = useCallback((message: string, tone: 'volt' | 'amber' | 'coral' = 'volt') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3500);
  }, []);

  const handleSocketEvent = useCallback(
    (evt: SocketEvent) => {
      setLastSocketEvent(evt);
      if (evt.type === 'analysis:alert' || evt.type === 'alert:updated') {
        api.getAlerts({ mode }).then((res) => setAlerts(res.alerts)).catch(() => {});
      }
    },
    [mode],
  );

  const { connected } = useSiteguardSocket(handleSocketEvent);

  useEffect(() => {
    api.getHealth().then((h) => setVisionConfigured(h.vision_provider_configured)).catch(() => {});
    api.getSites().then((res) => setSites(res.sites)).catch(() => {});
  }, []);

  useEffect(() => {
    api
      .getAlerts({ mode, siteId: selectedSiteId })
      .then((res) => setAlerts(res.alerts))
      .catch(() => {});
  }, [mode, selectedSiteId, activePage]);

  const openWorkspace = (page: WorkspacePage, targetMode?: AnalysisMode) => {
    if (targetMode) setMode(targetMode);
    setActivePage(page);
    setView('workspace');
  };

  return (
    <>
      <AnimatePresence>
        {!introDone && <OpeningSequence onComplete={() => setIntroDone(true)} />}
      </AnimatePresence>

      {view === 'landing' ? (
        <LandingPage onOpenWorkspace={openWorkspace} />
      ) : (
        <WorkspaceLayout
          activePage={activePage}
          onNavigate={setActivePage}
          onExitToLanding={() => setView('landing')}
          mode={mode}
          onModeChange={setMode}
          wsConnected={connected}
          visionConfigured={visionConfigured}
          sites={sites}
          selectedSiteId={selectedSiteId}
          onSelectSite={setSelectedSiteId}
          alerts={alerts}
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={`${activePage}-${mode}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16 }}
            >
              {activePage === 'dashboard' && (
                <DashboardPage
                  mode={mode}
                  selectedSiteId={selectedSiteId}
                  sites={sites}
                  wsConnected={connected}
                  visionConfigured={visionConfigured}
                  onNavigate={setActivePage}
                  onSwitchMode={setMode}
                />
              )}
              {activePage === 'monitoring' && (
                <VideoMonitoringPage
                  mode={mode}
                  onModeChange={setMode}
                  lastSocketEvent={lastSocketEvent}
                  onToast={pushToast}
                />
              )}
              {activePage === 'zones' && <RestrictedZonesPage onToast={pushToast} />}
              {activePage === 'workers' && <WorkerMonitoringPage mode={mode} />}
              {activePage === 'alerts' && (
                <HazardCenterPage
                  mode={mode}
                  lastSocketEvent={lastSocketEvent}
                  onToast={pushToast}
                />
              )}
              {activePage === 'analytics' && <SafetyAnalyticsPage mode={mode} />}
              {activePage === 'reports' && (
                <ComplianceReportsPage mode={mode} onToast={pushToast} />
              )}
            </motion.div>
          </AnimatePresence>
        </WorkspaceLayout>
      )}

      {/* Toast Notification Stack */}
      <div className="fixed bottom-4 right-4 z-50 space-y-2 pointer-events-none">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
              className={`pointer-events-auto bg-[#11141B] rounded-[12px] px-4 py-2.5 text-xs font-medium shadow-xl border ${
                t.tone === 'coral'
                  ? 'border-[#FF4F5E]/60 text-red-200'
                  : t.tone === 'amber'
                    ? 'border-[#F59E0B]/60 text-amber-200'
                    : 'border-[#C8FF45]/50 text-[#C8FF45]'
              }`}
            >
              {t.message}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </>
  );
}
