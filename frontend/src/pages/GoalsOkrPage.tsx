import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, RotateCcw } from 'lucide-react';
import { staggerContainer, staggerItem } from '../motion';
import { C, ICON, PageHeader, Panel, Slider, fmtMoney, fmtNum } from '../components/PageKit';

const WEEKS = 13;
const CURRENT_WEEK = 8; // weeks completed
const START_ARR = 36_000_000;
const TARGET_NET_NEW = 12_000_000;
const ACTUAL_WEEKLY = [0.71, 0.84, 0.93, 0.88, 1.02, 0.97, 1.08, 1.12].map((m) => m * 1_000_000);

const BASE = { traffic: 42000, conv: 1.1, arpu: 186 };

interface Gauge {
  label: string;
  value: number;
  target: number;
  fmt: (v: number) => string;
  expected: number; // fraction of target expected by today
}

interface KeyResult {
  name: string;
  progress: number;
  current: string;
  target: string;
}

interface Objective {
  id: string;
  title: string;
  owner: string;
  status: 'On track' | 'At risk' | 'Off track';
  krs: KeyResult[];
}

const OBJECTIVES: Objective[] = [
  {
    id: 'o1',
    title: 'Make self-serve the default path to paid',
    owner: 'Priya Raman',
    status: 'On track',
    krs: [
      { name: 'Self-serve share of new ARR', progress: 0.74, current: '52%', target: '60%' },
      { name: 'Trial → paid conversion', progress: 0.81, current: '14.6%', target: '16%' },
      { name: 'Median time to first dashboard', progress: 0.66, current: '9m 40s', target: '6m' },
    ],
  },
  {
    id: 'o2',
    title: 'Expand within our largest workspaces',
    owner: 'Marcus Ellery',
    status: 'At risk',
    krs: [
      { name: 'Net revenue retention', progress: 0.58, current: '112%', target: '118%' },
      { name: 'Seats per enterprise workspace', progress: 0.49, current: '84', target: '110' },
    ],
  },
  {
    id: 'o3',
    title: 'Earn trust in every number we ship',
    owner: 'Lena Okafor',
    status: 'On track',
    krs: [
      { name: 'Governed metrics coverage', progress: 0.9, current: '45 / 50', target: '50' },
      { name: 'Data freshness SLO met', progress: 0.97, current: '99.4%', target: '99.5%' },
    ],
  },
  {
    id: 'o4',
    title: 'Lower the cost to acquire a customer',
    owner: 'Tomás Avila',
    status: 'Off track',
    krs: [
      { name: 'Blended CAC', progress: 0.32, current: '$1.42K', target: '$1.10K' },
      { name: 'Paid search payback', progress: 0.41, current: '13.1 mo', target: '10 mo' },
    ],
  },
];

const STATUS_COLOR: Record<Objective['status'], string> = {
  'On track': C.pos,
  'At risk': C.warn,
  'Off track': C.neg,
};

