import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { B3_TRANSLATIONS, type Lang } from '../i18n';
import {
  B3_ASSETS_META,
  computeEfficientFrontier,
  computePairZScore,
  formatBRL,
  type AllocationPreset,
  type B3AssetTicker,
  type B3PortfolioAnalytics,
} from '../data/b3QuantEngine';
import { C, PageHeader, Panel } from '../components/PageKit';
import { staggerContainer, staggerItem } from '../motion';

interface B3RiskPageProps {
  lang: Lang;
  analytics: B3PortfolioAnalytics;
  onApplyPreset: (preset: AllocationPreset) => void;
}

export const B3RiskPage: React.FC<B3RiskPageProps> = ({
  lang,
  analytics,
  onApplyPreset,
}) => {
  const t = B3_TRANSLATIONS[lang];
  const [pairA, setPairA] = useState<B3AssetTicker>('PETR4.SA');
  const [pairB, setPairB] = useState<B3AssetTicker>('VALE3.SA');
  const [zThreshold, setZThreshold] = useState<number>(1.5);
  const [hoverCapm, setHoverCapm] = useState<string | null>(null);

  const frontier = useMemo(
    () => computeEfficientFrontier(analytics.timeframe, analytics.selicPct, 180),
    [analytics.timeframe, analytics.selicPct],
  );

  const pairData = useMemo(
    () => computePairZScore(pairA, pairB, analytics.timeframe),
    [pairA, pairB, analytics.timeframe],
  );

  const fmtWeights = (w: Record<B3AssetTicker, number>) =>
    Object.entries(w)
      .map(([k, v]) => `${k.replace('.SA', '')} ${v.toFixed(0)}%`)
      .join(' · ');

  // Frontier SVG geometry
  const FW = 540;
  const FH = 230;
  const allF = [...frontier.points, frontier.maxSharpe, frontier.minVol, frontier.equalWeight];
  const minVolX = Math.min(...allF.map((p) => p.volPct)) - 1.5;
  const maxVolX = Math.max(...allF.map((p) => p.volPct)) + 1.5;
  const minRetY = Math.min(...allF.map((p) => p.retPct)) - 3;
  const maxRetY = Math.max(...allF.map((p) => p.retPct)) + 3;
  const fx = (v: number) => 46 + ((v - minVolX) / Math.max(0.1, maxVolX - minVolX)) * (FW - 64);
  const fy = (r: number) => 16 + (1 - (r - minRetY) / Math.max(0.1, maxRetY - minRetY)) * (FH - 46);

  // CAPM Scatter geometry
  const CW = 480;
  const CH = 230;
  const minBeta = Math.min(0, ...analytics.assets.map((a) => a.beta)) - 0.1;
  const maxBeta = Math.max(1.3, ...analytics.assets.map((a) => a.beta)) + 0.18;
  const minAlp = Math.min(-15, ...analytics.assets.map((a) => a.alphaPct)) - 6;
  const maxAlp = Math.max(15, ...analytics.assets.map((a) => a.alphaPct)) + 8;
  const cx = (b: number) => 46 + ((b - minBeta) / Math.max(0.1, maxBeta - minBeta)) * (CW - 66);
  const cy = (a: number) => 16 + (1 - (a - minAlp) / Math.max(0.1, maxAlp - minAlp)) * (CH - 46);

  // Pair Z-Score SVG geometry
  const PW = 520;
  const PH = 185;
  const zMin = Math.min(-2.8, ...pairData.zScores);
  const zMax = Math.max(2.8, ...pairData.zScores);
  const px = (i: number) => 38 + (i / Math.max(1, pairData.zScores.length - 1)) * (PW - 52);
  const py = (z: number) => 14 + (1 - (z - zMin) / Math.max(0.1, zMax - zMin)) * (PH - 40);
  const zPath = pairData.zScores
    .map((z, i) => `${i === 0 ? 'M' : 'L'}${px(i).toFixed(1)},${py(z).toFixed(1)}`)
    .join(' ');
  const pairTriggered = Math.abs(pairData.latestZ) >= zThreshold;

  const maxBin = Math.max(...analytics.dailyReturnBins.map((b) => b.count), 1);

  return (
    <div className="space-y-6">
      <PageHeader title={t.risk.title} subtitle={t.risk.subtitle}>
        <button
          type="button"
          onClick={() => onApplyPreset('min_vol')}
          className="btn btn-outline"
        >
          {t.risk.applyMinVol}
        </button>
        <button
          type="button"
          onClick={() => onApplyPreset('max_sharpe')}
          className="btn btn-primary"
        >
          {t.risk.applyMaxSharpe}
        </button>
      </PageHeader>

      <motion.div variants={staggerContainer} initial="hidden" animate="visible" className="space-y-4">
        {/* Row 1: Efficient Frontier + CAPM Beta vs Alpha */}
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <motion.div variants={staggerItem} className="xl:col-span-7">
            <Panel title={t.risk.frontierTitle} subtitle={t.risk.frontierSub}>
              <svg viewBox={`0 0 ${FW} ${FH}`} className="block w-full" role="img" aria-label={t.risk.frontierTitle}>
                {[0, 0.5, 1].map((f) => {
                  const val = minRetY + f * (maxRetY - minRetY);
                  return (
                    <g key={f}>
                      <line x1={46} x2={FW - 18} y1={fy(val)} y2={fy(val)} stroke={C.grid} />
                      <text x={40} y={fy(val) + 3} fontSize="10" fill={C.t3} textAnchor="end" className="num">
                        {val.toFixed(0)}%
                      </text>
                    </g>
                  );
                })}
                {[0, 0.5, 1].map((f) => {
                  const val = minVolX + f * (maxVolX - minVolX);
                  return (
                    <text key={f} x={fx(val)} y={FH - 8} fontSize="10" fill={C.t3} textAnchor="middle" className="num">
                      Vol {val.toFixed(1)}%
                    </text>
                  );
                })}
                {frontier.points.map((pt, i) => (
                  <circle key={i} cx={fx(pt.volPct)} cy={fy(pt.retPct)} r={2.5} fill="rgba(49, 97, 223, 0.24)" />
                ))}
                <circle cx={fx(frontier.equalWeight.volPct)} cy={fy(frontier.equalWeight.retPct)} r={5.5} fill="#475569" stroke="#ffffff" strokeWidth={1.5} />
                <circle cx={fx(frontier.minVol.volPct)} cy={fy(frontier.minVol.retPct)} r={6} fill="#0284c7" stroke="#ffffff" strokeWidth={1.5} />
                <circle cx={fx(frontier.maxSharpe.volPct)} cy={fy(frontier.maxSharpe.retPct)} r={7} fill="#168761" stroke="#ffffff" strokeWidth={2} />
              </svg>

              <div className="mt-3 flex flex-wrap items-center gap-5 border-t border-[var(--border)] pt-3 text-[12px] text-[var(--text-2)]">
                <span className="flex items-center gap-1.5">
                  <span className="dot bg-[#168761]" />
                  {t.controls.maxSharpe} ({frontier.maxSharpe.sharpe.toFixed(2)})
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="dot bg-[#0284c7]" />
                  {t.controls.minVol} ({frontier.minVol.volPct.toFixed(1)}%)
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="dot bg-[#475569]" />
                  {t.controls.equalWeight} ({frontier.equalWeight.sharpe.toFixed(2)})
                </span>
              </div>
            </Panel>
          </motion.div>

          <motion.div variants={staggerItem} className="xl:col-span-5">
            <Panel title={t.risk.capmTitle} subtitle={t.risk.capmSub}>
              <svg viewBox={`0 0 ${CW} ${CH}`} className="block w-full" role="img" aria-label={t.risk.capmTitle}>
                <line x1={46} x2={CW - 20} y1={cy(0)} y2={cy(0)} stroke={C.t3} strokeDasharray="3 3" opacity={0.5} />
                <line x1={cx(1)} x2={cx(1)} y1={16} y2={CH - 30} stroke={C.t3} strokeDasharray="3 3" opacity={0.5} />
                <text x={40} y={cy(0) + 3} fontSize="10" fill={C.t3} textAnchor="end" className="num">0%</text>
                <text x={cx(1)} y={CH - 8} fontSize="10" fill={C.t3} textAnchor="middle" className="num">β = 1.0 (IBOV)</text>
                {analytics.assets.map((a) => (
                  <g
                    key={a.ticker}
                    onMouseEnter={() => setHoverCapm(a.ticker)}
                    onMouseLeave={() => setHoverCapm(null)}
                    className="cursor-pointer"
                  >
                    <circle
                      cx={cx(a.beta)}
                      cy={cy(a.alphaPct)}
                      r={hoverCapm === a.ticker ? 8 : 6}
                      fill={a.color}
                      stroke="#FFFFFF"
                      strokeWidth={2}
                    />
                    <text x={cx(a.beta)} y={cy(a.alphaPct) - 10} fontSize="11" fontWeight="600" fill={C.t1} textAnchor="middle" className="num">
                      {a.short}
                    </text>
                  </g>
                ))}
              </svg>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3 text-[12px] text-[var(--text-3)] num">
                <span>Portfolio β: {analytics.portfolioBeta.toFixed(2)}</span>
                <span>Selic: {analytics.selicPct.toFixed(2)}%</span>
              </div>
            </Panel>
          </motion.div>
        </div>

        {/* Row 2: Strategy Comparison Table */}
        <Panel title={t.risk.summaryTitle} flush>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-[13px]">
              <thead className="seam-b text-[12px] text-[var(--text-3)]">
                <tr className="h-9">
                  <th className="px-5 font-medium">{t.risk.colPortfolio}</th>
                  <th className="px-4 text-right font-medium">{t.risk.colAnnRet}</th>
                  <th className="px-4 text-right font-medium">{t.risk.colAnnVol}</th>
                  <th className="px-4 text-right font-medium">{t.risk.colSharpe}</th>
                  <th className="px-5 font-medium">{t.risk.colWeights}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {[
                  { label: t.controls.maxSharpe, data: frontier.maxSharpe, tone: 'text-[var(--pos)]' },
                  { label: t.controls.minVol, data: frontier.minVol, tone: 'text-[var(--text-1)]' },
                  { label: t.controls.equalWeight, data: frontier.equalWeight, tone: 'text-[var(--text-2)]' },
                ].map((row) => (
                  <tr key={row.label} className="row h-11">
                    <td className="px-5 font-medium text-[var(--text-1)]">{row.label}</td>
                    <td className={`num px-4 text-right font-medium ${row.tone}`}>
                      {row.data.retPct >= 0 ? '+' : ''}
                      {row.data.retPct.toFixed(1)}%
                    </td>
                    <td className="num px-4 text-right text-[var(--text-2)]">
                      {row.data.volPct.toFixed(1)}%
                    </td>
                    <td className="num px-4 text-right font-semibold text-[var(--text-1)]">
                      {row.data.sharpe.toFixed(2)}
                    </td>
                    <td className="num px-5 text-[12px] text-[var(--text-2)]">
                      {fmtWeights(row.data.weights)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        {/* Row 3: VaR Distribution + Pair Dispersion Z-Score */}
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <motion.div variants={staggerItem} className="xl:col-span-6">
            <Panel title={t.risk.varTitle} subtitle={t.risk.varSub}>
              <div className="flex h-36 items-end gap-1.5 pt-2">
                {analytics.dailyReturnBins.map((bin, i) => (
                  <div key={i} className="flex flex-1 flex-col items-center">
                    <div
                      className={`w-full rounded-t-[3px] ${
                        bin.isTail ? 'bg-[var(--neg)]' : 'bg-[var(--accent)]/60'
                      }`}
                      style={{ height: `${Math.max(4, (bin.count / maxBin) * 116)}px` }}
                      title={`${bin.label}: ${bin.count}`}
                    />
                  </div>
                ))}
              </div>
              <div className="mt-4 grid grid-cols-3 gap-3 border-t border-[var(--border)] pt-3 text-[12px]">
                <div>
                  <div className="text-[var(--text-3)]">VaR 95% (1d)</div>
                  <div className="num font-semibold text-[var(--neg)]">
                    {analytics.var95DailyPct.toFixed(2)}%
                  </div>
                  <div className="num text-[var(--text-3)]">
                    -{formatBRL(analytics.var95DailyBrl, lang)}
                  </div>
                </div>
                <div>
                  <div className="text-[var(--text-3)]">VaR 99% (1d)</div>
                  <div className="num font-semibold text-[var(--neg)]">
                    {analytics.var99DailyPct.toFixed(2)}%
                  </div>
                </div>
                <div>
                  <div className="text-[var(--text-3)]">CVaR / ES 95%</div>
                  <div className="num font-semibold text-[var(--neg)]">
                    {analytics.cvar95DailyPct.toFixed(2)}%
                  </div>
                  <div className="num text-[var(--text-3)]">
                    -{formatBRL(analytics.cvar95DailyBrl, lang)}
                  </div>
                </div>
              </div>
            </Panel>
          </motion.div>

          <motion.div variants={staggerItem} className="xl:col-span-6">
            <Panel
              title={t.risk.pairTitle}
              subtitle={t.risk.pairSub}
              actions={
                <div className="flex items-center gap-1.5 text-[12px]">
                  <select
                    value={pairA}
                    onChange={(e) => setPairA(e.target.value as B3AssetTicker)}
                    className="input h-7 text-[12px]"
                    aria-label="Asset A"
                  >
                    {B3_ASSETS_META.map((a) => (
                      <option key={a.ticker} value={a.ticker}>
                        {a.short}
                      </option>
                    ))}
                  </select>
                  <span className="text-[var(--text-3)]">/</span>
                  <select
                    value={pairB}
                    onChange={(e) => setPairB(e.target.value as B3AssetTicker)}
                    className="input h-7 text-[12px]"
                    aria-label="Asset B"
                  >
                    {B3_ASSETS_META.map((a) => (
                      <option key={a.ticker} value={a.ticker}>
                        {a.short}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    step="0.2"
                    min="0.8"
                    max="3.0"
                    value={zThreshold}
                    onChange={(e) => setZThreshold(Math.max(0.5, Number(e.target.value) || 1.5))}
                    className="input num h-7 w-14 text-right"
                    aria-label={t.risk.thresholdLabel}
                  />
                </div>
              }
            >
              <svg viewBox={`0 0 ${PW} ${PH}`} className="block w-full" role="img" aria-label={t.risk.pairTitle}>
                <line x1={38} x2={PW - 14} y1={py(0)} y2={py(0)} stroke={C.grid} />
                <line x1={38} x2={PW - 14} y1={py(zThreshold)} y2={py(zThreshold)} stroke={C.neg} strokeDasharray="3 3" opacity={0.7} />
                <line x1={38} x2={PW - 14} y1={py(-zThreshold)} y2={py(-zThreshold)} stroke={C.pos} strokeDasharray="3 3" opacity={0.7} />
                <text x={32} y={py(zThreshold) + 3} fontSize="10" fill={C.neg} textAnchor="end" className="num">+{zThreshold.toFixed(1)}</text>
                <text x={32} y={py(0) + 3} fontSize="10" fill={C.t3} textAnchor="end" className="num">0</text>
                <text x={32} y={py(-zThreshold) + 3} fontSize="10" fill={C.pos} textAnchor="end" className="num">-{zThreshold.toFixed(1)}</text>
                <path d={zPath} fill="none" stroke={C.accent} strokeWidth={1.75} strokeLinejoin="round" />
                <circle
                  cx={px(pairData.zScores.length - 1)}
                  cy={py(pairData.latestZ)}
                  r={4}
                  fill={C.accent}
                  stroke="#FFFFFF"
                  strokeWidth={1.5}
                />
              </svg>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3 text-[12px]">
                <span className="num text-[var(--text-2)]">
                  {t.risk.zNowLabel}:{' '}
                  <strong className="text-[var(--text-1)]">
                    {pairData.latestZ >= 0 ? '+' : ''}
                    {pairData.latestZ.toFixed(2)}σ
                  </strong>{' '}
                  · {t.risk.corrLabel}: {pairData.corr.toFixed(2)}
                </span>
                <span className={pairTriggered ? 'font-medium text-[var(--accent)]' : 'text-[var(--text-3)]'}>
                  {pairTriggered ? t.risk.statusTriggered : t.risk.statusNormal}
                </span>
              </div>
            </Panel>
          </motion.div>
        </div>
      </motion.div>
    </div>
  );
};
