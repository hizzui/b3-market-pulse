import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { B3_TRANSLATIONS, type Lang } from '../i18n';
import {
  computeCorrelationMatrix,
  computeMonthlyReturnsMatrix,
  formatPct,
  type B3AssetTicker,
  type B3PortfolioAnalytics,
  type MonthlyReturnCell,
  type MonthlyReturnRow,
} from '../data/b3QuantEngine';
import { PageHeader, Panel } from '../components/PageKit';
import { staggerContainer } from '../motion';

interface B3ReturnsPageProps {
  lang: Lang;
  analytics: B3PortfolioAnalytics;
  weights: Partial<Record<B3AssetTicker, number>>;
}

export const B3ReturnsPage: React.FC<B3ReturnsPageProps> = ({
  lang,
  analytics,
  weights,
}) => {
  const t = B3_TRANSLATIONS[lang];
  const monthly = useMemo(() => computeMonthlyReturnsMatrix(weights), [weights]);
  const corr = useMemo(
    () => computeCorrelationMatrix(analytics.timeframe),
    [analytics.timeframe],
  );

  const [selectedCell, setSelectedCell] = useState<{
    row: MonthlyReturnRow;
    cell: MonthlyReturnCell;
  } | null>(() => {
    const firstRow = monthly.rows[0];
    const lastCell = firstRow?.cells[firstRow.cells.length - 1];
    return firstRow && lastCell ? { row: firstRow, cell: lastCell } : null;
  });

  const monthLabels = lang === 'pt' ? monthly.monthLabelsPt : monthly.monthLabelsEn;

  const cellStyle = (pct: number) => {
    const intensity = Math.min(1, Math.abs(pct) / 14);
    if (pct >= 0) {
      return {
        backgroundColor: `rgba(22, 135, 97, ${(0.08 + intensity * 0.26).toFixed(2)})`,
        color: '#168761',
      };
    }
    return {
      backgroundColor: `rgba(220, 38, 38, ${(0.07 + intensity * 0.24).toFixed(2)})`,
      color: '#dc2626',
    };
  };

  const corrStyle = (v: number) => {
    if (v >= 0.99) return { backgroundColor: '#f1f5f9', color: '#60737a' };
    const abs = Math.abs(v);
    if (v >= 0) {
      return {
        backgroundColor: `rgba(49, 97, 223, ${(0.07 + abs * 0.24).toFixed(2)})`,
        color: '#3161df',
      };
    }
    return {
      backgroundColor: `rgba(220, 38, 38, ${(0.07 + abs * 0.22).toFixed(2)})`,
      color: '#dc2626',
    };
  };

  return (
    <div className="space-y-6">
      <PageHeader title={t.returns.title} subtitle={t.returns.subtitle} />

      <motion.div variants={staggerContainer} initial="hidden" animate="visible" className="space-y-4">
        {/* Monthly Returns Heatmap Matrix */}
        <Panel
          title={t.returns.heatmapTitle}
          subtitle={t.returns.heatmapSub}
          flush
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[840px] border-collapse text-[12px]">
              <thead className="seam-b text-[var(--text-3)]">
                <tr className="h-9">
                  <th className="px-4 text-left font-medium">{t.returns.monthCol}</th>
                  {monthLabels.map((m) => (
                    <th key={m} className="px-1.5 text-center font-medium num">
                      {m}
                    </th>
                  ))}
                  <th className="px-4 text-right font-medium">{t.returns.totalCol}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {monthly.rows.map((row) => (
                  <tr key={row.ticker} className="h-11">
                    <td className="px-4">
                      <div className="flex items-center gap-2">
                        <span className="dot" style={{ backgroundColor: row.color }} />
                        <span className="font-medium text-[var(--text-1)]">{row.short}</span>
                        <span className="hidden text-[11px] text-[var(--text-3)] sm:inline">
                          {row.name}
                        </span>
                      </div>
                    </td>
                    {row.cells.map((cell) => {
                      const isSel =
                        selectedCell?.row.ticker === row.ticker &&
                        selectedCell?.cell.monthKey === cell.monthKey;
                      return (
                        <td key={cell.monthKey} className="p-1 text-center">
                          <button
                            type="button"
                            onClick={() => setSelectedCell({ row, cell })}
                            style={cellStyle(cell.returnPct)}
                            className={`num h-8 w-full rounded-[4px] font-medium transition-transform ${
                              isSel
                                ? 'ring-1 ring-[var(--text-1)] ring-offset-1'
                                : 'hover:opacity-85'
                            }`}
                          >
                            {cell.returnPct >= 0 ? '+' : ''}
                            {cell.returnPct.toFixed(1)}%
                          </button>
                        </td>
                      );
                    })}
                    <td
                      className={`num px-4 text-right font-semibold ${
                        row.cumulativePct >= 0 ? 'text-[var(--pos)]' : 'text-[var(--neg)]'
                      }`}
                    >
                      {formatPct(row.cumulativePct)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Selected Month Audit Footer */}
          <div className="seam-t flex flex-wrap items-center justify-between gap-4 bg-[var(--sunken)]/60 px-5 py-3.5 text-[12px]">
            {selectedCell ? (
              <>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-semibold text-[var(--text-1)]">
                    {selectedCell.row.short} ·{' '}
                    {lang === 'pt' ? selectedCell.cell.labelPt : selectedCell.cell.labelEn}
                  </span>
                  <span aria-hidden="true" className="text-[var(--text-4)]">
                    ·
                  </span>
                  <span
                    className={`num font-semibold ${
                      selectedCell.cell.returnPct >= 0 ? 'text-[var(--pos)]' : 'text-[var(--neg)]'
                    }`}
                  >
                    {formatPct(selectedCell.cell.returnPct)}
                  </span>
                  <span aria-hidden="true" className="text-[var(--text-4)]">
                    ·
                  </span>
                  <span className="num text-[var(--text-2)]">
                    {t.returns.vsIbovMonth}:{' '}
                    {formatPct(selectedCell.cell.returnPct - selectedCell.cell.ibovReturnPct)}
                  </span>
                </div>
                <div className="num flex flex-wrap items-center gap-4 text-[var(--text-3)]">
                  <span>
                    {t.returns.startPrice}:{' '}
                    <strong className="font-medium text-[var(--text-2)]">
                      {selectedCell.row.ticker === 'PORTFOLIO'
                        ? selectedCell.cell.startPrice.toFixed(1)
                        : selectedCell.row.ticker === '^BVSP'
                          ? selectedCell.cell.startPrice.toLocaleString('pt-BR')
                          : `R$ ${selectedCell.cell.startPrice.toFixed(2)}`}
                    </strong>
                  </span>
                  <span>
                    {t.returns.endPrice}:{' '}
                    <strong className="font-medium text-[var(--text-2)]">
                      {selectedCell.row.ticker === 'PORTFOLIO'
                        ? selectedCell.cell.endPrice.toFixed(1)
                        : selectedCell.row.ticker === '^BVSP'
                          ? selectedCell.cell.endPrice.toLocaleString('pt-BR')
                          : `R$ ${selectedCell.cell.endPrice.toFixed(2)}`}
                    </strong>
                  </span>
                  <span>
                    {selectedCell.cell.sessions} {t.returns.tradingDays}
                  </span>
                </div>
              </>
            ) : (
              <span className="text-[var(--text-3)]">{t.returns.auditEmpty}</span>
            )}
          </div>
        </Panel>

        {/* Daily Return Correlation Matrix */}
        <Panel
          title={`${t.returns.corrTitle} (${analytics.timeframe})`}
          subtitle={t.returns.corrSub}
          flush
        >
          <div className="overflow-x-auto p-4">
            <table className="w-full min-w-[520px] border-separate border-spacing-1 text-[12px]">
              <thead>
                <tr>
                  <th className="px-3 py-2 text-left font-medium text-[var(--text-3)]">
                    {t.assets.colAsset}
                  </th>
                  {corr.labels.map((lbl) => (
                    <th key={lbl} className="px-2 py-2 text-center font-medium text-[var(--text-2)]">
                      {lbl}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {corr.labels.map((rowLbl, rIdx) => (
                  <tr key={rowLbl}>
                    <td className="px-3 py-2 font-medium text-[var(--text-1)]">{rowLbl}</td>
                    {corr.matrix[rIdx].map((val, cIdx) => (
                      <td
                        key={`${rIdx}-${cIdx}`}
                        style={corrStyle(val)}
                        className="num rounded-[4px] py-2.5 text-center font-medium"
                      >
                        {val.toFixed(2)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </motion.div>
    </div>
  );
};
