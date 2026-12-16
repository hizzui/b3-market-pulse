import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Check,
  Download,
  FileText,
  Mail,
  Plus,
  Printer,
  Send,
  X,
} from 'lucide-react';
import type { DashboardTile, DeliverySchedule, GlobalQueryState, SavedReport } from '../types';
import { computeKpis, computeTimeSeries } from '../data/analyticsEngine';
import { staggerContainer, staggerItem } from '../motion';

interface ReportsPageProps {
  reports: SavedReport[];
  tiles: DashboardTile[];
  query: GlobalQueryState;
  onAddReport: (report: SavedReport) => void;
  onUpdateSchedule: (reportId: string, schedule: DeliverySchedule) => void;
}

export const ReportsPage: React.FC<ReportsPageProps> = ({
  reports,
  tiles,
  query,
  onAddReport,
  onUpdateSchedule,
}) => {
  const [showBuilderModal, setShowBuilderModal] = useState(false);
  const [scheduleTarget, setScheduleTarget] = useState<SavedReport | null>(null);
  const [previewTarget, setPreviewTarget] = useState<SavedReport | null>(null);
  const [exportedId, setExportedId] = useState<string | null>(null);

  // Snapshot builder form
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [selectedTileTitles, setSelectedTileTitles] = useState<string[]>(
    tiles.filter((t) => t.visible).slice(0, 3).map((t) => t.title),
  );

  // Schedule drawer state
  const [schedCadence, setSchedCadence] = useState<DeliverySchedule['cadence']>('Weekly');
  const [schedChannel, setSchedChannel] = useState<DeliverySchedule['channel']>('Both');
  const [schedDest, setSchedDest] = useState('#exec-telemetry, board@example.com');
  const [schedEnabled, setSchedEnabled] = useState(true);

  const openSchedule = (report: SavedReport) => {
    setScheduleTarget(report);
    setSchedCadence(report.schedule.cadence);
    setSchedChannel(report.schedule.channel);
    setSchedDest(report.schedule.destination);
    setSchedEnabled(report.schedule.enabled);
  };

  const saveSchedule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!scheduleTarget) return;
    onUpdateSchedule(scheduleTarget.id, {
      enabled: schedEnabled,
      cadence: schedCadence,
      channel: schedChannel,
      destination: schedDest,
      nextRun: schedEnabled
        ? schedCadence === 'Daily'
          ? 'Tomorrow 08:00 UTC'
          : schedCadence === 'Weekly'
            ? 'Mon 08:00 UTC'
            : '1st of Month 08:00 UTC'
        : 'Paused',
    });
    setScheduleTarget(null);
  };

  const handleCreateSnapshot = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const liveKpis = computeKpis(query);
    const created: SavedReport = {
      id: `rep-${Date.now()}`,
      title: title.trim(),
      summary:
        summary.trim() ||
        `Executive telemetry snapshot captured for ${query.dateRange} (${query.granularity} granularity).`,
      author: 'You (Executive Analyst)',
      createdAt: 'Just now',
      dateRange: query.dateRange,
      includedTiles: selectedTileTitles.length > 0 ? selectedTileTitles : ['Executive North Star KPIs'],
      tags: ['Snapshot', query.dateRange],
      views: 1,
      schedule: {
        enabled: false,
        cadence: 'Weekly',
        channel: 'Chat',
        destination: '#exec-telemetry',
        nextRun: 'Paused',
      },
      kpiSnapshot: liveKpis.slice(0, 3).map((k) => ({
        label: k.label.split(' ').slice(0, 2).join(' '),
        value: k.value,
        delta: `${k.deltaPct >= 0 ? '+' : ''}${k.deltaPct}%`,
      })),
    };
    onAddReport(created);
    setShowBuilderModal(false);
    setTitle('');
    setSummary('');
  };

  const handleExportCsv = (report: SavedReport) => {
    const { points } = computeTimeSeries(query);
    const header = 'Period,ISO_Date,Recurring_Revenue_USD,Previous_Revenue_USD,Active_Accounts,Activation_Conv_Pct\n';
    const rows = points
      .map(
        (p) =>
          `"${p.label}",${p.isoDate},${p.revenue},${p.prevRevenue},${p.activeUsers},${p.conversionRate}`,
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${report.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setExportedId(report.id);
    setTimeout(() => setExportedId(null), 2000);
  };

  const toggleTilePick = (tTitle: string) => {
    setSelectedTileTitles((prev) =>
      prev.includes(tTitle) ? prev.filter((x) => x !== tTitle) : [...prev, tTitle],
    );
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-[20px] font-semibold tracking-[-0.015em] text-[var(--text-1)]">Reports</h1>
          <p className="text-[13px] text-[var(--text-2)]">
            Snapshot board metrics, schedule chat or email briefings, and export CSV data.
          </p>
        </div>

        <button onClick={() => setShowBuilderModal(true)} className="btn btn-primary">
          <Plus className="h-4 w-4" strokeWidth={1.5} absoluteStrokeWidth />
          <span>New report</span>
        </button>
      </div>

      {/* Reports grid */}
      <motion.div
        variants={staggerContainer}
        initial="hidden"
        animate="visible"
        className="grid grid-cols-1 gap-6 lg:grid-cols-2"
      >
        {reports.map((rep) => (
          <motion.div
            key={rep.id}
            variants={staggerItem}
            onClick={() => setPreviewTarget(rep)}
            className="panel clickable flex cursor-pointer flex-col justify-between"
          >
            <div className="space-y-4 p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-[15px] font-medium text-[var(--text-1)]">{rep.title}</h2>
                    <span className="tag num">{rep.dateRange}</span>
                  </div>
                  <div className="text-[12px] text-[var(--text-3)]">
                    By {rep.author} · <span className="num">{rep.createdAt}</span> ·{' '}
                    <span className="num">{rep.views}</span> views
                  </div>
                </div>

                <span className="inline-flex shrink-0 items-center gap-2 text-[12px] text-[var(--text-2)]">
                  <span
                    className="dot"
                    style={{ background: rep.schedule.enabled ? 'var(--pos)' : 'var(--text-4)' }}
                  />
                  {rep.schedule.enabled ? rep.schedule.cadence : 'Manual'}
                </span>
              </div>

              <p className="text-[13px] leading-5 text-[var(--text-2)]">{rep.summary}</p>

              {/* KPI snapshot strip */}
              <div className="grid grid-cols-1 divide-y divide-[var(--border)] rounded-[6px] border border-[var(--border)] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                {rep.kpiSnapshot.map((k) => (
                  <div key={k.label} className="min-w-0 space-y-1 px-3 py-2">
                    <div className="truncate text-[12px] text-[var(--text-3)]">{k.label}</div>
                    <div className="flex items-baseline justify-between gap-1">
                      <span className="num text-[15px] font-medium text-[var(--text-1)]">{k.value}</span>
                      <span className={`delta ${k.delta.startsWith('-') ? 'delta-neg' : 'delta-pos'}`}>
                        {k.delta}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Included tiles */}
              <div className="flex flex-wrap gap-1">
                {rep.includedTiles.map((t) => (
                  <span key={t} className="tag">
                    {t}
                  </span>
                ))}
              </div>
            </div>

            {/* Footer actions */}
            <div
              onClick={(e) => e.stopPropagation()}
              className="seam-t flex flex-wrap items-center justify-between gap-2 px-5 py-3"
            >
              <div className="num text-[12px] text-[var(--text-3)]">
                {rep.schedule.enabled
                  ? `${rep.schedule.channel} · ${rep.schedule.nextRun}`
                  : 'No active schedule'}
              </div>

              <div className="flex items-center gap-1">
                <button onClick={() => openSchedule(rep)} className="btn btn-sm btn-ghost">
                  <Mail className="h-3.5 w-3.5" strokeWidth={1.5} absoluteStrokeWidth />
                  Schedule
                </button>
                <button onClick={() => handleExportCsv(rep)} className="btn btn-sm btn-ghost">
                  {exportedId === rep.id ? (
                    <Check className="h-3.5 w-3.5 text-[var(--pos)]" strokeWidth={1.5} absoluteStrokeWidth />
                  ) : (
                    <Download className="h-3.5 w-3.5" strokeWidth={1.5} absoluteStrokeWidth />
                  )}
                  {exportedId === rep.id ? 'Exported' : 'CSV'}
                </button>
                <button onClick={() => setPreviewTarget(rep)} className="btn btn-sm btn-outline">
                  <FileText className="h-3.5 w-3.5" strokeWidth={1.5} absoluteStrokeWidth />
                  Preview
                </button>
              </div>
            </div>
          </motion.div>
        ))}
      </motion.div>

      {/* Build report snapshot modal */}
      {showBuilderModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="backdrop-enter fixed inset-0 bg-[#1B1433]/25"
            onClick={() => setShowBuilderModal(false)}
          />
          <form
            onSubmit={handleCreateSnapshot}
            className="pop-enter relative z-10 max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-[8px] border border-[var(--border)] bg-[var(--raised)] shadow-[var(--shadow-pop)]"
          >
            <div className="panel-header">
              <h3 className="text-[15px] font-medium text-[var(--text-1)]">New report snapshot</h3>
              <button
                type="button"
                onClick={() => setShowBuilderModal(false)}
                className="icon-btn"
                aria-label="Close"
              >
                <X className="h-4 w-4" strokeWidth={1.5} absoluteStrokeWidth />
              </button>
            </div>

            <div className="space-y-5 p-5">
              <label className="block space-y-2">
                <span className="text-[12px] text-[var(--text-2)]">Title</span>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. November board revenue and retention brief"
                  className="input w-full"
                />
              </label>

              <label className="block space-y-2">
                <span className="text-[12px] text-[var(--text-2)]">Summary note</span>
                <textarea
                  rows={3}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="Key wins, anomalies, and recommended actions..."
                  className="input w-full"
                />
              </label>

              <div className="space-y-2">
                <div className="text-[12px] text-[var(--text-2)]">Include pinned tiles</div>
                <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                  {tiles.map((t) => {
                    const checked = selectedTileTitles.includes(t.title);
                    return (
                      <button
                        type="button"
                        key={t.id}
                        onClick={() => toggleTilePick(t.title)}
                        aria-pressed={checked}
                        className={`flex h-9 items-center gap-2 rounded-[6px] border px-3 text-left text-[13px] transition-colors ${
                          checked
                            ? 'border-[var(--border-strong)] bg-[var(--active)] text-[var(--text-1)]'
                            : 'border-[var(--border)] text-[var(--text-2)] hover:bg-[var(--hover)]'
                        }`}
                      >
                        <span
                          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border ${
                            checked
                              ? 'border-[var(--text-1)] bg-[var(--text-1)] text-white'
                              : 'border-[var(--border-strong)]'
                          }`}
                        >
                          {checked && <Check className="h-3 w-3" strokeWidth={2} absoluteStrokeWidth />}
                        </span>
                        <span className="truncate">{t.title}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="seam-t flex justify-end gap-2 px-5 py-4">
              <button type="button" onClick={() => setShowBuilderModal(false)} className="btn btn-ghost">
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                Save
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Schedule delivery drawer */}
      {scheduleTarget && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="backdrop-enter fixed inset-0 bg-[#1B1433]/25"
            onClick={() => setScheduleTarget(null)}
          />
          <form
            onSubmit={saveSchedule}
            className="drawer-enter relative z-10 flex h-full w-full max-w-[400px] flex-col justify-between border-l border-[var(--border)] bg-[var(--panel)]"
          >
            <div>
              <div className="flex items-center justify-between gap-3 seam-b px-5 py-4">
                <div className="min-w-0 space-y-1">
                  <h3 className="text-[15px] font-medium text-[var(--text-1)]">Schedule delivery</h3>
                  <p className="truncate text-[12px] text-[var(--text-3)]">{scheduleTarget.title}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setScheduleTarget(null)}
                  className="icon-btn"
                  aria-label="Close"
                >
                  <X className="h-4 w-4" strokeWidth={1.5} absoluteStrokeWidth />
                </button>
              </div>

              <div className="space-y-6 p-5">
                <label className="flex h-11 cursor-pointer items-center justify-between rounded-[6px] border border-[var(--border)] px-3">
                  <span className="text-[13px] font-medium text-[var(--text-1)]">Scheduled briefings</span>
                  <input
                    type="checkbox"
                    checked={schedEnabled}
                    onChange={(e) => setSchedEnabled(e.target.checked)}
                    className="h-4 w-4 accent-[var(--accent)]"
                  />
                </label>

                <div className="space-y-2">
                  <span className="block text-[12px] text-[var(--text-2)]">Cadence</span>
                  <div className="seg w-full">
                    {(['Daily', 'Weekly', 'Monthly'] as const).map((c) => (
                      <button
                        type="button"
                        key={c}
                        onClick={() => setSchedCadence(c)}
                        data-active={schedCadence === c}
                        className="flex-1"
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <span className="block text-[12px] text-[var(--text-2)]">Channel</span>
                  <div className="seg w-full">
                    {(['Chat', 'Email', 'Both'] as const).map((ch) => (
                      <button
                        type="button"
                        key={ch}
                        onClick={() => setSchedChannel(ch)}
                        data-active={schedChannel === ch}
                        className="flex-1"
                      >
                        {ch}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="block space-y-2">
                  <span className="block text-[12px] text-[var(--text-2)]">Recipients</span>
                  <input
                    value={schedDest}
                    onChange={(e) => setSchedDest(e.target.value)}
                    className="input w-full"
                  />
                </label>
              </div>
            </div>

            <div className="seam-t flex justify-end gap-2 px-5 py-4">
              <button type="button" onClick={() => setScheduleTarget(null)} className="btn btn-ghost">
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                <Send className="h-4 w-4" strokeWidth={1.5} absoluteStrokeWidth />
                Save
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Printable report preview modal */}
      {previewTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="backdrop-enter fixed inset-0 bg-[#1B1433]/25"
            onClick={() => setPreviewTarget(null)}
          />
          <div className="pop-enter relative z-10 max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-[8px] border border-[var(--border)] bg-[var(--raised)] shadow-[var(--shadow-pop)]">
            <div className="flex items-start justify-between gap-4 seam-b px-6 py-5">
              <div className="min-w-0 space-y-1">
                <div className="text-[12px] text-[var(--text-3)]">Executive Analytics · Briefing snapshot</div>
                <h3 className="text-[18px] font-semibold tracking-[-0.015em] text-[var(--text-1)]">
                  {previewTarget.title}
                </h3>
                <div className="text-[12px] text-[var(--text-3)]">
                  Prepared by {previewTarget.author} · <span className="num">{previewTarget.createdAt}</span> ·
                  Horizon: <span className="num">{previewTarget.dateRange}</span>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button onClick={() => window.print()} className="btn btn-sm btn-outline">
                  <Printer className="h-3.5 w-3.5" strokeWidth={1.5} absoluteStrokeWidth />
                  Print
                </button>
                <button onClick={() => setPreviewTarget(null)} className="icon-btn" aria-label="Close">
                  <X className="h-4 w-4" strokeWidth={1.5} absoluteStrokeWidth />
                </button>
              </div>
            </div>

            <div className="space-y-6 p-6">
              <p className="text-[13px] leading-5 text-[var(--text-2)]">{previewTarget.summary}</p>

              <div className="matrix grid grid-cols-1 divide-y divide-[var(--border)] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                {previewTarget.kpiSnapshot.map((k) => (
                  <div key={k.label} className="min-w-0 space-y-1 p-4">
                    <div className="truncate text-[12px] text-[var(--text-2)]">{k.label}</div>
                    <div className="num text-[24px] font-semibold tracking-[-0.015em] text-[var(--text-1)]">
                      {k.value}
                    </div>
                    <div className="flex items-center gap-2 text-[12px] text-[var(--text-3)]">
                      <span className={`delta ${k.delta.startsWith('-') ? 'delta-neg' : 'delta-pos'}`}>
                        {k.delta}
                      </span>
                      vs prior
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-2">
                <div className="text-[13px] font-medium text-[var(--text-1)]">Attached modules</div>
                <ul className="matrix divide-y divide-[var(--border)]">
                  {previewTarget.includedTiles.map((tile) => (
                    <li key={tile} className="flex h-9 items-center gap-2 px-3 text-[13px] text-[var(--text-2)]">
                      <span className="dot bg-[var(--text-3)]" />
                      <span>{tile}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
