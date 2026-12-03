import { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download } from 'lucide-react';
import { HazardRadar } from '../components/hud/HazardRadar';
import { PPEComplianceRing } from '../components/hud/PPEComplianceRing';
import { SafetyMetric } from '../components/hud/SafetyMetric';
import { api } from '../services/api';
import type { AnalysisMode, HazardAlert, RestrictedZone, Site } from '../types/siteguard';

export function SafetyAnalyticsPage({ mode }: { mode: AnalysisMode }) {
  const [sites, setSites] = useState<Site[]>([]);
  const [zones, setZones] = useState<RestrictedZone[]>([]);
  const [siteId, setSiteId] = useState<string>('all');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [analytics, setAnalytics] = useState<{
    total_sessions: number;
    ppe_compliance_percentage: number;
    helmet_violations: number;
    vest_violations: number;
    restricted_zone_violations: number;
    hazard_frequency: number;
    daily_trends: Array<{
      date: string;
      session: string;
      compliance_rate: number;
      violations: number;
    }>;
    repeated_categories: Array<{ category: string; count: number }>;
    alerts: HazardAlert[];
  } | null>(null);

  useEffect(() => {
    api.getSites().then((res) => setSites(res.sites));
    api.getZones().then((res) => setZones(res.zones));
  }, []);

  useEffect(() => {
    api
      .getAnalytics({
        mode,
        siteId,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      })
      .then((res) => setAnalytics(res));
  }, [mode, siteId, startDate, endDate]);

  const csvUrl = api.getAnalyticsCsvUrl({
    mode,
    siteId,
    startDate: startDate || undefined,
    endDate: endDate || undefined,
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-teal-700">Safety Intelligence</p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#11141B] tracking-tight">
            Compliance & Hazard Analytics
          </h1>
          <p className="text-xs text-neutral-600 mt-1">
            Derived strictly from persisted {mode === 'demo' ? 'Demo Mode' : 'Real Analysis'} records.
          </p>
        </div>

        <a
          href={csvUrl}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[12px] bg-[#11141B] hover:bg-neutral-800 text-white text-xs font-semibold transition-colors whitespace-nowrap self-start"
        >
          <Download className="h-3.5 w-3.5 text-[#C8FF45]" />
          Export CSV Dataset
        </a>
      </div>

      {/* Warm Paper Filters */}
      <div className="editorial-surface p-5 grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label className="block text-xs font-medium text-neutral-600 mb-1.5">Project / Site</label>
          <select
            value={siteId}
            onChange={(e) => setSiteId(e.target.value)}
            className="w-full px-3 py-2 rounded-[10px] bg-[#F6F5F1] border border-[#E5E3DC] text-xs text-[#11141B]"
          >
            <option value="all">All Sites</option>
            {sites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.site_name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-neutral-600 mb-1.5">From Date</label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="w-full px-3 py-2 rounded-[10px] bg-[#F6F5F1] border border-[#E5E3DC] text-xs text-[#11141B]"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-neutral-600 mb-1.5">To Date</label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="w-full px-3 py-2 rounded-[10px] bg-[#F6F5F1] border border-[#E5E3DC] text-xs text-[#11141B]"
          />
        </div>
      </div>

      {analytics && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-4 items-stretch">
            <div className="lg:col-span-4 editorial-surface p-5 flex items-center">
              <PPEComplianceRing
                percentage={analytics.ppe_compliance_percentage}
                size={96}
                variant="paper"
              />
            </div>
            <div className="lg:col-span-2">
              <SafetyMetric
                label="Helmet Violations"
                value={analytics.helmet_violations}
                tone="amber"
                variant="paper"
              />
            </div>
            <div className="lg:col-span-2">
              <SafetyMetric
                label="Vest Violations"
                value={analytics.vest_violations}
                tone="amber"
                variant="paper"
              />
            </div>
            <div className="lg:col-span-2">
              <SafetyMetric
                label="Zone Intrusions"
                value={analytics.restricted_zone_violations}
                tone={analytics.restricted_zone_violations > 0 ? 'coral' : 'mint'}
                variant="paper"
              />
            </div>
            <div className="lg:col-span-2">
              <SafetyMetric
                label="Hazard Events"
                value={analytics.hazard_frequency}
                tone="neutral"
                variant="paper"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 editorial-surface p-6">
              <h2 className="font-display text-sm font-semibold text-[#11141B] mb-4">
                PPE Compliance Trend Across Sessions
              </h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={analytics.daily_trends}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(17,20,27,0.08)" />
                    <XAxis dataKey="session" stroke="#6B7280" fontSize={11} />
                    <YAxis stroke="#6B7280" fontSize={11} domain={[0, 100]} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#11141B',
                        color: '#F4F5F7',
                        borderColor: 'rgba(255,255,255,0.12)',
                        borderRadius: '10px',
                        fontSize: '12px',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="compliance_rate"
                      name="Compliance %"
                      stroke="#0F766E"
                      fill="rgba(15, 118, 110, 0.14)"
                      strokeWidth={2.5}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-5 editorial-surface p-6">
              <h2 className="font-display text-sm font-semibold text-[#11141B] mb-4">
                Violation Distribution by Category
              </h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics.repeated_categories}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(17,20,27,0.08)" />
                    <XAxis dataKey="category" stroke="#6B7280" fontSize={10} />
                    <YAxis stroke="#6B7280" fontSize={11} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#11141B',
                        color: '#F4F5F7',
                        borderColor: 'rgba(255,255,255,0.12)',
                        borderRadius: '10px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="count" name="Events" fill="#11141B" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <HazardRadar alerts={analytics.alerts} zones={zones} variant="paper" />
        </>
      )}
    </div>
  );
}
