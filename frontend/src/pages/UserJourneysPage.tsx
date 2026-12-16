import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { staggerContainer } from '../motion';
import { C, ICON, KpiStrip, PageHeader, Panel, Seg, fmtMoney, fmtNum } from '../components/PageKit';

/* ------------------------------------------------------------------ */
/* Sankey data                                                         */
/* ------------------------------------------------------------------ */

interface SNode {
  id: string;
  label: string;
  col: number;
  tone: 'source' | 'flow' | 'good' | 'drop';
}
interface SLink {
  s: string;
  t: string;
  v: number;
}

const NODES: SNode[] = [
  { id: 'organic', label: 'Organic', col: 0, tone: 'source' },
  { id: 'paid', label: 'Paid search', col: 0, tone: 'source' },
  { id: 'plg', label: 'Product-led', col: 0, tone: 'source' },
  { id: 'partner', label: 'Partner', col: 0, tone: 'source' },
  { id: 'signup', label: 'Signed up', col: 1, tone: 'flow' },
  { id: 'bounce', label: 'Bounced', col: 1, tone: 'drop' },
  { id: 'active', label: 'Activated', col: 2, tone: 'flow' },
  { id: 'inactive', label: 'Not activated', col: 2, tone: 'drop' },
  { id: 'pay', label: 'Paid', col: 3, tone: 'good' },
  { id: 'free', label: 'Free retained', col: 3, tone: 'flow' },
  { id: 'churn', label: 'Churned', col: 3, tone: 'drop' },
];

const LINKS: SLink[] = [
  { s: 'organic', t: 'signup', v: 1890 },
  { s: 'organic', t: 'bounce', v: 2310 },
  { s: 'paid', t: 'signup', v: 1120 },
  { s: 'paid', t: 'bounce', v: 1980 },
  { s: 'plg', t: 'signup', v: 1660 },
  { s: 'plg', t: 'bounce', v: 940 },
  { s: 'partner', t: 'signup', v: 520 },
  { s: 'partner', t: 'bounce', v: 380 },
  { s: 'signup', t: 'active', v: 2960 },
  { s: 'signup', t: 'inactive', v: 2230 },
  { s: 'active', t: 'pay', v: 1040 },
  { s: 'active', t: 'free', v: 1580 },
  { s: 'active', t: 'churn', v: 340 },
  { s: 'inactive', t: 'pay', v: 90 },
  { s: 'inactive', t: 'free', v: 610 },
  { s: 'inactive', t: 'churn', v: 1530 },
];

const STAGES = ['Acquisition', 'Signup', 'Activation', 'Paid'];

const toneColor = (tone: SNode['tone']) =>
  tone === 'good' ? C.pos : tone === 'drop' ? C.t4 : tone === 'source' ? C.accent : C.t2;

/* ------------------------------------------------------------------ */
/* Marimekko data                                                      */
/* ------------------------------------------------------------------ */

const PLANS = ['Free', 'Starter', 'Team', 'Enterprise'] as const;
const REGIONS = ['North America', 'Europe', 'APAC', 'LATAM'] as const;
const REGION_FILL = ['#7C58C9', 'rgba(124,88,201,0.55)', 'rgba(124,88,201,0.28)', 'rgba(27,20,51,0.14)'];

// users[plan][region], revenue[plan][region] (monthly)
const USERS = [
  [9200, 7400, 6100, 2300],
  [2100, 1650, 1180, 420],
  [980, 760, 410, 120],
  [140, 96, 52, 11],
];
const REVENUE = [
  [0, 0, 0, 0],
  [61000, 47800, 33100, 10900],
  [118000, 89400, 46300, 12800],
  [312000, 204000, 98000, 18600],
];

type MekkoMetric = 'Revenue' | 'Accounts';

interface UserJourneysPageProps {
  onToast: (msg: string) => void;
}

