import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, RotateCcw, SlidersHorizontal } from 'lucide-react';
import type {
  ChannelFilter,
  DateRange,
  DeviceFilter,
  GlobalQueryState,
  Granularity,
  PlanFilter,
  RegionFilter,
} from '../types';

interface GlobalFilterBarProps {
  query: GlobalQueryState;
  onChange: (next: GlobalQueryState) => void;
}

const DATE_RANGES: DateRange[] = ['7D', '30D', '90D', 'YTD'];
const GRANULARITIES: Granularity[] = ['Day', 'Week', 'Month'];
const CHANNELS: ChannelFilter[] = ['All', 'Product-Led', 'Organic', 'Paid Search', 'Partner'];
const DEVICES: DeviceFilter[] = ['All', 'Desktop', 'Mobile', 'Tablet'];
const PLANS: PlanFilter[] = ['All', 'Enterprise', 'Growth', 'Starter'];
const REGIONS: RegionFilter[] = ['All', 'North America', 'EMEA', 'APAC'];

const ICON = { strokeWidth: 1.5, absoluteStrokeWidth: true } as const;

export const GlobalFilterBar: React.FC<GlobalFilterBarProps> = ({ query, onChange }) => {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const popRef = useRef<HTMLDivElement>(null);

  const activeFilterCount = [
    query.filters.channel !== 'All',
    query.filters.device !== 'All',
    query.filters.plan !== 'All',
    query.filters.region !== 'All',
  ].filter(Boolean).length;

  useEffect(() => {
    if (!filtersOpen) return;
    const onDown = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) setFiltersOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFiltersOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [filtersOpen]);

  const updateFilter = <K extends keyof GlobalQueryState['filters']>(
    key: K,
    value: GlobalQueryState['filters'][K],
  ) => {
    onChange({
      ...query,
      filters: {
        ...query.filters,
        [key]: value,
      },
    });
  };

  const resetFilters = () => {
    onChange({
      ...query,
      filters: {
        channel: 'All',
        device: 'All',
        plan: 'All',
        region: 'All',
      },
    });
  };

  const selects = (layout: 'inline' | 'stacked') => (
    <>
      <FilterSelect
        layout={layout}
        label="Channel"
        value={query.filters.channel}
        options={CHANNELS}
        onChange={(v) => updateFilter('channel', v as ChannelFilter)}
      />
      <FilterSelect
        layout={layout}
        label="Device"
        value={query.filters.device}
        options={DEVICES}
        onChange={(v) => updateFilter('device', v as DeviceFilter)}
      />
      <FilterSelect
        layout={layout}
        label="Plan"
        value={query.filters.plan}
        options={PLANS}
        onChange={(v) => updateFilter('plan', v as PlanFilter)}
      />
      <FilterSelect
        layout={layout}
        label="Region"
        value={query.filters.region}
        options={REGIONS}
        onChange={(v) => updateFilter('region', v as RegionFilter)}
      />
    </>
  );

  return (
    <div className="flex min-h-12 shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--ground)] px-4 py-2 md:h-12 md:flex-nowrap md:gap-4 md:py-0 lg:px-6">
      {/* Left: time range, granularity, compare */}
      <div className="flex min-w-0 flex-wrap items-center gap-2 md:flex-nowrap md:gap-3">
        <div className="seg" role="group" aria-label="Date range">
          {DATE_RANGES.map((range) => (
            <button
              key={range}
              type="button"
              data-active={query.dateRange === range}
              aria-pressed={query.dateRange === range}
              onClick={() => onChange({ ...query, dateRange: range })}
            >
              {range}
            </button>
          ))}
        </div>

        <div className="seg hidden sm:inline-flex" role="group" aria-label="Granularity">
          {GRANULARITIES.map((g) => (
            <button
              key={g}
              type="button"
              data-active={query.granularity === g}
              aria-pressed={query.granularity === g}
              onClick={() => onChange({ ...query, granularity: g })}
            >
              {g}
            </button>
          ))}
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={query.comparePrevious}
          onClick={() => onChange({ ...query, comparePrevious: !query.comparePrevious })}
          className="hidden h-7 items-center gap-2 rounded-md px-2 text-[12px] text-[var(--text-2)] transition-colors hover:bg-[var(--hover)] hover:text-[var(--text-1)] md:inline-flex"
        >
          <span
            className={`relative h-[14px] w-6 rounded-full transition-colors ${
              query.comparePrevious ? 'bg-[var(--text-1)]' : 'bg-[rgba(27,20,51,0.14)]'
            }`}
          >
            <span
              className={`absolute top-[2px] h-[10px] w-[10px] rounded-full transition-[left] duration-200 ${
                query.comparePrevious ? 'left-3 bg-white' : 'left-[2px] bg-[var(--text-2)]'
              }`}
            />
          </span>
          <span className="whitespace-nowrap">Compare previous</span>
        </button>
      </div>

      {/* Right: segment filters (inline ≥1280px, popover below) */}
      <div className="flex shrink-0 flex-nowrap items-center gap-2">
        <div className="hidden items-center gap-2 xl:flex">{selects('inline')}</div>

        <div ref={popRef} className="relative xl:hidden">
          <button
            type="button"
            onClick={() => setFiltersOpen((v) => !v)}
            aria-expanded={filtersOpen}
            className={`btn btn-sm ${activeFilterCount > 0 ? 'btn-outline' : 'btn-ghost'}`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" {...ICON} />
            <span>Filters</span>
            {activeFilterCount > 0 && (
              <span className="num text-[var(--text-3)]">· {activeFilterCount}</span>
            )}
          </button>
          {filtersOpen && (
            <div className="pop-enter absolute right-0 top-[calc(100%+6px)] z-40 w-64 rounded-lg bg-[var(--raised)] p-2 shadow-[var(--shadow-pop)]">
              <div className="space-y-1">{selects('stacked')}</div>
              {activeFilterCount > 0 && (
                <div className="mt-2 border-t border-[var(--border)] pt-2">
                  <button type="button" onClick={resetFilters} className="btn btn-sm btn-ghost w-full justify-start">
                    <RotateCcw className="h-3.5 w-3.5" {...ICON} />
                    Clear filters
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {activeFilterCount > 0 && (
          <button
            type="button"
            onClick={resetFilters}
            className="btn btn-sm btn-ghost hidden xl:inline-flex"
            title="Reset all segment filters"
          >
            <RotateCcw className="h-3.5 w-3.5" {...ICON} />
            <span>Reset</span>
            <span className="num text-[var(--text-3)]">{activeFilterCount}</span>
          </button>
        )}
      </div>
    </div>
  );
};

interface FilterSelectProps {
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
  layout: 'inline' | 'stacked';
}

const FilterSelect: React.FC<FilterSelectProps> = ({ label, value, options, onChange, layout }) => {
  const isFiltered = value !== 'All';
  const shell =
    layout === 'inline'
      ? `h-7 rounded-md border px-2 ${
          isFiltered
            ? 'border-[var(--border-strong)] bg-[var(--active)]'
            : 'border-[var(--border)] hover:border-[var(--border-strong)]'
        }`
      : `h-8 w-full justify-between rounded-md px-2 hover:bg-[var(--hover)] ${isFiltered ? 'bg-[var(--active)]' : ''}`;
  return (
    <label className={`relative inline-flex items-center gap-1 text-[12px] transition-colors ${shell}`}>
      <span className="text-[var(--text-3)]">{label}</span>
      <span className="flex items-center gap-1">
        <select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={`cursor-pointer appearance-none bg-transparent pr-4 text-[12px] font-medium rounded-[4px] ${
            isFiltered ? 'text-[var(--text-1)]' : 'text-[var(--text-2)]'
          } ${layout === 'stacked' ? 'text-right' : ''}`}
        >
          {options.map((opt) => (
            <option key={opt} value={opt} className="bg-[#FFFFFF] text-[#1B1433]">
              {opt}
            </option>
          ))}
        </select>
        <ChevronDown
          className="pointer-events-none absolute right-2 h-3 w-3 text-[var(--text-3)]"
          {...ICON}
        />
      </span>
    </label>
  );
};
