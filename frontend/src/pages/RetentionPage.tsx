import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Users, X } from 'lucide-react';
import type { ChannelFilter, CohortCell, CohortRow, GlobalQueryState } from '../types';
import {
  computeRetentionCohorts,
  getCohortCellAccounts,
} from '../data/analyticsEngine';
import { RetentionHeatmap } from '../components/RetentionHeatmap';
import { staggerContainer, staggerItem } from '../motion';

interface RetentionPageProps {
  query: GlobalQueryState;
}

const CHANNEL_TABS: ChannelFilter[] = ['All', 'Product-Led', 'Organic', 'Paid Search', 'Partner'];

export const RetentionPage: React.FC<RetentionPageProps> = ({ query }) => {
  const [mode, setMode] = useState<'Weekly' | 'Monthly'>('Weekly');
  const [channelOverride, setChannelOverride] = useState<ChannelFilter>('All');
  const [selectedCell, setSelectedCell] = useState<{
    row: CohortRow;
    cell: CohortCell;
    periodLabel: string;
  } | null>(null);

  const { rows, averageCurve, periodLabels } = useMemo(
    () => computeRetentionCohorts(mode, query, channelOverride),
    [mode, query, channelOverride],
  );

  const cellAccounts = useMemo(() => {
    if (!selectedCell) return [];
    return getCohortCellAccounts(
      selectedCell.row.cohortLabel,
      selectedCell.periodLabel,
      selectedCell.cell.retentionPct,
    );
  }, [selectedCell]);

  const w4OrM3Index = Math.min(mode === 'Weekly' ? 4 : 3, averageCurve.length - 1);
  const keyRetentionVal = averageCurve[w4OrM3Index] ?? 0;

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
            Retention
          </h1>
          <p className="text-[13px] text-[var(--text-2)]">
            Cohort heatmap and durability curve. Select a cell to audit retained and churned accounts.
          </p>
        </div>

        <div className="seg" role="group" aria-label="Cohort period">
          {(['Weekly', 'Monthly'] as const).map((m) => (
            <button
              key={m}
              type="button"
              data-active={mode === m}
              onClick={() => {
                setMode(m);
                setSelectedCell(null);
              }}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      {/* Acquisition channel tabs */}
      <div className="seam-b -mt-4 flex flex-wrap items-center gap-6">
        {CHANNEL_TABS.map((ch) => (
          <button
            key={ch}
            type="button"
            className="tab"
            data-active={channelOverride === ch}
            onClick={() => setChannelOverride(ch)}
          >
            {ch === 'All' ? 'All channels' : ch}
          </button>
        ))}
      </div>

      {/* Curve + key metrics matrix */}
      <motion.div
        variants={staggerItem}
        className="matrix grid grid-cols-1 divide-y divide-[var(--border)] xl:grid-cols-12 xl:divide-x xl:divide-y-0"
      >
        <section className="xl:col-span-9">
          <div className="panel-header">
            <div className="flex items-baseline gap-3">
              <h2 className="text-[15px] font-medium text-[var(--text-1)]">Average retention curve</h2>
              <span className="text-[12px] text-[var(--text-3)]">{mode}</span>
            </div>
            <span className="num text-[12px] text-[var(--text-2)]">
              {periodLabels[w4OrM3Index]} avg {keyRetentionVal.toFixed(1)}%
            </span>
          </div>

          <div className="chart-reveal overflow-x-auto px-5 pb-4 pt-5">
            <svg viewBox="0 0 760 190" className="h-44 w-full min-w-[520px] select-none">
              {[0, 25, 50, 75, 100].map((tick) => {
                const y = 160 - (tick / 100) * 140;
                return (
                  <g key={tick}>
                    <line
                      x1="44"
                      y1={y}
                      x2="740"
                      y2={y}
                      stroke={tick === 0 ? 'var(--border-strong)' : 'var(--grid)'}
                    />
                    <text
                      x="36"
                      y={y + 4}
                      textAnchor="end"
                      className="num fill-[var(--text-3)] text-[11px]"
                    >
                      {tick}%
                    </text>
                  </g>
                );
              })}

              {/* Area */}
              <path
                d={`${averageCurve
                  .map((v, i) => {
                    const x = 44 + (i / Math.max(1, averageCurve.length - 1)) * 696;
                    const y = 160 - (v / 100) * 140;
                    return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
                  })
                  .join(' ')} L 740 160 L 44 160 Z`}
                fill="rgb(14 165 233 / 0.06)"
              />

              {/* Curve line */}
              <path
                d={averageCurve
                  .map((v, i) => {
                    const x = 44 + (i / Math.max(1, averageCurve.length - 1)) * 696;
                    const y = 160 - (v / 100) * 140;
                    return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
                  })
                  .join(' ')}
                fill="none"
                stroke="var(--accent)"
                strokeWidth="1.5"
                strokeLinejoin="round"
                strokeLinecap="round"
              />

              {/* Points & labels */}
              {averageCurve.map((v, i) => {
                const x = 44 + (i / Math.max(1, averageCurve.length - 1)) * 696;
                const y = 160 - (v / 100) * 140;
                return (
                  <g key={periodLabels[i]}>
                    <circle cx={x} cy={y} r="3" fill="var(--accent)" stroke="#FFFFFF" strokeWidth="2" />
                    <text
                      x={x}
                      y={y - 10}
                      textAnchor="middle"
                      className="num fill-[var(--text-2)] text-[11px]"
                    >
                      {v.toFixed(1)}%
                    </text>
                    <text
                      x={x}
                      y="180"
                      textAnchor="middle"
                      className="num fill-[var(--text-3)] text-[11px]"
                    >
                      {periodLabels[i]}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </section>

        {/* Key metrics */}
        <div className="grid grid-cols-1 divide-y divide-[var(--border)] sm:grid-cols-2 sm:divide-x sm:divide-y-0 xl:col-span-3 xl:grid-cols-1 xl:divide-x-0 xl:divide-y">
          <div className="space-y-1 px-5 py-5">
            <div className="text-[13px] text-[var(--text-2)]">
              {mode === 'Weekly' ? 'Week 1' : 'Month 1'} retention
            </div>
            <div className="num text-[24px] font-semibold tracking-[-0.015em] text-[var(--text-1)]">
              {(averageCurve[1] ?? 0).toFixed(1)}%
            </div>
            <div className="flex items-center gap-2">
              <span className="delta delta-pos num">+2.8 pts</span>
              <span className="text-[12px] text-[var(--text-3)]">vs benchmark</span>
            </div>
          </div>
          <div className="space-y-1 px-5 py-5">
            <div className="text-[13px] text-[var(--text-2)]">
              <span className="num">{periodLabels[w4OrM3Index]}</span> stability
            </div>
            <div className="num text-[24px] font-semibold tracking-[-0.015em] text-[var(--text-1)]">
              {keyRetentionVal.toFixed(1)}%
            </div>
            <div className="text-[12px] text-[var(--text-3)]">Channel: {channelOverride}</div>
          </div>
        </div>
      </motion.div>

      {/* Cohort heatmap */}
      <motion.section variants={staggerItem} className="panel overflow-hidden">
        <div className="panel-header">
          <div className="flex items-baseline gap-3">
            <h2 className="text-[15px] font-medium text-[var(--text-1)]">Cohort matrix</h2>
            <span className="text-[12px] text-[var(--text-3)]">{mode}</span>
          </div>
          <span className="num text-[12px] text-[var(--text-3)]">{rows.length} cohorts</span>
        </div>

        <RetentionHeatmap
          rows={rows}
          periodLabels={periodLabels}
          selectedCellKey={
            selectedCell ? `${selectedCell.row.id}:${selectedCell.cell.periodIndex}` : null
          }
          onSelectCell={(row, cell, periodLabel) =>
            setSelectedCell({ row, cell, periodLabel })
          }
        />
      </motion.section>

      {/* Selected cell account audit */}
      {selectedCell && (
        <section className="panel pop-enter overflow-hidden">
          <div className="flex flex-wrap items-start justify-between gap-3 seam-b px-5 py-4">
            <div className="flex items-start gap-3">
              <Users className="mt-0.5 h-4 w-4 text-[var(--text-3)]" strokeWidth={1.5} absoluteStrokeWidth />
              <div className="space-y-1">
                <h3 className="text-[15px] font-medium text-[var(--text-1)]">
                  <span className="num">{selectedCell.row.cohortLabel}</span> ·{' '}
                  <span className="num">{selectedCell.periodLabel}</span> accounts
                </h3>
                <p className="num text-[12px] text-[var(--text-2)]">
                  {selectedCell.cell.retentionPct.toFixed(1)}% retained ·{' '}
                  {selectedCell.cell.retainedUsers.toLocaleString()} active ·{' '}
                  {selectedCell.cell.churnedUsers.toLocaleString()} churned
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSelectedCell(null)}
              className="icon-btn"
              aria-label="Close"
            >
              <X className="h-4 w-4" strokeWidth={1.5} absoluteStrokeWidth />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-[13px]">
              <thead className="seam-b text-[12px] text-[var(--text-3)]">
                <tr className="h-9">
                  <th className="px-5 font-medium">Account</th>
                  <th className="px-4 font-medium">Plan</th>
                  <th className="px-4 font-medium">Channel</th>
                  <th className="px-4 font-medium">Status</th>
                  <th className="px-4 text-right font-medium">Sessions</th>
                  <th className="px-4 text-right font-medium">ARR</th>
                  <th className="px-5 text-right font-medium">Last active</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {cellAccounts.map((acc) => (
                  <tr key={acc.id} className="row">
                    <td className="px-5 py-2">
                      <div className="font-medium text-[var(--text-1)]">{acc.accountName}</div>
                      <div className="text-[12px] text-[var(--text-3)]">{acc.contact}</div>
                    </td>
                    <td className="px-4 py-2 text-[var(--text-2)]">{acc.plan}</td>
                    <td className="px-4 py-2 text-[var(--text-2)]">{acc.channel}</td>
                    <td className="px-4 py-2">
                      <span className="inline-flex items-center gap-2 text-[12px] text-[var(--text-2)]">
                        <span
                          className={`dot ${
                            acc.status === 'Retained' ? 'bg-[var(--pos)]' : 'bg-[var(--neg)]'
                          }`}
                        />
                        {acc.status}
                      </span>
                    </td>
                    <td className="num px-4 py-2 text-right text-[var(--text-1)]">
                      {acc.sessionsThisPeriod}
                    </td>
                    <td className="num px-4 py-2 text-right text-[var(--text-1)]">
                      ${acc.arr.toLocaleString()}
                    </td>
                    <td className="num px-5 py-2 text-right text-[var(--text-3)]">
                      {acc.lastActive}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </motion.div>
  );
};
