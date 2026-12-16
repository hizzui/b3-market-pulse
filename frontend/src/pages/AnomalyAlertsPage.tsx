import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { BellPlus, BellRing, Check } from 'lucide-react';
import { staggerContainer } from '../motion';
import { C, ICON, KpiStrip, PageHeader, Panel, Seg, Slider, fmtNum, seeded } from '../components/PageKit';

type MetricKey = 'Signups' | 'Net revenue' | 'Query errors';
const METRIC_KEYS = ['Signups', 'Net revenue', 'Query errors'] as const;

interface MetricSpec {
  base: number;
  trend: number;
  weekly: number;
  sigma: number;
  unit: 'count' | 'money';
  goodUp: boolean;
  spikes: { day: number; mag: number }[];
  seed: number;
}

const SPECS: Record<MetricKey, MetricSpec> = {
  Signups: { base: 420, trend: 1.4, weekly: 0.16, sigma: 22, unit: 'count', goodUp: true, seed: 11, spikes: [{ day: 18, mag: -4.2 }, { day: 41, mag: 3.6 }, { day: 53, mag: -2.9 }] },
  'Net revenue': { base: 48200, trend: 120, weekly: 0.1, sigma: 1900, unit: 'money', goodUp: true, seed: 29, spikes: [{ day: 24, mag: -3.4 }, { day: 47, mag: 4.1 }] },
  'Query errors': { base: 130, trend: -0.3, weekly: 0.05, sigma: 9, unit: 'count', goodUp: false, seed: 7, spikes: [{ day: 12, mag: 5.2 }, { day: 37, mag: 3.1 }, { day: 56, mag: 4.4 }] },
};

const DIMENSIONS = [
  { dim: 'Channel', values: ['Organic', 'Paid search', 'Product-led', 'Partner'] },
  { dim: 'Device', values: ['Desktop', 'Mobile web', 'Tablet'] },
  { dim: 'Region', values: ['North America', 'Europe', 'APAC', 'LATAM'] },
];

const DAYS = 60;

