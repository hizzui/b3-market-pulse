import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Database, Filter, Plus, X } from 'lucide-react';
import type {
  ChannelFilter,
  DataSource,
  DeviceFilter,
  PlanFilter,
  SavedSegment,
  SegmentFilter,
  TrackingSchemaEvent,
} from '../types';
import { formatCompact } from '../data/analyticsEngine';
import { staggerContainer, staggerItem } from '../motion';

interface DataSourcesPageProps {
  sources: DataSource[];
  schemaEvents: TrackingSchemaEvent[];
  segments: SavedSegment[];
  onAddSegment: (segment: SavedSegment) => void;
  onApplySegment: (filters: Partial<SegmentFilter>) => void;
}

export const DataSourcesPage: React.FC<DataSourcesPageProps> = ({
  sources,
  schemaEvents,
  segments,
  onAddSegment,
  onApplySegment,
}) => {
  const [showSegmentModal, setShowSegmentModal] = useState(false);
  const [segName, setSegName] = useState('');
  const [segDesc, setSegDesc] = useState('');
  const [segChannel, setSegChannel] = useState<ChannelFilter>('Product-Led');
  const [segDevice, setSegDevice] = useState<DeviceFilter>('Desktop');
  const [segPlan, setSegPlan] = useState<PlanFilter>('Enterprise');
  const [appliedId, setAppliedId] = useState<string | null>(null);

  const handleCreateSegment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!segName.trim()) return;
    const parts: string[] = [];
    const filters: Partial<SegmentFilter> = {};
    if (segChannel !== 'All') {
      parts.push(`channel = "${segChannel}"`);
      filters.channel = segChannel;
    }
    if (segDevice !== 'All') {
      parts.push(`device = "${segDevice}"`);
      filters.device = segDevice;
    }
    if (segPlan !== 'All') {
      parts.push(`plan = "${segPlan}"`);
      filters.plan = segPlan;
    }

    onAddSegment({
      id: `seg-${Date.now()}`,
      name: segName.trim(),
      description: segDesc.trim() || 'Custom telemetry cohort segment.',
      definition: parts.join(' AND ') || 'all_accounts = true',
      matchedUsers: 4_850,
      filters,
      updatedAt: 'Just now',
      usedInBoards: 1,
    });
    setShowSegmentModal(false);
    setSegName('');
    setSegDesc('');
  };

  const handleApply = (seg: SavedSegment) => {
    onApplySegment(seg.filters);
    setAppliedId(seg.id);
    setTimeout(() => setAppliedId(null), 2000);
  };

  const ICON = { strokeWidth: 1.5, absoluteStrokeWidth: true } as const;
  const labelCls = 'block space-y-2';
  const labelText = 'block text-[12px] font-medium text-[var(--text-2)]';
  const passing = schemaEvents.filter((e) => e.schemaStatus === 'Valid').length;

  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="visible"
      className="space-y-8"
    >
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-[20px] font-semibold tracking-[-0.015em] text-[var(--text-1)]">
            Data sources
          </h1>
          <p className="text-[13px] text-[var(--text-2)]">
            Ingestion pipelines, event schema health, and reusable audience segments
          </p>
        </div>

        <button onClick={() => setShowSegmentModal(true)} className="btn btn-primary">
          <Plus className="h-4 w-4" {...ICON} />
          <span>New segment</span>
        </button>
      </div>

      {/* Connected Event Streams */}
      <motion.section variants={staggerItem} className="space-y-3">
        <h2 className="text-[15px] font-medium text-[var(--text-1)]">Event streams</h2>
        <motion.div
          variants={staggerContainer}
          className="matrix grid grid-cols-1 gap-px bg-[var(--border)] md:grid-cols-2 xl:grid-cols-4"
        >
          {sources.map((src) => {
            const maxV = Math.max(...src.sparkline);
            const minV = Math.min(...src.sparkline);
            const span = maxV - minV || 1;
            const pts = src.sparkline
              .map((v, i) => {
                const x = (i / (src.sparkline.length - 1)) * 120;
                const y = 26 - ((v - minV) / span) * 22;
                return `${x.toFixed(1)},${y.toFixed(1)}`;
              })
              .join(' ');

            const dotColor =
              src.status === 'Healthy'
                ? 'bg-[var(--text-3)]'
                : src.status === 'Syncing'
                  ? 'bg-[var(--accent)]'
                  : 'bg-[var(--warn)]';
            const statusText =
              src.status === 'Healthy' ? 'text-[var(--text-2)]' : 'text-[var(--text-1)]';

            return (
              <motion.div key={src.id} variants={staggerItem} className="bg-[var(--panel)] p-5 space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-start gap-2">
                    <Database className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-3)]" {...ICON} />
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-medium text-[var(--text-1)]">
                        {src.name}
                      </div>
                      <div className="text-[12px] text-[var(--text-3)]">{src.type}</div>
                    </div>
                  </div>
                  <span
                    className={`inline-flex items-center gap-2 text-[12px] whitespace-nowrap ${statusText}`}
                  >
                    <span className={`dot ${dotColor}`} />
                    {src.status}
                  </span>
                </div>

                <div className="flex items-end justify-between gap-3">
                  <div className="space-y-1">
                    <div className="num text-[24px] font-semibold leading-none tracking-[-0.015em] text-[var(--text-1)]">
                      {formatCompact(src.eventsPerMin)}
                      <span className="ml-1 text-[12px] font-normal tracking-normal text-[var(--text-3)]">
                        evt/m
                      </span>
                    </div>
                    <div className="num text-[12px] text-[var(--text-2)]">
                      {src.uptimePct}% uptime · {src.latencyMs}ms p95
                    </div>
                  </div>

                  <svg
                    viewBox="0 0 120 28"
                    className="chart-reveal h-7 w-24 shrink-0 overflow-visible"
                    aria-hidden="true"
                  >
                    <polyline
                      fill="none"
                      stroke={src.status === 'Degraded' ? 'var(--warn)' : 'var(--accent)'}
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={pts}
                    />
                  </svg>
                </div>

                <div className="seam-t flex items-center justify-between pt-3 text-[12px] text-[var(--text-3)]">
                  <span>{src.environment}</span>
                  <span className="num">Last event {src.lastEventAgo}</span>
                </div>
              </motion.div>
            );
          })}
        </motion.div>
      </motion.section>

      {/* Tracking Schema Health Table */}
      <motion.section variants={staggerItem} className="panel overflow-hidden">
        <div className="panel-header">
          <h2 className="text-[15px] font-medium text-[var(--text-1)]">Schema health</h2>
          <span className="num text-[12px] text-[var(--text-3)]">
            {passing}/{schemaEvents.length} events passing strict schema
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-[13px]">
            <thead className="seam-b text-[12px] text-[var(--text-3)]">
              <tr className="h-9">
                <th className="px-5 font-medium">Event name</th>
                <th className="px-4 font-medium">Source</th>
                <th className="px-4 text-right font-medium">24h volume</th>
                <th className="px-4 font-medium">Schema status</th>
                <th className="px-4 text-right font-medium">Errors</th>
                <th className="px-4 font-medium">Owner</th>
                <th className="px-5 text-right font-medium">Last seen</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {schemaEvents.map((ev) => (
                <tr key={ev.id} className="row h-10">
                  <td className="px-5 font-medium text-[var(--text-1)]">{ev.eventName}</td>
                  <td className="px-4 text-[var(--text-2)]">{ev.source}</td>
                  <td className="num px-4 text-right text-[var(--text-1)]">
                    {ev.volume24h.toLocaleString()}
                  </td>
                  <td className="px-4">
                    {ev.schemaStatus === 'Valid' ? (
                      <span className="inline-flex items-center gap-2 text-[12px] text-[var(--text-2)]">
                        <span className="dot bg-[var(--text-3)]" />
                        Valid
                      </span>
                    ) : ev.schemaStatus === 'Warning' ? (
                      <span className="inline-flex items-center gap-2 text-[12px] text-[var(--text-1)]">
                        <span className="dot bg-[var(--warn)]" />
                        Warning
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-2 text-[12px] text-[var(--text-1)]">
                        <span className="dot bg-[var(--neg)]" />
                        Error
                      </span>
                    )}
                  </td>
                  <td className="num px-4 text-right">
                    <span
                      className={
                        ev.errorCount > 0 ? 'font-medium text-[var(--neg)]' : 'text-[var(--text-3)]'
                      }
                    >
                      {ev.errorCount}
                    </span>
                  </td>
                  <td className="px-4 text-[var(--text-2)]">{ev.owner}</td>
                  <td className="num px-5 text-right text-[var(--text-3)]">{ev.lastSeen}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </motion.section>

      {/* Saved Custom Segments */}
      <motion.section variants={staggerItem} className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-[15px] font-medium text-[var(--text-1)]">Saved segments</h2>
          <span className="text-[12px] text-[var(--text-3)]">
            Apply a segment to the global filter bar
          </span>
        </div>

        <div className="matrix divide-y divide-[var(--border)]">
          {segments.map((seg) => (
            <div
              key={seg.id}
              className="row flex flex-col gap-3 px-5 py-4 lg:flex-row lg:items-center lg:gap-8"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[13px] font-medium text-[var(--text-1)]">{seg.name}</span>
                  <span className="tag num">{formatCompact(seg.matchedUsers)} users</span>
                </div>
                <p className="text-[13px] text-[var(--text-2)]">{seg.description}</p>
              </div>

              <div className="well break-words px-3 py-1.5 text-[12px] text-[var(--text-2)] lg:max-w-[40%]">
                {seg.definition}
              </div>

              <div className="flex items-center justify-between gap-4 lg:justify-end">
                <span className="num text-[12px] whitespace-nowrap text-[var(--text-3)]">
                  {seg.usedInBoards} boards · {seg.updatedAt}
                </span>
                <button
                  onClick={() => handleApply(seg)}
                  className={`btn btn-sm btn-outline ${
                    appliedId === seg.id ? 'text-[var(--pos)]' : ''
                  }`}
                >
                  {appliedId === seg.id ? (
                    <Check className="h-3.5 w-3.5" {...ICON} />
                  ) : (
                    <Filter className="h-3.5 w-3.5" {...ICON} />
                  )}
                  {appliedId === seg.id ? 'Applied' : 'Apply'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </motion.section>

      {/* Create Custom Segment Modal */}
      {showSegmentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="backdrop-enter fixed inset-0 bg-[#1B1433]/25"
            onClick={() => setShowSegmentModal(false)}
          />
          <form
            onSubmit={handleCreateSegment}
            className="pop-enter relative z-10 max-h-[90vh] w-full max-w-md overflow-y-auto rounded-[8px] border border-[var(--border)] bg-[var(--panel)] shadow-[var(--shadow-pop)]"
          >
            <div className="panel-header">
              <h3 className="text-[15px] font-medium text-[var(--text-1)]">New segment</h3>
              <button
                type="button"
                onClick={() => setShowSegmentModal(false)}
                className="icon-btn"
                aria-label="Close"
              >
                <X className="h-4 w-4" {...ICON} />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <label className={labelCls}>
                <span className={labelText}>Segment name</span>
                <input
                  required
                  value={segName}
                  onChange={(e) => setSegName(e.target.value)}
                  placeholder="e.g. High-intent EMEA growth"
                  className="input w-full"
                />
              </label>

              <label className={labelCls}>
                <span className={labelText}>Description</span>
                <input
                  value={segDesc}
                  onChange={(e) => setSegDesc(e.target.value)}
                  placeholder="Describe this cohort…"
                  className="input w-full"
                />
              </label>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label className={labelCls}>
                  <span className={labelText}>Channel</span>
                  <select
                    value={segChannel}
                    onChange={(e) => setSegChannel(e.target.value as ChannelFilter)}
                    className="input w-full"
                  >
                    {['All', 'Product-Led', 'Organic', 'Paid Search', 'Partner'].map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>
                <label className={labelCls}>
                  <span className={labelText}>Device</span>
                  <select
                    value={segDevice}
                    onChange={(e) => setSegDevice(e.target.value as DeviceFilter)}
                    className="input w-full"
                  >
                    {['All', 'Desktop', 'Mobile', 'Tablet'].map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </label>
                <label className={labelCls}>
                  <span className={labelText}>Plan</span>
                  <select
                    value={segPlan}
                    onChange={(e) => setSegPlan(e.target.value as PlanFilter)}
                    className="input w-full"
                  >
                    {['All', 'Enterprise', 'Growth', 'Starter'].map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>

            <div className="seam-t flex justify-end gap-2 px-5 py-4">
              <button
                type="button"
                onClick={() => setShowSegmentModal(false)}
                className="btn btn-ghost"
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                Save
              </button>
            </div>
          </form>
        </div>
      )}
    </motion.div>
  );
};
