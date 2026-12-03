import React, { useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  ChevronLeft,
  ChevronRight,
  FileText,
  HardHat,
  LayoutDashboard,
  MapPin,
  Menu,
  Shield,
  ShieldAlert,
  User,
  Video,
  X,
} from 'lucide-react';
import type { AnalysisMode, HazardAlert, Site } from '../types/siteguard';

export type WorkspacePage =
  | 'dashboard'
  | 'monitoring'
  | 'zones'
  | 'workers'
  | 'alerts'
  | 'analytics'
  | 'reports';

interface WorkspaceLayoutProps {
  activePage: WorkspacePage;
  onNavigate: (page: WorkspacePage) => void;
  onExitToLanding: () => void;
  mode: AnalysisMode;
  onModeChange: (mode: AnalysisMode) => void;
  wsConnected: boolean;
  visionConfigured: boolean | null;
  sites: Site[];
  selectedSiteId: string;
  onSelectSite: (siteId: string) => void;
  alerts: HazardAlert[];
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{
  id: WorkspacePage;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Command Center', icon: LayoutDashboard },
  { id: 'monitoring', label: 'Vision Studio', icon: Video },
  { id: 'zones', label: 'Zone Designer', icon: MapPin },
  { id: 'workers', label: 'Worker Roster', icon: HardHat },
  { id: 'alerts', label: 'Incident Center', icon: ShieldAlert },
  { id: 'analytics', label: 'Safety Intelligence', icon: BarChart3 },
  { id: 'reports', label: 'Compliance Reports', icon: FileText },
];

export function WorkspaceLayout({
  activePage,
  onNavigate,
  onExitToLanding,
  mode,
  onModeChange,
  wsConnected,
  visionConfigured,
  sites,
  selectedSiteId,
  onSelectSite,
  alerts,
  children,
}: WorkspaceLayoutProps) {
  const [railExpanded, setRailExpanded] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const openAlerts = alerts.filter((a) => a.status === 'new');
  const isPaperPage = activePage === 'analytics' || activePage === 'reports';

  useEffect(() => {
    setNotifOpen(false);
  }, [activePage, mode]);

  return (
    <div
      className={`min-h-screen flex transition-colors duration-200 ${
        isPaperPage
          ? 'bg-[#F6F5F1] text-[#11141B]'
          : 'bg-[#0B0D11] text-[#F4F5F7]'
      }`}
    >
      {/* Desktop Linear-Grade Navigation Rail (Midnight Charcoal Anchor) */}
      <aside
        className={`hidden lg:flex shrink-0 flex-col bg-[#0B0D11] text-slate-200 border-r border-white/8 transition-all duration-200 ${
          railExpanded ? 'w-60' : 'w-[68px]'
        }`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-white/8">
          <button
            type="button"
            onClick={onExitToLanding}
            className="flex items-center gap-2.5 text-white hover:text-[#C8FF45] transition-colors min-w-0"
            title="SITEGUARD AI"
          >
            <div className="h-8 w-8 rounded-[10px] bg-[#C8FF45] flex items-center justify-center shrink-0">
              <Shield className="h-4 w-4 text-[#0B0D11]" />
            </div>
            {railExpanded && (
              <span className="font-display text-sm font-bold tracking-tight whitespace-nowrap truncate">
                SITEGUARD
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setRailExpanded((v) => !v)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 transition-colors"
            aria-label={railExpanded ? 'Collapse navigation rail' : 'Expand navigation rail'}
          >
            {railExpanded ? (
              <ChevronLeft className="h-4 w-4" />
            ) : (
              <ChevronRight className="h-4 w-4" />
            )}
          </button>
        </div>

        <nav className="flex-1 p-2.5 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = item.id === activePage;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                title={item.label}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-[10px] text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#C8FF45] text-[#0B0D11] font-semibold'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                } ${railExpanded ? '' : 'justify-center px-0'}`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {railExpanded && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/8">
          {railExpanded ? (
            <button
              type="button"
              onClick={onExitToLanding}
              className="w-full py-2 px-3 rounded-[10px] text-xs font-medium text-slate-300 hover:text-white bg-[#11141B] border border-white/8 hover:border-white/15 transition-colors whitespace-nowrap"
            >
              Overview Portal
            </button>
          ) : (
            <button
              type="button"
              onClick={onExitToLanding}
              className="w-full py-2 rounded-[10px] text-[10px] font-mono text-slate-400 hover:text-white bg-[#11141B]"
              title="Back to Landing"
            >
              HOME
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/70" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 w-64 bg-[#0B0D11] text-slate-200 border-r border-white/10 flex flex-col h-full">
            <div className="h-16 px-4 flex items-center justify-between border-b border-white/8">
              <span className="font-display text-sm font-bold text-white flex items-center gap-2">
                <Shield className="h-4 w-4 text-[#C8FF45]" />
                SITEGUARD
              </span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="p-2 text-slate-400 hover:text-white"
                aria-label="Close navigation menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = item.id === activePage;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onNavigate(item.id);
                      setMobileOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-[10px] text-xs font-medium transition-colors ${
                      active
                        ? 'bg-[#C8FF45] text-[#0B0D11] font-semibold'
                        : 'text-slate-300 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Command Header */}
        <header
          className={`h-16 px-4 sm:px-6 border-b flex items-center justify-between gap-3 sticky top-0 z-30 ${
            isPaperPage
              ? 'bg-[#F6F5F1]/95 border-[#E5E3DC] text-[#11141B]'
              : 'bg-[#0B0D11]/95 border-white/8 text-white'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className={`lg:hidden p-2 rounded-[10px] ${
                isPaperPage ? 'text-neutral-700 hover:bg-black/5' : 'text-slate-300 hover:bg-white/5'
              }`}
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`hidden md:inline text-xs font-medium whitespace-nowrap ${
                  isPaperPage ? 'text-neutral-500' : 'text-slate-400'
                }`}
              >
                Project
              </span>
              <select
                value={selectedSiteId}
                onChange={(e) => onSelectSite(e.target.value)}
                aria-label="Select active construction site"
                className={`px-3 py-1.5 rounded-[10px] text-xs max-w-[200px] sm:max-w-[240px] truncate border ${
                  isPaperPage
                    ? 'bg-white border-[#E5E3DC] text-[#11141B]'
                    : 'bg-[#11141B] border-white/10 text-white'
                }`}
              >
                <option value="all">All Active Sites</option>
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.site_name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-4 shrink-0">
            {/* Clean Static Monitoring Status */}
            <div
              className={`hidden xl:flex items-center gap-2.5 text-xs ${
                isPaperPage ? 'text-neutral-600' : 'text-slate-300'
              }`}
            >
              <span className={wsConnected ? (isPaperPage ? 'text-teal-700 font-medium' : 'text-[#5EEAD4]') : 'text-amber-500'}>
                {wsConnected ? 'Live Sync' : 'Reconnecting'}
              </span>
              <span aria-hidden="true">·</span>
              <span className={visionConfigured ? (isPaperPage ? 'text-teal-700 font-medium' : 'text-[#D9F3F0]') : 'text-amber-500'}>
                {visionConfigured ? 'Vision Ready' : 'Key Unset'}
              </span>
            </div>

            {/* Real Analysis vs Demo Mode Segmented Control */}
            <div
              className={`flex items-center p-0.5 rounded-[10px] border ${
                isPaperPage
                  ? 'bg-white border-[#E5E3DC]'
                  : 'bg-[#11141B] border-white/10'
              }`}
              role="group"
              aria-label="Data Mode Selector"
            >
              <button
                type="button"
                onClick={() => onModeChange('real')}
                className={`px-3 py-1 text-xs font-medium rounded-[8px] transition-colors whitespace-nowrap shrink-0 ${
                  mode === 'real'
                    ? 'bg-[#C8FF45] text-[#0B0D11] font-semibold'
                    : isPaperPage
                      ? 'text-neutral-600 hover:text-[#11141B]'
                      : 'text-slate-300 hover:text-white'
                }`}
              >
                Real Analysis
              </button>
              <button
                type="button"
                onClick={() => onModeChange('demo')}
                className={`px-3 py-1 text-xs font-medium rounded-[8px] transition-colors whitespace-nowrap shrink-0 ${
                  mode === 'demo'
                    ? isPaperPage
                      ? 'bg-[#11141B] text-white font-semibold'
                      : 'bg-white text-[#0B0D11] font-semibold'
                    : isPaperPage
                      ? 'text-neutral-600 hover:text-[#11141B]'
                      : 'text-slate-300 hover:text-white'
                }`}
              >
                Demo Mode
              </button>
            </div>

            {/* Notification Inbox */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                className={`relative p-2 rounded-[10px] border transition-colors ${
                  isPaperPage
                    ? 'bg-white border-[#E5E3DC] text-neutral-700 hover:text-[#11141B]'
                    : 'bg-[#11141B] border-white/10 text-slate-300 hover:text-white'
                }`}
                aria-label="Open alert notifications"
              >
                <Bell className="h-4 w-4" />
                {openAlerts.length > 0 && (
                  <span className="absolute -top-1 -right-1 px-1 min-w-[16px] h-4 rounded-full bg-[#FF4F5E] text-[10px] font-mono font-bold text-white flex items-center justify-center tabular-nums">
                    {openAlerts.length}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-[#11141B] text-white border border-white/12 rounded-[16px] shadow-2xl z-40 overflow-hidden">
                  <div className="px-4 py-3 border-b border-white/8 flex items-center justify-between text-xs">
                    <span className="font-semibold text-white">Active Alerts</span>
                    <button
                      type="button"
                      onClick={() => onNavigate('alerts')}
                      className="text-[#C8FF45] hover:underline text-xs"
                    >
                      Open Incident Center
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-white/8">
                    {alerts.length === 0 ? (
                      <p className="p-4 text-xs text-slate-400">No recorded alerts in this mode.</p>
                    ) : (
                      alerts.slice(0, 5).map((al) => (
                        <button
                          key={al.id}
                          type="button"
                          onClick={() => onNavigate('alerts')}
                          className="w-full text-left p-3.5 hover:bg-white/5 transition-colors space-y-1"
                        >
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-mono text-[#D9F3F0]">{al.id}</span>
                            <span
                              className={`font-mono ${
                                al.severity === 'CRITICAL' ? 'text-[#FF4F5E]' : 'text-[#F59E0B]'
                              }`}
                            >
                              {al.severity}
                            </span>
                          </div>
                          <p className="text-xs text-slate-200 line-clamp-2">{al.description}</p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Profile */}
            <div
              className={`hidden sm:flex items-center gap-2 pl-2 border-l ${
                isPaperPage ? 'border-[#E5E3DC]' : 'border-white/10'
              }`}
            >
              <div
                className={`h-8 w-8 rounded-[10px] border flex items-center justify-center ${
                  isPaperPage
                    ? 'bg-white border-[#E5E3DC] text-[#11141B]'
                    : 'bg-[#11141B] border-white/10 text-[#C8FF45]'
                }`}
              >
                <User className="h-3.5 w-3.5" />
              </div>
              <div className="hidden md:block leading-tight">
                <p className={`text-xs font-medium ${isPaperPage ? 'text-[#11141B]' : 'text-white'}`}>
                  Safety Lead
                </p>
                <p className={`text-[10px] ${isPaperPage ? 'text-neutral-500' : 'text-slate-400'}`}>
                  Site Ops
                </p>
              </div>
            </div>
          </div>
        </header>

        {mode === 'demo' && (
          <div
            className={`px-4 sm:px-6 py-2 border-b text-xs flex items-center gap-2 ${
              isPaperPage
                ? 'bg-[#D9F3F0]/60 border-[#E5E3DC] text-[#11141B]'
                : 'bg-[#11141B] border-white/8 text-[#D9F3F0]'
            }`}
          >
            <Activity className="h-3.5 w-3.5 shrink-0" />
            <span>
              Demo Mode active: displaying clearly labeled sample site data. Switch to Real Analysis to process uploaded video.
            </span>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 max-w-[1520px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
