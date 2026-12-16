import React from 'react';
import { motion } from 'framer-motion';
import { staggerItem } from '../motion';

export const ICON = { strokeWidth: 1.5, absoluteStrokeWidth: true } as const;

/** Shared chart palette — Reworkd Daylight Blue + Emerald/Crimson semantic colors. */
export const C = {
  accent: '#3161df',
  pos: '#168761',
  neg: '#dc2626',
  warn: '#d97706',
  t1: '#272c30',
  t2: '#475569',
  t3: '#60737a',
  t4: '#94a3b8',
  grid: '#e3e8ea',
  border: '#e3e8ea',
  borderStrong: '#cbd5e1',
} as const;

export const PageHeader: React.FC<{ title: string; subtitle: string; children?: React.ReactNode }> = ({
  title,
  subtitle,
  children,
}) => (
  <div className="flex flex-wrap items-end justify-between gap-4 md:flex-nowrap">
    <div className="min-w-0">
      <h1 className="text-[22px] sm:text-[24px] leading-[1.2] font-semibold tracking-[-0.02em] text-[#272c30]">
        {title}
      </h1>
      <p className="mt-1 text-[13.5px] leading-[1.45] text-[#60737a]">{subtitle}</p>
    </div>
    {children && (
      <div className="flex max-w-full shrink-0 flex-wrap items-center gap-2">{children}</div>
    )}
  </div>
);

export const Panel: React.FC<{
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  className?: string;
  flush?: boolean;
  children: React.ReactNode;
}> = ({ title, subtitle, actions, className = '', flush, children }) => (
  <motion.section variants={staggerItem} className={`matrix ${className}`}>
    <div className="flex items-start justify-between gap-4 px-5 py-3.5 seam-b">
      <div className="min-w-0">
        <h2 className="text-[14.5px] font-semibold leading-[1.35] text-[#272c30]">{title}</h2>
        {subtitle && (
          <p className="mt-0.5 text-[12px] leading-[1.4] text-[#60737a]">{subtitle}</p>
        )}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
    </div>
    <div className={flush ? '' : 'p-5'}>{children}</div>
  </motion.section>
);

export const KpiCell: React.FC<{
  label: string;
  value: string;
  sub?: string;
  delta?: { text: string; tone: 'pos' | 'neg' | 'flat' };
  className?: string;
}> = ({ label, value, sub, delta, className = '' }) => (
  <div className={`flex min-h-[104px] flex-col justify-center p-5 ${className}`}>
    <div className="flex items-center justify-between gap-2">
      <span className="truncate text-[12px] font-medium text-[#60737a]">{label}</span>
      {delta && <span className={`delta delta-${delta.tone}`}>{delta.text}</span>}
    </div>
    <div className="num mt-1.5 text-[24px] leading-[1.2] font-semibold tracking-[-0.02em] text-[#272c30]">
      {value}
    </div>
    {sub && <div className="num mt-1 truncate text-[12px] text-[#60737a]">{sub}</div>}
  </div>
);

/** Four-up KPI strip with hairline seams (matches the Overview strip geometry). */
export const KpiStrip: React.FC<{ items: React.ComponentProps<typeof KpiCell>[] }> = ({ items }) => (
  <motion.section variants={staggerItem} className="matrix grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
    {items.map((k, i) => (
      <KpiCell
        key={k.label}
        {...k}
        className={`border-[var(--border)] ${i < items.length - 1 ? 'border-b' : ''} ${
          i % 2 === 0 ? 'sm:border-r' : 'sm:border-r-0'
        } ${i < 2 ? 'sm:border-b lg:border-b-0' : 'sm:border-b-0'} ${
          i < items.length - 1 ? 'lg:border-r' : 'lg:border-r-0'
        }`}
      />
    ))}
  </motion.section>
);

export const Slider: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange: (v: number) => void;
  hint?: string;
}> = ({ label, value, min, max, step, display, onChange, hint }) => {
  const fill = ((value - min) / (max - min)) * 100;
  return (
    <label className="block">
      <span className="flex items-baseline justify-between gap-3">
        <span className="text-[12px] text-[var(--text-3)]">{label}</span>
        <span className="num text-[13px] font-medium text-[var(--text-1)]">{display}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={label}
        onChange={(e) => onChange(Number(e.target.value))}
        className="range mt-1.5"
        style={{ ['--fill' as string]: `${fill}%` } as React.CSSProperties}
      />
      {hint && <span className="mt-0.5 block text-[12px] text-[var(--text-4)]">{hint}</span>}
    </label>
  );
};

export function Seg<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly T[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o} type="button" data-active={value === o} onClick={() => onChange(o)}>
          {o}
        </button>
      ))}
    </div>
  );
}

/** Zero-match empty state with a working "Clear filters" action. */
export const EmptyState: React.FC<{
  title?: string;
  message?: string;
  onClear?: () => void;
  clearLabel?: string;
  className?: string;
}> = ({
  title = 'No matches',
  message = 'No results match the current filters.',
  onClear,
  clearLabel = 'Clear filters',
  className = '',
}) => (
  <div
    className={`flex flex-col items-center justify-center gap-2 px-6 py-12 text-center ${className}`}
    role="status"
  >
    <div className="text-[15px] font-medium text-[var(--text-1)]">{title}</div>
    <div className="max-w-sm text-[13px] text-[var(--text-3)]">{message}</div>
    {onClear && (
      <button type="button" onClick={onClear} className="btn btn-sm btn-outline mt-2">
        {clearLabel}
      </button>
    )}
  </div>
);

/** Deterministic PRNG so every chart renders identically across reloads. */
export function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export const fmtMoney = (v: number) => {
  const a = Math.abs(v);
  const sign = v < 0 ? '-' : '';
  if (a >= 1e6) return `${sign}$${(a / 1e6).toFixed(a >= 1e7 ? 1 : 2)}M`;
  if (a >= 1e3) return `${sign}$${(a / 1e3).toFixed(a >= 1e5 ? 0 : 1)}K`;
  return `${sign}$${a.toFixed(0)}`;
};

export const fmtNum = (v: number) => {
  if (v >= 1e6) return `${(v / 1e6).toFixed(1)}M`;
  if (v >= 1e3) return `${(v / 1e3).toFixed(1)}K`;
  return v.toFixed(0);
};
