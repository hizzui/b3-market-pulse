import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Clock,
  Pin,
  Plus,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type { FunnelStepResult, GlobalQueryState } from '../types';
import {
  computeFunnel,
  formatCompact,
  FUNNEL_EVENT_CATALOG,
} from '../data/analyticsEngine';
import { FunnelChart } from '../components/FunnelChart';
import { staggerContainer, staggerItem } from '../motion';

interface FunnelsPageProps {
  query: GlobalQueryState;
  onPinFunnel: (title: string, stepIds: string[]) => void;
}

const ICON = { strokeWidth: 1.5, absoluteStrokeWidth: true } as const;

export const FunnelsPage: React.FC<FunnelsPageProps> = ({ query, onPinFunnel }) => {
  const [stepIds, setStepIds] = useState<string[]>([
    'evt_visit',
    'evt_signup',
    'evt_sdk',
    'evt_checkout',
    'evt_upgrade',
  ]);
  const [breakdown, setBreakdown] = useState<'none' | 'device' | 'channel'>('device');
  const [inspectedStep, setInspectedStep] = useState<FunnelStepResult | null>(null);
  const [pinnedFeedback, setPinnedFeedback] = useState(false);

  const { steps, overallConversion, timeToConvert } = useMemo(
    () => computeFunnel(stepIds, query),
    [stepIds, query],
  );

  const availableToAdd = FUNNEL_EVENT_CATALOG.filter((e) => !stepIds.includes(e.id));

  const addStep = (id: string) => {
    setStepIds((prev) => [...prev, id]);
  };

  const removeStep = (idx: number) => {
    if (stepIds.length <= 2) return;
    setStepIds((prev) => prev.filter((_, i) => i !== idx));
  };

  const moveStep = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= stepIds.length) return;
    setStepIds((prev) => {
      const next = [...prev];
      const tmp = next[idx];
      next[idx] = next[target];
      next[target] = tmp;
      return next;
    });
  };

  const handlePin = () => {
    const first = steps[0]?.label ?? 'Start';
    const last = steps[steps.length - 1]?.label ?? 'End';
    onPinFunnel(`Funnel: ${first} → ${last}`, stepIds);
    setPinnedFeedback(true);
    setTimeout(() => setPinnedFeedback(false), 2500);
  };

  const maxBucketPct = Math.max(...timeToConvert.map((b) => b.pct), 1);

  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="visible"
      className="space-y-8"
    >
      {/* Page header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-[20px] font-semibold tracking-[-0.015em] text-[var(--text-1)]">
            Funnels
          </h1>
          <p className="text-[13px] text-[var(--text-2)]">
            Compose ordered events, compare drop-off by device or channel, and inspect accounts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="seg" role="group" aria-label="Breakdown">
            {(
              [
                { id: 'none', label: 'Aggregate' },
                { id: 'device', label: 'Device' },
                { id: 'channel', label: 'Channel' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                data-active={breakdown === opt.id}
                onClick={() => setBreakdown(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handlePin}
            className={`btn btn-sm ${pinnedFeedback ? 'btn-outline' : 'btn-primary'}`}
          >
            {pinnedFeedback ? (
              <Check className="h-3.5 w-3.5 text-[var(--pos)]" {...ICON} />
            ) : (
              <Pin className="h-3.5 w-3.5" {...ICON} />
            )}
            <span>{pinnedFeedback ? 'Pinned' : 'Pin to home'}</span>
          </button>
        </div>
      </div>

      {/* Summary matrix */}
      <motion.div
        variants={staggerItem}
        className="matrix grid grid-cols-1 divide-y divide-[var(--border)] sm:grid-cols-3 sm:divide-x sm:divide-y-0"
      >
        <div className="space-y-1 px-5 py-4">
          <div className="text-[13px] text-[var(--text-2)]">Overall conversion</div>
          <div className="num text-[24px] font-semibold tracking-[-0.015em] text-[var(--text-1)]">
            {overallConversion.toFixed(1)}%
          </div>
          <div className="num text-[12px] text-[var(--text-3)]">
            {steps.length} sequential steps · 7d window
          </div>
        </div>
        <div className="space-y-1 px-5 py-4">
          <div className="text-[13px] text-[var(--text-2)]">Entered funnel</div>
          <div className="num text-[24px] font-semibold tracking-[-0.015em] text-[var(--text-1)]">
            {formatCompact(steps[0]?.count ?? 0)}
          </div>
          <div className="num text-[12px] text-[var(--text-3)]">
            Unique accounts in {query.dateRange}
          </div>
        </div>
        <div className="space-y-1 px-5 py-4">
          <div className="text-[13px] text-[var(--text-2)]">Completed final step</div>
          <div className="num text-[24px] font-semibold tracking-[-0.015em] text-[var(--text-1)]">
            {formatCompact(steps[steps.length - 1]?.count ?? 0)}
          </div>
          <div className="text-[12px] text-[var(--text-3)]">Select a step to inspect accounts</div>
        </div>
      </motion.div>

      {/* Main split: funnel + step builder */}
      <div className="grid grid-cols-1 gap-8 xl:grid-cols-12">
        <div className="space-y-8 xl:col-span-8">
          {/* Funnel chart */}
          <motion.section variants={staggerItem} className="panel overflow-hidden">
            <div className="panel-header">
              <h2 className="text-[15px] font-medium text-[var(--text-1)]">Step breakdown</h2>
              <span className="text-[12px] text-[var(--text-3)]">Select a row to inspect</span>
            </div>
            <FunnelChart
              steps={steps}
              breakdown={breakdown}
              onInspectStep={(step) => setInspectedStep(step)}
            />
          </motion.section>

          {/* Time-to-convert distribution */}
          <motion.section variants={staggerItem} className="panel">
            <div className="panel-header">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-[var(--text-3)]" {...ICON} />
                <h2 className="text-[15px] font-medium text-[var(--text-1)]">Time to convert</h2>
              </div>
              <span className="num text-[12px] text-[var(--text-2)]">Median 48 min</span>
            </div>

            <div className="grid grid-cols-5 gap-2 px-3 py-4 sm:gap-3 sm:px-5 sm:py-5">
              {timeToConvert.map((bucket) => (
                <div key={bucket.bucket} className="flex flex-col items-center gap-2">
                  <div className="num text-[12px] font-medium text-[var(--text-1)]">
                    {bucket.pct}%
                  </div>
                  <div className="flex h-28 w-full items-end border-b border-[var(--border-strong)]">
                    <div
                      className="w-full rounded-t-[3px] bg-[rgb(var(--accent-rgb)/0.75)] transition-[height] duration-300"
                      style={{ height: `${Math.max(12, (bucket.pct / maxBucketPct) * 100)}%` }}
                    />
                  </div>
                  <div className="num text-center text-[12px] text-[var(--text-2)]">
                    {bucket.bucket}
                  </div>
                  <div className="num text-[11px] text-[var(--text-3)]">
                    {formatCompact(bucket.count)}
                  </div>
                </div>
              ))}
            </div>
          </motion.section>
        </div>

        {/* Step builder rail */}
        <motion.div variants={staggerItem} className="xl:col-span-4">
          <section className="panel overflow-hidden">
            <div className="panel-header">
              <h2 className="text-[15px] font-medium text-[var(--text-1)]">Steps</h2>
              <span className="tag num">{stepIds.length} steps</span>
            </div>

            {/* Active steps */}
            <div className="divide-y divide-[var(--border)]">
              {stepIds.map((id, idx) => {
                const evt = FUNNEL_EVENT_CATALOG.find((e) => e.id === id);
                if (!evt) return null;
                return (
                  <div
                    key={`${id}-${idx}`}
                    className="row flex min-h-[44px] items-center justify-between gap-2 px-4 py-2"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="num grid h-5 w-5 shrink-0 place-items-center rounded-[5px] border border-[var(--border)] text-[12px] font-medium text-[var(--text-2)]">
                        {String.fromCharCode(65 + idx)}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-[13px] font-medium text-[var(--text-1)]">
                          {evt.label}
                        </div>
                        <div className="sql-code truncate text-[var(--text-3)]">
                          {evt.eventName}
                        </div>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center">
                      <button
                        type="button"
                        onClick={() => moveStep(idx, -1)}
                        disabled={idx === 0}
                        className="icon-btn disabled:pointer-events-none disabled:opacity-30"
                        title="Move up"
                        aria-label="Move up"
                      >
                        <ArrowUp className="h-3.5 w-3.5" {...ICON} />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveStep(idx, 1)}
                        disabled={idx === stepIds.length - 1}
                        className="icon-btn disabled:pointer-events-none disabled:opacity-30"
                        title="Move down"
                        aria-label="Move down"
                      >
                        <ArrowDown className="h-3.5 w-3.5" {...ICON} />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeStep(idx)}
                        disabled={stepIds.length <= 2}
                        className="icon-btn hover:text-[var(--neg)] disabled:pointer-events-none disabled:opacity-30"
                        title="Remove step"
                        aria-label="Remove step"
                      >
                        <Trash2 className="h-3.5 w-3.5" {...ICON} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Add step picker */}
            {availableToAdd.length > 0 && (
              <div className="seam-t space-y-2 px-4 py-4">
                <div className="text-[12px] font-medium text-[var(--text-3)]">Add step</div>
                <div className="space-y-1">
                  {availableToAdd.map((evt) => (
                    <button
                      key={evt.id}
                      type="button"
                      onClick={() => addStep(evt.id)}
                      className="flex min-h-[40px] w-full items-center justify-between gap-2 rounded-[6px] border border-dashed border-[var(--border)] px-3 py-2 text-left transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--hover)]"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-[13px] text-[var(--text-1)]">{evt.label}</div>
                        <div className="truncate text-[12px] text-[var(--text-3)]">
                          {evt.category} · <span className="sql-code">{evt.eventName}</span>
                        </div>
                      </div>
                      <Plus className="h-3.5 w-3.5 shrink-0 text-[var(--text-3)]" {...ICON} />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>
        </motion.div>
      </div>

      {/* Step inspector drawer */}
      {inspectedStep && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="backdrop-enter fixed inset-0 bg-[#1B1433]/25"
            onClick={() => setInspectedStep(null)}
          />
          <div
            className="drawer-enter relative z-10 flex h-full w-full max-w-xl flex-col border-l border-[var(--border)] bg-[var(--panel)]"
            style={{ boxShadow: 'var(--shadow-pop)' }}
          >
            <div className="flex items-start justify-between gap-4 seam-b px-5 py-4">
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-[var(--text-3)]" {...ICON} />
                  <h3 className="truncate text-[15px] font-medium text-[var(--text-1)]">
                    Step <span className="num">{inspectedStep.stepIndex + 1}</span> · {inspectedStep.label}
                  </h3>
                </div>
                <p className="num text-[12px] text-[var(--text-3)]">
                  <span className="sql-code">{inspectedStep.eventName}</span> ·{' '}
                  {inspectedStep.count.toLocaleString()} accounts ({inspectedStep.conversionFromStart}% of funnel)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectedStep(null)}
                className="icon-btn"
                aria-label="Close"
              >
                <X className="h-4 w-4" {...ICON} />
              </button>
            </div>

            <div className="flex-1 space-y-6 overflow-y-auto p-5">
              <div className="matrix grid grid-cols-2 divide-x divide-[var(--border)]">
                <div className="space-y-1 px-4 py-3">
                  <div className="flex items-center gap-2 text-[13px] text-[var(--text-2)]">
                    <span className="dot bg-[var(--accent)]" />
                    Desktop conversion
                  </div>
                  <div className="num text-[18px] font-semibold text-[var(--text-1)]">
                    {inspectedStep.desktopRate.toFixed(1)}%
                  </div>
                </div>
                <div className="space-y-1 px-4 py-3">
                  <div className="flex items-center gap-2 text-[13px] text-[var(--text-2)]">
                    <span className="dot bg-[var(--text-2)]" />
                    Mobile conversion
                  </div>
                  <div className="num text-[18px] font-semibold text-[var(--text-1)]">
                    {inspectedStep.mobileRate.toFixed(1)}%
                  </div>
                </div>
              </div>

              <div className="matrix overflow-x-auto">
                <table className="w-full min-w-[520px] text-left text-[13px]">
                  <thead className="seam-b text-[12px] text-[var(--text-3)]">
                    <tr className="h-9">
                      <th className="px-4 font-medium">Account</th>
                      <th className="px-4 font-medium">Plan / device</th>
                      <th className="px-4 font-medium">Status</th>
                      <th className="px-4 text-right font-medium">MRR</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {inspectedStep.samples.map((acc) => (
                      <tr key={acc.id} className="row">
                        <td className="px-4 py-2">
                          <div className="font-medium text-[var(--text-1)]">{acc.accountName}</div>
                          <div className="text-[12px] text-[var(--text-3)]">{acc.userEmail}</div>
                        </td>
                        <td className="px-4 py-2">
                          <div className="text-[var(--text-2)]">{acc.plan}</div>
                          <div className="text-[12px] text-[var(--text-3)]">
                            {acc.device} · {acc.channel}
                          </div>
                        </td>
                        <td className="px-4 py-2">
                          <span className="inline-flex items-center gap-2 text-[12px] text-[var(--text-2)]">
                            <span
                              className={`dot ${
                                acc.status === 'Converted' ? 'bg-[var(--pos)]' : 'bg-[var(--neg)]'
                              }`}
                            />
                            {acc.status}
                          </span>
                        </td>
                        <td className="num px-4 py-2 text-right text-[var(--text-1)]">
                          ${acc.mrr.toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </motion.div>
  );
};
