import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowDown, ArrowUp, Download } from 'lucide-react';
import { staggerContainer, staggerItem } from '../motion';
import { C, ICON, KpiStrip, PageHeader, Panel, Seg, fmtMoney, fmtNum, seeded } from '../components/PageKit';

const MODELS = ['First-touch', 'Last-touch', 'Linear', 'Time-decay'] as const;
type Model = (typeof MODELS)[number];

const CHANNELS = [
  { id: 'organic', name: 'Organic search', spend: 38000, color: '#7C58C9', first: 0.26, mid: 0.14, last: 0.12 },
  { id: 'paid', name: 'Paid search', spend: 142000, color: 'rgba(124,88,201,0.65)', first: 0.2, mid: 0.12, last: 0.17 },
  { id: 'social', name: 'Paid social', spend: 96000, color: 'rgba(124,88,201,0.4)', first: 0.24, mid: 0.13, last: 0.05 },
  { id: 'plg', name: 'Product-led', spend: 48000, color: '#1B1433', first: 0.08, mid: 0.24, last: 0.27 },
  { id: 'email', name: 'Email nurture', spend: 42000, color: '#52546A', first: 0.03, mid: 0.22, last: 0.24 },
  { id: 'partner', name: 'Partner', spend: 51000, color: '#7A7D94', first: 0.11, mid: 0.08, last: 0.1 },
  { id: 'events', name: 'Events', spend: 68000, color: '#A4A7BA', first: 0.08, mid: 0.07, last: 0.05 },
] as const;

type ChannelId = (typeof CHANNELS)[number]['id'];

const ARPA_MONTHLY = 186;
const GROSS_MARGIN = 0.82;
const LTV_MONTHS = 12;

interface Path {
  touches: ChannelId[];
  value: number;
}

function pick(rnd: () => number, key: 'first' | 'mid' | 'last'): ChannelId {
  const total = CHANNELS.reduce((a, c) => a + c[key], 0);
  let r = rnd() * total;
  for (const c of CHANNELS) {
    r -= c[key];
    if (r <= 0) return c.id;
  }
  return CHANNELS[0].id;
}

const PATHS: Path[] = (() => {
  const rnd = seeded(2026);
  return Array.from({ length: 620 }, () => {
    const n = 1 + Math.floor(rnd() ** 1.6 * 6);
    const touches: ChannelId[] = [];
    for (let k = 0; k < n; k++) touches.push(pick(rnd, k === 0 ? 'first' : k === n - 1 ? 'last' : 'mid'));
    return { touches, value: ARPA_MONTHLY * LTV_MONTHS * (0.55 + rnd() * 0.9) };
  });
})();

function attribute(model: Model) {
  const conv: Record<string, number> = {};
  const rev: Record<string, number> = {};
  CHANNELS.forEach((c) => {
    conv[c.id] = 0;
    rev[c.id] = 0;
  });
  PATHS.forEach((p) => {
    const n = p.touches.length;
    let w: number[];
    if (model === 'First-touch') w = p.touches.map((_, k) => (k === 0 ? 1 : 0));
    else if (model === 'Last-touch') w = p.touches.map((_, k) => (k === n - 1 ? 1 : 0));
    else if (model === 'Linear') w = p.touches.map(() => 1 / n);
    else {
      const raw = p.touches.map((_, k) => Math.pow(2, -(n - 1 - k) / 1.5));
      const s = raw.reduce((a, b) => a + b, 0);
      w = raw.map((r) => r / s);
    }
    p.touches.forEach((t, k) => {
      conv[t] += w[k];
      rev[t] += w[k] * p.value;
    });
  });
  return CHANNELS.map((c) => {
    const cac = conv[c.id] ? c.spend / conv[c.id] : Infinity;
    return {
      id: c.id,
      name: c.name,
      color: c.color,
      spend: c.spend,
      conv: conv[c.id],
      rev: rev[c.id],
      roi: (rev[c.id] - c.spend) / c.spend,
      cac,
      payback: cac / (ARPA_MONTHLY * GROSS_MARGIN),
    };
  });
}

type SortKey = 'spend' | 'conv' | 'rev' | 'roi' | 'cac' | 'payback';

interface AttributionChannelsPageProps {
  onToast: (msg: string) => void;
}

