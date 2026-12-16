import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowUpRight, Download } from 'lucide-react';
import { B3_TRANSLATIONS, getSectorLabel, type B3PageId, type Lang } from '../i18n';
import {
  buildB3MetricsCsv,
  computeMonthlyReturnsMatrix,
  formatBRL,
  formatPct,
  triggerCsvDownload,
  type B3AssetTicker,
  type B3PortfolioAnalytics,
} from '../data/b3QuantEngine';
import { C, ICON, PageHeader, Panel } from '../components/PageKit';
import { staggerContainer, staggerItem } from '../motion';

interface B3OverviewPageProps {
  lang: Lang;
  analytics: B3PortfolioAnalytics;
  weights?: Partial<Record<B3AssetTicker, number>>;
  onNavigate: (page: B3PageId) => void;
  onInspectAsset: (ticker: B3AssetTicker) => void;
  onToast: (msg: string) => void;
}

type ChartSeriesTab = 'base100' | 'equity' | 'spread' | 'drawdown';

export const B3OverviewPage: React.FC<B3OverviewPageProps> = ({
  lang,
  analytics,
  weights,
  onNavigate,
  onInspectAsset,
  onToast,
}) => {
  const t = B3_TRANSLATIONS[lang];
  const [activeTab, setActiveTab] = useState<ChartSeriesTab>('base100');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const monthly = useMemo(() => computeMonthlyReturnsMatrix(weights), [weights]);
  const portfolioMonthly = monthly.rows[0];

  const sortedByReturn = useMemo(
    () => [...analytics.assets].sort((a, b) => b.periodReturnPct - a.periodReturnPct),
    [analytics.assets],
  );
  const bestAsset = sortedByReturn[0];
  const worstAsset = sortedByReturn[sortedByReturn.length - 1];
  const maxAbsRet = Math.max(...analytics.assets.map((a) => Math.abs(a.periodReturnPct)), 1);

  const handleExportCsv = () => {
    const csv = buildB3MetricsCsv(analytics);
    triggerCsvDownload(`b3_market_pulse_${analytics.timeframe.toLowerCase()}.csv`, csv);
    onToast(t.toast.csvExported);
  };

  // Fused KPI Tabs (clicking a KPI switches the chart series right underneath)
  const kpiTabs: {
    id: ChartSeriesTab;
    label: string;
    value: string;
    sub: string;
    deltaText: string;
    deltaTone: 'pos' | 'neg' | 'flat';
  }[] = [
    {
      id: 'base100',
      label: `${t.overview.kpiReturn} (${analytics.timeframe})`,
      value: formatPct(analytics.portfolioReturnPct),
      sub: `${t.overview.vsIbov}: ${formatPct(analytics.ibovReturnPct)}`,
      deltaText: `${t.overview.alpha} ${analytics.alphaPct >= 0 ? '+' : ''}${analytics.alphaPct.toFixed(1)} p.p.`,
      deltaTone: analytics.alphaPct >= 0 ? 'pos' : 'neg',
    },
    {
      id: 'equity',
      label: t.overview.kpiEquity,
      value: formatBRL(analytics.finalValue, lang),
      sub: `${t.overview.initialCap}: ${formatBRL(analytics.initialCapital, lang)}`,
      deltaText: `${analytics.netPnl >= 0 ? '+' : ''}${formatBRL(analytics.netPnl, lang)}`,
      deltaTone: analytics.netPnl >= 0 ? 'pos' : 'neg',
    },
    {
      id: 'spread',
      label: t.overview.kpiSharpe,
      value: analytics.sharpeRatio.toFixed(2),
      sub: `${t.overview.sortino} ${analytics.sortinoRatio.toFixed(2)} · Selic ${analytics.selicPct.toFixed(2)}%`,
      deltaText: `${t.overview.betaLabel} ${analytics.portfolioBeta.toFixed(2)}`,
      deltaTone: analytics.sharpeRatio >= 0 ? 'pos' : 'flat',
    },
    {
      id: 'drawdown',
      label: t.overview.kpiVol,
      value: `${analytics.portVolPct.toFixed(1)}%`,
      sub: `${t.overview.vsIbov}: ${analytics.ibovVolPct.toFixed(1)}%`,
      deltaText: `${t.overview.maxDd} ${analytics.maxDrawdownPct.toFixed(1)}%`,
      deltaTone: analytics.maxDrawdownPct < -12 ? 'neg' : 'flat',
    },
  ];

  // Interactive SVG chart geometry
  const pts = analytics.series;
  const W = 920;
  const H = 268;
  const padL = 62;
  const padR = 18;
  const padT = 18;
  const padB = 28;

  const getPrimaryVal = (p: (typeof pts)[number]) => {
    if (activeTab === 'equity') return p.portfolioEquity;
    if (activeTab === 'spread') return p.spreadPp;
    if (activeTab === 'drawdown') return p.drawdownPct;
    return p.portfolioBase100;
  };

  const yBounds = useMemo(() => {
    const vals = pts.map(getPrimaryVal);
    if (activeTab === 'base100') {
      pts.forEach((p) => vals.push(p.ibovBase100));
    }
    const minV = Math.min(...vals);
    const maxV = Math.max(...vals);
    const pad = Math.max(activeTab === 'equity' ? analytics.initialCapital * 0.03 : 2.5, (maxV - minV) * 0.12);
    return {
      min: activeTab === 'drawdown' ? Math.min(minV - pad, -4) : minV - pad,
      max: activeTab === 'drawdown' ? 0.5 : maxV + pad,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pts, activeTab, analytics.initialCapital]);

  const xs = (i: number) => padL + (i / Math.max(1, pts.length - 1)) * (W - padL - padR);
  const ys = (v: number) =>
    padT + (1 - (v - yBounds.min) / Math.max(0.01, yBounds.max - yBounds.min)) * (H - padT - padB);

  const primaryPath = pts
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${xs(i).toFixed(1)},${ys(getPrimaryVal(p)).toFixed(1)}`)
    .join(' ');

  const ibovPath = pts
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${xs(i).toFixed(1)},${ys(p.ibovBase100).toFixed(1)}`)
    .join(' ');

  const primaryStroke =
    activeTab === 'drawdown' ? C.neg : activeTab === 'spread' ? C.accent : C.pos;

  const hovered = hoverIdx !== null ? pts[hoverIdx] : pts[pts.length - 1];

  const formatYTick = (v: number) => {
    if (activeTab === 'equity') return `${(v / 1000).toFixed(0)}k`;
    if (activeTab === 'drawdown') return `${v.toFixed(0)}%`;
    if (activeTab === 'spread') return `${v >= 0 ? '+' : ''}${v.toFixed(0)}`;
    return v.toFixed(0);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.overview.title}
        subtitle={`${t.overview.subtitle} · ${analytics.startDate} → ${analytics.endDate}`}
      >
        <button type="button" onClick={handleExportCsv} className="btn btn-outline">
          <Download className="h-4 w-4" {...ICON} />
          <span>{t.controls.exportCsv}</span>
        </button>
      </PageHeader>

      <motion.div variants={staggerContainer} initial="hidden" animate="visible" className="space-y-4">
        {/* Fused KPI Tabs + Main Trajectory Matrix */}
        <motion.section variants={staggerItem} className="matrix">
          {/* 4 Fused KPI Tabs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border-b border-[var(--border)]">
            {kpiTabs.map((kpi, i) => {
              const active = activeTab === kpi.id;
              return (
                <button
                  key={kpi.id}
                  type="button"
                  onClick={() => setActiveTab(kpi.id)}
                  className={`relative flex min-h-[104px] flex-col justify-center p-5 text-left transition-colors border-[var(--border)] ${
                    i < kpiTabs.length - 1 ? 'border-b' : ''
                  } ${i % 2 === 0 ? 'sm:border-r' : 'sm:border-r-0'} ${
                    i < 2 ? 'sm:border-b lg:border-b-0' : 'sm:border-b-0'
                  } ${i < kpiTabs.length - 1 ? 'lg:border-r' : 'lg:border-r-0'} ${
                    active ? 'bg-[var(--active)]' : 'hover:bg-[var(--hover)]'
                  }`}
                >
                  {active && (
                    <span
                      className="absolute inset-x-0 top-0 h-[2px] bg-[var(--accent)]"
                      aria-hidden="true"
                    />
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[12px] text-[var(--text-2)]">{kpi.label}</span>
                    <span
                      className={`delta shrink-0 ${
                        kpi.deltaTone === 'pos'
                          ? 'delta-pos'
                          : kpi.deltaTone === 'neg'
                            ? 'delta-neg'
                            : 'delta-flat'
                      }`}
                    >
                      {kpi.deltaText}
                    </span>
                  </div>
                  <div className="num mt-2 text-[24px] leading-[30px] font-semibold tracking-[-0.02em] text-[var(--text-1)]">
                    {kpi.value}
                  </div>
                  <div className="num mt-0.5 truncate text-[12px] text-[var(--text-3)]">
                    {kpi.sub}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Chart Header + Segmented View Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-4 pb-2">
            <div className="min-w-0">
              <div className="text-[13px] font-medium text-[var(--text-1)]">
                {t.overview.chartTitle}
              </div>
              {hovered && (
                <div className="num mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12px] text-[var(--text-3)]">
                  <span className="font-medium text-[var(--text-2)]">{hovered.date}</span>
                  <span>
                    {t.overview.portfolioLine}:{' '}
                    <strong className="font-medium text-[var(--text-1)]">
                      {hovered.portfolioBase100.toFixed(1)}
                    </strong>
                  </span>
                  <span>
                    IBOV:{' '}
                    <strong className="font-medium text-[var(--text-2)]">
                      {hovered.ibovBase100.toFixed(1)}
                    </strong>
                  </span>
                  <span>{formatBRL(hovered.portfolioEquity, lang)}</span>
                  <span className={hovered.spreadPp >= 0 ? 'text-[var(--pos)]' : 'text-[var(--neg)]'}>
                    {hovered.spreadPp >= 0 ? '+' : ''}
                    {hovered.spreadPp.toFixed(1)} p.p.
                  </span>
                </div>
              )}
            </div>

            <div className="seg shrink-0" role="group" aria-label={t.overview.chartTitle}>
              {(
                [
                  { id: 'base100', label: t.overview.tabBase100 },
                  { id: 'equity', label: t.overview.tabEquity },
                  { id: 'spread', label: t.overview.tabSpread },
                  { id: 'drawdown', label: t.overview.tabDrawdown },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  data-active={activeTab === tab.id}
                  onClick={() => setActiveTab(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Interactive SVG */}
          <div className="overflow-x-auto px-3 pb-3">
            <svg
              viewBox={`0 0 ${W} ${H}`}
              className="block w-full min-w-[640px]"
              role="img"
              aria-label={t.overview.chartTitle}
              onMouseLeave={() => setHoverIdx(null)}
              onMouseMove={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const relX = ((e.clientX - rect.left) / rect.width) * W;
                const ratio = (relX - padL) / (W - padL - padR);
                const idx = Math.max(0, Math.min(pts.length - 1, Math.round(ratio * (pts.length - 1))));
                setHoverIdx(idx);
              }}
            >
              {[0, 0.25, 0.5, 0.75, 1].map((f) => {
                const val = yBounds.min + f * (yBounds.max - yBounds.min);
                return (
                  <g key={f}>
                    <line x1={padL} x2={W - padR} y1={ys(val)} y2={ys(val)} stroke={C.grid} />
                    <text
                      x={padL - 8}
                      y={ys(val) + 3}
                      fontSize="10"
                      fill={C.t3}
                      textAnchor="end"
                      className="num"
                    >
                      {formatYTick(val)}
                    </text>
                  </g>
                );
              })}

              {activeTab === 'base100' && (
                <>
                  <line
                    x1={padL}
                    x2={W - padR}
                    y1={ys(100)}
                    y2={ys(100)}
                    stroke={C.t3}
                    strokeDasharray="3 3"
                    opacity={0.45}
                  />
                  <path
                    d={ibovPath}
                    fill="none"
                    stroke="#737373"
                    strokeWidth={1.6}
                    strokeDasharray="4 3"
                  />
                </>
              )}

              {activeTab === 'spread' && (
                <line
                  x1={padL}
                  x2={W - padR}
                  y1={ys(0)}
                  y2={ys(0)}
                  stroke={C.t3}
                  strokeDasharray="3 3"
                  opacity={0.5}
                />
              )}

              <path
                d={primaryPath}
                fill="none"
                stroke={primaryStroke}
                strokeWidth={2}
                strokeLinejoin="round"
              />

              {hoverIdx !== null && pts[hoverIdx] && (
                <g>
                  <line
                    x1={xs(hoverIdx)}
                    x2={xs(hoverIdx)}
                    y1={padT}
                    y2={H - padB}
                    stroke={C.t3}
                    strokeDasharray="2 2"
                  />
                  <circle
                    cx={xs(hoverIdx)}
                    cy={ys(getPrimaryVal(pts[hoverIdx]))}
                    r={4.5}
                    fill={primaryStroke}
                    stroke="#FFFFFF"
                    strokeWidth={2}
                  />
                  {activeTab === 'base100' && (
                    <circle
                      cx={xs(hoverIdx)}
                      cy={ys(pts[hoverIdx].ibovBase100)}
                      r={3.5}
                      fill="#737373"
                      stroke="#ffffff"
                      strokeWidth={1.5}
                    />
                  )}
                </g>
              )}

              {[0, Math.floor(pts.length / 3), Math.floor((pts.length * 2) / 3), pts.length - 1].map(
                (idx) => (
                  <text
                    key={idx}
                    x={xs(idx)}
                    y={H - 6}
                    fontSize="10"
                    fill={C.t3}
                    textAnchor={idx === 0 ? 'start' : idx === pts.length - 1 ? 'end' : 'middle'}
                    className="num"
                  >
                    {pts[idx]?.date}
                  </text>
                ),
              )}
            </svg>
          </div>

          <div className="seam-t flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-[12px] text-[var(--text-3)]">
            <div className="flex flex-wrap items-center gap-4">
              <span className="flex items-center gap-2 text-[var(--text-1)]">
                <span className="h-0.5 w-4" style={{ backgroundColor: primaryStroke }} />
                {t.overview.portfolioLine}
              </span>
              {activeTab === 'base100' && (
                <span className="flex items-center gap-2">
                  <span className="h-0.5 w-4 border-t border-dashed border-[#737373]" />
                  {t.overview.ibovLine}
                </span>
              )}
            </div>
            <span className="num">
              {analytics.observations} {t.returns.tradingDays}
            </span>
          </div>
        </motion.section>

        {/* Bottom 2-Column Split: Asset Contribution Ranking + Seasonality & Tail Risk */}
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          {/* Asset Ranking (7 cols) */}
          <div className="xl:col-span-7">
            <Panel
              title={t.overview.rankingTitle}
              subtitle={t.overview.rankingSub}
              flush
              actions={
                <button
                  type="button"
                  onClick={() => onNavigate('assets')}
                  className="btn btn-sm btn-ghost"
                >
                  {t.overview.openAssets}
                  <ArrowUpRight className="h-3.5 w-3.5" {...ICON} />
                </button>
              }
            >
              <div className="flex h-9 items-center justify-between px-5 text-[12px] text-[var(--text-3)] seam-b">
                <span>{t.assets.colAsset}</span>
                <span className="flex items-center gap-6">
                  <span className="hidden w-14 text-right sm:block">{t.assets.colWeight}</span>
                  <span className="hidden w-16 text-right sm:block">{t.assets.colPrice}</span>
                  <span className="hidden w-14 text-right md:block">{t.assets.colVol}</span>
                  <span className="w-16 text-right">{t.assets.colReturn}</span>
                </span>
              </div>
              <div className="space-y-px px-2 py-2">
                {sortedByReturn.map((a) => {
                  const barPct = Math.max(6, (Math.abs(a.periodReturnPct) / maxAbsRet) * 100);
                  return (
                    <button
                      key={a.ticker}
                      type="button"
                      onClick={() => onInspectAsset(a.ticker)}
                      className="bar-row w-full rounded-[4px] text-left transition-colors hover:bg-[var(--hover)]"
                    >
                      <span
                        className="bar-fill"
                        style={{
                          width: `${barPct}%`,
                          background:
                            a.periodReturnPct >= 0
                              ? 'rgba(22, 135, 97, 0.08)'
                              : 'rgba(200, 67, 51, 0.07)',
                        }}
                      />
                      <span className="flex min-w-0 items-center gap-2.5">
                        <span className="dot" style={{ backgroundColor: a.color }} />
                        <span className="font-medium text-[var(--text-1)]">{a.short}</span>
                        <span className="truncate text-[12px] text-[var(--text-3)]">
                          {a.name} · {getSectorLabel(a.sector, lang)}
                        </span>
                      </span>
                      <span className="num flex shrink-0 items-center gap-6 text-[13px]">
                        <span className="hidden w-14 text-right text-[var(--text-3)] sm:block">
                          {a.weightPct.toFixed(0)}%
                        </span>
                        <span className="hidden w-16 text-right text-[var(--text-2)] sm:block">
                          R$ {a.currentPrice.toFixed(2)}
                        </span>
                        <span className="hidden w-14 text-right text-[var(--text-3)] md:block">
                          {a.volatilityPct.toFixed(1)}%
                        </span>
                        <span
                          className={`w-16 text-right font-medium ${
                            a.periodReturnPct >= 0 ? 'text-[var(--pos)]' : 'text-[var(--neg)]'
                          }`}
                        >
                          {formatPct(a.periodReturnPct)}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </Panel>
          </div>

          {/* Seasonality + Tail Risk Snapshot (5 cols) */}
          <div className="space-y-4 xl:col-span-5">
            <Panel
              title={t.overview.monthlyTitle}
              subtitle={t.overview.monthlySub}
              actions={
                <button
                  type="button"
                  onClick={() => onNavigate('returns')}
                  className="btn btn-sm btn-ghost"
                >
                  {t.overview.openReturns}
                  <ArrowUpRight className="h-3.5 w-3.5" {...ICON} />
                </button>
              }
            >
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                {portfolioMonthly.cells.map((cell) => {
                  const pos = cell.returnPct >= 0;
                  const intensity = Math.min(1, Math.abs(cell.returnPct) / 10);
                  const bg = pos
                    ? `rgba(22, 135, 97, ${(0.08 + intensity * 0.22).toFixed(2)})`
                    : `rgba(220, 38, 38, ${(0.07 + intensity * 0.2).toFixed(2)})`;
                  return (
                    <button
                      key={cell.monthKey}
                      type="button"
                      onClick={() => onNavigate('returns')}
                      className="rounded-[6px] p-2.5 text-center transition-opacity hover:opacity-80"
                      style={{ backgroundColor: bg }}
                    >
                      <div className="font-mono text-[10.5px] text-[#60737a]">
                        {lang === 'pt' ? cell.labelPt : cell.labelEn}
                      </div>
                      <div
                        className={`num mt-0.5 font-mono text-[12px] font-semibold ${
                          pos ? 'text-[#168761]' : 'text-[#dc2626]'
                        }`}
                      >
                        {cell.returnPct >= 0 ? '+' : ''}
                        {cell.returnPct.toFixed(1)}%
                      </div>
                    </button>
                  );
                })}
              </div>
            </Panel>

            <Panel
              title={t.overview.riskSnapshotTitle}
              subtitle={t.overview.riskSnapshotSub}
              actions={
                <button
                  type="button"
                  onClick={() => onNavigate('risk')}
                  className="btn btn-sm btn-ghost"
                >
                  {t.overview.openRisk}
                  <ArrowUpRight className="h-3.5 w-3.5" {...ICON} />
                </button>
              }
            >
              <div className="grid grid-cols-2 gap-3 text-[12px]">
                <div className="rounded-[6px] border border-[var(--border)] bg-[var(--sunken)] p-3">
                  <div className="text-[var(--text-3)]">{t.overview.var95}</div>
                  <div className="num mt-1 text-[16px] font-semibold text-[var(--neg)]">
                    {analytics.var95DailyPct.toFixed(2)}%
                  </div>
                  <div className="num text-[var(--text-3)]">
                    -{formatBRL(analytics.var95DailyBrl, lang)}
                  </div>
                </div>
                <div className="rounded-[6px] border border-[var(--border)] bg-[var(--sunken)] p-3">
                  <div className="text-[var(--text-3)]">{t.overview.cvar95}</div>
                  <div className="num mt-1 text-[16px] font-semibold text-[var(--neg)]">
                    {analytics.cvar95DailyPct.toFixed(2)}%
                  </div>
                  <div className="num text-[var(--text-3)]">
                    -{formatBRL(analytics.cvar95DailyBrl, lang)}
                  </div>
                </div>
                {bestAsset && (
                  <div className="rounded-[6px] border border-[var(--border)] bg-white p-3">
                    <div className="text-[var(--text-3)]">{t.overview.bestAsset}</div>
                    <div className="mt-1 flex items-baseline justify-between gap-2">
                      <span className="font-medium text-[var(--text-1)]">{bestAsset.short}</span>
                      <span className="num font-semibold text-[var(--pos)]">
                        {formatPct(bestAsset.periodReturnPct)}
                      </span>
                    </div>
                  </div>
                )}
                {worstAsset && (
                  <div className="rounded-[6px] border border-[var(--border)] bg-white p-3">
                    <div className="text-[var(--text-3)]">{t.overview.worstAsset}</div>
                    <div className="mt-1 flex items-baseline justify-between gap-2">
                      <span className="font-medium text-[var(--text-1)]">{worstAsset.short}</span>
                      <span
                        className={`num font-semibold ${
                          worstAsset.periodReturnPct >= 0 ? 'text-[var(--pos)]' : 'text-[var(--neg)]'
                        }`}
                      >
                        {formatPct(worstAsset.periodReturnPct)}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </Panel>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
