import { useEffect, useState } from 'react';
import { Download, FileText, Loader2 } from 'lucide-react';
import { SeverityIndicator } from '../components/SeverityText';
import { api } from '../services/api';
import type { AnalysisMode, ComplianceReport, Site } from '../types/siteguard';

export function ComplianceReportsPage({
  mode,
  onToast,
}: {
  mode: AnalysisMode;
  onToast?: (msg: string, tone?: 'volt' | 'amber' | 'coral') => void;
}) {
  const [sites, setSites] = useState<Site[]>([]);
  const [selectedSiteId, setSelectedSiteId] = useState<string>('');
  const [includeAiSummary, setIncludeAiSummary] = useState(false);
  const [reports, setReports] = useState<ComplianceReport[]>([]);
  const [generating, setGenerating] = useState(false);
  const [riskNotice, setRiskNotice] = useState('');

  useEffect(() => {
    api.getSites().then((res) => {
      setSites(res.sites);
      if (res.sites.length > 0) setSelectedSiteId(res.sites[0].id);
    });
    api.getHealth().then((h) => setRiskNotice(h.risk_methodology_notice));
  }, []);

  useEffect(() => {
    api.getReports(mode).then((res) => setReports(res.reports));
  }, [mode]);

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      const res = await api.generateReport({
        site_id: selectedSiteId || undefined,
        mode,
        include_ai_summary: includeAiSummary,
      });
      setReports((prev) => [res.report, ...prev]);
      onToast?.(`Generated PDF report ${res.report.id}.`, 'volt');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-medium text-teal-700">Audit Deliverables</p>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#11141B] tracking-tight">
          Compliance Reports
        </h1>
      </div>

      <div className="editorial-surface p-6 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 flex-1">
          <div>
            <label className="block text-xs font-medium text-neutral-600 mb-1.5">
              Project / Site
            </label>
            <select
              value={selectedSiteId}
              onChange={(e) => setSelectedSiteId(e.target.value)}
              className="w-full px-3 py-2 rounded-[10px] bg-[#F6F5F1] border border-[#E5E3DC] text-xs text-[#11141B]"
            >
              {sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.site_name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center pt-4">
            <label className="inline-flex items-center gap-2 text-xs text-neutral-700 cursor-pointer">
              <input
                type="checkbox"
                checked={includeAiSummary}
                onChange={(e) => setIncludeAiSummary(e.target.checked)}
                className="accent-[#11141B]"
              />
              Include optional Gemini executive summary of detected metrics
            </label>
          </div>
        </div>

        <button
          type="button"
          disabled={generating}
          onClick={handleGenerate}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-[12px] bg-[#11141B] hover:bg-neutral-800 disabled:opacity-50 text-white text-xs font-semibold transition-colors whitespace-nowrap"
        >
          {generating ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin text-[#C8FF45]" />
              Compiling PDF...
            </>
          ) : (
            <>
              <FileText className="h-4 w-4 text-[#C8FF45]" />
              Generate PDF Report
            </>
          )}
        </button>
      </div>

      {riskNotice && (
        <div className="editorial-surface p-4 text-xs text-neutral-600 leading-relaxed">
          <strong className="text-[#11141B]">Methodology Notice:</strong> {riskNotice}
        </div>
      )}

      <div className="editorial-surface overflow-hidden">
        {reports.length === 0 ? (
          <div className="p-10 text-center text-sm text-neutral-500">
            No PDF compliance reports generated in {mode === 'demo' ? 'Demo Mode' : 'Real Analysis'} yet.
          </div>
        ) : (
          <div className="divide-y divide-[#E5E3DC]">
            {reports.map((r) => (
              <div
                key={r.id}
                className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2.5 text-xs text-neutral-500">
                    <span className="font-mono font-semibold text-[#11141B]">{r.id}</span>
                    <span aria-hidden="true">·</span>
                    <span>{new Date(r.generated_at).toLocaleString()}</span>
                    <span aria-hidden="true">·</span>
                    <SeverityIndicator level={r.summary_metrics.risk_level} theme="light" />
                  </div>
                  <h3 className="font-display text-base font-semibold text-[#11141B]">
                    {r.title}
                  </h3>
                  <p className="text-xs text-neutral-600 tabular-nums">
                    {r.summary_metrics.total_sessions} sessions · {r.summary_metrics.total_workers}{' '}
                    workers · {r.summary_metrics.ppe_compliance_rate}% PPE compliance ·{' '}
                    {r.summary_metrics.total_violations} violations
                  </p>
                </div>

                <a
                  href={`/api/reports/download/${r.id}`}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-[10px] bg-[#F6F5F1] hover:bg-[#E5E3DC]/60 border border-[#E5E3DC] text-xs font-semibold text-[#11141B] transition-colors whitespace-nowrap self-start sm:self-center"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download PDF
                </a>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
