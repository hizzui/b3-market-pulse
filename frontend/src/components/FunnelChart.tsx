import React from 'react';
import { ArrowDownRight, ChevronRight, Monitor, Smartphone, Users } from 'lucide-react';
import type { FunnelStepResult } from '../types';
import { formatCompact } from '../data/analyticsEngine';

interface FunnelChartProps {
  steps: FunnelStepResult[];
  breakdown: 'none' | 'device' | 'channel';
  compact?: boolean;
  onInspectStep?: (step: FunnelStepResult) => void;
}

// Monochrome ink ramp for channel series; accent reserved for the lead series.
const CHANNEL_COLORS: Record<string, string> = {
  'Product-Led': 'var(--accent)',
  Organic: 'rgba(27, 20, 51, 0.72)',
  'Paid Search': 'rgba(27, 20, 51, 0.44)',
  Partner: 'rgba(27, 20, 51, 0.24)',
};

export const FunnelChart: React.FC<FunnelChartProps> = ({
  steps,
  breakdown,
  compact = false,
  onInspectStep,
}) => {
  if (steps.length === 0) {
    return (
      <div className="flex h-48 items-center justify-center rounded-[8px] border border-dashed border-[var(--border)] text-[13px] text-[var(--text-3)]">
        Add at least one event step to compute funnel conversions.
      </div>
    );
  }

  return (
    <div className="divide-y divide-[var(--border)]">
      {steps.map((step, idx) => {
        const barWidth = Math.max(8, step.conversionFromStart);
        return (
          <div
            key={`${step.eventId}-${idx}`}
            onClick={() => onInspectStep?.(step)}
            className={`group ${compact ? 'py-3 first:pt-0 last:pb-0' : 'px-5 py-4'} ${
              onInspectStep ? 'row cursor-pointer' : ''
            }`}
          >
            {/* Drop-off connector between steps */}
            {idx > 0 && !compact && (
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <span className="delta delta-neg num">
                  <ArrowDownRight className="h-3 w-3" strokeWidth={1.5} absoluteStrokeWidth />
                  -{step.dropOffPct.toFixed(1)}%
                </span>
                <span className="num text-[12px] text-[var(--text-3)]">
                  {step.conversionFromPrev.toFixed(1)}% step conversion · median{' '}
                  {steps[idx - 1].medianMinutes}m
                </span>
              </div>
            )}

            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-3">
                <span className="num grid h-5 min-w-5 place-items-center rounded-[5px] border border-[var(--border)] px-1 text-[12px] font-medium text-[var(--text-2)]">
                  {idx + 1}
                </span>
                <span className="truncate text-[13px] font-medium text-[var(--text-1)]">
                  {step.label}
                </span>
                {!compact && (
                  <code className="sql-code truncate text-[var(--text-3)]">{step.eventName}</code>
                )}
              </div>

              <div className="flex items-center gap-3">
                <div className="flex items-baseline gap-2">
                  <span className="num text-[14px] font-semibold text-[var(--text-1)]">
                    {step.conversionFromStart.toFixed(1)}%
                  </span>
                  <span className="num text-[12px] text-[var(--text-3)]">
                    {formatCompact(step.count)} users
                  </span>
                </div>
                {onInspectStep && (
                  <span className="hidden items-center gap-1 text-[12px] font-medium text-[var(--text-3)] transition-colors group-hover:text-[var(--text-1)] sm:inline-flex">
                    <Users className="h-3.5 w-3.5" strokeWidth={1.5} absoluteStrokeWidth />
                    Inspect
                    <ChevronRight className="h-3 w-3" strokeWidth={1.5} absoluteStrokeWidth />
                  </span>
                )}
              </div>
            </div>

            {/* Main bar or breakdown bars */}
            {breakdown === 'none' && (
              <div className="h-2 w-full overflow-hidden rounded-[3px] bg-[rgba(27,20,51,0.05)]">
                <div
                  className="h-full rounded-[3px] bg-[var(--accent)] transition-[width] duration-300"
                  style={{ width: `${barWidth}%` }}
                />
              </div>
            )}

            {breakdown === 'device' && (
              <div className="grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-2">
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="flex items-center gap-2 text-[var(--text-2)]">
                      <Monitor className="h-3.5 w-3.5 text-[var(--text-3)]" strokeWidth={1.5} absoluteStrokeWidth />
                      Desktop
                    </span>
                    <span className="num text-[var(--text-1)]">
                      {step.desktopRate.toFixed(1)}%{' '}
                      <span className="text-[var(--text-3)]">({formatCompact(step.desktopCount)})</span>
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-[3px] bg-[rgba(27,20,51,0.05)]">
                    <div
                      className="h-full rounded-[3px] bg-[var(--accent)] transition-[width] duration-300"
                      style={{ width: `${Math.max(5, step.desktopRate)}%` }}
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="flex items-center gap-2 text-[var(--text-2)]">
                      <Smartphone className="h-3.5 w-3.5 text-[var(--text-3)]" strokeWidth={1.5} absoluteStrokeWidth />
                      Mobile
                    </span>
                    <span className="num text-[var(--text-1)]">
                      {step.mobileRate.toFixed(1)}%{' '}
                      <span className="text-[var(--text-3)]">({formatCompact(step.mobileCount)})</span>
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-[3px] bg-[rgba(27,20,51,0.05)]">
                    <div
                      className="h-full rounded-[3px] bg-[rgba(27,20,51,0.52)] transition-[width] duration-300"
                      style={{ width: `${Math.max(5, step.mobileRate)}%` }}
                    />
                  </div>
                </div>
              </div>
            )}

            {breakdown === 'channel' && (
              <div className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
                {step.channelBreakdown.map((ch) => (
                  <div key={ch.channel} className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[12px]">
                      <span className="flex min-w-0 items-center gap-2 text-[var(--text-3)]">
                        <span
                          className="dot"
                          style={{ backgroundColor: CHANNEL_COLORS[ch.channel] ?? 'var(--text-2)' }}
                        />
                        <span className="truncate">{ch.channel}</span>
                      </span>
                      <span className="num font-medium text-[var(--text-1)]">
                        {ch.rate.toFixed(1)}%
                      </span>
                    </div>
                    <div className="h-1 w-full overflow-hidden rounded-[2px] bg-[rgba(27,20,51,0.05)]">
                      <div
                        className="h-full rounded-[2px] transition-[width] duration-300"
                        style={{
                          width: `${Math.max(6, ch.rate)}%`,
                          backgroundColor: CHANNEL_COLORS[ch.channel] ?? 'var(--text-2)',
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
