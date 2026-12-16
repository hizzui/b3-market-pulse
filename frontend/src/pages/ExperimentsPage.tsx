import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Check, ChevronLeft, ChevronRight, FlaskConical, Pause, Rocket } from 'lucide-react';
import { staggerContainer, staggerItem } from '../motion';
import { C, ICON, KpiStrip, PageHeader, Panel, Seg, Slider, fmtNum } from '../components/PageKit';

interface Variant {
  id: string;
  name: string;
  /** relative lift in % vs control */
  lift: number;
  /** standard error of lift in % points */
  se: number;
  users: number;
  conv: number;
}

interface Experiment {
  id: string;
  name: string;
  hypothesis: string;
  metric: string;
  status: 'Running' | 'Ready' | 'Paused';
  day: number;
  plannedDays: number;
  control: { users: number; conv: number };
  variants: Variant[];
}

const EXPERIMENTS: Experiment[] = [
  {
    id: 'exp-onb',
    name: 'Guided onboarding checklist',
    hypothesis: 'A 4-step checklist lifts week-1 activation',
    metric: 'Week-1 activation',
    status: 'Ready',
    day: 21,
    plannedDays: 21,
    control: { users: 18420, conv: 31.2 },
    variants: [
      { id: 'b', name: 'B · 4-step checklist', lift: 7.8, se: 2.1, users: 18388, conv: 33.6 },
      { id: 'c', name: 'C · Checklist + video', lift: 5.1, se: 2.3, users: 18402, conv: 32.8 },
      { id: 'd', name: 'D · Progress ring only', lift: 1.4, se: 2.2, users: 18371, conv: 31.6 },
    ],
  },
  {
    id: 'exp-price',
    name: 'Annual plan default toggle',
    hypothesis: 'Defaulting to annual billing raises paid ARPU',
    metric: 'Paid conversion',
    status: 'Running',
    day: 12,
    plannedDays: 28,
    control: { users: 9240, conv: 4.6 },
    variants: [
      { id: 'b', name: 'B · Annual default', lift: -3.2, se: 4.1, users: 9218, conv: 4.45 },
      { id: 'c', name: 'C · Annual + 2 months free', lift: 9.6, se: 4.4, users: 9233, conv: 5.04 },
    ],
  },
  {
    id: 'exp-inv',
    name: 'Teammate invite nudge',
    hypothesis: 'An in-query nudge increases seats per workspace',
    metric: 'Invites per workspace',
    status: 'Paused',
    day: 9,
    plannedDays: 18,
    control: { users: 6120, conv: 12.4 },
    variants: [
      { id: 'b', name: 'B · Inline nudge', lift: -6.8, se: 2.4, users: 6131, conv: 11.56 },
      { id: 'c', name: 'C · Modal after 3rd query', lift: 2.9, se: 2.6, users: 6098, conv: 12.76 },
      { id: 'd', name: 'D · Sidebar banner', lift: 0.6, se: 2.5, users: 6104, conv: 12.47 },
    ],
  },
];

const CONF_LEVELS = ['90%', '95%', '99%'] as const;
type Conf = (typeof CONF_LEVELS)[number];
const Z: Record<Conf, number> = { '90%': 1.645, '95%': 1.96, '99%': 2.576 };

const ROLLOUT = [
  { pct: 1, label: 'Canary', guard: 'Error rate < 0.2%' },
  { pct: 5, label: 'Early', guard: 'p95 latency stable' },
  { pct: 25, label: 'Ramp', guard: 'No guardrail regressions' },
  { pct: 50, label: 'Half', guard: 'Revenue per user ≥ control' },
  { pct: 100, label: 'General', guard: 'Holdout retained at 2%' },
];

function erf(x: number) {
  // Abramowitz–Stegun 7.1.26
  const s = Math.sign(x);
  const a = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * a);
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-a * a);
  return s * y;
}
const pValue = (z: number) => 2 * (1 - 0.5 * (1 + erf(Math.abs(z) / Math.SQRT2)));