export const UserJourneysPage: React.FC<UserJourneysPageProps> = ({ onToast }) => {
  const [selected, setSelected] = useState<string | null>('active');
  const [hoverLink, setHoverLink] = useState<number | null>(null);
  const [metric, setMetric] = useState<MekkoMetric>('Revenue');
  const [cell, setCell] = useState<{ p: number; r: number } | null>({ p: 3, r: 0 });

  /* ---------- Sankey layout ---------- */
  const W = 880;
  const H = 360;
  const NODE_W = 10;
  const PAD_Y = 14;
  const LEFT = 8;
  const RIGHT = 120;

  const layout = useMemo(() => {
    const val: Record<string, number> = {};
    NODES.forEach((n) => {
      const inV = LINKS.filter((l) => l.t === n.id).reduce((a, l) => a + l.v, 0);
      const outV = LINKS.filter((l) => l.s === n.id).reduce((a, l) => a + l.v, 0);
      val[n.id] = Math.max(inV, outV);
    });
    const cols = [0, 1, 2, 3].map((c) => NODES.filter((n) => n.col === c));
    const k = Math.min(
      ...cols.map((ns) => (H - 24 - PAD_Y * (ns.length - 1)) / ns.reduce((a, n) => a + val[n.id], 0)),
    );
    const pos: Record<string, { x: number; y: number; h: number }> = {};
    cols.forEach((ns, c) => {
      const x = LEFT + (c / 3) * (W - LEFT - RIGHT - NODE_W);
      let y = 12;
      ns.forEach((n) => {
        const h = val[n.id] * k;
        pos[n.id] = { x, y, h };
        y += h + PAD_Y;
      });
    });
    const outOff: Record<string, number> = {};
    const inOff: Record<string, number> = {};
    const links = LINKS.map((l, i) => {
      const w = l.v * k;
      const sp = pos[l.s];
      const tp = pos[l.t];
      const y0 = sp.y + (outOff[l.s] ?? 0) + w / 2;
      const y1 = tp.y + (inOff[l.t] ?? 0) + w / 2;
      outOff[l.s] = (outOff[l.s] ?? 0) + w;
      inOff[l.t] = (inOff[l.t] ?? 0) + w;
      const x0 = sp.x + NODE_W;
      const x1 = tp.x;
      const mx = (x0 + x1) / 2;
      return { ...l, i, w, d: `M${x0},${y0} C${mx},${y0} ${mx},${y1} ${x1},${y1}` };
    });
    return { pos, val, links };
  }, []);

  const highlight = useMemo(() => {
    if (!selected) return null;
    const up = new Set<string>([selected]);
    const down = new Set<string>([selected]);
    let changed = true;
    while (changed) {
      changed = false;
      LINKS.forEach((l) => {
        if (up.has(l.t) && !up.has(l.s)) {
          up.add(l.s);
          changed = true;
        }
        if (down.has(l.s) && !down.has(l.t)) {
          down.add(l.t);
          changed = true;
        }
      });
    }
    const links = new Set<number>();
    LINKS.forEach((l, i) => {
      if ((up.has(l.t) && up.has(l.s)) || down.has(l.s)) links.add(i);
    });
    return { nodes: new Set([...up, ...down]), links };
  }, [selected]);

  const selNode = NODES.find((n) => n.id === selected);
  const selIn = selected ? LINKS.filter((l) => l.t === selected) : [];
  const selOut = selected ? LINKS.filter((l) => l.s === selected) : [];
  const totalTop = LINKS.filter((l) => NODES.find((n) => n.id === l.s)?.col === 0).reduce((a, l) => a + l.v, 0);

  /* ---------- Marimekko layout ---------- */
  const matrix = metric === 'Revenue' ? REVENUE : USERS;
  const planTotals = matrix.map((row) => row.reduce((a, v) => a + v, 0));
  const grand = planTotals.reduce((a, v) => a + v, 0);
  const MW = 880;
  const MH = 300;
  const GAP = 3;
  const visiblePlans = PLANS.map((_, i) => i).filter((i) => planTotals[i] > 0);
  const usableW = MW - GAP * (visiblePlans.length - 1);
  let accX = 0;
  const cols = visiblePlans.map((p) => {
    const w = (planTotals[p] / grand) * usableW;
    const x = accX;
    accX += w + GAP;
    let accY = 0;
    const cells = REGIONS.map((_, r) => {
      const h = planTotals[p] ? (matrix[p][r] / planTotals[p]) * (MH - GAP * 3) : 0;
      const y = accY;
      accY += h + GAP;
      return { r, y, h, v: matrix[p][r] };
    });
    return { p, x, w, cells };
  });

  const fmt = (v: number) => (metric === 'Revenue' ? fmtMoney(v) : fmtNum(v));
  const cellInfo = cell
    ? {
        plan: PLANS[cell.p],
        region: REGIONS[cell.r],
        users: USERS[cell.p][cell.r],
        revenue: REVENUE[cell.p][cell.r],
        share: grand ? (matrix[cell.p][cell.r] / grand) * 100 : 0,
      }
    : null;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Journeys & segments"
        subtitle="Trace how accounts flow from first touch to paid, and where revenue concentrates"
      >
        <button type="button" className="btn btn-outline" onClick={() => onToast('Journey saved as segment · Activated → Paid')}>
          Save as segment
        </button>
      </PageHeader>

      <motion.div variants={staggerContainer} initial="hidden" animate="visible" className="space-y-4">
        <KpiStrip
          items={[
            { label: 'Visitors entering', value: fmtNum(totalTop), sub: 'last 30 days' },
            { label: 'Visit → signup', value: `${((5190 / totalTop) * 100).toFixed(1)}%`, delta: { text: '+1.8%', tone: 'pos' }, sub: '5.2K signups' },
            { label: 'Signup → activated', value: `${((2960 / 5190) * 100).toFixed(1)}%`, delta: { text: '-0.6%', tone: 'neg' }, sub: '2.96K activated' },
            { label: 'Activated → paid', value: `${((1040 / 2960) * 100).toFixed(1)}%`, delta: { text: '+2.4%', tone: 'pos' }, sub: '1.13K paid total' },
          ]}
        />

        <Panel
          title="Path flow"
          subtitle="Click any node to trace connected upstream and downstream paths"
          flush
          actions={
            selected ? (
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => setSelected(null)}>
                <X className="h-3.5 w-3.5" {...ICON} />
                Clear
              </button>
            ) : null
          }
        >
          <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_280px]">
            <div className="overflow-x-auto p-5">
              <div className="mb-2 grid min-w-[680px] grid-cols-4 text-[12px] text-[var(--text-3)]" style={{ paddingRight: RIGHT - 40 }}>
                {STAGES.map((s, i) => (
                  <span key={s} className={i === 0 ? '' : i === 3 ? 'text-right' : 'text-center'}>
                    {s}
                  </span>
                ))}
              </div>
              <svg viewBox={`0 0 ${W} ${H}`} className="block w-full min-w-[680px]" role="img" aria-label="Sankey path flow from acquisition to paid">
                {layout.links.map((l) => {
                  const on = highlight ? highlight.links.has(l.i) : true;
                  const target = NODES.find((n) => n.id === l.t)!;
                  const stroke = target.tone === 'drop' ? C.t4 : target.tone === 'good' ? C.pos : C.accent;
                  return (
                    <path
                      key={l.i}
                      d={l.d}
                      fill="none"
                      stroke={stroke}
                      strokeWidth={Math.max(1, l.w)}
                      strokeOpacity={hoverLink === l.i ? 0.55 : on ? (target.tone === 'drop' ? 0.28 : 0.3) : 0.05}
                      style={{ transition: 'stroke-opacity 160ms ease' }}
                      onMouseEnter={() => setHoverLink(l.i)}
                      onMouseLeave={() => setHoverLink(null)}
                    >
                      <title>{`${NODES.find((n) => n.id === l.s)!.label} → ${target.label}: ${l.v.toLocaleString()}`}</title>
                    </path>
                  );
                })}
                {NODES.map((n) => {
                  const p = layout.pos[n.id];
                  const on = highlight ? highlight.nodes.has(n.id) : true;
                  const isSel = selected === n.id;
                  const labelRight = n.col < 3;
                  return (
                    <g
                      key={n.id}
                      onClick={() => setSelected(isSel ? null : n.id)}
                      style={{ cursor: 'pointer', opacity: on ? 1 : 0.3, transition: 'opacity 160ms ease' }}
                      role="button"
                      aria-label={`${n.label} ${layout.val[n.id]}`}
                    >
                      <rect x={p.x - 4} y={p.y - 2} width={NODE_W + 8} height={p.h + 4} fill="transparent" />
                      <rect x={p.x} y={p.y} width={NODE_W} height={Math.max(2, p.h)} rx={2} fill={toneColor(n.tone)} />
                      {isSel && (
                        <rect x={p.x - 3} y={p.y - 3} width={NODE_W + 6} height={p.h + 6} rx={4} fill="none" stroke={C.t1} strokeWidth={1} />
                      )}
                      <text
                        x={labelRight ? p.x + NODE_W + 8 : p.x + NODE_W + 8}
                        y={p.y + p.h / 2 - 2}
                        fontSize="12"
                        fill={isSel ? C.t1 : C.t2}
                        fontWeight={isSel ? 500 : 400}
                      >
                        {n.label}
                      </text>
                      <text x={p.x + NODE_W + 8} y={p.y + p.h / 2 + 12} fontSize="11" fill={C.t3} className="num">
                        {layout.val[n.id].toLocaleString()}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* Node inspector */}
            <div className="border-t border-[var(--border)] p-5 xl:border-t-0 xl:border-l">
              <AnimatePresence mode="wait">
                {selNode ? (
                  <motion.div
                    key={selNode.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                    className="space-y-4"
                  >
                    <div>
                      <div className="text-[12px] text-[var(--text-3)]">{STAGES[selNode.col]}</div>
                      <div className="mt-0.5 flex items-center gap-2 text-[15px] font-medium text-[var(--text-1)]">
                        <span className="dot" style={{ backgroundColor: toneColor(selNode.tone) }} />
                        {selNode.label}
                      </div>
                      <div className="num mt-2 text-[24px] leading-[30px] font-semibold tracking-[-0.02em] text-[var(--text-1)]">
                        {layout.val[selNode.id].toLocaleString()}
                      </div>
                      <div className="num text-[12px] text-[var(--text-3)]">
                        {((layout.val[selNode.id] / totalTop) * 100).toFixed(1)}% of all entrants
                      </div>
                    </div>
                    {selIn.length > 0 && (
                      <div>
                        <div className="mb-1 text-[12px] text-[var(--text-3)]">Arrives from</div>
                        {selIn.map((l) => (
                          <div key={l.s} className="flex h-7 items-center justify-between text-[13px]">
                            <span className="text-[var(--text-2)]">{NODES.find((n) => n.id === l.s)!.label}</span>
                            <span className="num text-[var(--text-1)]">{l.v.toLocaleString()}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    {selOut.length > 0 && (
                      <div>
                        <div className="mb-1 text-[12px] text-[var(--text-3)]">Continues to</div>
                        {selOut.map((l) => {
                          const pct = (l.v / layout.val[selNode.id]) * 100;
                          const t = NODES.find((n) => n.id === l.t)!;
                          return (
                            <div key={l.t} className="bar-row h-8 px-2">
                              <span className="bar-fill" style={{ width: `${pct}%` }} />
                              <span className="text-[var(--text-2)]">{t.label}</span>
                              <span className={`num ${t.tone === 'drop' ? 'text-[var(--text-3)]' : 'text-[var(--text-1)]'}`}>
                                {pct.toFixed(0)}%
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                    {selOut.length === 0 && (
                      <p className="text-[12px] text-[var(--text-3)]">Terminal state · no further transitions in this window</p>
                    )}
                  </motion.div>
                ) : (
                  <motion.div key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="py-8 text-center">
                    <div className="text-[15px] font-medium text-[var(--text-1)]">No node selected</div>
                    <div className="mt-1 text-[13px] text-[var(--text-3)]">Click a bar to trace its paths</div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </Panel>

        <Panel
          title="Plan × region mix"
          subtitle="Column width = plan share · row height = region share within plan"
          flush
          actions={<Seg options={['Revenue', 'Accounts'] as const} value={metric} onChange={(m) => { setMetric(m); if (m === 'Revenue' && cell?.p === 0) setCell({ p: 3, r: 0 }); }} label="Mix metric" />}
        >
          <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_280px]">
            <div className="overflow-x-auto p-5">
              <div className="relative mb-2 h-4 min-w-[560px] text-[12px] text-[var(--text-3)]">
                {cols.map((c) => (
                  <span
                    key={c.p}
                    className="absolute truncate"
                    style={{ left: `${(c.x / MW) * 100}%`, width: `${(c.w / MW) * 100}%` }}
                  >
                    {PLANS[c.p]} <span className="num text-[var(--text-4)]">{((planTotals[c.p] / grand) * 100).toFixed(0)}%</span>
                  </span>
                ))}
              </div>
              <svg viewBox={`0 0 ${MW} ${MH}`} className="block w-full min-w-[560px]" role="img" aria-label="Marimekko breakdown of plan by region">
                {cols.map((c) =>
                  c.cells.map((cl) => {
                    const isSel = cell?.p === c.p && cell?.r === cl.r;
                    const dim = cell && !isSel;
                    return (
                      <g key={`${c.p}-${cl.r}`} onClick={() => setCell({ p: c.p, r: cl.r })} style={{ cursor: 'pointer' }}>
                        <motion.rect
                          initial={false}
                          animate={{ x: c.x, y: cl.y, width: Math.max(0, c.w), height: Math.max(0, cl.h) }}
                          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                          rx={3}
                          fill={REGION_FILL[cl.r]}
                          opacity={dim ? 0.45 : 1}
                          stroke={isSel ? C.t1 : 'none'}
                          strokeWidth={1.5}
                        />
                        {c.w > 70 && cl.h > 30 && (
                          <motion.text
                            initial={false}
                            animate={{ x: c.x + 10, y: cl.y + 20 }}
                            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                            fontSize="12"
                            fill={cl.r === 0 ? '#FFFFFF' : C.t1}
                            fontWeight={500}
                            className="num"
                            pointerEvents="none"
                          >
                            {fmt(cl.v)}
                          </motion.text>
                        )}
                      </g>
                    );
                  }),
                )}
              </svg>
              <div className="mt-3 flex flex-wrap items-center gap-4 text-[12px] text-[var(--text-3)]">
                {REGIONS.map((r, i) => (
                  <span key={r} className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-[2px]" style={{ background: REGION_FILL[i] }} />
                    {r}
                  </span>
                ))}
              </div>
            </div>
            <div className="border-t border-[var(--border)] p-5 xl:border-t-0 xl:border-l">
              {cellInfo && (
                <div className="space-y-4">
                  <div>
                    <div className="text-[12px] text-[var(--text-3)]">Selected segment</div>
                    <div className="mt-0.5 text-[15px] font-medium text-[var(--text-1)]">
                      {cellInfo.plan} · {cellInfo.region}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-[var(--border)] bg-[var(--border)]">
                    {[
                      ['Accounts', fmtNum(cellInfo.users)],
                      ['MRR', fmtMoney(cellInfo.revenue)],
                      ['ARPA', cellInfo.users ? fmtMoney(cellInfo.revenue / cellInfo.users) : '—'],
                      [`Share of ${metric.toLowerCase()}`, `${cellInfo.share.toFixed(1)}%`],
                    ].map(([k, v]) => (
                      <div key={k} className="bg-[var(--panel)] p-3">
                        <div className="truncate text-[12px] text-[var(--text-3)]">{k}</div>
                        <div className="num mt-0.5 text-[15px] font-medium text-[var(--text-1)]">{v}</div>
                      </div>
                    ))}
                  </div>
                  <div>
                    <div className="mb-1 text-[12px] text-[var(--text-3)]">{cellInfo.plan} by region</div>
                    {REGIONS.map((r, i) => {
                      const v = matrix[cell!.p][i];
                      const pct = planTotals[cell!.p] ? (v / planTotals[cell!.p]) * 100 : 0;
                      return (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setCell({ p: cell!.p, r: i })}
                          className={`bar-row h-8 w-full px-2 text-left ${i === cell!.r ? 'text-[var(--text-1)]' : 'text-[var(--text-2)]'}`}
                        >
                          <span className="bar-fill" style={{ width: `${pct}%`, background: i === cell!.r ? 'rgba(124,88,201,0.16)' : undefined }} />
                          <span className="truncate">{r}</span>
                          <span className="num">{fmt(v)}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </Panel>
      </motion.div>
    </div>
  );
};
