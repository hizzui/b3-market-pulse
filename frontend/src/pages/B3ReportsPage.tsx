import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Download, FileText, Plus, Printer } from 'lucide-react';
import { B3_TRANSLATIONS, getSectorLabel, type Lang } from '../i18n';
import {
  buildB3HistoricalCsv,
  buildB3MetricsCsv,
  formatBRL,
  formatPct,
  triggerCsvDownload,
  type B3PortfolioAnalytics,
} from '../data/b3QuantEngine';
import { ICON, PageHeader, Panel } from '../components/PageKit';
import { staggerContainer, staggerItem } from '../motion';

interface B3ReportsPageProps {
  lang: Lang;
  analytics: B3PortfolioAnalytics;
  onToast: (msg: string) => void;
}

interface ReportBrief {
  id: string;
  titlePt: string;
  titleEn: string;
  timeframe: string;
  createdAt: string;
  returnPct: number;
  ibovPct: number;
  alphaPct: number;
  sharpe: number;
  volPct: number;
  finalValue: number;
}

export const B3ReportsPage: React.FC<B3ReportsPageProps> = ({
  lang,
  analytics,
  onToast,
}) => {
  const t = B3_TRANSLATIONS[lang];

  const [reports, setReports] = useState<ReportBrief[]>(() => [
    {
      id: 'rep-initial',
      titlePt: `Lâmina Executiva B3 · Carteira (${analytics.timeframe})`,
      titleEn: `B3 Executive Portfolio Brief (${analytics.timeframe})`,
      timeframe: analytics.timeframe,
      createdAt: analytics.endDate,
      returnPct: analytics.portfolioReturnPct,
      ibovPct: analytics.ibovReturnPct,
      alphaPct: analytics.alphaPct,
      sharpe: analytics.sharpeRatio,
      volPct: analytics.portVolPct,
      finalValue: analytics.finalValue,
    },
  ]);

  const [activeId, setActiveId] = useState<string>('rep-initial');

  const activeReport = reports.find((r) => r.id === activeId) ?? reports[0];

  const handleGenerateBrief = () => {
    const nowLabel = new Date().toLocaleTimeString(lang === 'pt' ? 'pt-BR' : 'en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });
    const created: ReportBrief = {
      id: `rep-${Date.now()}`,
      titlePt: `Lâmina B3 (${analytics.timeframe}) · ${nowLabel}`,
      titleEn: `B3 Snapshot (${analytics.timeframe}) · ${nowLabel}`,
      timeframe: analytics.timeframe,
      createdAt: `${analytics.endDate} · ${nowLabel}`,
      returnPct: analytics.portfolioReturnPct,
      ibovPct: analytics.ibovReturnPct,
      alphaPct: analytics.alphaPct,
      sharpe: analytics.sharpeRatio,
      volPct: analytics.portVolPct,
      finalValue: analytics.finalValue,
    };
    setReports((prev) => [created, ...prev]);
    setActiveId(created.id);
    onToast(t.toast.reportCreated);
  };

  const handleDownloadMetrics = () => {
    triggerCsvDownload(
      `b3_asset_metrics_${analytics.timeframe.toLowerCase()}.csv`,
      buildB3MetricsCsv(analytics),
    );
    onToast(t.toast.csvExported);
  };

  const handleDownloadHistory = () => {
    triggerCsvDownload('b3_historical_prices_252d.csv', buildB3HistoricalCsv());
    onToast(t.toast.csvExported);
  };

  return (
    <div className="space-y-6">
      <PageHeader title={t.reports.title} subtitle={t.reports.subtitle}>
        <button type="button" onClick={handleDownloadMetrics} className="btn btn-outline">
          <Download className="h-4 w-4" {...ICON} />
          <span>{t.reports.downloadMetrics}</span>
        </button>
        <button type="button" onClick={handleDownloadHistory} className="btn btn-outline">
          <Download className="h-4 w-4" {...ICON} />
          <span>{t.reports.downloadPrices}</span>
        </button>
        <button type="button" onClick={handleGenerateBrief} className="btn btn-primary">
          <Plus className="h-4 w-4" {...ICON} />
          <span>{t.reports.generateBrief}</span>
        </button>
      </PageHeader>

      <motion.div
        variants={staggerContainer}
        initial="hidden"
        animate="visible"
        className="grid grid-cols-1 gap-4 xl:grid-cols-12"
      >
        {/* Left: Saved Briefings List */}
        <motion.div variants={staggerItem} className="xl:col-span-4">
          <Panel title={t.reports.savedTitle} flush>
            <div className="divide-y divide-[var(--border)]">
              {reports.map((rep) => {
                const active = rep.id === activeReport.id;
                return (
                  <button
                    key={rep.id}
                    type="button"
                    onClick={() => setActiveId(rep.id)}
                    className={`flex w-full items-start justify-between gap-3 px-5 py-4 text-left transition-colors ${
                      active ? 'bg-[var(--active)]' : 'hover:bg-[var(--hover)]'
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 text-[13px] font-medium text-[var(--text-1)]">
                        <FileText className="h-3.5 w-3.5 shrink-0 text-[var(--text-3)]" {...ICON} />
                        <span className="truncate">
                          {lang === 'pt' ? rep.titlePt : rep.titleEn}
                        </span>
                      </div>
                      <div className="num text-[12px] text-[var(--text-3)]">
                        {rep.createdAt} · {rep.timeframe}
                      </div>
                    </div>
                    <span
                      className={`num shrink-0 text-[13px] font-semibold ${
                        rep.returnPct >= 0 ? 'text-[var(--pos)]' : 'text-[var(--neg)]'
                      }`}
                    >
                      {formatPct(rep.returnPct)}
                    </span>
                  </button>
                );
              })}
            </div>
          </Panel>
        </motion.div>

        {/* Right: Printable Executive Report Preview */}
        <motion.div variants={staggerItem} className="xl:col-span-8">
          <Panel
            title={t.reports.previewTitle}
            subtitle={`${t.reports.generatedAt} ${activeReport.createdAt}`}
            actions={
              <button
                type="button"
                onClick={() => window.print()}
                className="btn btn-sm btn-outline"
              >
                <Printer className="h-3.5 w-3.5" {...ICON} />
                <span>{t.reports.printReport}</span>
              </button>
            }
          >
            <div className="space-y-6">
              <div>
                <h3
                  className="text-[18px] font-semibold tracking-[-0.02em] text-[var(--text-1)]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {lang === 'pt' ? activeReport.titlePt : activeReport.titleEn}
                </h3>
                <p className="mt-1 text-[13px] text-[var(--text-2)]">
                  {lang === 'pt'
                    ? `Resumo executivo de desempenho da cesta B3 frente ao benchmark Ibovespa (^BVSP), considerando aporte simulado de ${formatBRL(analytics.initialCapital, lang)} e taxa Selic de ${analytics.selicPct.toFixed(2)}% a.a.`
                    : `Executive performance summary of the B3 basket against the Ibovespa (^BVSP) benchmark, based on a simulated capital of ${formatBRL(analytics.initialCapital, lang)} and a ${analytics.selicPct.toFixed(2)}% Selic risk-free rate.`}
                </p>
              </div>

              {/* 4 KPI Summary Strip */}
              <div className="matrix grid grid-cols-2 divide-x divide-y divide-[var(--border)] sm:grid-cols-4 sm:divide-y-0">
                <div className="p-4">
                  <div className="text-[11px] text-[var(--text-3)]">{t.overview.kpiReturn}</div>
                  <div
                    className={`num mt-1 text-[20px] font-semibold ${
                      activeReport.returnPct >= 0 ? 'text-[var(--pos)]' : 'text-[var(--neg)]'
                    }`}
                  >
                    {formatPct(activeReport.returnPct)}
                  </div>
                </div>
                <div className="p-4">
                  <div className="text-[11px] text-[var(--text-3)]">
                    {t.overview.alpha} vs IBOV
                  </div>
                  <div
                    className={`num mt-1 text-[20px] font-semibold ${
                      activeReport.alphaPct >= 0 ? 'text-[var(--pos)]' : 'text-[var(--neg)]'
                    }`}
                  >
                    {activeReport.alphaPct >= 0 ? '+' : ''}
                    {activeReport.alphaPct.toFixed(2)} p.p.
                  </div>
                </div>
                <div className="p-4">
                  <div className="text-[11px] text-[var(--text-3)]">{t.overview.kpiVol}</div>
                  <div className="num mt-1 text-[20px] font-semibold text-[var(--text-1)]">
                    {activeReport.volPct.toFixed(1)}%
                  </div>
                </div>
                <div className="p-4">
                  <div className="text-[11px] text-[var(--text-3)]">{t.overview.kpiSharpe}</div>
                  <div className="num mt-1 text-[20px] font-semibold text-[var(--text-1)]">
                    {activeReport.sharpe.toFixed(2)}
                  </div>
                </div>
              </div>

              {/* Composition Table */}
              <div className="space-y-2">
                <div className="text-[13px] font-medium text-[var(--text-1)]">
                  {t.reports.composition}
                </div>
                <div className="overflow-x-auto rounded-[6px] border border-[var(--border)]">
                  <table className="w-full min-w-[520px] text-left text-[12px]">
                    <thead className="seam-b bg-[var(--sunken)] text-[var(--text-3)]">
                      <tr className="h-8">
                        <th className="px-3 font-medium">{t.assets.colAsset}</th>
                        <th className="px-3 text-right font-medium">{t.assets.colWeight}</th>
                        <th className="px-3 text-right font-medium">{t.assets.colPrice}</th>
                        <th className="px-3 text-right font-medium">{t.assets.colReturn}</th>
                        <th className="px-3 text-right font-medium">{t.assets.colVol}</th>
                        <th className="px-3 text-right font-medium">{t.assets.colBeta}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {analytics.assets.map((a) => (
                        <tr key={a.ticker} className="h-9">
                          <td className="px-3 font-medium text-[var(--text-1)]">
                            {a.short}{' '}
                            <span className="font-normal text-[var(--text-3)]">
                              · {getSectorLabel(a.sector, lang)}
                            </span>
                          </td>
                          <td className="num px-3 text-right">{a.weightPct.toFixed(1)}%</td>
                          <td className="num px-3 text-right">R$ {a.currentPrice.toFixed(2)}</td>
                          <td
                            className={`num px-3 text-right font-medium ${
                              a.periodReturnPct >= 0 ? 'text-[var(--pos)]' : 'text-[var(--neg)]'
                            }`}
                          >
                            {formatPct(a.periodReturnPct)}
                          </td>
                          <td className="num px-3 text-right">{a.volatilityPct.toFixed(1)}%</td>
                          <td className="num px-3 text-right">{a.beta.toFixed(2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </Panel>
        </motion.div>
      </motion.div>
    </div>
  );
};
