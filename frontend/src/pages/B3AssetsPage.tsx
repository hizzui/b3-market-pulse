import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Download, RotateCcw, X } from 'lucide-react';
import { B3_TRANSLATIONS, getSectorLabel, type Lang } from '../i18n';
import {
  B3_ASSETS_META,
  buildB3MetricsCsv,
  computeAssetPriceHistory,
  formatPct,
  triggerCsvDownload,
  type AllocationPreset,
  type B3AssetTicker,
  type B3PortfolioAnalytics,
} from '../data/b3QuantEngine';
import { C, ICON, PageHeader, Panel, Slider } from '../components/PageKit';
import { staggerContainer } from '../motion';

interface B3AssetsPageProps {
  lang: Lang;
  analytics: B3PortfolioAnalytics;
  weights: Record<B3AssetTicker, number>;
  allocationPreset: AllocationPreset;
  inspectedTicker: B3AssetTicker | null;
  onSelectInspected: (ticker: B3AssetTicker | null) => void;
  onChangeWeight: (ticker: B3AssetTicker, value: number) => void;
  onApplyPreset: (preset: AllocationPreset) => void;
  onToast: (msg: string) => void;
}

export const B3AssetsPage: React.FC<B3AssetsPageProps> = ({
  lang,
  analytics,
  weights,
  allocationPreset,
  inspectedTicker,
  onSelectInspected,
  onChangeWeight,
  onApplyPreset,
  onToast,
}) => {
  const t = B3_TRANSLATIONS[lang];
  const [sortBy, setSortBy] = useState<'return' | 'sharpe' | 'distMa20' | 'vol'>('return');

  const sortedAssets = useMemo(() => {
    const arr = [...analytics.assets];
    arr.sort((a, b) => {
      if (sortBy === 'sharpe') return b.sharpe - a.sharpe;
      if (sortBy === 'vol') return a.volatilityPct - b.volatilityPct;
      if (sortBy === 'distMa20') return b.distMa20Pct - a.distMa20Pct;
      return b.periodReturnPct - a.periodReturnPct;
    });
    return arr;
  }, [analytics.assets, sortBy]);

  const inspectedAsset = useMemo(
    () => analytics.assets.find((a) => a.ticker === inspectedTicker) ?? null,
    [analytics.assets, inspectedTicker],
  );

  const assetHistory = useMemo(
    () =>
      inspectedTicker
        ? computeAssetPriceHistory(inspectedTicker, analytics.timeframe)
        : [],
    [inspectedTicker, analytics.timeframe],
  );

  const handleExportCsv = () => {
    const csv = buildB3MetricsCsv(analytics);
    triggerCsvDownload(`b3_assets_${analytics.timeframe.toLowerCase()}.csv`, csv);
    onToast(t.toast.csvExported);
  };

  return (
    <div className="space-y-6">
      <PageHeader title={t.assets.title} subtitle={t.assets.subtitle}>
        <button
          type="button"
          onClick={() => onApplyPreset('equal')}
          className="btn btn-outline"
        >
          <RotateCcw className="h-3.5 w-3.5" {...ICON} />
          <span>{t.controls.resetWeights}</span>
        </button>
        <button type="button" onClick={handleExportCsv} className="btn btn-primary">
          <Download className="h-4 w-4" {...ICON} />
          <span>{t.controls.exportCsv}</span>
        </button>
      </PageHeader>

      <motion.div variants={staggerContainer} initial="hidden" animate="visible" className="space-y-4">
        {/* Interactive Weight Allocation Sliders */}
        <Panel
          title={t.assets.weightsTitle}
          subtitle={t.assets.weightsSub}
          actions={
            <div className="seg" role="group" aria-label={t.controls.allocation}>
              {(
                [
                  { id: 'equal', label: t.controls.equalWeight },
                  { id: 'max_sharpe', label: t.controls.maxSharpe },
                  { id: 'min_vol', label: t.controls.minVol },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  data-active={allocationPreset === p.id}
                  onClick={() => onApplyPreset(p.id)}
                >
                  {p.label}
                </button>
              ))}
            </div>
          }
        >
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-5">
            {B3_ASSETS_META.map((asset) => {
              const summary = analytics.assets.find((a) => a.ticker === asset.ticker);
              const normalizedPct = summary?.weightPct ?? 0;
              return (
                <div key={asset.ticker} className="space-y-2">
                  <Slider
                    label={`${asset.short} · ${asset.name.split(' ')[0]}`}
                    value={weights[asset.ticker] ?? 20}
                    min={0}
                    max={80}
                    step={5}
                    display={`${normalizedPct.toFixed(1)}%`}
                    onChange={(v) => onChangeWeight(asset.ticker, v)}
                  />
                  <div className="flex items-center justify-between text-[11px] text-[var(--text-3)]">
                    <span>{getSectorLabel(asset.sector, lang)}</span>
                    <span
                      className={`num font-medium ${
                        (summary?.periodReturnPct ?? 0) >= 0
                          ? 'text-[var(--pos)]'
                          : 'text-[var(--neg)]'
                      }`}
                    >
                      {summary ? formatPct(summary.periodReturnPct) : '—'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </Panel>

        {/* Full Asset Breakdown Table */}
        <Panel
          title={t.assets.tableTitle}
          subtitle={t.assets.tableSub}
          flush
          actions={
            <div className="seg" role="group" aria-label="Sort">
              {(
                [
                  { id: 'return', label: t.assets.sortReturn },
                  { id: 'sharpe', label: t.assets.sortSharpe },
                  { id: 'distMa20', label: t.assets.sortMa20 },
                  { id: 'vol', label: t.assets.sortVol },
                ] as const
              ).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  data-active={sortBy === s.id}
                  onClick={() => setSortBy(s.id)}
                >
                  {s.label}
                </button>
              ))}
            </div>
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-[13px]">
              <thead className="seam-b text-[12px] text-[var(--text-3)]">
                <tr className="h-9">
                  <th className="px-5 font-medium">{t.assets.colAsset}</th>
                  <th className="px-3 font-medium">{t.assets.colClass}</th>
                  <th className="px-3 text-right font-medium">{t.assets.colWeight}</th>
                  <th className="px-3 text-right font-medium">{t.assets.colPrice}</th>
                  <th className="px-3 text-right font-medium">
                    {t.assets.colReturn} ({analytics.timeframe})
                  </th>
                  <th className="px-3 text-right font-medium">{t.assets.colMa20}</th>
                  <th className="px-3 text-right font-medium">{t.assets.colVol}</th>
                  <th className="px-3 text-right font-medium">{t.assets.colSharpe}</th>
                  <th className="px-3 text-right font-medium">{t.assets.colBeta}</th>
                  <th className="px-3 text-right font-medium">{t.assets.colRsi}</th>
                  <th className="px-5 text-right font-medium">{t.assets.colTrend}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {sortedAssets.map((a) => {
                  const minS = Math.min(...a.sparkline);
                  const maxS = Math.max(...a.sparkline);
                  const span = maxS - minS || 1;
                  const spPts = a.sparkline
                    .map((v, i) => {
                      const x = 2 + (i / Math.max(1, a.sparkline.length - 1)) * 68;
                      const y = 20 - ((v - minS) / span) * 16;
                      return `${x.toFixed(1)},${y.toFixed(1)}`;
                    })
                    .join(' ');
                  return (
                    <tr
                      key={a.ticker}
                      onClick={() => onSelectInspected(a.ticker)}
                      className="row h-12 cursor-pointer"
                    >
                      <td className="px-5">
                        <div className="flex items-center gap-2.5">
                          <span className="dot" style={{ backgroundColor: a.color }} />
                          <div>
                            <div className="font-medium text-[var(--text-1)]">{a.ticker}</div>
                            <div className="text-[12px] text-[var(--text-3)]">
                              {a.name} · {getSectorLabel(a.sector, lang)}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 text-[12px] text-[var(--text-2)]">
                        {a.assetClass === 'FII' ? t.assets.assetFii : t.assets.assetAction}
                      </td>
                      <td className="num px-3 text-right text-[var(--text-2)]">
                        {a.weightPct.toFixed(1)}%
                      </td>
                      <td className="num px-3 text-right font-medium text-[var(--text-1)]">
                        R$ {a.currentPrice.toFixed(2)}
                      </td>
                      <td
                        className={`num px-3 text-right font-medium ${
                          a.periodReturnPct >= 0 ? 'text-[var(--pos)]' : 'text-[var(--neg)]'
                        }`}
                      >
                        {formatPct(a.periodReturnPct)}
                      </td>
                      <td className="num px-3 text-right">
                        <div className="text-[var(--text-1)]">R$ {a.ma20.toFixed(2)}</div>
                        <div
                          className={`text-[11px] ${
                            a.distMa20Pct >= 0 ? 'text-[var(--pos)]' : 'text-[var(--neg)]'
                          }`}
                        >
                          {formatPct(a.distMa20Pct)}
                        </div>
                      </td>
                      <td className="num px-3 text-right text-[var(--text-2)]">
                        {a.volatilityPct.toFixed(1)}%
                      </td>
                      <td className="num px-3 text-right font-medium text-[var(--text-1)]">
                        {a.sharpe.toFixed(2)}
                      </td>
                      <td className="num px-3 text-right text-[var(--text-2)]">
                        {a.beta.toFixed(2)}
                      </td>
                      <td className="num px-3 text-right text-[var(--text-2)]">
                        {a.rsi14.toFixed(1)}
                      </td>
                      <td className="px-5 text-right">
                        <svg viewBox="0 0 72 22" className="ml-auto h-5 w-16" aria-hidden="true">
                          <polyline
                            fill="none"
                            stroke={a.periodReturnPct >= 0 ? C.pos : C.neg}
                            strokeWidth="1.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            points={spPts}
                          />
                        </svg>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>
      </motion.div>

      {/* Asset Inspector Drawer (Price vs MA20) */}
      {inspectedAsset && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="backdrop-enter fixed inset-0 bg-[#0a0a0a]/25 backdrop-blur-[1px]"
            onClick={() => onSelectInspected(null)}
          />
          <div className="drawer-enter relative z-10 flex h-full w-full max-w-lg flex-col border-l border-[var(--border)] bg-[var(--panel)] shadow-[var(--shadow-pop)]">
            <div className="seam-b flex items-start justify-between gap-3 px-5 py-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="dot" style={{ backgroundColor: inspectedAsset.color }} />
                  <h3 className="text-[15px] font-semibold text-[var(--text-1)]">
                    {inspectedAsset.ticker} · {inspectedAsset.name}
                  </h3>
                </div>
                <div className="mt-0.5 text-[12px] text-[var(--text-3)]">
                  {getSectorLabel(inspectedAsset.sector, lang)} · {t.assets.drawerTitle} ({analytics.timeframe})
                </div>
              </div>
              <button
                type="button"
                onClick={() => onSelectInspected(null)}
                className="icon-btn"
                aria-label={t.assets.drawerClose}
              >
                <X className="h-4 w-4" {...ICON} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-6">
              {/* Key Numbers */}
              <div className="matrix grid grid-cols-2 divide-x divide-y divide-[var(--border)]">
                <div className="p-4">
                  <div className="text-[12px] text-[var(--text-3)]">{t.assets.colPrice}</div>
                  <div className="num mt-1 text-[22px] font-semibold text-[var(--text-1)]">
                    R$ {inspectedAsset.currentPrice.toFixed(2)}
                  </div>
                  <div
                    className={`num text-[12px] ${
                      inspectedAsset.periodReturnPct >= 0 ? 'text-[var(--pos)]' : 'text-[var(--neg)]'
                    }`}
                  >
                    {formatPct(inspectedAsset.periodReturnPct)} ({analytics.timeframe})
                  </div>
                </div>
                <div className="p-4">
                  <div className="text-[12px] text-[var(--text-3)]">{t.assets.colMa20}</div>
                  <div className="num mt-1 text-[22px] font-semibold text-[var(--text-1)]">
                    R$ {inspectedAsset.ma20.toFixed(2)}
                  </div>
                  <div
                    className={`num text-[12px] ${
                      inspectedAsset.distMa20Pct >= 0 ? 'text-[var(--pos)]' : 'text-[var(--neg)]'
                    }`}
                  >
                    {formatPct(inspectedAsset.distMa20Pct)}
                  </div>
                </div>
                <div className="p-4">
                  <div className="text-[12px] text-[var(--text-3)]">
                    {t.assets.colSharpe} · {t.assets.colBeta}
                  </div>
                  <div className="num mt-1 text-[16px] font-semibold text-[var(--text-1)]">
                    {inspectedAsset.sharpe.toFixed(2)} · β {inspectedAsset.beta.toFixed(2)}
                  </div>
                  <div className="num text-[12px] text-[var(--text-3)]">
                    Alpha {formatPct(inspectedAsset.alphaPct)}
                  </div>
                </div>
                <div className="p-4">
                  <div className="text-[12px] text-[var(--text-3)]">
                    {t.assets.colVol} · Drawdown
                  </div>
                  <div className="num mt-1 text-[16px] font-semibold text-[var(--text-1)]">
                    {inspectedAsset.volatilityPct.toFixed(1)}%
                  </div>
                  <div className="num text-[12px] text-[var(--neg)]">
                    {inspectedAsset.maxDrawdownPct.toFixed(2)}%
                  </div>
                </div>
              </div>

              {/* Price vs MA20 Chart */}
              <div className="space-y-2">
                <div className="text-[13px] font-medium text-[var(--text-1)]">
                  {t.assets.drawerPriceVsMa}
                </div>
                <AssetMa20Svg history={assetHistory} color={inspectedAsset.color} />
                <div className="flex items-center justify-between text-[12px] text-[var(--text-3)] num">
                  <span>Min: R$ {inspectedAsset.minPrice.toFixed(2)}</span>
                  <span>RSI-14: {inspectedAsset.rsi14.toFixed(1)}</span>
                  <span>Max: R$ {inspectedAsset.maxPrice.toFixed(2)}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const AssetMa20Svg: React.FC<{
  history: { date: string; close: number; ma20: number }[];
  color: string;
}> = ({ history, color }) => {
  if (!history.length) return null;
  const W = 440;
  const H = 180;
  const padL = 42;
  const padR = 12;
  const padT = 14;
  const padB = 24;
  const vals = history.flatMap((h) => [h.close, h.ma20]);
  const minV = Math.min(...vals) * 0.985;
  const maxV = Math.max(...vals) * 1.015;
  const xs = (i: number) => padL + (i / Math.max(1, history.length - 1)) * (W - padL - padR);
  const ys = (v: number) =>
    padT + (1 - (v - minV) / Math.max(0.01, maxV - minV)) * (H - padT - padB);

  const closePath = history
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${xs(i).toFixed(1)},${ys(p.close).toFixed(1)}`)
    .join(' ');
  const maPath = history
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${xs(i).toFixed(1)},${ys(p.ma20).toFixed(1)}`)
    .join(' ');

  return (
    <div className="rounded-[6px] border border-[var(--border)] bg-[var(--sunken)] p-2.5">
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="img" aria-label="Price vs MA20">
        {[0, 0.5, 1].map((f) => {
          const val = minV + f * (maxV - minV);
          return (
            <g key={f}>
              <line x1={padL} x2={W - padR} y1={ys(val)} y2={ys(val)} stroke={C.grid} />
              <text x={padL - 6} y={ys(val) + 3} fontSize="10" fill={C.t3} textAnchor="end" className="num">
                {val.toFixed(1)}
              </text>
            </g>
          );
        })}
        <path d={maPath} fill="none" stroke="#737373" strokeWidth={1.4} strokeDasharray="4 3" />
        <path d={closePath} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" />
        <text x={padL} y={H - 5} fontSize="10" fill={C.t3} className="num">
          {history[0]?.date}
        </text>
        <text x={W - padR} y={H - 5} fontSize="10" fill={C.t3} textAnchor="end" className="num">
          {history[history.length - 1]?.date}
        </text>
      </svg>
    </div>
  );
};
