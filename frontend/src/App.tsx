import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { ArrowRight, Check, ChevronRight, Menu, RefreshCw, Search } from 'lucide-react';
import { B3_TRANSLATIONS, type B3PageId, type Lang } from './i18n';
import {
  B3_ASSETS_META,
  DEFAULT_B3_TICKERS,
  computeB3Portfolio,
  computeEfficientFrontier,
  computeMarketAlerts,
  setActiveB3Rows,
  type AllocationPreset,
  type B3AssetTicker,
  type B3Timeframe,
} from './data/b3QuantEngine';
import {
  fetchLiveB3Snapshot,
  getBundledSnapshot,
  type B3LiveSnapshot,
} from './data/b3LiveService';
import { Sidebar } from './components/Sidebar';
import { ICON } from './components/PageKit';
import { WelcomePage } from './pages/WelcomePage';
import { B3OverviewPage } from './pages/B3OverviewPage';
import { B3AssetsPage } from './pages/B3AssetsPage';
import { B3ReturnsPage } from './pages/B3ReturnsPage';
import { B3RiskPage } from './pages/B3RiskPage';
import { B3AlertsPage } from './pages/B3AlertsPage';
import { B3ReportsPage } from './pages/B3ReportsPage';

const TIMEFRAMES: B3Timeframe[] = ['1M', '3M', '6M', '1Y'];
const EQUAL_WEIGHTS: Record<B3AssetTicker, number> = {
  'PETR4.SA': 20,
  'VALE3.SA': 20,
  'ITUB4.SA': 20,
  'WEGE3.SA': 20,
  'MXRF11.SA': 20,
};

