import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Plus, X } from 'lucide-react';
import { B3_TRANSLATIONS, type Lang } from '../i18n';
import {
  B3_ASSETS_META,
  computeMarketAlerts,
  type B3AssetTicker,
  type B3PortfolioAnalytics,
  type MarketSignalAlert,
} from '../data/b3QuantEngine';
import { EmptyState, ICON, KpiStrip, PageHeader } from '../components/PageKit';
import { staggerContainer, staggerItem } from '../motion';

interface B3AlertsPageProps {
  lang: Lang;
  analytics: B3PortfolioAnalytics;
  onToast: (msg: string) => void;
}

export const B3AlertsPage: React.FC<B3AlertsPageProps> = ({
  lang,
  analytics,
  onToast,
}) => {
  const t = B3_TRANSLATIONS[lang];
  const baseAlerts = useMemo(() => computeMarketAlerts(analytics), [analytics]);

  const [customAlerts, setCustomAlerts] = useState<MarketSignalAlert[]>([]);
  const [ackedIds, setAckedIds] = useState<Record<string, boolean>>({});
  const [filter, setFilter] = useState<'all' | 'opportunity' | 'risk'>('all');
  const [showModal, setShowModal] = useState(false);

  const [ruleTicker, setRuleTicker] = useState<B3AssetTicker>('PETR4.SA');
  const [ruleCondition, setRuleCondition] = useState<'price_above' | 'price_below' | 'vol_above'>('price_above');
  const [ruleValue, setRuleValue] = useState('68.00');

  const allAlerts = useMemo(() => [...customAlerts, ...baseAlerts], [customAlerts, baseAlerts]);
  const filtered = useMemo(
    () => allAlerts.filter((a) => (filter === 'all' ? true : a.category === filter)),
    [allAlerts, filter],
  );

  const oppCount = allAlerts.filter((a) => a.category === 'opportunity').length;
  const riskCount = allAlerts.filter((a) => a.category === 'risk').length;
  const unackedCount = allAlerts.filter((a) => !ackedIds[a.id]).length;

  const handleAck = (id: string) => {
    setAckedIds((prev) => ({ ...prev, [id]: true }));
    onToast(t.toast.alertAck);
  };

  const handleCreateRule = (e: React.FormEvent) => {
    e.preventDefault();
    const short = ruleTicker.replace('.SA', '');
    const condPt =
      ruleCondition === 'price_above'
        ? `Preço acima de R$ ${ruleValue}`
        : ruleCondition === 'price_below'
          ? `Preço abaixo de R$ ${ruleValue}`
          : `Volatilidade acima de ${ruleValue}%`;
    const condEn =
      ruleCondition === 'price_above'
        ? `Price above R$ ${ruleValue}`
        : ruleCondition === 'price_below'
          ? `Price below R$ ${ruleValue}`
          : `Volatility above ${ruleValue}%`;

    const next: MarketSignalAlert = {
      id: `custom-alert-${Date.now()}`,
      ticker: ruleTicker,
      category: ruleCondition === 'price_above' ? 'opportunity' : 'risk',
      severity: 'medium',
      titlePt: `Regra personalizada · ${short} (${condPt})`,
      titleEn: `Custom rule · ${short} (${condEn})`,
      detailPt: `Monitoramento contínuo configurado sobre o fechamento diário de ${ruleTicker}.`,
      detailEn: `Continuous monitoring configured on daily closing price for ${ruleTicker}.`,
      metricValue: ruleCondition === 'vol_above' ? `${ruleValue}%` : `R$ ${ruleValue}`,
      date: analytics.endDate,
    };
    setCustomAlerts((prev) => [next, ...prev]);
    setShowModal(false);
    onToast(t.toast.alertCreated);
  };

  return (
    <div className="space-y-6">
      <PageHeader title={t.alerts.title} subtitle={t.alerts.subtitle}>
        <button
          type="button"
          onClick={() => setShowModal(true)}
          className="btn btn-primary"
        >
          <Plus className="h-4 w-4" {...ICON} />
          <span>{t.alerts.newRule}</span>
        </button>
      </PageHeader>

      <motion.div variants={staggerContainer} initial="hidden" animate="visible" className="space-y-4">
        <KpiStrip
          items={[
            { label: t.alerts.kpiActive, value: String(allAlerts.length), sub: `${unackedCount} active` },
            { label: t.alerts.kpiBullish, value: String(oppCount), sub: 'MA20 / Low β' },
            { label: t.alerts.kpiRisk, value: String(riskCount), sub: 'Vol / Drawdown' },
            {
              label: t.alerts.kpiNeutral,
              value: `${analytics.assets.length}/5`,
              sub: analytics.endDate,
            },
          ]}
        />

        {/* Filter Bar */}
        <div className="flex items-center justify-between gap-3">
          <div className="seg" role="group" aria-label="Filter alerts">
            {(
              [
                { id: 'all', label: `${t.alerts.filterAll} (${allAlerts.length})` },
                { id: 'opportunity', label: `${t.alerts.filterOpportunity} (${oppCount})` },
                { id: 'risk', label: `${t.alerts.filterRisk} (${riskCount})` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                data-active={filter === opt.id}
                onClick={() => setFilter(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Alerts List */}
        {filtered.length === 0 ? (
          <EmptyState
            className="matrix"
            title={t.alerts.empty}
            message={t.alerts.subtitle}
            onClear={() => setFilter('all')}
          />
        ) : (
          <motion.section variants={staggerItem} className="matrix divide-y divide-[var(--border)]">
            {filtered.map((a) => {
              const isAcked = Boolean(ackedIds[a.id]);
              return (
                <div
                  key={a.id}
                  className={`flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between ${
                    isAcked ? 'opacity-55' : ''
                  }`}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-[12px] text-[var(--text-3)]">
                      <span
                        className={`font-semibold ${
                          a.category === 'opportunity' ? 'text-[var(--pos)]' : 'text-[var(--neg)]'
                        }`}
                      >
                        {a.category === 'opportunity'
                          ? t.alerts.filterOpportunity
                          : t.alerts.filterRisk}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="num text-[var(--text-2)]">{a.ticker}</span>
                      <span aria-hidden="true">·</span>
                      <span className="num">{a.date}</span>
                    </div>
                    <div className="text-[14px] font-medium text-[var(--text-1)]">
                      {lang === 'pt' ? a.titlePt : a.titleEn}
                    </div>
                    <p className="text-[13px] text-[var(--text-2)]">
                      {lang === 'pt' ? a.detailPt : a.detailEn}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-3">
                    <span className="num text-[14px] font-semibold text-[var(--text-1)]">
                      {a.metricValue}
                    </span>
                    <button
                      type="button"
                      disabled={isAcked}
                      onClick={() => handleAck(a.id)}
                      className="btn btn-sm btn-outline"
                    >
                      {isAcked && <Check className="h-3.5 w-3.5 text-[var(--pos)]" {...ICON} />}
                      <span>{isAcked ? t.alerts.acked : t.alerts.ack}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </motion.section>
        )}
      </motion.div>

      {/* Create Alert Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="backdrop-enter fixed inset-0 bg-[#272c30]/25 backdrop-blur-[1px]"
            onClick={() => setShowModal(false)}
          />
          <form
            onSubmit={handleCreateRule}
            className="pop-enter relative z-10 w-full max-w-md overflow-hidden rounded-[8px] border border-[var(--border)] bg-[var(--panel)] shadow-[var(--shadow-pop)]"
          >
            <div className="panel-header">
              <h3 className="text-[15px] font-medium text-[var(--text-1)]">
                {t.alerts.createTitle}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="icon-btn"
                aria-label={t.alerts.cancel}
              >
                <X className="h-4 w-4" {...ICON} />
              </button>
            </div>

            <div className="space-y-4 p-5">
              <label className="block space-y-1.5">
                <span className="text-[12px] font-medium text-[var(--text-2)]">
                  {t.alerts.tickerField}
                </span>
                <select
                  value={ruleTicker}
                  onChange={(e) => setRuleTicker(e.target.value as B3AssetTicker)}
                  className="input w-full"
                >
                  {B3_ASSETS_META.map((a) => (
                    <option key={a.ticker} value={a.ticker}>
                      {a.short} · {a.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-[12px] font-medium text-[var(--text-2)]">
                  {t.alerts.conditionField}
                </span>
                <select
                  value={ruleCondition}
                  onChange={(e) =>
                    setRuleCondition(
                      e.target.value as 'price_above' | 'price_below' | 'vol_above',
                    )
                  }
                  className="input w-full"
                >
                  <option value="price_above">
                    {lang === 'pt' ? 'Preço acima de (R$)' : 'Price above (BRL)'}
                  </option>
                  <option value="price_below">
                    {lang === 'pt' ? 'Preço abaixo de (R$)' : 'Price below (BRL)'}
                  </option>
                  <option value="vol_above">
                    {lang === 'pt' ? 'Volatilidade anual acima de (%)' : 'Annualized volatility above (%)'}
                  </option>
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-[12px] font-medium text-[var(--text-2)]">
                  {t.alerts.valueField}
                </span>
                <input
                  required
                  type="number"
                  step="0.01"
                  value={ruleValue}
                  onChange={(e) => setRuleValue(e.target.value)}
                  className="input num w-full"
                />
              </label>
            </div>

            <div className="seam-t flex justify-end gap-2 px-5 py-4">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="btn btn-ghost"
              >
                {t.alerts.cancel}
              </button>
              <button type="submit" className="btn btn-primary">
                {t.alerts.saveRule}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
