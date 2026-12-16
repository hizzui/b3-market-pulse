import React, { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import type { ChartAnnotation, KpiStat, TimeSeriesPoint } from '../types';
import { formatCompact, formatCurrency } from '../data/analyticsEngine';

interface InteractiveLineChartProps {
  points: TimeSeriesPoint[];
  annotations: ChartAnnotation[];
  comparePrevious: boolean;
  height?: number;
  /** When provided, KPI cells are fused into the top row of the chart as metric tabs. */
  kpis?: KpiStat[];
}

type SeriesMode = 'revenue' | 'activeUsers' | 'conversionRate';

const KPI_TO_SERIES: Record<string, SeriesMode> = {
  'net-arr': 'revenue',
  'active-users': 'activeUsers',
  'activation-conv': 'conversionRate',
};

const SERIES_TABS: { id: SeriesMode; label: string }[] = [
  { id: 'revenue', label: 'Recurring revenue' },
  { id: 'activeUsers', label: 'Active accounts' },
  { id: 'conversionRate', label: 'Activation conversion' },
];

const SKY = '#7C58C9';

export const InteractiveLineChart: React.FC<InteractiveLineChartProps> = ({
  points,
  annotations,
  comparePrevious,
  height = 280,
  kpis,
}) => {
  const [seriesMode, setSeriesMode] = useState<SeriesMode>('revenue');
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [selectedAnnotation, setSelectedAnnotation] = useState<ChartAnnotation | null>(null);

  const width = 960;
  const padTop = 28;
  const padBottom = 30;
  const padLeft = 56;
  const padRight = 20;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;

  const { currentValues, prevValues, minVal, maxVal } = useMemo(() => {
    const curr = points.map((p) => p[seriesMode]);
    const prev = points.map((p) =>
      seriesMode === 'revenue'
        ? p.prevRevenue
        : seriesMode === 'activeUsers'
          ? p.prevActiveUsers
          : p.prevConversionRate,
    );
    const all = comparePrevious ? [...curr, ...prev] : curr;
    const rawMin = Math.min(...all, 0);
    const rawMax = Math.max(...all, 1);
    const span = rawMax - rawMin || 1;
    return {
      currentValues: curr,
      prevValues: prev,
      minVal: Math.max(0, rawMin - span * 0.12),
      maxVal: rawMax + span * 0.12,
    };
  }, [points, seriesMode, comparePrevious]);

  const getX = (idx: number) =>
    padLeft + (points.length <= 1 ? chartW / 2 : (idx / (points.length - 1)) * chartW);

  const getY = (val: number) => {
    const norm = (val - minVal) / (maxVal - minVal || 1);
    return padTop + chartH - norm * chartH;
  };

  const formatVal = (val: number) => {
    if (seriesMode === 'revenue') return formatCurrency(val);
    if (seriesMode === 'activeUsers') return formatCompact(val);
    return `${val.toFixed(1)}%`;
  };

  const formatTick = (val: number) => {
    if (seriesMode === 'conversionRate') return `${val.toFixed(0)}%`;
    const abs = Math.abs(val);
    const prefix = seriesMode === 'revenue' ? '$' : '';
    if (abs >= 1_000_000) return `${prefix}${(val / 1_000_000).toFixed(1)}M`;
    if (abs >= 1_000) return `${prefix}${Math.round(val / 1_000)}k`;
    return `${prefix}${Math.round(val)}`;
  };

  const toPath = (vals: number[]) =>
    vals.map((v, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(v).toFixed(1)}`).join(' ');

  // Completed periods render solid; the final (in-progress) period is dashed.
  const lastIdx = currentValues.length - 1;
  const completeValues = lastIdx >= 1 ? currentValues.slice(0, lastIdx) : currentValues;
  const completePath = toPath(completeValues);
  const incompletePath =
    lastIdx >= 1
      ? `M ${getX(lastIdx - 1).toFixed(1)} ${getY(currentValues[lastIdx - 1]).toFixed(1)} L ${getX(lastIdx).toFixed(1)} ${getY(currentValues[lastIdx]).toFixed(1)}`
      : '';

  const fullPath = toPath(currentValues);
  const areaPath =
    currentValues.length > 0
      ? `${fullPath} L ${getX(lastIdx).toFixed(1)} ${(padTop + chartH).toFixed(1)} L ${getX(0).toFixed(1)} ${(padTop + chartH).toFixed(1)} Z`
      : '';

  const prevPath = toPath(prevValues);

  const yTicks = [0, 1 / 3, 2 / 3, 1].map((t) => minVal + t * (maxVal - minVal));
  const xLabelStep = Math.max(1, Math.ceil(points.length / 7));

  const hoveredPoint = hoverIndex !== null ? points[hoverIndex] : null;
  const hoveredCurr = hoverIndex !== null ? currentValues[hoverIndex] : null;
  const hoveredPrev = hoverIndex !== null ? prevValues[hoverIndex] : null;

  const annotationColor = (cat: ChartAnnotation['category']) =>
    cat === 'incident' ? '#C84333' : '#52546A';

  const activeSeriesLabel = SERIES_TABS.find((t) => t.id === seriesMode)?.label ?? '';

  return (
    <div>
      {/* Fused KPI-tab header */}
      {kpis && kpis.length > 0 ? (
        <div className="grid grid-cols-1 seam-b sm:grid-cols-2 lg:grid-cols-4">
          {kpis.map((kpi, i) => {
            const mode = KPI_TO_SERIES[kpi.id];
            const active = mode !== undefined && mode === seriesMode;
            const positive = kpi.deltaPct >= 0;
            const good = positive === kpi.isPositiveGood;
            const deltaClass = kpi.deltaPct === 0 ? 'delta-flat' : good ? 'delta-pos' : 'delta-neg';
            const cellBorders = `border-[var(--border)] ${
              i < kpis.length - 1 ? 'border-b' : ''
            } ${i % 2 === 0 ? 'sm:border-r' : 'sm:border-r-0'} ${
              i < 2 ? 'sm:border-b lg:border-b-0' : 'sm:border-b-0'
            } ${i < kpis.length - 1 ? 'lg:border-r' : 'lg:border-r-0'}`;
            const body = (
              <>
                <span className="flex items-center justify-between gap-2">
                  <span className={`truncate text-[13px] ${active ? 'text-[var(--text-1)]' : 'text-[var(--text-2)]'}`}>
                    {kpi.label}
                  </span>
                  <span className={`delta ${deltaClass}`}>
                    {positive ? '+' : ''}
                    {kpi.deltaPct}%
                  </span>
                </span>
                <span className="mt-2 flex items-baseline gap-2">
                  <span className="num text-[24px] leading-[30px] font-semibold tracking-[-0.02em] text-[var(--text-1)]">
                    {kpi.value}
                  </span>
                  <span className="num truncate text-[12px] text-[var(--text-3)]">
                    vs {kpi.previousValue}
                  </span>
                </span>
                {active && (
                  <span className="absolute inset-x-0 -bottom-px h-[2px] bg-[var(--text-1)]" />
                )}
              </>
            );
            return mode ? (
              <button
                key={kpi.id}
                type="button"
                onClick={() => setSeriesMode(mode)}
                aria-pressed={active}
                className={`relative flex min-h-[97px] flex-col justify-center p-5 text-left transition-colors ${cellBorders} ${
                  active ? 'bg-[rgba(27,20,51,0.02)]' : 'hover:bg-[var(--hover)]'
                }`}
              >
                {body}
              </button>
            ) : (
              <div
                key={kpi.id}
                className={`relative flex min-h-[97px] flex-col justify-center p-5 ${cellBorders}`}
                title="No trend series for this metric"
              >
                {body}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="flex h-11 items-center gap-6 overflow-x-auto whitespace-nowrap px-5 seam-b">
          {SERIES_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              data-active={seriesMode === tab.id}
              onClick={() => setSeriesMode(tab.id)}
              className="tab"
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {/* Inline legend */}
      <div className="flex items-center justify-between gap-4 px-5 pt-4 text-[12px] text-[var(--text-3)]">
        <span className="text-[var(--text-2)]">{activeSeriesLabel}</span>
        <span className="flex items-center gap-4">
          <span className="flex items-center gap-2">
            <span className="h-[2px] w-3 rounded-full bg-[#7C58C9]" />
            Current
          </span>
          {comparePrevious && (
            <span className="flex items-center gap-2">
              <span className="h-px w-3 bg-[rgba(27,20,51,0.35)]" />
              Previous
            </span>
          )}
          <span className="hidden items-center gap-2 sm:flex">
            <span className="w-3 border-t border-dashed border-[#7C58C9]" />
            In progress
          </span>
        </span>
      </div>

      {/* SVG Canvas */}
      <div className="relative w-full overflow-hidden px-2 pb-2">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="chart-reveal h-auto w-full select-none"
          onMouseLeave={() => setHoverIndex(null)}
        >
          <defs>
            <linearGradient id="meridianSkyWash" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={SKY} stopOpacity="0.12" />
              <stop offset="100%" stopColor={SKY} stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Horizontal gridlines + Y ticks */}
          {yTicks.map((tick, idx) => {
            const y = getY(tick);
            return (
              <g key={idx}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="rgba(27,20,51,0.07)"
                  strokeDasharray={idx === 0 ? undefined : '2 4'}
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 10}
                  y={y + 4}
                  textAnchor="end"
                  className="num fill-[#7A7D94] text-[11px]"
                >
                  {formatTick(tick)}
                </text>
              </g>
            );
          })}

          {/* X axis labels */}
          {points.map((pt, idx) => {
            if (idx % xLabelStep !== 0 && idx !== points.length - 1) return null;
            return (
              <text
                key={pt.isoDate + idx}
                x={getX(idx)}
                y={height - 8}
                textAnchor="middle"
                className="num fill-[#7A7D94] text-[11px]"
              >
                {pt.label}
              </text>
            );
          })}

          {/* Area wash (≤12%) */}
          <path d={areaPath} fill="url(#meridianSkyWash)" />

          {/* Previous period — quiet neutral hairline */}
          {comparePrevious && (
            <path
              d={prevPath}
              fill="none"
              stroke="rgba(27,20,51,0.32)"
              strokeWidth="1"
              strokeLinejoin="round"
            />
          )}

          {/* Primary line — completed periods */}
          <path
            d={completePath}
            fill="none"
            stroke={SKY}
            strokeWidth="1.5"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          {/* Incomplete current period */}
          {incompletePath && (
            <path
              d={incompletePath}
              fill="none"
              stroke={SKY}
              strokeWidth="1.5"
              strokeDasharray="4 4"
              strokeLinecap="round"
            />
          )}

          {/* Annotation markers */}
          {annotations.map((ann) => {
            if (ann.pointIndex >= points.length) return null;
            const x = getX(ann.pointIndex);
            const y = getY(currentValues[ann.pointIndex]);
            const color = annotationColor(ann.category);
            const isSelected = selectedAnnotation?.id === ann.id;
            return (
              <g
                key={ann.id}
                className="cursor-pointer"
                onClick={() => setSelectedAnnotation(isSelected ? null : ann)}
              >
                <line
                  x1={x}
                  y1={padTop}
                  x2={x}
                  y2={padTop + chartH}
                  stroke={color}
                  strokeWidth="1"
                  strokeDasharray="2 3"
                  strokeOpacity={isSelected ? 0.8 : 0.3}
                />
                <rect
                  x={x - 4}
                  y={padTop - 14}
                  width="8"
                  height="8"
                  rx="2"
                  fill={isSelected ? color : '#F7F8FC'}
                  stroke={color}
                  strokeWidth="1"
                />
                <circle cx={x} cy={y} r={3} fill="#F7F8FC" stroke={color} strokeWidth="1.5" />
              </g>
            );
          })}

          {/* Hover crosshair */}
          {hoverIndex !== null && hoveredCurr !== null && (
            <g>
              <line
                x1={getX(hoverIndex)}
                y1={padTop}
                x2={getX(hoverIndex)}
                y2={padTop + chartH}
                stroke="rgba(27,20,51,0.18)"
                strokeWidth="1"
              />
              {comparePrevious && hoveredPrev !== null && (
                <circle
                  cx={getX(hoverIndex)}
                  cy={getY(hoveredPrev)}
                  r="3"
                  fill="#F7F8FC"
                  stroke="rgba(27,20,51,0.5)"
                  strokeWidth="1.5"
                />
              )}
              <circle
                cx={getX(hoverIndex)}
                cy={getY(hoveredCurr)}
                r="4"
                fill={SKY}
                stroke="#F7F8FC"
                strokeWidth="2"
              />
            </g>
          )}

          {/* Invisible hit targets */}
          {points.map((pt, idx) => {
            const x = getX(idx);
            const sliceW = chartW / Math.max(1, points.length - 1);
            return (
              <rect
                key={`hit-${pt.isoDate}-${idx}`}
                x={Math.max(padLeft, x - sliceW / 2)}
                y={padTop}
                width={sliceW}
                height={chartH}
                fill="transparent"
                onMouseEnter={() => setHoverIndex(idx)}
              />
            );
          })}
        </svg>

        {/* Tooltip */}
        {hoverIndex !== null && hoveredPoint && hoveredCurr !== null && hoveredPrev !== null && (
          <div
            className="pointer-events-none absolute top-2 z-20 w-52 rounded-md bg-[#FFFFFF] p-3 shadow-[var(--shadow-pop)]"
            style={{
              left: hoverIndex > points.length * 0.62 ? '24px' : undefined,
              right: hoverIndex <= points.length * 0.62 ? '24px' : undefined,
            }}
          >
            <div className="mb-2 flex items-center justify-between border-b border-[rgba(27,20,51,0.12)] pb-2 text-[13px]">
              <span className="num text-[var(--text-1)]">{hoveredPoint.label}</span>
              <span className="num text-[12px] text-[var(--text-3)]">{hoveredPoint.isoDate}</span>
            </div>
            <div className="space-y-1 text-[13px]">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-[var(--text-2)]">
                  <span className="dot bg-[#7C58C9]" />
                  Current
                </span>
                <span className="num font-medium text-[var(--text-1)]">{formatVal(hoveredCurr)}</span>
              </div>
              {comparePrevious && (
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-[var(--text-2)]">
                    <span className="dot bg-[rgba(27,20,51,0.4)]" />
                    Previous
                  </span>
                  <span className="num text-[var(--text-2)]">{formatVal(hoveredPrev)}</span>
                </div>
              )}
              {comparePrevious && (
                <div className="mt-1 flex items-center justify-between border-t border-[rgba(27,20,51,0.12)] pt-2">
                  <span className="text-[12px] text-[var(--text-3)]">Change</span>
                  <span
                    className={`num text-[12px] font-medium ${
                      hoveredCurr >= hoveredPrev ? 'text-[var(--pos)]' : 'text-[var(--neg)]'
                    }`}
                  >
                    {hoveredCurr >= hoveredPrev ? '+' : ''}
                    {(((hoveredCurr - hoveredPrev) / Math.max(1, hoveredPrev)) * 100).toFixed(1)}%
                  </span>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Annotation chips */}
      {annotations.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto px-5 py-3 seam-t">
          <span className="shrink-0 text-[12px] text-[var(--text-3)]">Annotations</span>
          {annotations.map((ann) => {
            const active = selectedAnnotation?.id === ann.id;
            const color = annotationColor(ann.category);
            return (
              <button
                key={ann.id}
                type="button"
                onClick={() => setSelectedAnnotation(active ? null : ann)}
                className={`inline-flex h-7 shrink-0 items-center gap-2 rounded-md border px-2 text-[12px] transition-colors ${
                  active
                    ? 'border-[var(--border-strong)] bg-[var(--active)] text-[var(--text-1)]'
                    : 'border-[var(--border)] text-[var(--text-2)] hover:bg-[var(--hover)] hover:text-[var(--text-1)]'
                }`}
              >
                <span className="dot" style={{ backgroundColor: color }} />
                <span>{ann.title}</span>
                <span className="num text-[var(--text-3)]">{ann.dateLabel}</span>
              </button>
            );
          })}
        </div>
      )}

      {selectedAnnotation && (
        <div className="flex items-start justify-between gap-4 px-5 py-4 seam-t">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[13px] font-medium text-[var(--text-1)]">
                {selectedAnnotation.title}
              </span>
              <span className="num text-[12px] text-[var(--text-2)]">{selectedAnnotation.impact}</span>
              <span className="num text-[12px] text-[var(--text-3)]">
                · {selectedAnnotation.dateLabel}
              </span>
            </div>
            <p className="max-w-[68ch] text-[13px] text-[var(--text-2)]">
              {selectedAnnotation.description}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSelectedAnnotation(null)}
            className="icon-btn"
            aria-label="Close annotation"
          >
            <X className="h-3.5 w-3.5" strokeWidth={1.5} absoluteStrokeWidth />
          </button>
        </div>
      )}
    </div>
  );
};