export const AttributionChannelsPage: React.FC<AttributionChannelsPageProps> = ({ onToast }) => {
  const [model, setModel] = useState<Model>('Time-decay');
  const [compare, setCompare] = useState<Model>('Last-touch');
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'roi', dir: -1 });
  const [hover, setHover] = useState<string | null>(null);

  const rows = useMemo(() => attribute(model), [model]);
  const cmpRows = useMemo(() => attribute(compare), [compare]);
  const cmpById = Object.fromEntries(cmpRows.map((r) => [r.id, r]));

  const sorted = [...rows].sort((a, b) => (a[sort.key] - b[sort.key]) * sort.dir);
  const totalSpend = rows.reduce((a, r) => a + r.spend, 0);
  const totalRev = rows.reduce((a, r) => a + r.rev, 0);
  const totalConv = rows.reduce((a, r) => a + r.conv, 0);
  const blendedCac = totalSpend / totalConv;
  const avgTouches = PATHS.reduce((a, p) => a + p.touches.length, 0) / PATHS.length;

  // ROI chart geometry (vertical bars, one per channel, ordered by current ROI)
  const byRoi = [...rows].sort((a, b) => b.roi - a.roi);
  const W = 880;
  const H = 280;
  const L = 48;
  const T = 16;
  const B = 44;
  const roiMax = Math.max(...rows.map((r) => r.roi), ...cmpRows.map((r) => r.roi));
  const roiMin = Math.min(0, ...rows.map((r) => r.roi), ...cmpRows.map((r) => r.roi));
  const yMax = Math.ceil(roiMax / 5) * 5;
  const yMin = Math.floor(roiMin / 5) * 5;
  const y = (v: number) => T + (1 - (v - yMin) / (yMax - yMin)) * (H - T - B);
  const band = (W - L - 8) / byRoi.length;
  const barW = Math.min(56, band * 0.5);
  const yTicks: number[] = [];
  for (let t = yMin; t <= yMax; t += yMax - yMin > 30 ? 10 : 5) yTicks.push(t);

  // Payback geometry
  const PW = 880;
  const rowH = 34;
  const PL = 130;
  const PH = byRoi.length * rowH + 30;
  const payMax = Math.max(24, Math.ceil(Math.max(...rows.map((r) => r.payback), ...cmpRows.map((r) => r.payback)) / 6) * 6);
  const px = (m: number) => PL + (Math.min(m, payMax) / payMax) * (PW - PL - 60);

  const toggleSort = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, dir: (s.dir * -1) as 1 | -1 } : { key, dir: -1 }));

  const Th: React.FC<{ k: SortKey; children: React.ReactNode; className?: string }> = ({ k, children, className = '' }) => (
    <th className={`px-4 text-right font-medium ${className}`}>
      <button type="button" onClick={() => toggleSort(k)} className="inline-flex items-center gap-1 hover:text-[var(--text-1)]">
        {children}
        {sort.key === k &&
          (sort.dir === -1 ? <ArrowDown className="h-3 w-3" {...ICON} /> : <ArrowUp className="h-3 w-3" {...ICON} />)}
      </button>
    </th>
  );

  return (
    <div className="space-y-8">
      <PageHeader title="Attribution & channels" subtitle={`${PATHS.length.toLocaleString()} converting paths · ${avgTouches.toFixed(1)} touches on average`}>
        <button
          type="button"
          className="btn btn-outline"
          onClick={() => {
            const header = 'Channel,Spend,Conversions,Attributed_LTV,ROI,CAC,Payback_Months\n';
            const body = sorted
              .map((r) => `"${r.name}",${r.spend.toFixed(0)},${r.conv.toFixed(0)},${r.rev.toFixed(0)},${r.roi.toFixed(2)},${r.cac.toFixed(0)},${r.payback.toFixed(1)}`)
              .join('\n');
            const url = URL.createObjectURL(new Blob([header + body], { type: 'text/csv;charset=utf-8;' }));
            const a = document.createElement('a');
            a.href = url;
            a.download = `attribution-${model.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            onToast(`Exported ${model} attribution · ${a.download}`);
          }}
        >
          <Download className="h-4 w-4" {...ICON} />
          <span>Export</span>
        </button>
      </PageHeader>

      <motion.div variants={staggerContainer} initial="hidden" animate="visible" className="space-y-4">
        <motion.div variants={staggerItem} className="matrix flex flex-wrap items-center justify-between gap-3 px-5 py-3">
          <div className="flex max-w-full flex-wrap items-center gap-3">
            <span className="text-[12px] text-[var(--text-3)]">Attribution model</span>
            <div className="max-w-full overflow-x-auto">
              <Seg options={MODELS} value={model} onChange={setModel} label="Attribution model" />
            </div>
          </div>
          <div className="flex max-w-full flex-wrap items-center gap-3">
            <span className="text-[12px] text-[var(--text-3)]">Compare to</span>
            <div className="max-w-full overflow-x-auto">
              <Seg options={MODELS} value={compare} onChange={setCompare} label="Comparison model" />
            </div>
          </div>
        </motion.div>

        <KpiStrip
          items={[
            { label: 'Marketing spend', value: fmtMoney(totalSpend), sub: 'last 90 days' },
            { label: 'Attributed LTV', value: fmtMoney(totalRev), sub: `${model} model` },
            { label: 'Blended ROI', value: `${((totalRev - totalSpend) / totalSpend).toFixed(1)}×`, delta: { text: '+0.4×', tone: 'pos' }, sub: 'LTV ÷ spend − 1' },
            { label: 'Blended CAC', value: fmtMoney(blendedCac), sub: `${(blendedCac / (ARPA_MONTHLY * GROSS_MARGIN)).toFixed(1)} mo payback`, delta: { text: '-6%', tone: 'pos' } },
          ]}
        />

        <Panel title="Channel ROI" subtitle={`${model} bars · ${compare} markers`} flush>
          <div className="overflow-x-auto p-5">
            <svg viewBox={`0 0 ${W} ${H}`} className="block w-full min-w-[620px]" role="img" aria-label="Channel ROI by attribution model">
              {yTicks.map((t) => (
                <g key={t}>
                  <line x1={L} x2={W - 8} y1={y(t)} y2={y(t)} stroke={t === 0 ? C.borderStrong : C.grid} />
                  <text x={L - 8} y={y(t) + 4} fontSize="10" fill={C.t3} textAnchor="end" className="num">{t}×</text>
                </g>
              ))}
              {byRoi.map((r, i) => {
                const cx = L + band * i + band / 2;
                const cmp = cmpById[r.id];
                const dim = hover && hover !== r.id;
                return (
                  <g
                    key={r.id}
                    onMouseEnter={() => setHover(r.id)}
                    onMouseLeave={() => setHover(null)}
                    style={{ opacity: dim ? 0.4 : 1, transition: 'opacity 120ms ease' }}
                  >
                    <rect x={cx - band / 2} y={T} width={band} height={H - T - B} fill="transparent" />
                    <motion.rect
                      initial={false}
                      animate={{ y: Math.min(y(r.roi), y(0)), height: Math.abs(y(r.roi) - y(0)) }}
                      transition={{ type: 'spring', stiffness: 260, damping: 30 }}
                      x={cx - barW / 2}
                      width={barW}
                      rx={3}
                      fill={r.roi >= 0 ? (i === 0 ? C.accent : 'rgba(124,88,201,0.45)') : C.neg}
                    />
                    <motion.line
                      initial={false}
                      animate={{ y1: y(cmp.roi), y2: y(cmp.roi) }}
                      transition={{ type: 'spring', stiffness: 260, damping: 30 }}
                      x1={cx - barW / 2 - 6}
                      x2={cx + barW / 2 + 6}
                      stroke={C.t1}
                      strokeWidth={1.5}
                      strokeDasharray="4 2"
                    />
                    <text x={cx} y={Math.min(y(r.roi), y(cmp.roi)) - 8} fontSize="12" fill={C.t1} textAnchor="middle" className="num" fontWeight={500}>
                      {r.roi.toFixed(1)}×
                    </text>
                    <text x={cx} y={H - 24} fontSize="11" fill={C.t2} textAnchor="middle">{r.name}</text>
                    <text x={cx} y={H - 10} fontSize="10" fill={r.roi - cmp.roi >= 0 ? C.pos : C.neg} textAnchor="middle" className="num">
                      {r.roi - cmp.roi >= 0 ? '+' : ''}{(r.roi - cmp.roi).toFixed(1)}×
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </Panel>

        <Panel title="CAC payback" subtitle="Months of gross margin to recover acquisition cost · 12-month target" flush>
          <div className="overflow-x-auto p-5">
            <svg viewBox={`0 0 ${PW} ${PH}`} className="block w-full min-w-[620px]" role="img" aria-label="CAC payback months by channel">
              {[0, payMax / 4, payMax / 2, (payMax * 3) / 4, payMax].map((m) => (
                <g key={m}>
                  <line x1={px(m)} x2={px(m)} y1={0} y2={PH - 22} stroke={C.grid} />
                  <text x={px(m)} y={PH - 6} fontSize="10" fill={C.t3} textAnchor="middle" className="num">{m.toFixed(0)} mo</text>
                </g>
              ))}
              <line x1={px(12)} x2={px(12)} y1={0} y2={PH - 22} stroke={C.warn} strokeDasharray="3 3" />
              {byRoi.map((r, i) => {
                const yy = i * rowH + 6;
                const cmp = cmpById[r.id];
                const over = r.payback > 12;
                return (
                  <g key={r.id} onMouseEnter={() => setHover(r.id)} onMouseLeave={() => setHover(null)} style={{ opacity: hover && hover !== r.id ? 0.4 : 1 }}>
                    <text x={0} y={yy + 15} fontSize="12" fill={C.t2}>{r.name}</text>
                    <rect x={PL} y={yy + 4} width={PW - PL - 60} height={14} rx={3} fill="rgba(27,20,51,0.03)" />
                    <motion.rect
                      initial={false}
                      animate={{ width: Math.max(2, px(r.payback) - PL) }}
                      transition={{ type: 'spring', stiffness: 260, damping: 30 }}
                      x={PL}
                      y={yy + 4}
                      height={14}
                      rx={3}
                      fill={over ? 'rgba(229,163,59,0.55)' : 'rgba(27,20,51,0.22)'}
                    />
                    <motion.circle initial={false} animate={{ cx: px(cmp.payback) }} transition={{ type: 'spring', stiffness: 260, damping: 30 }} cy={yy + 11} r={3.5} fill="#FFFFFF" stroke={C.t1} strokeWidth={1.5} />
                    <text x={PW - 4} y={yy + 15} fontSize="12" fill={over ? C.warn : C.t1} textAnchor="end" className="num">
                      {r.payback > 99 ? '99+' : r.payback.toFixed(1)} mo
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </Panel>

        <motion.section variants={staggerItem} className="matrix">
          <div className="flex h-12 items-center justify-between gap-3 px-5 seam-b">
            <h2 className="truncate text-[14px] font-medium text-[var(--text-1)]">Model comparison</h2>
            <span className="text-[12px] text-[var(--text-3)]">Δ vs {compare}</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-[13px]">
              <thead className="seam-b text-[12px] font-medium text-[var(--text-3)]">
                <tr className="h-9">
                  <th className="px-5 font-medium">Channel</th>
                  <Th k="spend">Spend</Th>
                  <Th k="conv">Conversions</Th>
                  <Th k="rev">Attributed LTV</Th>
                  <Th k="roi">ROI</Th>
                  <Th k="cac">CAC</Th>
                  <Th k="payback" className="pr-5">Payback</Th>
                </tr>
              </thead>
              <tbody className="num">
                {sorted.map((r) => {
                  const c = cmpById[r.id];
                  const dConv = ((r.conv - c.conv) / Math.max(1, c.conv)) * 100;
                  return (
                    <tr key={r.id} className="row h-11 border-b border-[var(--border)] last:border-b-0" onMouseEnter={() => setHover(r.id)} onMouseLeave={() => setHover(null)}>
                      <td className="px-5">
                        <span className="flex items-center gap-2 text-[var(--text-1)]">
                          <span className="dot" style={{ backgroundColor: r.color }} />
                          {r.name}
                        </span>
                      </td>
                      <td className="px-4 text-right text-[var(--text-2)]">{fmtMoney(r.spend)}</td>
                      <td className="px-4 text-right">
                        <span className="text-[var(--text-1)]">{fmtNum(r.conv)}</span>{' '}
                        <span className={`text-[12px] ${dConv >= 0 ? 'text-[var(--pos)]' : 'text-[var(--neg)]'}`}>
                          {dConv >= 0 ? '+' : ''}{dConv.toFixed(0)}%
                        </span>
                      </td>
                      <td className="px-4 text-right text-[var(--text-1)]">{fmtMoney(r.rev)}</td>
                      <td className="px-4 text-right text-[var(--text-1)]">{r.roi.toFixed(1)}×</td>
                      <td className="px-4 text-right text-[var(--text-2)]">{fmtMoney(r.cac)}</td>
                      <td className={`px-4 pr-5 text-right ${r.payback > 12 ? 'text-[var(--warn)]' : 'text-[var(--text-2)]'}`}>{r.payback.toFixed(1)} mo</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </motion.section>
      </motion.div>
    </div>
  );
};