/** 240° arc gauge */
const ArcGauge: React.FC<Gauge & { projected?: number }> = ({ label, value, target, fmt, expected, projected }) => {
  const R = 46;
  const cx = 60;
  const cy = 58;
  const sweep = 240;
  const start = -210;
  const pct = Math.min(1.2, value / target);
  const polar = (deg: number, r = R) => {
    const a = (deg * Math.PI) / 180;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as const;
  };
  const arc = (from: number, to: number) => {
    const [x0, y0] = polar(from);
    const [x1, y1] = polar(to);
    const large = to - from > 180 ? 1 : 0;
    return `M${x0.toFixed(2)},${y0.toFixed(2)} A${R},${R} 0 ${large} 1 ${x1.toFixed(2)},${y1.toFixed(2)}`;
  };
  const len = (Math.PI * 2 * R * sweep) / 360;
  const ahead = pct >= expected;
  const tick = (f: number, color: string, w = 1.5) => {
    const d = start + sweep * Math.min(1, f);
    const [a0, b0] = polar(d, R - 7);
    const [a1, b1] = polar(d, R + 7);
    return <line x1={a0} y1={b0} x2={a1} y2={b1} stroke={color} strokeWidth={w} strokeLinecap="round" />;
  };
  return (
    <div className="flex flex-col items-center p-5">
      <svg viewBox="0 0 120 100" className="h-[112px] w-[134px]" role="img" aria-label={`${label} ${Math.round(pct * 100)}% of target`}>
        <path d={arc(start, start + sweep)} fill="none" stroke="rgba(27,20,51,0.08)" strokeWidth={6} strokeLinecap="round" />
        <motion.path
          d={arc(start, start + sweep)}
          fill="none"
          stroke={ahead ? C.t1 : C.warn}
          strokeWidth={6}
          strokeLinecap="round"
          strokeDasharray={len}
          initial={{ strokeDashoffset: len }}
          animate={{ strokeDashoffset: len * (1 - Math.min(1, pct)) }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
        />
        {tick(expected, C.accent)}
        {projected !== undefined && tick(projected, C.t3, 1)}
        <text x={cx} y={cy + 2} textAnchor="middle" fontSize="18" fontWeight={600} fill={C.t1} className="num">
          {Math.round(pct * 100)}%
        </text>
        <text x={cx} y={cy + 16} textAnchor="middle" fontSize="9" fill={C.t3}>
          of target
        </text>
      </svg>
      <div className="mt-1 text-center">
        <div className="text-[13px] text-[var(--text-2)]">{label}</div>
        <div className="num text-[12px] text-[var(--text-3)]">
          {fmt(value)} / {fmt(target)}
        </div>
      </div>
    </div>
  );
};

interface GoalsOkrPageProps {
  onToast: (msg: string) => void;
}

export const GoalsOkrPage: React.FC<GoalsOkrPageProps> = ({ onToast }) => {
  const [traffic, setTraffic] = useState(BASE.traffic);
  const [conv, setConv] = useState(BASE.conv);
  const [arpu, setArpu] = useState(BASE.arpu);
  const [open, setOpen] = useState<string | null>('o2');
  const [hoverWeek, setHoverWeek] = useState<number | null>(null);

  const weeklyNew = traffic * (conv / 100) * arpu * 12;
  const baseWeekly = BASE.traffic * (BASE.conv / 100) * BASE.arpu * 12;
  const actualCum = useMemo(() => {
    let s = 0;
    return ACTUAL_WEEKLY.map((v) => (s += v));
  }, []);
  const toDate = actualCum[actualCum.length - 1];
  const projectedNetNew = toDate + weeklyNew * (WEEKS - CURRENT_WEEK);
  const baselineNetNew = toDate + baseWeekly * (WEEKS - CURRENT_WEEK);
  const attainment = projectedNetNew / TARGET_NET_NEW;
  const endArr = START_ARR + projectedNetNew;
  const requiredWeekly = (TARGET_NET_NEW - toDate) / (WEEKS - CURRENT_WEEK);
  const elapsed = CURRENT_WEEK / WEEKS;

  // Burn-up geometry
  const W = 880;
  const H = 300;
  const L = 56;
  const R = 72;
  const T = 20;
  const B = 30;
  const yMax = Math.max(TARGET_NET_NEW * 1.15, projectedNetNew * 1.05);
  const x = (w: number) => L + (w / WEEKS) * (W - L - R);
  const y = (v: number) => T + (1 - v / yMax) * (H - T - B);
  const actualPath = [`M${x(0)},${y(0)}`, ...actualCum.map((v, i) => `L${x(i + 1).toFixed(1)},${y(v).toFixed(1)}`)].join(' ');
  const areaPath = `${actualPath} L${x(CURRENT_WEEK)},${y(0)} Z`;
  const projPts = Array.from({ length: WEEKS - CURRENT_WEEK + 1 }, (_, k) => ({ w: CURRENT_WEEK + k, v: toDate + weeklyNew * k }));
  const projPath = projPts.map((p, i) => `${i ? 'L' : 'M'}${x(p.w).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
  const yTicks = [0, 0.25, 0.5, 0.75, 1, 1.25].map((f) => f * TARGET_NET_NEW).filter((v) => v <= yMax);

  const gauges: (Gauge & { projected?: number })[] = [
    { label: 'Net new ARR', value: toDate, target: TARGET_NET_NEW, fmt: fmtMoney, expected: elapsed, projected: attainment },
    { label: 'Net revenue retention', value: 112, target: 118, fmt: (v) => `${v}%`, expected: 0.97 },
    { label: 'Week-1 activation', value: 38.4, target: 42, fmt: (v) => `${v}%`, expected: 0.9 },
    { label: 'Gross margin', value: 81.2, target: 80, fmt: (v) => `${v}%`, expected: 1 },
  ];

  const reset = () => {
    setTraffic(BASE.traffic);
    setConv(BASE.conv);
    setArpu(BASE.arpu);
  };

  const hv = hoverWeek !== null ? (hoverWeek <= CURRENT_WEEK ? (hoverWeek === 0 ? 0 : actualCum[hoverWeek - 1]) : toDate + weeklyNew * (hoverWeek - CURRENT_WEEK)) : null;

  return (
    <div className="space-y-8">
      <PageHeader title="Goals & OKRs" subtitle={`Q4 pacing · week ${CURRENT_WEEK} of ${WEEKS} · ${Math.round(elapsed * 100)}% of quarter elapsed`}>
        <button type="button" className="btn btn-outline" onClick={() => onToast('OKR snapshot shared with leadership@example.com')}>
          Share snapshot
        </button>
      </PageHeader>

      <motion.div variants={staggerContainer} initial="hidden" animate="visible" className="space-y-4">
        <motion.section variants={staggerItem} className="matrix grid grid-cols-2 lg:grid-cols-4">
          {gauges.map((g, i) => (
            <div
              key={g.label}
              className={`border-[var(--border)] ${i % 2 === 0 ? 'border-r' : ''} ${i < 2 ? 'border-b lg:border-b-0' : ''} ${i === 1 ? 'lg:border-r' : ''} ${i === 3 ? 'lg:border-r-0' : ''}`}
            >
              <ArcGauge {...g} />
            </div>
          ))}
        </motion.section>
        <motion.div variants={staggerItem} className="flex flex-wrap items-center gap-4 px-1 text-[12px] text-[var(--text-3)]">
          <span className="flex items-center gap-2"><span className="h-2.5 w-px bg-[var(--accent)]" />Expected by today</span>
          <span className="flex items-center gap-2"><span className="h-2.5 w-px bg-[var(--text-3)]" />Projected end of quarter</span>
          <span className="flex items-center gap-2"><span className="dot" style={{ backgroundColor: C.warn }} />Behind pace</span>
        </motion.div>

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <Panel title="Quarter burn-up" subtitle="Cumulative net new ARR vs ideal pace" flush>
            <div className="overflow-x-auto p-5">
              <svg
                viewBox={`0 0 ${W} ${H}`}
                className="block w-full min-w-[560px]"
                role="img"
                aria-label="Burn-up chart of net new ARR"
                onMouseLeave={() => setHoverWeek(null)}
                onMouseMove={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const sx = ((e.clientX - rect.left) / rect.width) * W;
                  const w = Math.round(((sx - L) / (W - L - R)) * WEEKS);
                  setHoverWeek(w >= 0 && w <= WEEKS ? w : null);
                }}
              >
                {yTicks.map((t) => (
                  <g key={t}>
                    <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke={C.grid} />
                    <text x={L - 8} y={y(t) + 4} fontSize="10" fill={C.t3} textAnchor="end" className="num">{fmtMoney(t)}</text>
                  </g>
                ))}
                {Array.from({ length: WEEKS + 1 }, (_, w) => w)
                  .filter((w) => w % 2 === 1 || w === WEEKS)
                  .map((w) => (
                    <text key={w} x={x(w)} y={H - 8} fontSize="10" fill={C.t3} textAnchor="middle" className="num">W{w}</text>
                  ))}
                {/* target line */}
                <line x1={L} x2={W - R} y1={y(TARGET_NET_NEW)} y2={y(TARGET_NET_NEW)} stroke={C.t2} strokeWidth={1} />
                <text x={W - R + 6} y={y(TARGET_NET_NEW) + 4} fontSize="11" fill={C.t2}>Target</text>
                {/* ideal pace */}
                <line x1={x(0)} y1={y(0)} x2={x(WEEKS)} y2={y(TARGET_NET_NEW)} stroke={C.t3} strokeDasharray="4 4" />
                <text x={x(WEEKS * 0.55)} y={y(TARGET_NET_NEW * 0.55) - 14} fontSize="11" fill={C.t3} transform={`rotate(-17 ${x(WEEKS * 0.55)} ${y(TARGET_NET_NEW * 0.55) - 14})`}>
                  ideal pace
                </text>
                {/* today */}
                <line x1={x(CURRENT_WEEK)} x2={x(CURRENT_WEEK)} y1={T} y2={H - B} stroke={C.borderStrong} />
                <text x={x(CURRENT_WEEK) + 4} y={T + 8} fontSize="10" fill={C.t3}>today</text>
                <path d={areaPath} fill="rgba(124,88,201,0.10)" />
                <path d={actualPath} fill="none" stroke={C.accent} strokeWidth={2} strokeLinejoin="round" />
                <motion.path
                  initial={false}
                  animate={{ d: projPath }}
                  transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                  fill="none"
                  stroke={attainment >= 1 ? C.pos : C.warn}
                  strokeWidth={1.5}
                  strokeDasharray="5 4"
                />
                <motion.circle
                  initial={false}
                  animate={{ cy: y(projectedNetNew) }}
                  transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                  cx={x(WEEKS)}
                  r={4}
                  fill={attainment >= 1 ? C.pos : C.warn}
                  stroke="#FFFFFF"
                  strokeWidth={2}
                />
                <motion.text
                  initial={false}
                  animate={{ y: y(projectedNetNew) + 4 }}
                  transition={{ duration: 0.25 }}
                  x={W - R + 10}
                  fontSize="12"
                  fontWeight={500}
                  fill={attainment >= 1 ? C.pos : C.warn}
                  className="num"
                >
                  {Math.round(attainment * 100)}%
                </motion.text>
                <circle cx={x(CURRENT_WEEK)} cy={y(toDate)} r={4} fill={C.accent} stroke="#FFFFFF" strokeWidth={2} />
                {hoverWeek !== null && hv !== null && (
                  <g pointerEvents="none">
                    <line x1={x(hoverWeek)} x2={x(hoverWeek)} y1={T} y2={H - B} stroke={C.borderStrong} />
                    <circle cx={x(hoverWeek)} cy={y(hv)} r={3} fill={C.t1} />
                    <text x={Math.min(x(hoverWeek) + 8, W - R - 150)} y={y(hv) - 10} fontSize="11" fill={C.t1} className="num">
                      W{hoverWeek} · {fmtMoney(hv)} {hoverWeek > CURRENT_WEEK ? '(projected)' : ''}
                    </text>
                  </g>
                )}
              </svg>
            </div>
            <div className="grid grid-cols-2 border-t border-[var(--border)] md:grid-cols-4">
              {[
                ['Booked to date', fmtMoney(toDate)],
                ['Required per week', fmtMoney(requiredWeekly)],
                ['Projected per week', fmtMoney(weeklyNew)],
                ['Projected ending ARR', fmtMoney(endArr)],
              ].map(([k, v], i) => (
                <div key={k} className={`px-5 py-3 border-[var(--border)] ${i % 2 === 0 ? 'border-r' : ''} ${i < 2 ? 'border-b md:border-b-0' : ''} ${i === 1 ? 'md:border-r' : ''}`}>
                  <div className="text-[12px] text-[var(--text-3)]">{k}</div>
                  <div className="num text-[15px] font-medium text-[var(--text-1)]">{v}</div>
                </div>
              ))}
            </div>
          </Panel>

          <Panel
            title="What-if drivers"
            subtitle="Remaining 5 weeks"
            actions={
              <button type="button" className="btn btn-sm btn-ghost" onClick={reset}>
                <RotateCcw className="h-3.5 w-3.5" {...ICON} />
                Reset
              </button>
            }
          >
            <div className="space-y-5">
              <Slider label="Weekly qualified traffic" value={traffic} min={20000} max={80000} step={1000} display={fmtNum(traffic)} onChange={setTraffic} />
              <Slider label="Visit → paid conversion" value={conv} min={0.4} max={2.5} step={0.05} display={`${conv.toFixed(2)}%`} onChange={setConv} />
              <Slider label="ARPU (monthly)" value={arpu} min={90} max={360} step={2} display={`$${arpu}`} onChange={setArpu} />
            </div>
            <div className="mt-6 rounded-md border border-[var(--border)] bg-[var(--sunken)] p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] text-[var(--text-3)]">Projected attainment</span>
                <span className={`delta ${projectedNetNew >= baselineNetNew ? 'delta-pos' : 'delta-neg'}`}>
                  {projectedNetNew >= baselineNetNew ? '+' : ''}
                  {fmtMoney(projectedNetNew - baselineNetNew)} vs plan
                </span>
              </div>
              <motion.div
                key={Math.round(attainment * 100)}
                initial={{ opacity: 0.4, y: 2 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.18 }}
                className={`num mt-1 text-[32px] leading-[38px] font-semibold tracking-[-0.02em] ${attainment >= 1 ? 'text-[var(--text-1)]' : 'text-[var(--warn)]'}`}
              >
                {(attainment * 100).toFixed(1)}%
              </motion.div>
              <div className="mt-3 h-[3px] overflow-hidden rounded-full bg-[var(--border-strong)]">
                <motion.div
                  className="h-full rounded-full"
                  style={{ background: attainment >= 1 ? C.pos : C.warn }}
                  initial={false}
                  animate={{ width: `${Math.min(100, attainment * 100)}%` }}
                  transition={{ type: 'spring', stiffness: 260, damping: 30 }}
                />
              </div>
              <div className="num mt-2 text-[12px] text-[var(--text-3)]">
                {fmtNum(traffic * (conv / 100))} new accounts / week · {fmtMoney(projectedNetNew)} of {fmtMoney(TARGET_NET_NEW)}
              </div>
            </div>
          </Panel>
        </div>

        <Panel title="Objectives" subtitle={`${OBJECTIVES.length} company OKRs · Q4`} flush>
          <ul>
            {OBJECTIVES.map((o) => {
              const avg = o.krs.reduce((a, k) => a + k.progress, 0) / o.krs.length;
              const isOpen = open === o.id;
              return (
                <li key={o.id} className="border-b border-[var(--border)] last:border-b-0">
                  <button
                    type="button"
                    onClick={() => setOpen(isOpen ? null : o.id)}
                    aria-expanded={isOpen}
                    className="row flex w-full items-center gap-4 px-5 py-3 text-left"
                  >
                    <ChevronDown className={`h-4 w-4 shrink-0 text-[var(--text-3)] transition-transform ${isOpen ? '' : '-rotate-90'}`} {...ICON} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-medium text-[var(--text-1)]">{o.title}</span>
                      <span className="block truncate text-[12px] text-[var(--text-3)]">{o.owner} · {o.krs.length} key results</span>
                    </span>
                    <span className="hidden w-40 items-center gap-3 sm:flex">
                      <span className="h-[3px] flex-1 overflow-hidden rounded-full bg-[var(--border-strong)]">
                        <span className="block h-full rounded-full bg-[var(--text-1)]" style={{ width: `${avg * 100}%` }} />
                      </span>
                      <span className="num w-9 text-right text-[12px] text-[var(--text-2)]">{Math.round(avg * 100)}%</span>
                    </span>
                    <span className="tag shrink-0">
                      <span className="dot" style={{ backgroundColor: STATUS_COLOR[o.status] }} />
                      {o.status}
                    </span>
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                        className="overflow-hidden"
                      >
                        <div className="space-y-px px-5 pb-4 pl-[52px]">
                          {o.krs.map((k) => (
                            <div key={k.name} className="bar-row">
                              <span className="bar-fill" style={{ width: `${k.progress * 100}%`, background: k.progress < 0.5 ? 'rgba(229,163,59,0.14)' : undefined }} />
                              <span className="truncate text-[var(--text-2)]">{k.name}</span>
                              <span className="num flex items-center gap-4 text-[13px]">
                                <span className="text-[var(--text-1)]">{k.current}</span>
                                <span className="hidden w-16 text-right text-[var(--text-3)] sm:block">→ {k.target}</span>
                                <span className="w-10 text-right text-[12px] text-[var(--text-2)]">{Math.round(k.progress * 100)}%</span>
                              </span>
                            </div>
                          ))}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </li>
              );
            })}
          </ul>
        </Panel>
      </motion.div>
    </div>
  );
};