export default function App() {
  const [lang, setLang] = useState<Lang>(() => {
    try {
      const saved = window.localStorage.getItem('b3_lang');
      return saved === 'en' ? 'en' : 'pt';
    } catch {
      return 'pt';
    }
  });

  const [showWelcome, setShowWelcome] = useState(true);
  const [activePage, setActivePage] = useState<B3PageId>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdSearch, setCmdSearch] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  // Global B3 portfolio state
  const [timeframe, setTimeframe] = useState<B3Timeframe>('1Y');
  const [selectedTickers, setSelectedTickers] = useState<B3AssetTicker[]>(DEFAULT_B3_TICKERS);
  const [initialCapital, setInitialCapital] = useState<number>(100000);
  const [selicPct, setSelicPct] = useState<number>(13.75);
  const selicManualRef = useRef<boolean>(false);
  const [liveSnapshot, setLiveSnapshot] = useState<B3LiveSnapshot>(() => getBundledSnapshot());
  const [liveRevision, setLiveRevision] = useState<number>(0);
  const [syncingLive, setSyncingLive] = useState<boolean>(false);
  const [allocationPreset, setAllocationPreset] = useState<AllocationPreset>('equal');
  const [weights, setWeights] = useState<Record<B3AssetTicker, number>>(EQUAL_WEIGHTS);
  const [inspectedTicker, setInspectedTicker] = useState<B3AssetTicker | null>(null);

  const t = B3_TRANSLATIONS[lang];

  const syncLiveFeed = useCallback(async (force = false, notify = false) => {
    setSyncingLive(true);
    try {
      const snap = await fetchLiveB3Snapshot(force);
      setActiveB3Rows(snap.historical_rows);
      setLiveSnapshot(snap);
      if (!selicManualRef.current && snap.selic_pct > 0) {
        setSelicPct(snap.selic_pct);
      }
      setLiveRevision((v) => v + 1);
      if (notify) {
        const msg =
          lang === 'pt'
            ? `B3 atualizada · ${snap.updated_at} (Selic ${snap.selic_pct.toFixed(2)}%)`
            : `B3 synced · ${snap.updated_at} (Selic ${snap.selic_pct.toFixed(2)}%)`;
        setToast(msg);
        window.setTimeout(() => {
          setToast((prev) => (prev === msg ? null : prev));
        }, 2600);
      }
    } finally {
      setSyncingLive(false);
    }
  }, [lang]);

  useEffect(() => {
    void syncLiveFeed(false, false);
    const intervalId = window.setInterval(() => {
      void syncLiveFeed(false, false);
    }, 60_000);
    return () => window.clearInterval(intervalId);
  }, [syncLiveFeed]);

  useEffect(() => {
    try {
      window.localStorage.setItem('b3_lang', lang);
    } catch {
      // ignore storage errors
    }
    document.documentElement.lang = lang === 'pt' ? 'pt-BR' : 'en';
  }, [lang]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2600);
  };

  useEffect(() => {
    if (showWelcome) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      } else if (e.key === 'Escape') {
        setCmdOpen(false);
        setMobileMenuOpen(false);
        setInspectedTicker(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showWelcome]);

  const analytics = useMemo(
    () => computeB3Portfolio(selectedTickers, timeframe, initialCapital, selicPct, weights),
    [selectedTickers, timeframe, initialCapital, selicPct, weights, liveRevision],
  );

  const frontier = useMemo(
    () => computeEfficientFrontier(timeframe, selicPct, 180),
    [timeframe, selicPct, liveRevision],
  );

  const alertsCount = useMemo(() => computeMarketAlerts(analytics).length, [analytics]);

  const handleApplyPreset = (preset: AllocationPreset) => {
    setAllocationPreset(preset);
    if (preset === 'equal') {
      setWeights({ ...EQUAL_WEIGHTS });
      setSelectedTickers(DEFAULT_B3_TICKERS);
      showToast(`${t.toast.weightsApplied} · ${t.controls.equalWeight}`);
    } else if (preset === 'max_sharpe') {
      setWeights({ ...frontier.maxSharpe.weights });
      setSelectedTickers(DEFAULT_B3_TICKERS);
      showToast(`${t.toast.weightsApplied} · ${t.controls.maxSharpe}`);
    } else if (preset === 'min_vol') {
      setWeights({ ...frontier.minVol.weights });
      setSelectedTickers(DEFAULT_B3_TICKERS);
      showToast(`${t.toast.weightsApplied} · ${t.controls.minVol}`);
    }
  };

  const handleChangeWeight = (ticker: B3AssetTicker, value: number) => {
    setAllocationPreset('custom');
    setWeights((prev) => ({ ...prev, [ticker]: value }));
    if (value > 0 && !selectedTickers.includes(ticker)) {
      setSelectedTickers((prev) => [...prev, ticker]);
    }
  };

  const handleToggleTicker = (ticker: B3AssetTicker) => {
    setSelectedTickers((prev) => {
      if (prev.includes(ticker)) {
        if (prev.length <= 1) return prev;
        return prev.filter((x) => x !== ticker);
      }
      return [...prev, ticker];
    });
  };

  const handleEnterDashboard = (targetPage: B3PageId = 'overview', ticker?: B3AssetTicker) => {
    setActivePage(targetPage);
    if (ticker) {
      setInspectedTicker(ticker);
    }
    setShowWelcome(false);
  };

  const handleInspectAsset = (ticker: B3AssetTicker) => {
    setInspectedTicker(ticker);
    setActivePage('assets');
  };

  const pageTitleMap: Record<B3PageId, string> = {
    overview: t.nav.overview,
    assets: t.nav.assets,
    returns: t.nav.returns,
    risk: t.nav.risk,
    alerts: t.nav.alerts,
    reports: t.nav.reports,
  };

  const cmdItems = useMemo(() => {
    const q = cmdSearch.trim().toLowerCase();
    const pages: { id: string; label: string; meta: string; action: () => void }[] = (
      ['overview', 'assets', 'returns', 'risk', 'alerts', 'reports'] as B3PageId[]
    ).map((pid) => ({
      id: `page-${pid}`,
      label: pageTitleMap[pid],
      meta: t.cmd.goTo,
      action: () => {
        setActivePage(pid);
        setCmdOpen(false);
        setCmdSearch('');
      },
    }));

    const tickerItems = B3_ASSETS_META.map((a) => ({
      id: `asset-${a.ticker}`,
      label: `${a.short} · ${a.name}`,
      meta: t.cmd.asset,
      action: () => {
        setInspectedTicker(a.ticker);
        setActivePage('assets');
        setCmdOpen(false);
        setCmdSearch('');
      },
    }));

    const all = [...tickerItems, ...pages];
    if (!q) return all;
    return all.filter(
      (item) =>
        item.label.toLowerCase().includes(q) || item.meta.toLowerCase().includes(q),
    );
  }, [cmdSearch, lang]);

  return (
    <MotionConfig reducedMotion="user">
      {showWelcome ? (
        <WelcomePage
          lang={lang}
          onChangeLang={setLang}
          onEnterDashboard={handleEnterDashboard}
        />
      ) : (
        <div className="min-h-screen flex bg-[#f8fafc] text-[#272c30]">
          <Sidebar
            lang={lang}
            activePage={activePage}
            onSelectPage={setActivePage}
            onOpenCommandPalette={() => setCmdOpen(true)}
            onBackToWelcome={() => setShowWelcome(true)}
            alertsCount={alertsCount}
            mobileOpen={mobileMenuOpen}
            onCloseMobile={() => setMobileMenuOpen(false)}
          />

          <div className="flex-1 min-w-0 flex flex-col bg-[#f8fafc]">
            {/* Top Header */}
            <header className="sticky top-0 z-20 h-14 border-b border-[#e3e8ea] bg-white px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  aria-label="Open menu"
                  className="lg:hidden rounded-[6px] p-1.5 text-[#60737a] hover:bg-[#f1f5f9] hover:text-[#272c30]"
                >
                  <Menu className="h-4.5 w-4.5" {...ICON} />
                </button>
                <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 min-w-0 text-[13.5px]">
                  <span className="font-semibold text-[#272c30] truncate">
                    {pageTitleMap[activePage]}
                  </span>
                  <ChevronRight className="h-3.5 w-3.5 text-[#94a3b8] hidden md:inline shrink-0" {...ICON} />
                  <span className="hidden md:inline font-mono text-[12px] text-[#60737a] num truncate">
                    {analytics.startDate} → {analytics.endDate} · {analytics.observations}{' '}
                    {t.returns.tradingDays}
                  </span>
                </nav>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {/* Live B3 Feed Status & Refresh */}
                <button
                  type="button"
                  onClick={() => void syncLiveFeed(true, true)}
                  disabled={syncingLive}
                  title={
                    lang === 'pt'
                      ? `Fonte: ${liveSnapshot.source} · Atualizado: ${liveSnapshot.updated_at} (clique para atualizar)`
                      : `Source: ${liveSnapshot.source} · Updated: ${liveSnapshot.updated_at} (click to refresh)`
                  }
                  className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#e3e8ea] bg-[#f8fafc] px-2.5 py-1 text-[11.5px] font-medium text-[#272c30] hover:bg-white hover:border-[#3161df]/40 transition-colors disabled:opacity-60"
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      liveSnapshot.is_fallback
                        ? 'bg-[#d97706]'
                        : liveSnapshot.market_status === 'OPEN'
                          ? 'bg-[#168761] animate-pulse'
                          : 'bg-[#168761]'
                    }`}
                  />
                  <span className="hidden sm:inline font-mono text-[11px] text-[#272c30]">
                    {liveSnapshot.market_status === 'OPEN'
                      ? lang === 'pt'
                        ? 'B3 AO VIVO'
                        : 'B3 LIVE'
                      : 'B3 SYNC'}
                  </span>
                  <span className="hidden xl:inline font-mono text-[10.5px] text-[#60737a] num">
                    {liveSnapshot.updated_at}
                  </span>
                  <RefreshCw
                    className={`h-3 w-3 text-[#60737a] ${syncingLive ? 'animate-spin' : ''}`}
                    {...ICON}
                  />
                </button>

                {/* Language Switcher PT | EN */}
                <div
                  className="inline-flex items-center rounded-[6px] border border-[#e3e8ea] bg-[#f8fafc] p-0.5"
                  role="group"
                  aria-label={t.controls.language}
                >
                  <button
                    type="button"
                    onClick={() => setLang('pt')}
                    className={`rounded-[4px] px-2.5 py-1 text-[12px] font-medium transition-colors ${
                      lang === 'pt'
                        ? 'bg-[#3161df] text-white'
                        : 'text-[#60737a] hover:text-[#272c30]'
                    }`}
                  >
                    PT
                  </button>
                  <button
                    type="button"
                    onClick={() => setLang('en')}
                    className={`rounded-[4px] px-2.5 py-1 text-[12px] font-medium transition-colors ${
                      lang === 'en'
                        ? 'bg-[#3161df] text-white'
                        : 'text-[#60737a] hover:text-[#272c30]'
                    }`}
                  >
                    EN
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setCmdOpen(true)}
                  className="hidden sm:inline-flex items-center gap-1.5 rounded-[6px] border border-[#e3e8ea] bg-white px-2.5 py-1.5 text-[12px] text-[#60737a] hover:bg-[#f8fafc] hover:text-[#272c30] transition-colors"
                >
                  <Search className="h-3.5 w-3.5" {...ICON} />
                  <kbd className="font-mono text-[10.5px] text-[#60737a]">⌘K</kbd>
                </button>
              </div>
            </header>

            {/* Global B3 Filter Bar */}
            <div className="border-b border-[#e3e8ea] bg-white px-4 sm:px-6 lg:px-8 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3">
                  {/* Period Window */}
                  <div className="flex items-center gap-2">
                    <span className="text-[12px] text-[#60737a]">
                      {t.controls.period}
                    </span>
                    <div className="inline-flex items-center rounded-[6px] border border-[#e3e8ea] bg-[#f8fafc] p-0.5">
                      {TIMEFRAMES.map((tf) => (
                        <button
                          key={tf}
                          type="button"
                          onClick={() => setTimeframe(tf)}
                          className={`rounded-[4px] px-2 py-1 text-[12px] font-medium num transition-colors ${
                            timeframe === tf
                              ? 'bg-[#272c30] text-white'
                              : 'text-[#60737a] hover:text-[#272c30]'
                          }`}
                        >
                          {tf}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Allocation Preset */}
                  <div className="flex items-center gap-2">
                    <span className="text-[12px] text-[#60737a]">
                      {t.controls.allocation}
                    </span>
                    <div className="inline-flex items-center rounded-[6px] border border-[#e3e8ea] bg-[#f8fafc] p-0.5">
                      {(
                        [
                          { id: 'equal', label: t.controls.equalWeight },
                          { id: 'max_sharpe', label: t.controls.maxSharpe },
                          { id: 'min_vol', label: t.controls.minVol },
                        ] as { id: AllocationPreset; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleApplyPreset(opt.id)}
                          className={`rounded-[4px] px-2.5 py-1 text-[12px] font-medium transition-colors whitespace-nowrap ${
                            allocationPreset === opt.id
                              ? 'bg-[#3161df] text-white'
                              : 'text-[#60737a] hover:text-[#272c30]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Capital & Selic Inputs */}
                  <div className="flex items-center gap-2">
                    <label className="flex items-center gap-1.5 rounded-[6px] border border-[#e3e8ea] bg-[#f8fafc] px-2.5 py-1 text-[12px] focus-within:bg-white focus-within:border-[#3161df]">
                      <span className="text-[#60737a]">R$</span>
                      <input
                        type="number"
                        min={1000}
                        step={10000}
                        value={initialCapital}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          if (!Number.isNaN(v) && v >= 1000) setInitialCapital(v);
                        }}
                        aria-label={t.controls.capital}
                        className="no-spinner w-[66px] bg-transparent font-mono text-[12px] font-medium text-[#272c30] focus:outline-none num"
                      />
                    </label>
                    <label className="flex items-center gap-1.5 rounded-[6px] border border-[#e3e8ea] bg-[#f8fafc] px-2.5 py-1 text-[12px] focus-within:bg-white focus-within:border-[#3161df]">
                      <span className="text-[#60737a]">Selic</span>
                      <input
                        type="number"
                        min={0}
                        max={30}
                        step={0.25}
                        value={selicPct}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          if (!Number.isNaN(v) && v >= 0 && v <= 30) {
                            selicManualRef.current = true;
                            setSelicPct(v);
                          }
                        }}
                        aria-label={t.controls.selic}
                        className="no-spinner w-[44px] bg-transparent font-mono text-[12px] font-medium text-[#272c30] focus:outline-none num text-right"
                      />
                      <span className="text-[#60737a]">%</span>
                    </label>
                  </div>
                </div>

                {/* Active B3 Tickers */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {B3_ASSETS_META.map((asset) => {
                    const active = selectedTickers.includes(asset.ticker);
                    return (
                      <button
                        key={asset.ticker}
                        type="button"
                        onClick={() => handleToggleTicker(asset.ticker)}
                        className={`rounded-[6px] border px-2 py-1 font-mono text-[11.5px] font-medium transition-colors ${
                          active
                            ? 'border-[#3161df]/30 bg-[#f0f5fe] text-[#3161df]'
                            : 'border-[#e3e8ea] bg-white text-[#60737a] hover:text-[#272c30]'
                        }`}
                      >
                        {asset.short}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Active Page Content */}
            <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1360px] w-full mx-auto">
              <AnimatePresence mode="wait">
                <motion.div
                  key={`${activePage}-${lang}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.18 }}
                >
                  {activePage === 'overview' && (
                    <B3OverviewPage
                      lang={lang}
                      analytics={analytics}
                      weights={weights}
                      onNavigate={setActivePage}
                      onInspectAsset={handleInspectAsset}
                      onToast={showToast}
                    />
                  )}
                  {activePage === 'assets' && (
                    <B3AssetsPage
                      lang={lang}
                      analytics={analytics}
                      weights={weights}
                      allocationPreset={allocationPreset}
                      inspectedTicker={inspectedTicker}
                      onSelectInspected={setInspectedTicker}
                      onChangeWeight={handleChangeWeight}
                      onApplyPreset={handleApplyPreset}
                      onToast={showToast}
                    />
                  )}
                  {activePage === 'returns' && (
                    <B3ReturnsPage
                      lang={lang}
                      analytics={analytics}
                      weights={weights}
                    />
                  )}
                  {activePage === 'risk' && (
                    <B3RiskPage
                      lang={lang}
                      analytics={analytics}
                      onApplyPreset={handleApplyPreset}
                    />
                  )}
                  {activePage === 'alerts' && (
                    <B3AlertsPage
                      lang={lang}
                      analytics={analytics}
                      onToast={showToast}
                    />
                  )}
                  {activePage === 'reports' && (
                    <B3ReportsPage
                      lang={lang}
                      analytics={analytics}
                      onToast={showToast}
                    />
                  )}
                </motion.div>
              </AnimatePresence>
            </main>
          </div>

          {/* Command Palette Modal (⌘K) */}
          <AnimatePresence>
            {cmdOpen && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-50 flex items-start justify-center bg-[#272c30]/30 backdrop-blur-[1px] pt-[14vh] px-4"
                onClick={() => setCmdOpen(false)}
              >
                <motion.div
                  initial={{ opacity: 0, scale: 0.98, y: -6 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.98, y: -6 }}
                  transition={{ duration: 0.15 }}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-[480px] overflow-hidden rounded-[10px] border border-[#e3e8ea] bg-white shadow-xl"
                >
                  <div className="flex items-center gap-2.5 border-b border-[#e3e8ea] px-4 py-3">
                    <Search className="h-4 w-4 text-[#60737a]" {...ICON} />
                    <input
                      autoFocus
                      type="text"
                      value={cmdSearch}
                      onChange={(e) => setCmdSearch(e.target.value)}
                      placeholder={t.cmd.placeholder}
                      className="flex-1 bg-transparent text-[13.5px] text-[#272c30] placeholder-[#60737a] focus:outline-none"
                    />
                    <kbd className="font-mono text-[10px] text-[#60737a] border border-[#e3e8ea] rounded-[4px] px-1.5 py-0.5">
                      ESC
                    </kbd>
                  </div>

                  <div className="max-h-[300px] overflow-y-auto p-2">
                    {cmdItems.length === 0 ? (
                      <div className="px-4 py-6 text-center text-[13px] text-[#60737a]">
                        {t.cmd.noResults}
                      </div>
                    ) : (
                      cmdItems.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={item.action}
                          className="flex w-full items-center justify-between rounded-[6px] px-3 py-2 text-left text-[13px] text-[#272c30] hover:bg-[#f0f5fe] transition-colors"
                        >
                          <span className="flex items-center gap-2">
                            <ArrowRight className="h-3.5 w-3.5 text-[#3161df]" {...ICON} />
                            <span>{item.label}</span>
                          </span>
                          <span className="text-[11.5px] text-[#60737a]">{item.meta}</span>
                        </button>
                      ))
                    )}
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Toast feedback */}
          <AnimatePresence>
            {toast && (
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 8 }}
                className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-[8px] bg-[#272c30] px-4 py-2 text-[12.5px] font-medium text-white shadow-lg"
              >
                <Check className="h-3.5 w-3.5 text-[#89ecb0]" strokeWidth={2.2} />
                <span>{toast}</span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </MotionConfig>
  );
}
