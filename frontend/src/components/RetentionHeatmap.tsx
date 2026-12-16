import React, { useState } from 'react';
import type { CohortCell, CohortRow } from '../types';
import { formatCompact } from '../data/analyticsEngine';

interface RetentionHeatmapProps {
  rows: CohortRow[];
  periodLabels: string[];
  compact?: boolean;
  selectedCellKey?: string | null;
  onSelectCell?: (row: CohortRow, cell: CohortCell, periodLabel: string) => void;
}

// Electric Sky alpha ramp over the #FFFFFF panel.
const RAMP = (alpha: number) => `rgba(124, 88, 201, ${alpha})`;

function getCellStyle(pct: number, isPeriodZero: boolean): { bg: string; text: string } {
  if (isPeriodZero) {
    return { bg: 'rgba(27, 20, 51, 0.06)', text: 'var(--text-2)' };
  }
  if (pct >= 65) return { bg: RAMP(0.56), text: 'var(--text-1)' };
  if (pct >= 50) return { bg: RAMP(0.4), text: 'var(--text-1)' };
  if (pct >= 38) return { bg: RAMP(0.26), text: 'var(--text-1)' };
  if (pct >= 28) return { bg: RAMP(0.15), text: 'var(--text-2)' };
  return { bg: RAMP(0.07), text: 'var(--text-3)' };
}

export const RetentionHeatmap: React.FC<RetentionHeatmapProps> = ({
  rows,
  periodLabels,
  compact = false,
  selectedCellKey,
  onSelectCell,
}) => {
  const [hovered, setHovered] = useState<{
    cohort: string;
    period: string;
    cell: CohortCell;
    size: number;
  } | null>(null);

  const visibleRows = compact ? rows.slice(0, 5) : rows;

  return (
    <div className={compact ? '' : 'divide-y divide-[var(--border)]'}>
      {/* Hover readout */}
      {!compact && (
        <div className="flex min-h-[44px] flex-wrap items-center justify-between gap-3 px-5 py-2 text-[13px]">
          {hovered ? (
            <div className="num flex flex-wrap items-center gap-4">
              <span className="font-medium text-[var(--text-1)]">
                {hovered.cohort} · {hovered.period}
              </span>
              <span className="text-[var(--text-1)]">
                {hovered.cell.retentionPct.toFixed(1)}% retained
              </span>
              <span className="inline-flex items-center gap-2 text-[var(--text-2)]">
                <span className="dot bg-[var(--pos)]" />
                {hovered.cell.retainedUsers.toLocaleString()} active
              </span>
              <span className="inline-flex items-center gap-2 text-[var(--text-2)]">
                <span className="dot bg-[var(--neg)]" />
                {hovered.cell.churnedUsers.toLocaleString()} churned
              </span>
              <span className="text-[var(--text-3)]">of {hovered.size.toLocaleString()} accounts</span>
            </div>
          ) : (
            <span className="text-[var(--text-3)]">
              Hover a cell for its breakdown, or select it to inspect accounts.
            </span>
          )}

          <div className="flex items-center gap-2 text-[12px] text-[var(--text-3)]">
            <span>Low</span>
            <div className="flex gap-0.5">
              {[0.07, 0.15, 0.26, 0.4, 0.56].map((op) => (
                <span
                  key={op}
                  className="h-3 w-4 rounded-[2px]"
                  style={{ backgroundColor: RAMP(op) }}
                />
              ))}
            </div>
            <span>High</span>
          </div>
        </div>
      )}

      {/* Matrix table */}
      <div className={compact ? 'overflow-x-auto' : 'overflow-x-auto px-4 py-4'}>
        <table className="w-full border-separate border-spacing-[2px] text-left">
          <thead>
            <tr>
              <th className="min-w-[104px] px-2 pb-2 text-[12px] font-medium text-[var(--text-3)]">
                Cohort
              </th>
              <th className="min-w-[66px] px-2 pb-2 text-right text-[12px] font-medium text-[var(--text-3)]">
                Users
              </th>
              {periodLabels.map((lbl) => (
                <th
                  key={lbl}
                  className="num min-w-[58px] px-2 pb-2 text-center text-[12px] font-medium text-[var(--text-3)]"
                >
                  {lbl}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visibleRows.map((row) => (
              <tr key={row.id}>
                <td className="num whitespace-nowrap px-2 text-[12px] font-medium text-[var(--text-2)]">
                  {row.cohortLabel}
                </td>
                <td className="num px-2 text-right text-[12px] text-[var(--text-3)]">
                  {formatCompact(row.cohortSize)}
                </td>
                {periodLabels.map((pLbl, pIdx) => {
                  const cell = row.cells[pIdx];
                  if (!cell) {
                    return (
                      <td
                        key={pLbl}
                        className="rounded-[4px] bg-[rgba(27,20,51,0.015)] text-center text-[12px] text-[var(--text-4)]"
                      >
                        —
                      </td>
                    );
                  }
                  const style = getCellStyle(cell.retentionPct, pIdx === 0);
                  const cellKey = `${row.id}:${pIdx}`;
                  const isSelected = selectedCellKey === cellKey;
                  return (
                    <td key={pLbl} className="p-0">
                      <button
                        type="button"
                        onMouseEnter={() =>
                          setHovered({
                            cohort: row.cohortLabel,
                            period: pLbl,
                            cell,
                            size: row.cohortSize,
                          })
                        }
                        onMouseLeave={() => setHovered(null)}
                        onClick={() => onSelectCell?.(row, cell, pLbl)}
                        style={{ backgroundColor: style.bg, color: style.text }}
                        className={`num w-full rounded-[4px] px-2 ${
                          compact ? 'h-7 text-[12px]' : 'h-9 text-[12px]'
                        } font-medium transition-shadow hover:shadow-[inset_0_0_0_1px_rgba(27,20,51,0.35)] ${
                          isSelected ? 'shadow-[inset_0_0_0_1px_var(--text-1)]' : ''
                        }`}
                      >
                        {cell.retentionPct.toFixed(1)}%
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
