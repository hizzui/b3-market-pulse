import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Columns2,
  Eye,
  EyeOff,
  LayoutGrid,
  Plus,
  Square,
} from 'lucide-react';
import type { DashboardTile, GlobalQueryState, PageId } from '../types';
import {
  computeChannelBreakdown,
  computeFunnel,
  computeKpis,
  computeRetentionCohorts,
  computeTimeSeries,
  formatCompact,
  formatCurrency,
} from '../data/analyticsEngine';
import { InteractiveLineChart } from '../components/InteractiveLineChart';
import { FunnelChart } from '../components/FunnelChart';
import { RetentionHeatmap } from '../components/RetentionHeatmap';
import { staggerContainer, staggerItem } from '../motion';

interface ExecutiveHomePageProps {
  query: GlobalQueryState;
  tiles: DashboardTile[];
  onUpdateTiles: (next: DashboardTile[]) => void;
  onNavigate: (page: PageId) => void;
  onOpenAskAi: () => void;
}

const ICON = { strokeWidth: 1.5, absoluteStrokeWidth: true } as const;

export const ExecutiveHomePage: React.FC<ExecutiveHomePageProps> = ({
  query,
  tiles,
  onUpdateTiles,
  onNavigate,
}) => {
  const [customizeMode, setCustomizeMode] = useState(false);

  const kpis = useMemo(() => computeKpis(query), [query]);
  const { points, annotations } = useMemo(() => computeTimeSeries(query), [query]);
  const channels = useMemo(() => computeChannelBreakdown(query), [query]);
  const retentionData = useMemo(
    () => computeRetentionCohorts('Weekly', query, 'All'),
    [query],
  );

  const sortedTiles = useMemo(
    () => [...tiles].sort((a, b) => a.order - b.order),
    [tiles],
  );

  const visibleTiles = customizeMode
    ? sortedTiles
    : sortedTiles.filter((t) => t.visible);

  const hiddenCount = sortedTiles.filter((t) => !t.visible).length;

  // Fused KPI-tab header: when both the KPI strip and the trajectory chart are visible,
  // the KPI cells merge into the top row of the chart instead of floating above it.
  const kpiVisible = tiles.some((t) => t.kind === 'kpi_strip' && t.visible);
  const chartVisible = tiles.some((t) => t.kind === 'main_timeseries' && t.visible);
  const fuseKpis = !customizeMode && kpiVisible && chartVisible;

  const totalChannelRevenue = Math.max(
    1,
    channels.reduce((sum, ch) => sum + ch.revenue, 0),
  );

  const moveTile = (id: string, dir: -1 | 1) => {
    const ordered = [...sortedTiles];
    const idx = ordered.findIndex((t) => t.id === id);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= ordered.length) return;
    const temp = ordered[idx];
    ordered[idx] = ordered[target];
    ordered[target] = temp;
    onUpdateTiles(ordered.map((t, i) => ({ ...t, order: i })));
  };

  const toggleColSpan = (id: string) => {
    onUpdateTiles(
      tiles.map((t) =>
        t.id === id ? { ...t, colSpan: t.colSpan === 2 ? 1 : 2 } : t,
      ),
    );
  };

  const toggleVisible = (id: string) => {
    onUpdateTiles(
      tiles.map((t) => (t.id === id ? { ...t, visible: !t.visible } : t)),
    );
  };

  return (
    <div className="space-y-8">
      {/* Page header */}
      <div className="flex flex-wrap items-end justify-between gap-4 md:flex-nowrap">
        <div className="min-w-0">
          <h1 className="text-[20px] leading-[28px] font-semibold tracking-[-0.015em] text-[var(--text-1)]">
            Executive overview
          </h1>
          <p className="mt-1 truncate text-[13px] text-[var(--text-3)]">
            Every tile recalculates live from the global date range and segment filters
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCustomizeMode((v) => !v)}
          className={`btn shrink-0 ${customizeMode ? 'btn-primary' : 'btn-outline'}`}
        >
          <LayoutGrid className="h-4 w-4" {...ICON} />
          <span>{customizeMode ? 'Done' : 'Customize'}</span>
          {hiddenCount > 0 && !customizeMode && (
            <span className="num text-[12px] text-[var(--text-3)]">{hiddenCount} hidden</span>
          )}
        </button>
      </div>

      {/* Customize banner */}
      {customizeMode && (
        <div className="flex items-center justify-between gap-4 rounded-lg border border-[var(--border)] bg-[var(--panel)] px-4 py-3">
          <span className="text-[13px] text-[var(--text-2)]">
            <span className="font-medium text-[var(--text-1)]">Editing layout</span>
            <span className="text-[var(--text-3)]"> · Reorder, resize or hide tiles</span>
          </span>
          <button
            type="button"
            onClick={() => onUpdateTiles(tiles.map((t) => ({ ...t, visible: true })))}
            className="btn btn-sm btn-ghost"
          >
            <Plus className="h-3.5 w-3.5" {...ICON} />
            Show all
          </button>
        </div>
      )}

      {visibleTiles.length === 0 && (
        <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-[var(--border)] px-6 py-16 text-center">
          <div className="text-[15px] font-medium text-[var(--text-1)]">All tiles are hidden</div>
          <div className="text-[13px] text-[var(--text-3)]">Restore the default tiles or customize the layout.</div>
          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => onUpdateTiles(tiles.map((t) => ({ ...t, visible: true })))}
              className="btn btn-sm btn-primary"
            >
              Show all tiles
            </button>
            <button type="button" onClick={() => setCustomizeMode(true)} className="btn btn-sm btn-outline">
              Customize
            </button>
          </div>
        </div>
      )}

      {/* Tile grid */}
      <motion.div
        variants={staggerContainer}
        initial="hidden"
        animate="visible"
        className="grid grid-cols-1 gap-4 xl:grid-cols-2"
      >
        {visibleTiles.map((tile, idx) => {
          if (fuseKpis && tile.kind === 'kpi_strip') return null;

          const spanClass = tile.colSpan === 2 ? 'xl:col-span-2' : 'xl:col-span-1';
          const isHidden = !tile.visible;
          const isChartTile = tile.kind === 'main_timeseries';
          const flushBody = isChartTile || tile.kind === 'kpi_strip' || tile.kind === 'channel_mix';

          return (
            <motion.section
              key={tile.id}
              variants={staggerItem}
              className={`${spanClass} matrix ${
                isHidden ? 'border-dashed opacity-50' : ''
              }`}
            >
              {/* Tile header */}
              <div className="flex h-12 items-center justify-between gap-3 px-5 seam-b">
                <div className="flex min-w-0 items-baseline gap-3">
                  <h2 className="truncate text-[14px] font-medium text-[var(--text-1)]" title={tile.title}>
                    {tile.title}
                  </h2>
                  <p className="hidden truncate text-[12px] text-[var(--text-3)] md:block" title={tile.subtitle}>
                    {tile.subtitle}
                  </p>
                  {tile.kind === 'ai_insight' && <span className="tag shrink-0">Pinned answer</span>}
                </div>

                {/* Tile controls */}
                <div className="flex shrink-0 items-center gap-1">
                  {customizeMode ? (
                    <>
                      <button
                        type="button"
                        onClick={() => moveTile(tile.id, -1)}
                        disabled={idx === 0}
                        title="Move up"
                        aria-label="Move tile up"
                        className="icon-btn disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" {...ICON} />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveTile(tile.id, 1)}
                        disabled={idx === visibleTiles.length - 1}
                        title="Move down"
                        aria-label="Move tile down"
                        className="icon-btn disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" {...ICON} />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleColSpan(tile.id)}
                        title={tile.colSpan === 2 ? 'Resize to 1 column' : 'Expand to 2 columns'}
                        aria-label="Toggle tile width"
                        className="icon-btn"
                      >
                        {tile.colSpan === 2 ? (
                          <Square className="h-3.5 w-3.5" {...ICON} />
                        ) : (
                          <Columns2 className="h-3.5 w-3.5" {...ICON} />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleVisible(tile.id)}
                        title={tile.visible ? 'Hide tile' : 'Show tile'}
                        aria-label={tile.visible ? 'Hide tile' : 'Show tile'}
                        className="icon-btn"
                      >
                        {tile.visible ? (
                          <Eye className="h-3.5 w-3.5" {...ICON} />
                        ) : (
                          <EyeOff className="h-3.5 w-3.5" {...ICON} />
                        )}
                      </button>
                    </>
                  ) : (
                    <>
                      {tile.kind === 'funnel_summary' && (
                        <button
                          type="button"
                          onClick={() => onNavigate('funnels')}
                          className="btn btn-sm btn-ghost"
                        >
                          Open builder
                          <ArrowUpRight className="h-3.5 w-3.5" {...ICON} />
                        </button>
                      )}
                      {tile.kind === 'retention_snapshot' && (
                        <button
                          type="button"
                          onClick={() => onNavigate('retention')}
                          className="btn btn-sm btn-ghost"
                        >
                          Full matrix
                          <ArrowUpRight className="h-3.5 w-3.5" {...ICON} />
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>

              {/* Tile body */}
              <div className={flushBody ? '' : 'p-5'}>
                {tile.kind === 'kpi_strip' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
                    {kpis.map((kpi, i) => {
                      const positive = kpi.deltaPct >= 0;
                      const good = positive === kpi.isPositiveGood;
                      const maxS = Math.max(...kpi.sparkline);
                      const minS = Math.min(...kpi.sparkline);
                      const spanS = maxS - minS || 1;
                      const sparkPoints = kpi.sparkline
                        .map((v, si) => {
                          const x = 2 + (si / (kpi.sparkline.length - 1)) * 72;
                          const y = 22 - ((v - minS) / spanS) * 18;
                          return `${x.toFixed(1)},${y.toFixed(1)}`;
                        })
                        .join(' ');
                      return (
                        <div
                          key={kpi.id}
                          className={`flex min-h-[97px] flex-col justify-center p-5 border-[var(--border)] ${
                            i < kpis.length - 1 ? 'border-b' : ''
                          } ${i % 2 === 0 ? 'sm:border-r' : 'sm:border-r-0'} ${
                            i < 2 ? 'sm:border-b lg:border-b-0' : 'sm:border-b-0'
                          } ${i < kpis.length - 1 ? 'lg:border-r' : 'lg:border-r-0'}`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-[13px] text-[var(--text-2)]">{kpi.label}</span>
                            <span className={`delta ${kpi.deltaPct === 0 ? 'delta-flat' : good ? 'delta-pos' : 'delta-neg'}`}>
                              {positive ? '+' : ''}
                              {kpi.deltaPct}%
                            </span>
                          </div>
                          <div className="mt-2 flex items-end justify-between gap-2">
                            <div className="min-w-0">
                              <div className="num text-[24px] leading-[30px] font-semibold tracking-[-0.02em] text-[var(--text-1)]">
                                {kpi.value}
                              </div>
                              <div className="num truncate text-[12px] text-[var(--text-3)]">
                                vs {kpi.previousValue}
                              </div>
                            </div>
                            <svg viewBox="0 0 76 24" className="h-6 w-16 shrink-0" aria-hidden="true">
                              <polyline
                                fill="none"
                                stroke={good ? '#7C58C9' : '#7A7D94'}
                                strokeWidth="1.5"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                points={sparkPoints}
                              />
                            </svg>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {isChartTile && (
                  <InteractiveLineChart
                    points={points}
                    annotations={annotations}
                    comparePrevious={query.comparePrevious}
                    kpis={fuseKpis ? kpis : undefined}
                  />
                )}

                {tile.kind === 'funnel_summary' && (
                  <FunnelSummaryBody
                    stepsIds={
                      tile.customFunnelSteps ?? [
                        'evt_signup',
                        'evt_sdk',
                        'evt_query',
                        'evt_upgrade',
                      ]
                    }
                    query={query}
                  />
                )}

                {tile.kind === 'channel_mix' && (
                  <div>
                    <div className="flex h-9 items-center justify-between px-5 text-[12px] text-[var(--text-3)] seam-b">
                      <span>Channel</span>
                      <span className="flex items-center gap-6">
                        <span className="hidden w-16 text-right sm:block">Accounts</span>
                        <span className="hidden w-12 text-right sm:block">Conv.</span>
                        <span className="hidden w-12 text-right md:block">W4 ret.</span>
                        <span className="w-20 text-right">Revenue</span>
                        <span className="w-14 text-right">Change</span>
                      </span>
                    </div>
                    <div className="space-y-px px-2 py-2">
                      {channels.map((ch) => {
                        const share = (ch.revenue / totalChannelRevenue) * 100;
                        return (
                          <div key={ch.channel} className="bar-row">
                            <span className="bar-fill" style={{ width: `${Math.max(4, share)}%` }} />
                            <span className="flex min-w-0 items-center gap-2 text-[var(--text-1)]">
                              <span className="dot" style={{ backgroundColor: ch.color }} />
                              <span className="truncate">{ch.channel}</span>
                              <span className="num text-[12px] text-[var(--text-3)]">{share.toFixed(0)}%</span>
                            </span>
                            <span className="num flex items-center gap-6 text-[13px]">
                              <span className="hidden w-16 text-right text-[var(--text-2)] sm:block">
                                {formatCompact(ch.users)}
                              </span>
                              <span className="hidden w-12 text-right text-[var(--text-2)] sm:block">
                                {ch.conversionRate}%
                              </span>
                              <span className="hidden w-12 text-right text-[var(--text-2)] md:block">
                                {ch.week4Retention}%
                              </span>
                              <span className="w-20 text-right text-[var(--text-1)]">
                                {formatCurrency(ch.revenue)}
                              </span>
                              <span
                                className={`w-14 text-right text-[12px] ${
                                  ch.deltaPct >= 0 ? 'text-[var(--pos)]' : 'text-[var(--neg)]'
                                }`}
                              >
                                {ch.deltaPct >= 0 ? '+' : ''}
                                {ch.deltaPct}%
                              </span>
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {tile.kind === 'retention_snapshot' && (
                  <RetentionHeatmap
                    rows={retentionData.rows}
                    periodLabels={retentionData.periodLabels}
                    compact
                    onSelectCell={() => onNavigate('retention')}
                  />
                )}

                {tile.kind === 'ai_insight' && tile.aiPayload && (
                  <div className="space-y-5">
                    <p className="text-[15px] leading-[22px] text-[var(--text-1)]">
                      {tile.aiPayload.headline}
                    </p>
                    <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
                      <div>
                        <div className="mb-2 text-[12px] text-[var(--text-3)]">
                          {tile.aiPayload.chartTitle}
                        </div>
                        <div className="space-y-px">
                          {tile.aiPayload.series.map((s) => {
                            const maxVal = Math.max(
                              ...tile.aiPayload!.series.map((x) => x.value),
                              1,
                            );
                            return (
                              <div key={s.label} className="bar-row px-3">
                                <span
                                  className="bar-fill"
                                  style={{
                                    width: `${Math.max(6, (s.value / maxVal) * 100)}%`,
                                    background: s.highlight
                                      ? 'rgba(124,88,201,0.16)'
                                      : 'rgba(27,20,51,0.06)',
                                  }}
                                />
                                <span className="truncate text-[var(--text-2)]">{s.label}</span>
                                <span className="num text-[var(--text-1)]">
                                  {s.value}
                                  {tile.aiPayload!.unit}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                      <ul className="space-y-2 text-[13px] text-[var(--text-2)]">
                        {tile.aiPayload.bullets.map((b, i) => (
                          <li key={i} className="flex items-start gap-3">
                            <span className="mt-2 h-px w-2 shrink-0 bg-[var(--text-3)]" />
                            <span>{b}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}
              </div>
            </motion.section>
          );
        })}
      </motion.div>
    </div>
  );
};

const FunnelSummaryBody: React.FC<{ stepsIds: string[]; query: GlobalQueryState }> = ({
  stepsIds,
  query,
}) => {
  const { steps, overallConversion } = useMemo(
    () => computeFunnel(stepsIds, query),
    [stepsIds, query],
  );
  return (
    <div className="space-y-4">
      <div className="flex items-baseline gap-2">
        <span className="num text-[24px] leading-[30px] font-semibold tracking-[-0.02em] text-[var(--text-1)]">
          {overallConversion.toFixed(1)}%
        </span>
        <span className="text-[13px] text-[var(--text-3)]">end-to-end conversion</span>
      </div>
      <FunnelChart steps={steps} breakdown="none" compact />
    </div>
  );
};