function buildSeries(spec: MetricSpec) {
  const rnd = seeded(spec.seed);
  const gauss = () => {
    const u = Math.max(1e-9, rnd());
    const v = rnd();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  return Array.from({ length: DAYS }, (_, i) => {
    const dow = i % 7;
    const season = dow >= 5 ? -spec.weekly : spec.weekly * 0.35;
    const expected = (spec.base + spec.trend * i) * (1 + season);
    const spike = spec.spikes.find((s) => s.day === i);
    const noise = Math.max(-1.7, Math.min(1.7, gauss() * 0.62));
    const actual = expected + (spike ? spike.mag : noise) * spec.sigma;
    return { i, expected, actual, z: (actual - expected) / spec.sigma };
  });
}

function rootCause(seed: number, positive: boolean) {
  const rnd = seeded(seed * 97 + 3);
  return DIMENSIONS.map((d) => {
    const weights = d.values.map(() => rnd() ** 2.2);
    const lead = Math.floor(rnd() * d.values.length);
    weights[lead] += 1.4;
    const sum = weights.reduce((a, b) => a + b, 0);
    return {
      dim: d.dim,
      rows: d.values
        .map((v, i) => ({ v, share: (weights[i] / sum) * 100, delta: (positive ? 1 : -1) * (weights[i] / sum) * (18 + rnd() * 30) }))
        .sort((a, b) => b.share - a.share),
    };
  });
}

const dayLabel = (i: number) => {
  const d = new Date(Date.UTC(2026, 9, 13 + i));
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
};

type Operator = 'Drops below band' | 'Rises above band' | 'Leaves band';
const OPERATORS: Operator[] = ['Drops below band', 'Rises above band', 'Leaves band'];

interface Rule {
  id: string;
  metric: MetricKey;
  op: Operator;
  sigma: number;
  enabled: boolean;
  channel: string;
}

interface AnomalyAlertsPageProps {
  onToast: (msg: string) => void;
}

export const AnomalyAlertsPage: React.FC<AnomalyAlertsPageProps> = ({ onToast }) => {
  const [metric, setMetric] = useState<MetricKey>('Signups');
  const [picked, setPicked] = useState<number | null>(18);
  const [hover, setHover] = useState<number | null>(null);

  const [ruleMetric, setRuleMetric] = useState<MetricKey>('Signups');
  const [op, setOp] = useState<Operator>('Drops below band');
  const [sens, setSens] = useState(2);
  const [channel, setChannel] = useState('#growth-alerts');
  const [rules, setRules] = useState<Rule[]>([
    { id: 'r1', metric: 'Query errors', op: 'Rises above band', sigma: 2.5, enabled: true, channel: '#platform-oncall' },
    { id: 'r2', metric: 'Net revenue', op: 'Drops below band', sigma: 3, enabled: true, channel: 'finance@example.com' },
  ]);

  const spec = SPECS[metric];
  const series = useMemo(() => buildSeries(spec), [spec]);
  const anomalies = series.filter((p) => Math.abs(p.z) > 2);

  const fmtV = (v: number) => (spec.unit === 'money' ? `$${fmtNum(v)}` : fmtNum(v));

  // Control chart geometry
  const W = 880;
  const H = 280;
  const L = 52;
  const Rt = 16;
  const T = 16;
  const B = 28;
  const lo = Math.min(...series.map((p) => Math.min(p.actual, p.expected - 2.4 * spec.sigma)));
  const hi = Math.max(...series.map((p) => Math.max(p.actual, p.expected + 2.4 * spec.sigma)));
  const x = (i: number) => L + (i / (DAYS - 1)) * (W - L - Rt);
  const y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const bandPath =
    series.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.expected + 2 * spec.sigma).toFixed(1)}`).join(' ') +
    ' ' +
    [...series].reverse().map((p) => `L${x(p.i).toFixed(1)},${y(p.expected - 2 * spec.sigma).toFixed(1)}`).join(' ') +
    ' Z';
  const expPath = series.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.expected).toFixed(1)}`).join(' ');
  const actPath = series.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.actual).toFixed(1)}`).join(' ');
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => lo + (hi - lo) * f);

  const pickedPoint = picked !== null ? series[picked] : null;
  const pickedIsAnomaly = pickedPoint && Math.abs(pickedPoint.z) > 2;
  const causes = useMemo(
    () => (pickedPoint ? rootCause(spec.seed + pickedPoint.i, pickedPoint.z > 0) : []),
    [pickedPoint, spec.seed],
  );

  // Rule preview (last 30 days)
  const ruleSpec = SPECS[ruleMetric];
  const ruleSeries = useMemo(() => buildSeries(ruleSpec).slice(-30), [ruleSpec]);
  const triggers = ruleSeries.filter((p) =>
    op === 'Drops below band' ? p.z < -sens : op === 'Rises above band' ? p.z > sens : Math.abs(p.z) > sens,
  );
  const noise = triggers.length > 6 ? 'Noisy' : triggers.length > 2 ? 'Balanced' : triggers.length > 0 ? 'Quiet' : 'Silent';
  const PW = 520;
  const PH = 120;
  const zMax = 5.5;
  const px = (i: number) => 8 + (i / 29) * (PW - 16);
  const py = (z: number) => PH / 2 - (Math.max(-zMax, Math.min(zMax, z)) / zMax) * (PH / 2 - 8);

  const saveRule = () => {
    const r: Rule = { id: `r${Date.now()}`, metric: ruleMetric, op, sigma: sens, enabled: true, channel };
    setRules((prev) => [r, ...prev]);
    onToast(`Alert rule saved · ${ruleMetric} ${op.toLowerCase()} ±${sens.toFixed(1)}σ`);
  };

  const pickColor = (z: number) => {
    const good = (z > 0) === spec.goodUp;
    return good ? C.pos : C.neg;
  };

  return (
    <div className="space-y-8">
      <PageHeader title="Anomalies & alerts" subtitle="Expected-range monitoring with root-cause drilldowns and rule previews">
        <Seg options={METRIC_KEYS} value={metric} onChange={(m) => { setMetric(m); setPicked(SPECS[m].spikes[0].day); }} label="Monitored metric" />
      </PageHeader>

      <motion.div variants={staggerContainer} initial="hidden" animate="visible" className="space-y-4">
        <KpiStrip
          items={[
            { label: 'Open anomalies', value: String(anomalies.filter((a) => a.i >= DAYS - 14).length), sub: `${metric} · last 14 days`, delta: { text: 'live', tone: 'flat' } },
            { label: 'Detected (60d)', value: String(anomalies.length), sub: 'outside ±2σ band' },
            { label: 'Active rules', value: String(rules.filter((r) => r.enabled).length), sub: `${rules.length} configured` },
            { label: 'Mean time to detect', value: '14 min', sub: 'vs 41 min last quarter', delta: { text: '-66%', tone: 'pos' } },
          ]}
        />

        <Panel title="Control chart" subtitle={`${metric} · daily actuals vs expected ±2σ band`} flush>
          <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_300px]">
            <div className="overflow-x-auto p-5">
              <svg
                viewBox={`0 0 ${W} ${H}`}
                className="block w-full min-w-[560px]"
                role="img"
                aria-label="Control chart with expected band"
                onMouseLeave={() => setHover(null)}
                onMouseMove={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const sx = ((e.clientX - rect.left) / rect.width) * W;
                  const i = Math.round(((sx - L) / (W - L - Rt)) * (DAYS - 1));
                  setHover(i >= 0 && i < DAYS ? i : null);
                }}
              >
                {yTicks.map((t) => (
                  <g key={t}>
                    <line x1={L} x2={W - Rt} y1={y(t)} y2={y(t)} stroke={C.grid} />
                    <text x={L - 8} y={y(t) + 4} fontSize="10" fill={C.t3} textAnchor="end" className="num">{fmtV(t)}</text>
                  </g>
                ))}
                {[0, 14, 28, 42, 59].map((i) => (
                  <text key={i} x={x(i)} y={H - 8} fontSize="10" fill={C.t3} textAnchor="middle" className="num">{dayLabel(i)}</text>
                ))}
                <path d={bandPath} fill="rgba(124,88,201,0.08)" stroke="none" />
                <path d={expPath} fill="none" stroke={C.t3} strokeDasharray="3 3" strokeWidth={1} />
                <motion.path
                  key={metric}
                  d={actPath}
                  fill="none"
                  stroke={C.t1}
                  strokeWidth={1.5}
                  strokeLinejoin="round"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                />
                {hover !== null && (
                  <g pointerEvents="none">
                    <line x1={x(hover)} x2={x(hover)} y1={T} y2={H - B} stroke={C.borderStrong} />
                    <circle cx={x(hover)} cy={y(series[hover].actual)} r={3} fill={C.t1} />
                    <text x={Math.min(x(hover) + 8, W - 140)} y={T + 12} fontSize="11" fill={C.t1} className="num">
                      {dayLabel(hover)} · {fmtV(series[hover].actual)} ({series[hover].z >= 0 ? '+' : ''}{series[hover].z.toFixed(1)}σ)
                    </text>
                  </g>
                )}
                {anomalies.map((a) => {
                  const sel = picked === a.i;
                  return (
                    <g key={a.i} onClick={() => setPicked(a.i)} style={{ cursor: 'pointer' }} role="button" aria-label={`Anomaly on ${dayLabel(a.i)}`}>
                      <circle cx={x(a.i)} cy={y(a.actual)} r={12} fill="transparent" />
                      {sel && <circle cx={x(a.i)} cy={y(a.actual)} r={9} fill="none" stroke={pickColor(a.z)} strokeOpacity={0.5} />}
                      <circle cx={x(a.i)} cy={y(a.actual)} r={5} fill={pickColor(a.z)} stroke="#FFFFFF" strokeWidth={2} />
                    </g>
                  );
                })}
              </svg>
              <div className="mt-3 flex flex-wrap items-center gap-4 text-[12px] text-[var(--text-3)]">
                <span className="flex items-center gap-2"><span className="h-px w-4 bg-[var(--text-1)]" />Actual</span>
                <span className="flex items-center gap-2"><span className="h-px w-4 border-t border-dashed border-[var(--text-3)]" />Expected</span>
                <span className="flex items-center gap-2"><span className="h-2 w-4 rounded-[2px] bg-[rgba(124,88,201,0.16)]" />±2σ band</span>
                <span className="flex items-center gap-2"><span className="dot" style={{ backgroundColor: C.neg }} />Click a marker for root cause</span>
              </div>
            </div>

            <div className="border-t border-[var(--border)] p-5 xl:border-t-0 xl:border-l">
              <AnimatePresence mode="wait">
                {pickedPoint && pickedIsAnomaly ? (
                  <motion.div
                    key={`${metric}-${pickedPoint.i}`}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                    className="space-y-4"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[12px] text-[var(--text-3)]">{dayLabel(pickedPoint.i)}</span>
                        <span className={`delta ${(pickedPoint.z > 0) === spec.goodUp ? 'delta-pos' : 'delta-neg'}`}>
                          {pickedPoint.z > 0 ? '+' : ''}{pickedPoint.z.toFixed(1)}σ
                        </span>
                      </div>
                      <div className="num mt-1 text-[24px] leading-[30px] font-semibold tracking-[-0.02em] text-[var(--text-1)]">
                        {fmtV(pickedPoint.actual)}
                      </div>
                      <div className="num text-[12px] text-[var(--text-3)]">
                        expected {fmtV(pickedPoint.expected)} · {(((pickedPoint.actual - pickedPoint.expected) / pickedPoint.expected) * 100).toFixed(1)}%
                      </div>
                    </div>
                    {causes.map((c) => (
                      <div key={c.dim}>
                        <div className="mb-1 flex items-center justify-between text-[12px] text-[var(--text-3)]">
                          <span>{c.dim}</span>
                          <span>contribution</span>
                        </div>
                        {c.rows.slice(0, 3).map((r, i) => (
                          <div key={r.v} className="bar-row h-7 px-2">
                            <span className="bar-fill" style={{ width: `${r.share}%`, background: i === 0 ? 'rgba(124,88,201,0.16)' : undefined }} />
                            <span className={i === 0 ? 'text-[var(--text-1)]' : 'text-[var(--text-2)]'}>{r.v}</span>
                            <span className="num text-[12px] text-[var(--text-2)]">{r.share.toFixed(0)}%</span>
                          </div>
                        ))}
                      </div>
                    ))}
                    <button type="button" className="btn btn-sm btn-outline w-full" onClick={() => onToast(`Incident note filed · ${metric} ${dayLabel(pickedPoint.i)}`)}>
                      File incident note
                    </button>
                  </motion.div>
                ) : (
                  <motion.div key="none" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="py-10 text-center">
                    <div className="text-[15px] font-medium text-[var(--text-1)]">No anomaly selected</div>
                    <div className="mt-1 text-[13px] text-[var(--text-3)]">Click a marker outside the band</div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </Panel>

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <Panel title="Alert rule builder" subtitle="Live preview against the last 30 days">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="block">
                <span className="mb-1.5 block text-[12px] text-[var(--text-3)]">Metric</span>
                <select value={ruleMetric} onChange={(e) => setRuleMetric(e.target.value as MetricKey)} className="input w-full">
                  {METRIC_KEYS.map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </label>
              <label className="block">
                <span className="mb-1.5 block text-[12px] text-[var(--text-3)]">Condition</span>
                <select value={op} onChange={(e) => setOp(e.target.value as Operator)} className="input w-full">
                  {OPERATORS.map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              </label>
              <label className="block">
                <span className="mb-1.5 block text-[12px] text-[var(--text-3)]">Notify</span>
                <input value={channel} onChange={(e) => setChannel(e.target.value)} className="input w-full" aria-label="Notification destination" />
              </label>
            </div>
            <div className="mt-5">
              <Slider label="Sensitivity threshold" value={sens} min={1} max={4} step={0.1} display={`±${sens.toFixed(1)}σ`} onChange={setSens} hint="Lower thresholds catch more, but alert more often" />
            </div>

            <div className="mt-5 rounded-md border border-[var(--border)] bg-[var(--sunken)] p-4">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-[12px] text-[var(--text-3)]">Historical triggers · 30 days</span>
                <span className="flex items-center gap-2">
                  <span className="num text-[13px] font-medium text-[var(--text-1)]">{triggers.length}</span>
                  <span className={`tag ${noise === 'Noisy' ? 'text-[var(--warn)]' : ''}`}>{noise}</span>
                </span>
              </div>
              <svg viewBox={`0 0 ${PW} ${PH}`} className="block w-full" role="img" aria-label="Rule trigger preview">
                <rect x={8} y={py(sens)} width={PW - 16} height={py(-sens) - py(sens)} fill="rgba(124,88,201,0.06)" />
                {(op !== 'Drops below band') && <line x1={8} x2={PW - 8} y1={py(sens)} y2={py(sens)} stroke={C.accent} strokeDasharray="3 3" strokeOpacity={0.7} />}
                {(op !== 'Rises above band') && <line x1={8} x2={PW - 8} y1={py(-sens)} y2={py(-sens)} stroke={C.accent} strokeDasharray="3 3" strokeOpacity={0.7} />}
                <line x1={8} x2={PW - 8} y1={PH / 2} y2={PH / 2} stroke={C.grid} />
                {ruleSeries.map((p, i) => {
                  const hit = triggers.includes(p);
                  return (
                    <g key={p.i}>
                      <line x1={px(i)} x2={px(i)} y1={PH / 2} y2={py(p.z)} stroke={hit ? C.warn : C.t4} strokeWidth={hit ? 3 : 2} strokeLinecap="round" />
                      {hit && <circle cx={px(i)} cy={py(p.z)} r={3} fill={C.warn} />}
                    </g>
                  );
                })}
              </svg>
              <div className="mt-1 flex justify-between text-[11px] text-[var(--text-4)] num">
                <span>{dayLabel(30)}</span>
                <span>{dayLabel(59)}</span>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <span className="text-[12px] text-[var(--text-3)]">
                ≈ <span className="num text-[var(--text-1)]">{((triggers.length / 30) * 7).toFixed(1)}</span> alerts per week to{' '}
                <span className="text-[var(--text-2)]">{channel || '—'}</span>
              </span>
              <button type="button" className="btn btn-primary" onClick={saveRule} disabled={!channel.trim()}>
                <BellPlus className="h-4 w-4" {...ICON} />
                Save rule
              </button>
            </div>
          </Panel>

          <Panel title="Rules" subtitle={`${rules.length} configured`} flush>
            <ul>
              <AnimatePresence initial={false}>
                {rules.map((r) => (
                  <motion.li
                    key={r.id}
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="row seam-b flex items-center justify-between gap-3 px-5 py-3 last:border-b-0"
                  >
                    <span className="flex min-w-0 items-start gap-3">
                      <BellRing className={`mt-0.5 h-4 w-4 shrink-0 ${r.enabled ? 'text-[var(--text-1)]' : 'text-[var(--text-4)]'}`} {...ICON} />
                      <span className="min-w-0">
                        <span className={`block truncate text-[13px] ${r.enabled ? 'text-[var(--text-1)]' : 'text-[var(--text-3)]'}`}>
                          {r.metric} {r.op.toLowerCase()}
                        </span>
                        <span className="num block truncate text-[12px] text-[var(--text-3)]">±{r.sigma.toFixed(1)}σ · {r.channel}</span>
                      </span>
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={r.enabled}
                      aria-label={`Toggle ${r.metric} rule`}
                      onClick={() => setRules((prev) => prev.map((x) => (x.id === r.id ? { ...x, enabled: !x.enabled } : x)))}
                      className={`relative h-[18px] w-8 shrink-0 rounded-full transition-colors ${r.enabled ? 'bg-[var(--text-1)]' : 'bg-[var(--border-strong)]'}`}
                    >
                      <motion.span
                        className="absolute top-[3px] grid h-3 w-3 place-items-center rounded-full bg-white"
                        animate={{ left: r.enabled ? 17 : 3 }}
                        transition={{ type: 'spring', stiffness: 520, damping: 34 }}
                      >
                        {r.enabled && <Check className="h-2 w-2 text-[var(--text-1)]" strokeWidth={3} />}
                      </motion.span>
                    </button>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          </Panel>
        </div>
      </motion.div>
    </div>
  );
};