const sampleSizePerArm = (p: number, mdeRel: number, zAlpha = 1.96, zBeta = 0.8416) => {
  const p2 = p * (1 + mdeRel);
  const d = p2 - p;
  if (d <= 0) return Infinity;
  return Math.ceil(((zAlpha + zBeta) ** 2 * (p * (1 - p) + p2 * (1 - p2))) / (d * d));
};

interface ExperimentsPageProps {
  onToast: (msg: string) => void;
}

export const ExperimentsPage: React.FC<ExperimentsPageProps> = ({ onToast }) => {
  const [expId, setExpId] = useState(EXPERIMENTS[0].id);
  const [conf, setConf] = useState<Conf>('95%');
  const [hoverRow, setHoverRow] = useState<string | null>(null);

  const [baseline, setBaseline] = useState(4.6);
  const [mde, setMde] = useState(8);
  const [traffic, setTraffic] = useState(6000);
  const [arms, setArms] = useState<'2' | '3' | '4'>('2');

  const [step, setStep] = useState(1);

  const exp = EXPERIMENTS.find((e) => e.id === expId) ?? EXPERIMENTS[0];
  const z = Z[conf];

  const rows = useMemo(
    () =>
      exp.variants.map((v) => {
        const lo = v.lift - z * v.se;
        const hi = v.lift + z * v.se;
        const sig = lo > 0 ? 'win' : hi < 0 ? 'loss' : 'flat';
        return { ...v, lo, hi, sig, p: pValue(v.lift / v.se) };
      }),
    [exp, z],
  );

  const domain = useMemo(() => {
    const lo = Math.min(-4, ...rows.map((r) => r.lo));
    const hi = Math.max(4, ...rows.map((r) => r.hi));
    return [Math.floor(lo / 2) * 2 - 2, Math.ceil(hi / 2) * 2 + 2] as const;
  }, [rows]);

  // Forest plot geometry
  const W = 760;
  const LBL = 200;
  const R = 120;
  const rowH = 44;
  const top = 28;
  const plotW = W - LBL - R;
  const H = top + (rows.length + 1) * rowH + 30;
  const xs = (v: number) => LBL + ((v - domain[0]) / (domain[1] - domain[0])) * plotW;
  const ticks: number[] = [];
  const tickStep = domain[1] - domain[0] > 24 ? 4 : 2;
  for (let t = Math.ceil(domain[0] / tickStep) * tickStep; t <= domain[1]; t += tickStep) ticks.push(t);

  // Calculator
  const p = baseline / 100;
  const nArm = sampleSizePerArm(p, mde / 100);
  const nArms = Number(arms);
  const days = Math.ceil((nArm * nArms) / traffic);
  const curve = useMemo(() => {
    const pts: { m: number; d: number }[] = [];
    for (let m = 2; m <= 30; m += 1) {
      pts.push({ m, d: Math.ceil((sampleSizePerArm(p, m / 100) * nArms) / traffic) });
    }
    return pts;
  }, [p, nArms, traffic]);
  const CW = 520;
  const CH = 150;
  const cMax = Math.min(120, Math.max(...curve.map((c) => c.d)));
  const cx = (m: number) => 36 + ((m - 2) / 28) * (CW - 48);
  const cy = (d: number) => 12 + (1 - Math.min(d, cMax) / cMax) * (CH - 36);
  const curvePath = curve.map((c, i) => `${i ? 'L' : 'M'}${cx(c.m).toFixed(1)},${cy(c.d).toFixed(1)}`).join(' ');

  const winners = EXPERIMENTS.reduce(
    (acc, e) => acc + e.variants.filter((v) => v.lift - 1.96 * v.se > 0).length,
    0,
  );
  const exposed = EXPERIMENTS.reduce(
    (acc, e) => acc + e.control.users + e.variants.reduce((s, v) => s + v.users, 0),
    0,
  );

  const best = [...rows].sort((a, b) => b.lift - a.lift)[0];

  return (
    <div className="space-y-8">
      <PageHeader
        title="Experiments"
        subtitle="Confidence intervals, power planning and staged rollouts for every live test"
      >
        <button
          type="button"
          className="btn btn-outline"
          onClick={() => onToast(`Experiment brief drafted · ${exp.name}`)}
        >
          <FlaskConical className="h-4 w-4" {...ICON} />
          <span>New experiment</span>
        </button>
      </PageHeader>

      <motion.div variants={staggerContainer} initial="hidden" animate="visible" className="space-y-4">
        <KpiStrip
          items={[
            { label: 'Active experiments', value: String(EXPERIMENTS.length), sub: '1 ready to ship', delta: { text: '+1', tone: 'pos' } },
            { label: 'Exposed accounts', value: fmtNum(exposed), sub: 'last 28 days' },
            { label: 'Significant winners', value: String(winners), sub: 'at 95% confidence', delta: { text: `${winners}/8`, tone: 'flat' } },
            { label: 'Median runtime', value: '18 days', sub: 'vs 23 days last quarter', delta: { text: '-22%', tone: 'pos' } },
          ]}
        />

        {/* Experiment selector list */}
        <motion.section variants={staggerItem} className="matrix">
          <div className="grid grid-cols-1 md:grid-cols-3">
            {EXPERIMENTS.map((e, i) => {
              const active = e.id === expId;
              return (
                <button
                  key={e.id}
                  type="button"
                  onClick={() => setExpId(e.id)}
                  className={`relative flex flex-col items-start gap-1 p-5 text-left transition-colors ${
                    i < EXPERIMENTS.length - 1 ? 'border-b md:border-b-0 md:border-r' : ''
                  } border-[var(--border)] ${active ? '' : 'hover:bg-[var(--hover)]'}`}
                >
                  {active && (
                    <motion.span
                      layoutId="exp-select"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      className="absolute inset-0 bg-[var(--active)]"
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative flex w-full items-center justify-between gap-2">
                    <span className="truncate text-[14px] font-medium text-[var(--text-1)]">{e.name}</span>
                    <span className="tag shrink-0">
                      <span
                        className="dot"
                        style={{
                          backgroundColor:
                            e.status === 'Ready' ? C.pos : e.status === 'Running' ? C.accent : C.t3,
                        }}
                      />
                      {e.status}
                    </span>
                  </span>
                  <span className="relative truncate text-[12px] text-[var(--text-3)]">{e.hypothesis}</span>
                  <span className="relative mt-2 flex w-full items-center gap-3">
                    <span className="h-[2px] flex-1 overflow-hidden rounded-full bg-[var(--border-strong)]">
                      <span
                        className="block h-full bg-[var(--text-1)]"
                        style={{ width: `${(e.day / e.plannedDays) * 100}%` }}
                      />
                    </span>
                    <span className="num text-[12px] text-[var(--text-3)]">
                      Day {e.day}/{e.plannedDays}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </motion.section>

        {/* Forest plot */}
        <Panel
          title="Lift vs control"
          subtitle={`${exp.metric} · relative lift with ${conf} confidence intervals`}
          flush
          actions={<Seg options={CONF_LEVELS} value={conf} onChange={setConf} label="Confidence level" />}
        >
          <div className="overflow-x-auto">
            <svg viewBox={`0 0 ${W} ${H}`} className="block w-full min-w-[640px]" role="img" aria-label="Confidence interval forest plot">
              {/* grid + ticks */}
              {ticks.map((t) => (
                <g key={t}>
                  <line x1={xs(t)} x2={xs(t)} y1={top - 6} y2={H - 28} stroke={C.grid} />
                  <text x={xs(t)} y={H - 10} textAnchor="middle" fontSize="11" fill={C.t3} className="num">
                    {t > 0 ? '+' : ''}
                    {t}%
                  </text>
                </g>
              ))}
              {/* column headers */}
              <text x={20} y={16} fontSize="11" fill={C.t3}>Arm</text>
              <text x={W - 20} y={16} fontSize="11" fill={C.t3} textAnchor="end">Lift · p-value</text>
              {/* zero line */}
              <line x1={xs(0)} x2={xs(0)} y1={top - 6} y2={H - 28} stroke={C.t2} strokeDasharray="3 3" />
              <text x={xs(0) + 4} y={top - 10} fontSize="10" fill={C.t2}>no effect</text>

              {/* control row */}
              <g>
                <line x1={0} x2={W} y1={top + rowH} y2={top + rowH} stroke={C.border} />
                <text x={20} y={top + rowH / 2 + 4} fontSize="13" fill={C.t2}>A · Control</text>
                <rect x={xs(0) - 4} y={top + rowH / 2 - 4} width={8} height={8} fill={C.t3} transform={`rotate(45 ${xs(0)} ${top + rowH / 2})`} />
                <text x={W - 20} y={top + rowH / 2 + 4} fontSize="12" fill={C.t3} textAnchor="end" className="num">
                  {exp.control.conv}% baseline
                </text>
              </g>

              {rows.map((r, i) => {
                const y = top + rowH * (i + 1) + rowH / 2;
                const color = r.sig === 'win' ? C.pos : r.sig === 'loss' ? C.neg : C.t2;
                const dim = hoverRow && hoverRow !== r.id;
                return (
                  <g
                    key={r.id}
                    onMouseEnter={() => setHoverRow(r.id)}
                    onMouseLeave={() => setHoverRow(null)}
                    style={{ opacity: dim ? 0.35 : 1, transition: 'opacity 120ms ease' }}
                  >
                    <rect x={0} y={y - rowH / 2} width={W} height={rowH} fill={hoverRow === r.id ? 'rgba(27,20,51,0.025)' : 'transparent'} />
                    <line x1={0} x2={W} y1={y + rowH / 2} y2={y + rowH / 2} stroke={C.border} />
                    <text x={20} y={y + 4} fontSize="13" fill={C.t1}>{r.name}</text>
                    <motion.line
                      initial={false}
                      animate={{ x1: xs(r.lo), x2: xs(r.hi) }}
                      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                      y1={y}
                      y2={y}
                      stroke={color}
                      strokeWidth={1.5}
                    />
                    <motion.line initial={false} animate={{ x1: xs(r.lo), x2: xs(r.lo) }} transition={{ duration: 0.3 }} y1={y - 6} y2={y + 6} stroke={color} strokeWidth={1.5} />
                    <motion.line initial={false} animate={{ x1: xs(r.hi), x2: xs(r.hi) }} transition={{ duration: 0.3 }} y1={y - 6} y2={y + 6} stroke={color} strokeWidth={1.5} />
                    <circle
                      cx={xs(r.lift)}
                      cy={y}
                      r={5}
                      fill={r.sig === 'flat' ? '#FFFFFF' : color}
                      stroke={color}
                      strokeWidth={1.5}
                    />
                    {hoverRow === r.id && (
                      <text x={xs(r.lift)} y={y - 11} fontSize="11" fill={C.t1} textAnchor="middle" className="num">
                        [{r.lo.toFixed(1)}, {r.hi.toFixed(1)}]
                      </text>
                    )}
                    <text x={W - 64} y={y + 4} fontSize="13" fill={color} textAnchor="end" className="num">
                      {r.lift > 0 ? '+' : ''}
                      {r.lift.toFixed(1)}%
                    </text>
                    <text x={W - 20} y={y + 4} fontSize="12" fill={C.t3} textAnchor="end" className="num">
                      {r.p < 0.001 ? '<.001' : r.p.toFixed(3).replace(/^0/, '')}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] px-5 py-3 text-[12px] text-[var(--text-3)]">
            <span className="flex flex-wrap items-center gap-4">
              <span className="flex items-center gap-2"><span className="dot" style={{ backgroundColor: C.pos }} />Significant lift</span>
              <span className="flex items-center gap-2"><span className="dot" style={{ backgroundColor: C.neg }} />Significant drop</span>
              <span className="flex items-center gap-2"><span className="dot border border-[var(--text-2)]" />Inconclusive</span>
            </span>
            <span>
              Leading arm{' '}
              <span className="text-[var(--text-1)]">{best.name}</span>
              {best.sig === 'win' ? ' clears significance' : ' has not cleared significance yet'}
            </span>
          </div>
        </Panel>

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          {/* Calculator */}
          <Panel title="Sample-size planner" subtitle="Two-sided test · 80% power">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
              <div className="space-y-5">
                <Slider label="Baseline conversion" value={baseline} min={0.5} max={40} step={0.1} display={`${baseline.toFixed(1)}%`} onChange={setBaseline} />
                <Slider label="Minimum detectable effect" value={mde} min={2} max={30} step={1} display={`${mde}% rel.`} onChange={setMde} />
                <Slider label="Daily eligible traffic" value={traffic} min={500} max={50000} step={500} display={fmtNum(traffic)} onChange={setTraffic} />
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[12px] text-[var(--text-3)]">Arms incl. control</span>
                  <Seg options={['2', '3', '4'] as const} value={arms} onChange={setArms} label="Number of arms" />
                </div>
              </div>
              <div>
                <div className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-[var(--border)] bg-[var(--border)]">
                  <div className="bg-[var(--panel)] p-4">
                    <div className="text-[12px] text-[var(--text-3)]">Days to significance</div>
                    <div className="num mt-1 text-[24px] leading-[30px] font-semibold tracking-[-0.02em] text-[var(--text-1)]">
                      {Number.isFinite(days) ? days : '—'}
                    </div>
                    <div className={`text-[12px] ${days > 42 ? 'text-[var(--warn)]' : 'text-[var(--text-3)]'}`}>
                      {days > 42 ? 'Exceeds 6-week window' : 'Within 6-week window'}
                    </div>
                  </div>
                  <div className="bg-[var(--panel)] p-4">
                    <div className="text-[12px] text-[var(--text-3)]">Accounts per arm</div>
                    <div className="num mt-1 text-[24px] leading-[30px] font-semibold tracking-[-0.02em] text-[var(--text-1)]">
                      {fmtNum(nArm)}
                    </div>
                    <div className="num text-[12px] text-[var(--text-3)]">
                      {(p * 100).toFixed(1)}% → {(p * (1 + mde / 100) * 100).toFixed(2)}%
                    </div>
                  </div>
                </div>
                <svg viewBox={`0 0 ${CW} ${CH}`} className="mt-4 block w-full" role="img" aria-label="Days required by minimum detectable effect">
                  {[0, 0.5, 1].map((f) => (
                    <g key={f}>
                      <line x1={36} x2={CW - 12} y1={cy(cMax * f)} y2={cy(cMax * f)} stroke={C.grid} />
                      <text x={30} y={cy(cMax * f) + 4} fontSize="10" fill={C.t3} textAnchor="end" className="num">
                        {Math.round(cMax * f)}d
                      </text>
                    </g>
                  ))}
                  {[2, 10, 20, 30].map((m) => (
                    <text key={m} x={cx(m)} y={CH - 6} fontSize="10" fill={C.t3} textAnchor="middle" className="num">
                      {m}%
                    </text>
                  ))}
                  <line x1={36} x2={CW - 12} y1={cy(42)} y2={cy(42)} stroke={C.warn} strokeDasharray="3 3" opacity={cMax >= 42 ? 0.7 : 0} />
                  <path d={curvePath} fill="none" stroke={C.accent} strokeWidth={1.5} />
                  <line x1={cx(mde)} x2={cx(mde)} y1={12} y2={CH - 24} stroke={C.t3} strokeDasharray="2 3" />
                  <circle cx={cx(mde)} cy={cy(days)} r={4} fill={C.accent} stroke="#FFFFFF" strokeWidth={2} />
                </svg>
              </div>
            </div>
          </Panel>

          {/* Rollout stepper */}
          <Panel
            title="Staged rollout"
            subtitle={EXPERIMENTS[0].name}
            actions={
              <span className="tag">
                <span className="dot" style={{ backgroundColor: C.accent }} />
                <span className="num">{ROLLOUT[step].pct}%</span> traffic
              </span>
            }
          >
            <ol className="relative space-y-0">
              {ROLLOUT.map((s, i) => {
                const done = i < step;
                const current = i === step;
                return (
                  <li key={s.pct} className="relative flex gap-4 pb-5 last:pb-0">
                    {i < ROLLOUT.length - 1 && (
                      <span className="absolute top-6 left-[11px] h-[calc(100%-20px)] w-px bg-[var(--border-strong)]">
                        <motion.span
                          className="block w-full bg-[var(--text-1)]"
                          initial={false}
                          animate={{ height: done ? '100%' : '0%' }}
                          transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                        />
                      </span>
                    )}
                    <span
                      className={`relative z-10 grid h-6 w-6 shrink-0 place-items-center rounded-full border text-[11px] font-semibold num ${
                        done
                          ? 'border-[var(--text-1)] bg-[var(--text-1)] text-white'
                          : current
                            ? 'border-[var(--accent)] text-[var(--accent)]'
                            : 'border-[var(--border-strong)] text-[var(--text-3)]'
                      }`}
                    >
                      {done ? <Check className="h-3 w-3" strokeWidth={2.5} /> : i + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className={`text-[13px] font-medium ${current || done ? 'text-[var(--text-1)]' : 'text-[var(--text-3)]'}`}>
                          {s.label}
                        </span>
                        <span className="num text-[12px] text-[var(--text-3)]">{s.pct}%</span>
                      </div>
                      <div className="text-[12px] text-[var(--text-3)]">
                        {done ? 'Guardrail passed · ' : current ? 'Monitoring · ' : ''}
                        {s.guard}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
            <div className="mt-5 flex items-center justify-between gap-2 border-t border-[var(--border)] pt-4">
              <button type="button" className="btn btn-sm btn-ghost" disabled={step === 0} onClick={() => setStep((s) => Math.max(0, s - 1))}>
                <ChevronLeft className="h-3.5 w-3.5" {...ICON} />
                Roll back
              </button>
              <div className="flex items-center gap-1">
                <button type="button" className="btn btn-sm btn-ghost" onClick={() => onToast('Rollout paused · traffic frozen')}>
                  <Pause className="h-3.5 w-3.5" {...ICON} />
                  Pause
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  disabled={step === ROLLOUT.length - 1}
                  onClick={() => {
                    const next = Math.min(ROLLOUT.length - 1, step + 1);
                    setStep(next);
                    onToast(`Ramped to ${ROLLOUT[next].pct}% · ${ROLLOUT[next].label}`);
                  }}
                >
                  {step === ROLLOUT.length - 2 ? <Rocket className="h-3.5 w-3.5" {...ICON} /> : null}
                  {step === ROLLOUT.length - 1 ? 'Fully shipped' : `Ramp to ${ROLLOUT[Math.min(ROLLOUT.length - 1, step + 1)].pct}%`}
                  {step < ROLLOUT.length - 2 && <ChevronRight className="h-3.5 w-3.5" {...ICON} />}
                </button>
              </div>
            </div>
          </Panel>
        </div>
      </motion.div>
    </div>
  );
};
