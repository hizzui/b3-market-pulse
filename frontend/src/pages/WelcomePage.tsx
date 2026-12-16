import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, ArrowUpRight, Check, Search } from 'lucide-react';
import { getSectorLabel, type B3PageId, type Lang } from '../i18n';
import {
  B3_ASSETS_META,
  DEFAULT_B3_TICKERS,
  computeB3Portfolio,
  computeEfficientFrontier,
  computeMonthlyReturnsMatrix,
  formatBRL,
  formatPct,
  type B3AssetTicker,
  type B3Timeframe,
  type FrontierPoint,
  type MonthlyReturnCell,
  type MonthlyReturnRow,
} from '../data/b3QuantEngine';
import { ICON } from '../components/PageKit';
import { MOTION_EASE } from '../motion';

interface WelcomePageProps {
  lang: Lang;
  onChangeLang: (lang: Lang) => void;
  onEnterDashboard: (targetPage?: B3PageId, inspectTicker?: B3AssetTicker) => void;
}

const WINDOWS: B3Timeframe[] = ['1M', '3M', '6M', '1Y'];
type MockupTab = 'overview' | 'table' | 'heatmap';
type StrategyKey = 'maxSharpe' | 'minVol' | 'equalWeight';

const COPY = {
  pt: {
    brand: 'B3 Market Pulse',
    nav: [
      { id: 'overview' as B3PageId, label: 'Visão Geral' },
      { id: 'assets' as B3PageId, label: 'Ativos' },
      { id: 'returns' as B3PageId, label: 'Retornos' },
      { id: 'risk' as B3PageId, label: 'Risco' },
      { id: 'reports' as B3PageId, label: 'Relatórios' },
    ],
    topCta: 'Abrir painel',
    heroEyebrow: 'B3 MARKET PULSE · 252 PREGÕES REAIS',
    h1Line1: 'Dados do mercado B3.',
    h1Line2: 'Analisados em tempo real.',
    sub: 'Acompanhe PETR4, VALE3, ITUB4, WEGE3 e MXRF11 frente ao Ibovespa (^BVSP) com séries Base 100, sazonalidade mensal, fronteira eficiente e gestão de risco.',
    primaryCta: 'Explorar plataforma',
    secondaryCta: 'Simular carteira',
    windowLabel: 'Janela',
    langLabel: 'Idioma',
    tabOverview: 'carteira-vs-ibov.view',
    tabTable: 'ativos-b3.table',
    tabHeatmap: 'retornos-mensais.csv',
    searchPlaceholder: 'Filtrar ativo ou setor (ex: PETR4, FII)...',
    statusActive: 'Ativo',
    statusAboveMa: 'Acima MA20',
    statusBelowMa: 'Abaixo MA20',
    colTicker: 'Ticker',
    colAsset: 'Empresa / Setor',
    colPrice: 'Preço',
    colRet: 'Retorno',
    colStatus: 'Sinal',
    kpiPort: 'Carteira B3',
    kpiIbov: 'Ibovespa (^BVSP)',
    kpiAlpha: 'Alpha',
    kpiEquity: 'Patrimônio (R$ 100k)',
    kpiSharpe: 'Sharpe',
    stripEyebrow: 'ATIVOS MONITORADOS NA BOLSA BRASILEIRA · BENCHMARK ^BVSP',
    sec1Eyebrow: '01 · SAZONALIDADE & CONSISTÊNCIA',
    sec1Line1: 'Retornos mensais',
    sec1Line2: 'sem ruído visual.',
    sec1Body:
      'Inspecione o comportamento mês a mês de cada ação, fundo imobiliário e do Ibovespa entre dezembro de 2025 e novembro de 2026. Clique em qualquer célula para auditar fechamento e spread.',
    auditOpenClose: 'Abertura → Fechamento',
    auditVsIbov: 'vs Ibovespa',
    auditSessions: 'pregões',
    sec2Eyebrow: '02 · FRONTEIRA EFICIENTE DE MARKOWITZ',
    sec2Line1: 'Risco e retorno calibrados',
    sec2Line2: 'pela taxa Selic.',
    sec2Body:
      'Comparamos 180 combinações reais da cesta B3 para identificar o ponto de máximo Sharpe, mínima volatilidade e alocação igualitária frente à renda fixa de 10,75% a.a.',
    stratMaxSharpe: 'Máximo Sharpe',
    stratMaxSharpeDesc: 'Melhor retorno excedente por unidade de risco acima da Selic.',
    stratMinVol: 'Mínima Volatilidade',
    stratMinVolDesc: 'Combinação defensiva de menor oscilação diária histórica.',
    stratEqual: 'Pesos Iguais (20%)',
    stratEqualDesc: 'Referência balanceada distribuída igualmente entre os 5 ativos.',
    frontierX: 'Volatilidade Anualizada (%)',
    frontierHover: 'Passe o cursor sobre qualquer ponto simulado para ver os pesos',
    sec3Eyebrow: '03 · MÓDULOS DO PAINEL',
    sec3Line1: 'Tudo o que você precisa',
    sec3Line2: 'em um único workspace.',
    sec3Body:
      'Acesse diretamente qualquer tela analítica mantendo o período, capital e ativos selecionados.',
    modules: [
      {
        code: '01 / OVERVIEW',
        id: 'overview' as B3PageId,
        title: 'Visão Geral',
        desc: 'Trajetória Base 100, patrimônio em R$, spread de alpha e drawdown diário frente ao Ibovespa.',
      },
      {
        code: '02 / PORTFOLIO',
        id: 'assets' as B3PageId,
        title: 'Ativos & Carteira',
        desc: 'Sliders de alocação, tabela técnica com MA20 e RSI-14 e painel lateral de inspeção por ativo.',
      },
      {
        code: '03 / CALENDAR',
        id: 'returns' as B3PageId,
        title: 'Retornos Mensais',
        desc: 'Calendário de 12 meses com auditoria interativa e matriz de correlação de Pearson.',
      },
      {
        code: '04 / QUANT RISK',
        id: 'risk' as B3PageId,
        title: 'Risco & Fronteira',
        desc: 'Fronteira de Markowitz, mapa CAPM Beta × Alpha, distribuição de VaR 95% e Z-Score entre pares.',
      },
      {
        code: '05 / SIGNALS',
        id: 'alerts' as B3PageId,
        title: 'Alertas de Mercado',
        desc: 'Sinais automáticos de rompimento de MA20, volatilidade acima do índice e regras personalizadas.',
      },
      {
        code: '06 / EXPORTS',
        id: 'reports' as B3PageId,
        title: 'Relatórios & CSV',
        desc: 'Lâmina executiva pronta para impressão/PDF e download direto dos arquivos CSV históricos.',
      },
    ],
    closingLine1: 'Pronto para explorar',
    closingLine2: 'a bolsa brasileira?',
    closingSub: 'Alterne entre Português (PT-BR) e Inglês (EN) a qualquer momento dentro do painel.',
    footerLeft: 'B3 Market Pulse · Projeto de Portfólio · Mercado Brasileiro',
    footerRight: 'Dados históricos ajustados · 2025-12-02 a 2026-11-18',
  },
  en: {
    brand: 'B3 Market Pulse',
    nav: [
      { id: 'overview' as B3PageId, label: 'Overview' },
      { id: 'assets' as B3PageId, label: 'Assets' },
      { id: 'returns' as B3PageId, label: 'Returns' },
      { id: 'risk' as B3PageId, label: 'Risk' },
      { id: 'reports' as B3PageId, label: 'Reports' },
    ],
    topCta: 'Open dashboard',
    heroEyebrow: 'B3 MARKET PULSE · 252 REAL TRADING SESSIONS',
    h1Line1: 'Brazilian B3 data.',
    h1Line2: 'Modeled in real time.',
    sub: 'Track PETR4, VALE3, ITUB4, WEGE3, and MXRF11 against the Ibovespa (^BVSP) benchmark with Base-100 trajectories, monthly return matrices, Markowitz frontier modeling, and tail-risk analytics.',
    primaryCta: 'Open workspace',
    secondaryCta: 'Simulate portfolio',
    windowLabel: 'Window',
    langLabel: 'Language',
    tabOverview: 'portfolio-vs-ibov.view',
    tabTable: 'b3-assets.table',
    tabHeatmap: 'monthly-returns.csv',
    searchPlaceholder: 'Filter ticker or sector (e.g., PETR4, REIT)...',
    statusActive: 'Active',
    statusAboveMa: 'Above MA20',
    statusBelowMa: 'Below MA20',
    colTicker: 'Ticker',
    colAsset: 'Company / Sector',
    colPrice: 'Price',
    colRet: 'Return',
    colStatus: 'Signal',
    kpiPort: 'B3 Portfolio',
    kpiIbov: 'Ibovespa (^BVSP)',
    kpiAlpha: 'Alpha',
    kpiEquity: 'Equity (R$ 100k)',
    kpiSharpe: 'Sharpe',
    stripEyebrow: 'TRACKED BRAZILIAN EQUITIES & REITS · ^BVSP BENCHMARK',
    sec1Eyebrow: '01 · MONTHLY SEASONALITY',
    sec1Line1: 'Monthly returns',
    sec1Line2: 'without the noise.',
    sec1Body:
      'Audit month-by-month performance across every Brazilian equity, REIT, and the Ibovespa index from Dec 2025 through Nov 2026. Click any cell to inspect opening/closing prices and alpha spread.',
    auditOpenClose: 'Open → Close',
    auditVsIbov: 'vs Ibovespa',
    auditSessions: 'sessions',
    sec2Eyebrow: '02 · MARKOWITZ EFFICIENT FRONTIER',
    sec2Line1: 'Risk and return calibrated',
    sec2Line2: 'against the Selic rate.',
    sec2Body:
      'Compare 180 simulated allocations across the B3 basket to isolate Maximum Sharpe, Minimum Volatility, and Equal Weight portfolios relative to the 10.75% Selic benchmark.',
    stratMaxSharpe: 'Max Sharpe',
    stratMaxSharpeDesc: 'Highest risk-adjusted excess return over the Selic rate.',
    stratMinVol: 'Minimum Volatility',
    stratMinVolDesc: 'Lowest historical daily variance blending equities and REITs.',
    stratEqual: 'Equal Weight (20%)',
    stratEqualDesc: 'Uniform baseline allocation across all five B3 tickers.',
    frontierX: 'Annualized Volatility (%)',
    frontierHover: 'Hover over any simulated point to inspect its exact weights',
    sec3Eyebrow: '03 · COMPLETE WORKSPACE',
    sec3Line1: 'Every analytical view',
    sec3Line2: 'in one calm blueprint.',
    sec3Body:
      'Jump straight into any module while preserving your selected timeframe, capital, and asset filters.',
    modules: [
      {
        code: '01 / OVERVIEW',
        id: 'overview' as B3PageId,
        title: 'Overview',
        desc: 'Base-100 trajectories, BRL equity curve, alpha spread, and daily drawdown vs Ibovespa.',
      },
      {
        code: '02 / PORTFOLIO',
        id: 'assets' as B3PageId,
        title: 'Assets & Portfolio',
        desc: 'Interactive weight sliders, technical table with MA20 & RSI-14, and slide-over asset inspector.',
      },
      {
        code: '03 / CALENDAR',
        id: 'returns' as B3PageId,
        title: 'Monthly Returns',
        desc: '12-month performance heatmap with cell-level auditing and daily Pearson correlation matrix.',
      },
      {
        code: '04 / QUANT RISK',
        id: 'risk' as B3PageId,
        title: 'Risk & Frontier',
        desc: 'Markowitz frontier, CAPM Beta × Alpha map, 95% VaR distribution, and pair dispersion Z-Score.',
      },
      {
        code: '05 / SIGNALS',
        id: 'alerts' as B3PageId,
        title: 'Market Alerts',
        desc: 'Automated MA20 breakout signals, volatility alerts, and custom price-trigger alert rules.',
      },
      {
        code: '06 / EXPORTS',
        id: 'reports' as B3PageId,
        title: 'Reports & CSV',
        desc: 'Print-ready executive portfolio briefings and structured CSV downloads for all 252 trading days.',
      },
    ],
    closingLine1: 'Ready to inspect',
    closingLine2: 'the Brazilian market?',
    closingSub: 'Switch seamlessly between English (EN) and Portuguese (PT-BR) inside the dashboard.',
    footerLeft: 'B3 Market Pulse · Brazilian Stock Market Portfolio Showcase',
    footerRight: 'Adjusted daily closes · 2025-12-02 to 2026-11-18',
  },
} as const;

export const WelcomePage: React.FC<WelcomePageProps> = ({
  lang,
  onChangeLang,
  onEnterDashboard,
}) => {
  const c = COPY[lang];
  const [timeframe, setTimeframe] = useState<B3Timeframe>('1Y');
  const [selectedTickers, setSelectedTickers] = useState<B3AssetTicker[]>(DEFAULT_B3_TICKERS);
  const [activeTab, setActiveTab] = useState<MockupTab>('overview');
  const [tableSearch, setTableSearch] = useState('');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [selectedStrategy, setSelectedStrategy] = useState<StrategyKey>('maxSharpe');
  const [hoveredFrontier, setHoveredFrontier] = useState<FrontierPoint | null>(null);

  const analytics = useMemo(
    () => computeB3Portfolio(selectedTickers, timeframe, 100000, 13.75),
    [selectedTickers, timeframe],
  );

  const fullBasket = useMemo(
    () => computeB3Portfolio(DEFAULT_B3_TICKERS, timeframe, 100000, 13.75),
    [timeframe],
  );

  const monthly = useMemo(() => computeMonthlyReturnsMatrix(), []);
  const frontier = useMemo(() => computeEfficientFrontier(timeframe, 13.75, 180), [timeframe]);

  const [auditCell, setAuditCell] = useState<{
    row: MonthlyReturnRow;
    cell: MonthlyReturnCell;
  }>(() => {
    const r0 = monthly.rows[0];
    return { row: r0, cell: r0.cells[r0.cells.length - 1] };
  });

  const toggleTicker = (ticker: B3AssetTicker) => {
    setSelectedTickers((prev) => {
      if (prev.includes(ticker)) {
        if (prev.length <= 1) return prev;
        return prev.filter((x) => x !== ticker);
      }
      return [...prev, ticker];
    });
  };

  const filteredTableAssets = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    if (!q) return fullBasket.assets;
    return fullBasket.assets.filter(
      (a) =>
        a.short.toLowerCase().includes(q) ||
        a.name.toLowerCase().includes(q) ||
        a.sector.toLowerCase().includes(q) ||
        getSectorLabel(a.sector, lang).toLowerCase().includes(q),
    );
  }, [fullBasket.assets, tableSearch, lang]);

  // Hero Mockup Base-100 Chart Geometry
  const W = 560;
  const H = 228;
  const PAD_L = 40;
  const PAD_R = 12;
  const PAD_T = 14;
  const PAD_B = 26;
  const innerW = W - PAD_L - PAD_R;
  const innerH = H - PAD_T - PAD_B;

  const series = analytics.series;
  const allVals = series.flatMap((p) => [p.portfolioBase100, p.ibovBase100]);
  const rawMin = Math.min(...allVals, 98);
  const rawMax = Math.max(...allVals, 102);
  const padVal = Math.max(1.5, (rawMax - rawMin) * 0.08);
  const minY = rawMin - padVal;
  const maxY = rawMax + padVal;
  const ySpan = Math.max(2, maxY - minY);

  const xPos = (idx: number) => PAD_L + (idx / Math.max(1, series.length - 1)) * innerW;
  const yPos = (val: number) => PAD_T + innerH - ((val - minY) / ySpan) * innerH;

  const portPath = series
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xPos(i).toFixed(1)} ${yPos(p.portfolioBase100).toFixed(1)}`)
    .join(' ');
  const ibovPath = series
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xPos(i).toFixed(1)} ${yPos(p.ibovBase100).toFixed(1)}`)
    .join(' ');
  const areaPath =
    series.length > 1
      ? `${portPath} L ${xPos(series.length - 1).toFixed(1)} ${(PAD_T + innerH).toFixed(1)} L ${PAD_L} ${(PAD_T + innerH).toFixed(1)} Z`
      : '';

  const activePoint =
    hoverIdx !== null && series[hoverIdx] ? series[hoverIdx] : series[series.length - 1];

  // Efficient Frontier Plot Geometry (Daylight White Surface)
  const FW = 560;
  const FH = 290;
  const FP_L = 44;
  const FP_R = 18;
  const FP_T = 18;
  const FP_B = 34;
  const fWInner = FW - FP_L - FP_R;
  const fHInner = FH - FP_T - FP_B;

  const fVols = frontier.points.map((p) => p.volPct);
  const fRets = frontier.points.map((p) => p.retPct);
  const fMinV = Math.max(0, Math.min(...fVols, frontier.equalWeight.volPct) - 1.5);
  const fMaxV = Math.max(...fVols, frontier.equalWeight.volPct) + 1.5;
  const fMinR = Math.min(...fRets, frontier.equalWeight.retPct, 10.75) - 2.5;
  const fMaxR = Math.max(...fRets, frontier.equalWeight.retPct) + 2.5;
  const fx = (v: number) => FP_L + ((v - fMinV) / Math.max(1, fMaxV - fMinV)) * fWInner;
  const fy = (r: number) => FP_T + fHInner - ((r - fMinR) / Math.max(1, fMaxR - fMinR)) * fHInner;

  const sharpeMin = Math.min(...frontier.points.map((p) => p.sharpe));
  const sharpeMax = Math.max(...frontier.points.map((p) => p.sharpe));
  const sharpeDotColor = (s: number) => {
    const r = (s - sharpeMin) / Math.max(0.01, sharpeMax - sharpeMin);
    if (r > 0.78) return '#3161df';
    if (r > 0.52) return '#3e9ed0';
    if (r > 0.25) return '#a6b4ba';
    return '#cfd7db';
  };

  const strategies: {
    key: StrategyKey;
    title: string;
    desc: string;
    color: string;
    point: FrontierPoint;
  }[] = [
    {
      key: 'maxSharpe',
      title: c.stratMaxSharpe,
      desc: c.stratMaxSharpeDesc,
      color: '#3161df',
      point: frontier.maxSharpe,
    },
    {
      key: 'minVol',
      title: c.stratMinVol,
      desc: c.stratMinVolDesc,
      color: '#3e9ed0',
      point: frontier.minVol,
    },
    {
      key: 'equalWeight',
      title: c.stratEqual,
      desc: c.stratEqualDesc,
      color: '#272c30',
      point: frontier.equalWeight,
    },
  ];

  const activeFrontier =
    hoveredFrontier ?? strategies.find((s) => s.key === selectedStrategy)!.point;

  const heatmapTone = (pct: number) => {
    if (pct >= 7) return 'bg-[#3161df] text-white';
    if (pct >= 3) return 'bg-[#3161df]/18 text-[#2c65d3]';
    if (pct > 0) return 'bg-[#f0f5fe] text-[#272c30]';
    if (pct <= -7) return 'bg-[#272c30] text-white';
    if (pct <= -3) return 'bg-[#e3e8ea] text-[#272c30]';
    return 'bg-[#f5f7f8] text-[#526068]';
  };

  return (
    <div className="min-h-screen bg-[#ffffff] text-[#272c30] selection:bg-[#3161df]/15 selection:text-[#272c30]">
      {/* HERO DAYLIGHT AURORA WRAPPER (Nav + Centered Hero + Floating Product Mockup) */}
      <div
        className="relative overflow-x-clip"
        style={{
          backgroundImage:
            'radial-gradient(125% 62% at 57.77% 0px, rgba(0, 89, 255, 0.20) 0%, rgba(129, 118, 255, 0.14) 36.5%, rgba(255, 225, 66, 0) 75.65%, rgba(72, 132, 239, 0) 100%), linear-gradient(180deg, #f0f5fe 0%, #ffffff 74%)',
        }}
      >
        {/* Minimal Top Bar (Ghost Nav + Outlined Action) */}
        <header className="relative z-20">
          <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-end md:justify-between gap-8 px-5 sm:px-8">
            {/* Ghost Nav Items */}
            <nav className="hidden md:flex items-center gap-1 text-[14px] font-normal text-[#272c30]">
              {c.nav.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onEnterDashboard(item.id)}
                  className="rounded-[6px] px-3 py-2 tracking-[0.01em] hover:bg-[#e3e8ea]/60 transition-colors whitespace-nowrap shrink-0"
                >
                  {item.label}
                </button>
              ))}
            </nav>

            {/* Secondary Outlined Action (reserves Cobalt exclusively for Hero primary CTA) */}
            <button
              type="button"
              onClick={() => onEnterDashboard('overview')}
              className="rounded-[6px] border border-[#a6b4ba] bg-white/80 px-3.5 py-1.5 text-[13.5px] font-medium text-[#272c30] hover:bg-[#e3e8ea]/50 transition-colors whitespace-nowrap shrink-0"
            >
              {c.topCta}
            </button>
          </div>
        </header>

        {/* Centered Hero Header */}
        <section className="relative z-10 mx-auto max-w-[1200px] px-5 sm:px-8 pt-12 pb-16 sm:pt-16">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: MOTION_EASE }}
            className="mx-auto max-w-[820px] text-center"
          >
            {/* Wide-tracked Technical Mono Eyebrow */}
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.15em] text-[#60737a]">
              {c.heroEyebrow}
            </p>

            {/* Two-Line High-Contrast Display Serif Headline (Line 1 Ink, Line 2 Cobalt Gradient) */}
            <h1 className="mt-5 font-display text-[44px] sm:text-[64px] lg:text-[74px] font-normal leading-[0.98] tracking-[-0.025em] text-[#272c30] [text-wrap:balance]">
              <span className="block">{c.h1Line1}</span>
              <span
                className="block pb-1 bg-clip-text text-transparent"
                style={{
                  backgroundImage: 'linear-gradient(180deg, #5897f7 0%, #3872e6 100%)',
                }}
              >
                {c.h1Line2}
              </span>
            </h1>

            <p className="mx-auto mt-5 max-w-[580px] text-[15.5px] sm:text-[16px] leading-[1.55] tracking-[0.01em] text-[#526068]">
              {c.sub}
            </p>

            {/* Action Pair: Single Cobalt Primary CTA + Secondary Outline */}
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => onEnterDashboard('overview')}
                className="inline-flex items-center gap-2 rounded-[6px] px-4 py-2 text-[14px] font-medium tracking-[0.01em] text-white transition-all hover:brightness-[1.04] active:translate-y-[0.5px] whitespace-nowrap shrink-0"
                style={{
                  backgroundImage: 'linear-gradient(180deg, #5897f7 0%, #3872e6 100%)',
                  boxShadow: 'var(--shadow-reworkd-btn)',
                }}
              >
                <span>{c.primaryCta}</span>
                <ArrowRight className="h-3.5 w-3.5" {...ICON} />
              </button>

              <button
                type="button"
                onClick={() => onEnterDashboard('assets')}
                className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#a6b4ba] bg-white px-4 py-2 text-[14px] font-medium tracking-[0.01em] text-[#272c30] hover:bg-[#e3e8ea]/50 transition-colors whitespace-nowrap shrink-0"
              >
                <span>{c.secondaryCta}</span>
                <ArrowUpRight className="h-3.5 w-3.5 text-[#60737a]" {...ICON} />
              </button>
            </div>

            {/* Quiet Centered Controls: Window & Bilingual Switcher */}
            <div className="mt-6 flex flex-wrap items-center justify-center gap-4 text-[12px] text-[#60737a]">
              <div className="inline-flex items-center gap-1.5">
                <span className="tracking-[0.02em]">{c.windowLabel}</span>
                <div className="inline-flex items-center rounded-[6px] border border-[#e3e8ea] bg-white p-0.5">
                  {WINDOWS.map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => {
                        setTimeframe(w);
                        setHoverIdx(null);
                      }}
                      className={`rounded-[4px] px-2 py-0.5 font-mono text-[11px] font-medium num transition-colors whitespace-nowrap shrink-0 ${
                        timeframe === w
                          ? 'bg-[#272c30] text-white'
                          : 'text-[#60737a] hover:text-[#272c30]'
                      }`}
                    >
                      {w}
                    </button>
                  ))}
                </div>
              </div>

              <span className="text-[#a6b4ba]" aria-hidden="true">
                ·
              </span>

              <div className="inline-flex items-center gap-1.5">
                <span className="tracking-[0.02em]">{c.langLabel}</span>
                <div
                  className="inline-flex items-center rounded-[6px] border border-[#e3e8ea] bg-white p-0.5"
                  role="group"
                  aria-label={c.langLabel}
                >
                  <button
                    type="button"
                    onClick={() => onChangeLang('pt')}
                    className={`rounded-[4px] px-2 py-0.5 font-mono text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                      lang === 'pt'
                        ? 'bg-[#272c30] text-white'
                        : 'text-[#60737a] hover:text-[#272c30]'
                    }`}
                  >
                    PT-BR
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeLang('en')}
                    className={`rounded-[4px] px-2 py-0.5 font-mono text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                      lang === 'en'
                        ? 'bg-[#272c30] text-white'
                        : 'text-[#60737a] hover:text-[#272c30]'
                    }`}
                  >
                    EN
                  </button>
                </div>
              </div>
            </div>
          </motion.div>

          {/* HERO PRODUCT MOCKUP CARD (Browser Chrome + Layered Shadow Stack) */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.42, delay: 0.08, ease: MOTION_EASE }}
            className="mx-auto mt-10 max-w-[1120px] rounded-[6px] bg-white overflow-hidden"
            style={{ boxShadow: 'var(--shadow-reworkd-xl)' }}
          >
            {/* Browser Chrome Header (#e3e8ea Pale Slate) */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-[#e3e8ea] px-3.5 py-2 border-b border-[#d4dce0]">
              <div className="flex items-center gap-3 min-w-0">
                {/* 3 macOS Window Dots in Dove Gray */}
                <div className="flex items-center gap-1.5 shrink-0" aria-hidden="true">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#a6b4ba]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#a6b4ba]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#a6b4ba]" />
                </div>

                {/* Browser Tabs */}
                <div className="flex items-center gap-1.5 overflow-x-auto">
                  {(
                    [
                      { id: 'overview', label: c.tabOverview },
                      { id: 'table', label: c.tabTable },
                      { id: 'heatmap', label: c.tabHeatmap },
                    ] as { id: MockupTab; label: string }[]
                  ).map((tab) => {
                    const active = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id)}
                        className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-medium tracking-[0.02em] transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'bg-white text-[#272c30] border border-[#a6b4ba]'
                            : 'text-[#60737a] border border-transparent hover:text-[#272c30]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <span className="hidden sm:inline font-mono text-[10px] tracking-[0.02em] text-[#60737a] num">
                b3marketpulse.br · {analytics.startDate} → {analytics.endDate}
              </span>
            </div>

            {/* Mockup KPI Sub-Bar */}
            <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 divide-x divide-[#e3e8ea] border-b border-[#e3e8ea] bg-white">
              <div className="px-4 py-3">
                <div className="text-[11px] tracking-[0.02em] text-[#60737a]">{c.kpiPort}</div>
                <div className="mt-0.5 flex items-baseline gap-2">
                  <span className="font-mono text-[16px] font-semibold text-[#272c30] num">
                    {formatPct(analytics.portfolioReturnPct)}
                  </span>
                  <span className="rounded-full bg-[#89ecb0] px-2 py-[1px] text-[10px] font-medium tracking-[0.04em] text-[#272c30]">
                    {c.statusActive}
                  </span>
                </div>
              </div>

              <div className="px-4 py-3">
                <div className="text-[11px] tracking-[0.02em] text-[#60737a]">{c.kpiIbov}</div>
                <div className="mt-0.5 flex items-baseline gap-2">
                  <span className="font-mono text-[16px] font-semibold text-[#272c30] num">
                    {formatPct(analytics.ibovReturnPct)}
                  </span>
                  <span className="font-mono text-[11px] text-[#3161df] font-medium num">
                    {c.kpiAlpha} {formatPct(analytics.alphaPct)}
                  </span>
                </div>
              </div>

              <div className="px-4 py-3">
                <div className="text-[11px] tracking-[0.02em] text-[#60737a]">{c.kpiEquity}</div>
                <div className="mt-0.5 font-mono text-[16px] font-semibold text-[#272c30] num">
                  {formatBRL(analytics.finalValue, lang)}
                </div>
              </div>

              <div className="px-4 py-3">
                <div className="text-[11px] tracking-[0.02em] text-[#60737a]">{c.kpiSharpe}</div>
                <div className="mt-0.5 flex items-baseline gap-2 font-mono num">
                  <span className="text-[16px] font-semibold text-[#272c30]">
                    {analytics.sharpeRatio.toFixed(2)}
                  </span>
                  <span className="text-[11px] text-[#60737a]">
                    σ {analytics.portVolPct.toFixed(1)}% · β {analytics.portfolioBeta.toFixed(2)}
                  </span>
                </div>
              </div>
            </div>

            {/* Mockup Body Content */}
            {activeTab === 'overview' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[#e3e8ea]">
                {/* Left 7 Cols: Clean Daylight SVG Curve */}
                <div className="lg:col-span-7 p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[#60737a] mb-3">
                    <div className="flex items-center gap-4">
                      <span className="inline-flex items-center gap-1.5 text-[#272c30] font-medium">
                        <span className="h-[2px] w-3.5 bg-[#3161df] inline-block" />
                        {c.kpiPort} ({selectedTickers.length}/5)
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-0 w-3.5 border-t border-dashed border-[#7b8e95] inline-block" />
                        {c.kpiIbov}
                      </span>
                    </div>
                    {activePoint && (
                      <div className="font-mono text-[11px] text-[#272c30] num">
                        <span className="text-[#60737a]">{activePoint.date}</span> ·{' '}
                        <span className="font-semibold text-[#3161df]">
                          {activePoint.portfolioBase100.toFixed(1)}
                        </span>{' '}
                        <span className="text-[#60737a]">vs</span>{' '}
                        <span>{activePoint.ibovBase100.toFixed(1)}</span>
                      </div>
                    )}
                  </div>

                  <svg
                    viewBox={`0 0 ${W} ${H}`}
                    className="w-full h-[228px] overflow-visible select-none cursor-crosshair"
                    onMouseLeave={() => setHoverIdx(null)}
                    onMouseMove={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      const relX = ((e.clientX - rect.left) / rect.width) * W;
                      const frac = Math.max(0, Math.min(1, (relX - PAD_L) / innerW));
                      setHoverIdx(Math.round(frac * (series.length - 1)));
                    }}
                  >
                    <defs>
                      <linearGradient id="reworkdBlueArea" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#3161df" stopOpacity="0.14" />
                        <stop offset="100%" stopColor="#3161df" stopOpacity="0.0" />
                      </linearGradient>
                    </defs>

                    {[0, 0.33, 0.66, 1].map((frac) => {
                      const val = maxY - frac * ySpan;
                      const y = PAD_T + frac * innerH;
                      return (
                        <g key={frac}>
                          <line
                            x1={PAD_L}
                            x2={W - PAD_R}
                            y1={y}
                            y2={y}
                            stroke="#e3e8ea"
                            strokeWidth={1}
                          />
                          <text
                            x={PAD_L - 8}
                            y={y + 3.5}
                            textAnchor="end"
                            className="fill-[#60737a] text-[10px] font-mono"
                          >
                            {val.toFixed(0)}
                          </text>
                        </g>
                      );
                    })}

                    {areaPath && <path d={areaPath} fill="url(#reworkdBlueArea)" />}
                    <path
                      d={ibovPath}
                      fill="none"
                      stroke="#7b8e95"
                      strokeWidth={1.5}
                      strokeDasharray="4 3"
                    />
                    <path
                      d={portPath}
                      fill="none"
                      stroke="#3161df"
                      strokeWidth={2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />

                    {hoverIdx !== null && series[hoverIdx] && (
                      <g>
                        <line
                          x1={xPos(hoverIdx)}
                          x2={xPos(hoverIdx)}
                          y1={PAD_T}
                          y2={PAD_T + innerH}
                          stroke="#a6b4ba"
                          strokeWidth={1}
                          strokeDasharray="2 2"
                        />
                        <circle
                          cx={xPos(hoverIdx)}
                          cy={yPos(series[hoverIdx].portfolioBase100)}
                          r={4}
                          fill="#3161df"
                          stroke="#ffffff"
                          strokeWidth={1.8}
                        />
                        <circle
                          cx={xPos(hoverIdx)}
                          cy={yPos(series[hoverIdx].ibovBase100)}
                          r={3.5}
                          fill="#60737a"
                          stroke="#ffffff"
                          strokeWidth={1.8}
                        />
                      </g>
                    )}

                    {series.length > 2 && (
                      <>
                        <text x={PAD_L} y={H - 5} className="fill-[#60737a] text-[10px] font-mono">
                          {series[0].date}
                        </text>
                        <text
                          x={PAD_L + innerW / 2}
                          y={H - 5}
                          textAnchor="middle"
                          className="fill-[#60737a] text-[10px] font-mono"
                        >
                          {series[Math.floor(series.length / 2)].date}
                        </text>
                        <text
                          x={W - PAD_R}
                          y={H - 5}
                          textAnchor="end"
                          className="fill-[#60737a] text-[10px] font-mono"
                        >
                          {series[series.length - 1].date}
                        </text>
                      </>
                    )}
                  </svg>
                </div>

                {/* Right 5 Cols: Clean Reworkd Data Table inside Mockup */}
                <div className="lg:col-span-5 flex flex-col">
                  <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-[#e3e8ea] bg-[#fafcfd]">
                    <span className="font-mono text-[10.5px] font-medium uppercase tracking-[0.06em] text-[#60737a]">
                      {c.colTicker} · B3
                    </span>
                    <button
                      type="button"
                      onClick={() => onEnterDashboard('assets')}
                      className="text-[11.5px] font-medium text-[#3161df] hover:text-[#2c65d3] transition-colors"
                    >
                      {c.secondaryCta} →
                    </button>
                  </div>

                  <div className="divide-y divide-[#e3e8ea]">
                    {fullBasket.assets.map((asset) => {
                      const active = selectedTickers.includes(asset.ticker);
                      const aboveMa = asset.distMa20Pct >= 0;
                      return (
                        <div
                          key={asset.ticker}
                          className={`flex items-center justify-between gap-3 px-4 py-3 transition-colors ${
                            active ? 'bg-[#89ecb0]/[0.07]' : 'bg-white opacity-50'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <button
                              type="button"
                              onClick={() => toggleTicker(asset.ticker)}
                              aria-label={`Toggle ${asset.short}`}
                              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border transition-colors ${
                                active
                                  ? 'border-[#3161df] bg-[#3161df] text-white'
                                  : 'border-[#a6b4ba] bg-white text-transparent'
                              }`}
                            >
                              <Check className="h-2.5 w-2.5" strokeWidth={2.5} />
                            </button>
                            <button
                              type="button"
                              onClick={() => onEnterDashboard('assets', asset.ticker)}
                              className="text-left min-w-0 group"
                            >
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono text-[12px] font-medium text-[#272c30] group-hover:text-[#3161df] transition-colors">
                                  {asset.short}
                                </span>
                                <span className="text-[11.5px] text-[#60737a] truncate">
                                  {asset.name}
                                </span>
                              </div>
                            </button>
                          </div>

                          <div className="flex items-center gap-2.5 shrink-0">
                            <span className="font-mono text-[12px] font-medium text-[#272c30] num">
                              {formatPct(asset.periodReturnPct)}
                            </span>
                            <span
                              className={`rounded-full px-2 py-[2px] text-[10px] font-medium tracking-[0.04em] whitespace-nowrap ${
                                aboveMa
                                  ? 'bg-[#89ecb0] text-[#272c30]'
                                  : 'bg-[#e3e8ea] text-[#60737a]'
                              }`}
                            >
                              {aboveMa ? c.statusAboveMa : c.statusBelowMa}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'table' && (
              <div>
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-[#e3e8ea]">
                  <div className="relative flex-1 max-w-[340px]">
                    <Search
                      className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#a6b4ba]"
                      {...ICON}
                    />
                    <input
                      type="text"
                      value={tableSearch}
                      onChange={(e) => setTableSearch(e.target.value)}
                      placeholder={c.searchPlaceholder}
                      className="w-full rounded-[6px] border border-[#a6b4ba] bg-white pl-8 pr-3 py-1.5 text-[12px] text-[#272c30] placeholder-[#60737a] focus:border-[#3161df] focus:outline-none"
                    />
                  </div>
                  <span className="font-mono text-[11px] text-[#60737a] num">
                    {filteredTableAssets.length} / 5 B3
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#e3e8ea] bg-[#fafcfd] text-[11px] font-medium text-[#60737a]">
                        <th className="px-4 py-2.5">{c.colTicker}</th>
                        <th className="px-4 py-2.5">{c.colAsset}</th>
                        <th className="px-4 py-2.5 text-right">{c.colPrice}</th>
                        <th className="px-4 py-2.5 text-right">{c.colRet}</th>
                        <th className="px-4 py-2.5 text-right">MA20</th>
                        <th className="px-4 py-2.5 text-right">{c.colStatus}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#e3e8ea] text-[12px]">
                      {filteredTableAssets.map((a) => {
                        const above = a.distMa20Pct >= 0;
                        return (
                          <tr
                            key={a.ticker}
                            onClick={() => onEnterDashboard('assets', a.ticker)}
                            className="cursor-pointer hover:bg-[#f0f5fe]/60 transition-colors"
                          >
                            <td className="px-4 py-3 font-mono font-medium text-[#272c30]">
                              {a.short}
                            </td>
                            <td className="px-4 py-3 text-[#526068]">
                              {a.name} ·{' '}
                              <span className="text-[#60737a]">
                                {getSectorLabel(a.sector, lang)}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-[#272c30] num">
                              R$ {a.currentPrice.toFixed(2)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-medium text-[#272c30] num">
                              {formatPct(a.periodReturnPct)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-[#60737a] num">
                              {formatPct(a.distMa20Pct)}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <span
                                className={`inline-block rounded-full px-2.5 py-[2px] text-[10px] font-medium tracking-[0.04em] ${
                                  above
                                    ? 'bg-[#89ecb0] text-[#272c30]'
                                    : 'bg-[#e3e8ea] text-[#60737a]'
                                }`}
                              >
                                {above ? c.statusAboveMa : c.statusBelowMa}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {activeTab === 'heatmap' && (
              <div className="p-4 sm:p-5 overflow-x-auto">
                <table className="w-full border-collapse text-[11px]">
                  <thead>
                    <tr className="text-[#60737a]">
                      <th className="py-1.5 pr-3 text-left font-mono font-medium">B3</th>
                      {(lang === 'pt' ? monthly.monthLabelsPt : monthly.monthLabelsEn).map((m) => (
                        <th key={m} className="px-1 py-1.5 text-center font-mono text-[10px] num">
                          {m}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {monthly.rows.map((row) => (
                      <tr key={row.ticker}>
                        <td className="py-1 pr-3 font-mono font-medium text-[#272c30] whitespace-nowrap">
                          {row.ticker === 'PORTFOLIO'
                            ? lang === 'pt'
                              ? 'CARTEIRA'
                              : 'PORTFOLIO'
                            : row.short}
                        </td>
                        {row.cells.map((cell) => (
                          <td key={cell.monthKey} className="p-[2px]">
                            <button
                              type="button"
                              onClick={() => setAuditCell({ row, cell })}
                              className={`w-full rounded-[4px] px-1 py-1.5 font-mono text-[10px] num transition-opacity hover:opacity-80 ${heatmapTone(
                                cell.returnPct,
                              )}`}
                            >
                              {cell.returnPct > 0 ? '+' : ''}
                              {cell.returnPct.toFixed(1)}
                            </button>
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </motion.div>
        </section>
      </div>

      {/* MONOCHROME LOGO / TICKER BENCHMARK STRIP (Vertical 1px Pale Slate Dividers) */}
      <section className="mx-auto max-w-[1200px] px-5 sm:px-8 py-10">
        <p className="text-center font-mono text-[10.5px] font-medium uppercase tracking-[0.15em] text-[#60737a] mb-5">
          {c.stripEyebrow}
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-5 border border-[#e3e8ea] rounded-[6px] divide-y sm:divide-y-0 divide-x divide-[#e3e8ea] bg-white">
          {B3_ASSETS_META.map((asset) => {
            const snap = fullBasket.assets.find((a) => a.ticker === asset.ticker)!;
            return (
              <button
                key={asset.ticker}
                type="button"
                onClick={() => onEnterDashboard('assets', asset.ticker)}
                className="group flex flex-col items-center justify-center py-6 px-4 hover:bg-[#f0f5fe]/60 transition-colors"
              >
                <span className="font-mono text-[15px] font-semibold tracking-[0.04em] text-[#272c30]/65 group-hover:text-[#272c30] transition-colors">
                  {asset.short}
                </span>
                <span className="mt-1 text-[11.5px] text-[#60737a]">{asset.name}</span>
                <span className="mt-1.5 font-mono text-[11px] text-[#3161df] font-medium num">
                  {formatPct(snap.periodReturnPct)}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* SECTION 01 · CENTERED EDITORIAL MONTHLY SEASONALITY */}
      <section className="mx-auto max-w-[1200px] px-5 sm:px-8 py-16">
        <div className="mx-auto max-w-[680px] text-center">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.15em] text-[#60737a]">
            {c.sec1Eyebrow}
          </p>
          <h2 className="mt-4 font-display text-[36px] sm:text-[50px] font-normal leading-[1.03] tracking-[-0.02em] text-[#272c30]">
            <span className="block">{c.sec1Line1}</span>
            <span
              className="block pb-1 bg-clip-text text-transparent"
              style={{
                backgroundImage: 'linear-gradient(180deg, #5897f7 0%, #3872e6 100%)',
              }}
            >
              {c.sec1Line2}
            </span>
          </h2>
          <p className="mx-auto mt-4 max-w-[580px] text-[15px] leading-[1.55] tracking-[0.01em] text-[#526068]">
            {c.sec1Body}
          </p>
        </div>

        {/* Hairline White Card (6px radius, 1px Pale Slate border) */}
        <div className="mt-10 rounded-[6px] border border-[#e3e8ea] bg-white p-4 sm:p-6">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[11px]">
              <thead>
                <tr className="text-[#60737a]">
                  <th className="py-2 pr-3 text-left font-mono font-medium w-[88px]">B3</th>
                  {(lang === 'pt' ? monthly.monthLabelsPt : monthly.monthLabelsEn).map((lbl) => (
                    <th
                      key={lbl}
                      className="px-1 py-2 text-center font-mono text-[10px] font-medium num whitespace-nowrap"
                    >
                      {lbl}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {monthly.rows.map((row) => (
                  <tr key={row.ticker}>
                    <td className="py-1.5 pr-3 font-mono text-[11.5px] font-medium text-[#272c30] whitespace-nowrap">
                      {row.ticker === 'PORTFOLIO'
                        ? lang === 'pt'
                          ? 'CARTEIRA'
                          : 'PORTFOLIO'
                        : row.short}
                    </td>
                    {row.cells.map((cell) => {
                      const isSel =
                        auditCell.row.ticker === row.ticker &&
                        auditCell.cell.monthKey === cell.monthKey;
                      return (
                        <td key={cell.monthKey} className="p-[2px]">
                          <button
                            type="button"
                            onClick={() => setAuditCell({ row, cell })}
                            className={`w-full rounded-[4px] px-1 py-2 text-center font-mono text-[10.5px] font-medium num transition-all ${heatmapTone(
                              cell.returnPct,
                            )} ${isSel ? 'ring-1.5 ring-[#3161df] ring-offset-1' : 'hover:opacity-85'}`}
                          >
                            {cell.returnPct > 0 ? '+' : ''}
                            {cell.returnPct.toFixed(1)}%
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Audit Readout Footer inside Card */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#e3e8ea] pt-3.5 text-[12px]">
            <div className="flex items-center gap-2 text-[#526068]">
              <span className="font-mono font-semibold text-[#272c30]">
                {auditCell.row.ticker === 'PORTFOLIO'
                  ? lang === 'pt'
                    ? 'CARTEIRA'
                    : 'PORTFOLIO'
                  : auditCell.row.short}
              </span>
              <span aria-hidden="true">·</span>
              <span>{lang === 'pt' ? auditCell.cell.labelPt : auditCell.cell.labelEn}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-[#60737a] num">
                {auditCell.cell.sessions} {c.auditSessions}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-4 font-mono text-[12px] num">
              <span className="text-[#60737a]">
                {c.auditOpenClose}:{' '}
                <span className="text-[#272c30]">
                  {auditCell.cell.startPrice.toFixed(2)} → {auditCell.cell.endPrice.toFixed(2)}
                </span>
              </span>
              <span className="font-semibold text-[#3161df]">
                {formatPct(auditCell.cell.returnPct)}
              </span>
              <span className="text-[#60737a]">
                {c.auditVsIbov}:{' '}
                <strong className="font-medium text-[#272c30]">
                  {formatPct(auditCell.cell.returnPct - auditCell.cell.ibovReturnPct)}
                </strong>
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 02 · MARKOWITZ EFFICIENT FRONTIER (Soft Lavender Section Wash) */}
      <section
        className="border-y border-[#e3e8ea]"
        style={{
          backgroundImage: 'linear-gradient(180deg, #f0f5fe 0%, #ffffff 100%)',
        }}
      >
        <div className="mx-auto max-w-[1200px] px-5 sm:px-8 py-16">
          <div className="mx-auto max-w-[680px] text-center">
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.15em] text-[#60737a]">
              {c.sec2Eyebrow}
            </p>
            <h2 className="mt-4 font-display text-[36px] sm:text-[50px] font-normal leading-[1.03] tracking-[-0.02em] text-[#272c30]">
              <span className="block">{c.sec2Line1}</span>
              <span
                className="block pb-1 bg-clip-text text-transparent"
                style={{
                  backgroundImage: 'linear-gradient(180deg, #5897f7 0%, #3872e6 100%)',
                }}
              >
                {c.sec2Line2}
              </span>
            </h2>
            <p className="mx-auto mt-4 max-w-[580px] text-[15px] leading-[1.55] tracking-[0.01em] text-[#526068]">
              {c.sec2Body}
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            {/* Left 5 Cols: 3 Strategy Cards (6px radius, 1px Pale Slate hairline) */}
            <div className="lg:col-span-5 flex flex-col justify-between gap-3">
              {strategies.map((st) => {
                const isSel = selectedStrategy === st.key;
                return (
                  <button
                    key={st.key}
                    type="button"
                    onClick={() => {
                      setSelectedStrategy(st.key);
                      setHoveredFrontier(null);
                    }}
                    className={`w-full rounded-[6px] border bg-white p-4 text-left transition-all ${
                      isSel
                        ? 'border-[#3161df] shadow-[rgba(63,70,75,0.08)_0px_8px_24px_-12px]'
                        : 'border-[#e3e8ea] hover:border-[#a6b4ba]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: st.color }}
                        />
                        <span className="text-[14px] font-medium text-[#272c30]">{st.title}</span>
                      </div>
                      {isSel && (
                        <span className="rounded-full bg-[#89ecb0] px-2 py-[1px] text-[10px] font-medium tracking-[0.04em] text-[#272c30]">
                          {c.statusActive}
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 text-[12.5px] leading-[1.5] text-[#526068]">{st.desc}</p>
                    <div className="mt-3 flex items-center gap-4 border-t border-[#e3e8ea] pt-2.5 font-mono text-[11.5px] num">
                      <span className="font-semibold text-[#3161df]">
                        {formatPct(st.point.retPct)}
                      </span>
                      <span className="text-[#60737a]">σ {st.point.volPct.toFixed(1)}%</span>
                      <span className="text-[#272c30] font-medium">
                        Sharpe {st.point.sharpe.toFixed(2)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Right 7 Cols: Daylight White Markowitz Scatter Card */}
            <div className="lg:col-span-7 rounded-[6px] border border-[#e3e8ea] bg-white p-5 flex flex-col justify-between">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#e3e8ea]">
                <span className="font-mono text-[11.5px] text-[#526068] num">
                  {Object.entries(activeFrontier.weights)
                    .map(([k, v]) => `${k.replace('.SA', '')} ${v.toFixed(0)}%`)
                    .join(' · ')}
                </span>
                <div className="flex items-center gap-3 font-mono text-[11.5px] num">
                  <span className="font-semibold text-[#3161df]">
                    {formatPct(activeFrontier.retPct)}
                  </span>
                  <span className="text-[#60737a]">σ {activeFrontier.volPct.toFixed(1)}%</span>
                  <span className="font-medium text-[#272c30]">
                    S {activeFrontier.sharpe.toFixed(2)}
                  </span>
                </div>
              </div>

              <svg
                viewBox={`0 0 ${FW} ${FH}`}
                className="mt-3 w-full h-[270px] overflow-visible select-none"
                onMouseLeave={() => setHoveredFrontier(null)}
              >
                {[0, 0.25, 0.5, 0.75, 1].map((f) => {
                  const y = FP_T + f * fHInner;
                  const val = fMaxR - f * (fMaxR - fMinR);
                  return (
                    <g key={f}>
                      <line x1={FP_L} x2={FW - FP_R} y1={y} y2={y} stroke="#e3e8ea" />
                      <text
                        x={FP_L - 8}
                        y={y + 3.5}
                        textAnchor="end"
                        className="fill-[#60737a] text-[10px] font-mono"
                      >
                        {val.toFixed(0)}%
                      </text>
                    </g>
                  );
                })}

                {[0, 0.33, 0.66, 1].map((f) => {
                  const x = FP_L + f * fWInner;
                  const val = fMinV + f * (fMaxV - fMinV);
                  return (
                    <text
                      key={f}
                      x={x}
                      y={FP_T + fHInner + 16}
                      textAnchor="middle"
                      className="fill-[#60737a] text-[10px] font-mono"
                    >
                      {val.toFixed(0)}%
                    </text>
                  );
                })}

                {/* Selic reference line */}
                {fy(10.75) >= FP_T && fy(10.75) <= FP_T + fHInner && (
                  <g>
                    <line
                      x1={FP_L}
                      x2={FW - FP_R}
                      y1={fy(10.75)}
                      y2={fy(10.75)}
                      stroke="#a6b4ba"
                      strokeDasharray="3 3"
                    />
                    <text
                      x={FW - FP_R - 4}
                      y={fy(10.75) - 5}
                      textAnchor="end"
                      className="fill-[#60737a] text-[9.5px] font-mono"
                    >
                      Selic 10.75%
                    </text>
                  </g>
                )}

                {frontier.points.map((pt, idx) => (
                  <circle
                    key={idx}
                    cx={fx(pt.volPct)}
                    cy={fy(pt.retPct)}
                    r={hoveredFrontier === pt ? 5 : 2.8}
                    fill={sharpeDotColor(pt.sharpe)}
                    fillOpacity={hoveredFrontier === pt ? 1 : 0.78}
                    className="cursor-pointer transition-all"
                    onMouseEnter={() => setHoveredFrontier(pt)}
                  />
                ))}

                {strategies.map((st) => {
                  const isSel = selectedStrategy === st.key && !hoveredFrontier;
                  const cx = fx(st.point.volPct);
                  const cy = fy(st.point.retPct);
                  return (
                    <g
                      key={st.key}
                      className="cursor-pointer"
                      onClick={() => {
                        setSelectedStrategy(st.key);
                        setHoveredFrontier(null);
                      }}
                    >
                      {isSel && (
                        <circle
                          cx={cx}
                          cy={cy}
                          r={11}
                          fill={st.color}
                          fillOpacity={0.14}
                          stroke={st.color}
                          strokeWidth={1}
                        />
                      )}
                      <circle
                        cx={cx}
                        cy={cy}
                        r={5.5}
                        fill={st.color}
                        stroke="#ffffff"
                        strokeWidth={2}
                      />
                    </g>
                  );
                })}

                <text
                  x={FP_L + fWInner / 2}
                  y={FH - 3}
                  textAnchor="middle"
                  className="fill-[#60737a] text-[10px] font-mono"
                >
                  {c.frontierX}
                </text>
              </svg>

              <div className="mt-2 flex items-center justify-between text-[11px] text-[#60737a]">
                <span>{c.frontierHover}</span>
                <span className="font-mono num">N = 180 · {timeframe}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 03 · 3-COLUMN WORKSPACE CARDS (6px radius, 1px Pale Slate Border, Hover Shadow) */}
      <section className="mx-auto max-w-[1200px] px-5 sm:px-8 py-16">
        <div className="mx-auto max-w-[680px] text-center">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.15em] text-[#60737a]">
            {c.sec3Eyebrow}
          </p>
          <h2 className="mt-4 font-display text-[36px] sm:text-[48px] font-normal leading-[1.04] tracking-[-0.02em] text-[#272c30]">
            <span className="block">{c.sec3Line1}</span>
            <span
              className="block pb-1 bg-clip-text text-transparent"
              style={{
                backgroundImage: 'linear-gradient(180deg, #5897f7 0%, #3872e6 100%)',
              }}
            >
              {c.sec3Line2}
            </span>
          </h2>
          <p className="mx-auto mt-3.5 max-w-[540px] text-[15px] leading-[1.55] text-[#526068]">
            {c.sec3Body}
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {c.modules.map((mod) => (
            <button
              key={mod.id}
              type="button"
              onClick={() => onEnterDashboard(mod.id)}
              className="group rounded-[6px] border border-[#e3e8ea] bg-white p-5 text-left transition-all hover:border-[#a6b4ba] hover:shadow-[rgba(63,70,75,0.08)_0px_14px_30px_-14px,rgba(39,44,48,0.06)_0px_2px_6px_0px]"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] font-medium tracking-[0.1em] text-[#60737a]">
                  {mod.code}
                </span>
                <ArrowUpRight
                  className="h-4 w-4 text-[#a6b4ba] group-hover:text-[#3161df] transition-colors"
                  {...ICON}
                />
              </div>
              <h3 className="mt-3 text-[16px] font-medium tracking-[0.01em] text-[#272c30] group-hover:text-[#3161df] transition-colors">
                {mod.title}
              </h3>
              <p className="mt-1.5 text-[13.5px] leading-[1.55] text-[#526068]">{mod.desc}</p>
            </button>
          ))}
        </div>

        {/* Centered Closing Invitation */}
        <div className="mt-16 border-t border-[#e3e8ea] pt-14 text-center">
          <h3 className="font-display text-[32px] sm:text-[44px] font-normal leading-[1.06] tracking-[-0.02em] text-[#272c30]">
            <span>{c.closingLine1} </span>
            <span
              className="bg-clip-text text-transparent"
              style={{
                backgroundImage: 'linear-gradient(180deg, #5897f7 0%, #3872e6 100%)',
              }}
            >
              {c.closingLine2}
            </span>
          </h3>
          <p className="mx-auto mt-3 max-w-[480px] text-[14.5px] text-[#526068]">{c.closingSub}</p>
          <div className="mt-6">
            <button
              type="button"
              onClick={() => onEnterDashboard('overview')}
              className="inline-flex items-center gap-2 rounded-[6px] px-5 py-2.5 text-[14px] font-medium text-white transition-all hover:brightness-[1.04] whitespace-nowrap shrink-0"
              style={{
                backgroundImage: 'linear-gradient(180deg, #5897f7 0%, #3872e6 100%)',
                boxShadow: 'var(--shadow-reworkd-btn)',
              }}
            >
              <span>{c.primaryCta}</span>
              <ArrowRight className="h-3.5 w-3.5" {...ICON} />
            </button>
          </div>
        </div>
      </section>

      {/* Quiet Minimal Footer */}
      <footer className="border-t border-[#e3e8ea] bg-white">
        <div className="mx-auto flex flex-wrap items-center justify-between gap-3 max-w-[1200px] px-5 sm:px-8 py-5 text-[12px] text-[#60737a]">
          <span>{c.footerLeft}</span>
          <span className="font-mono num">{c.footerRight}</span>
        </div>
      </footer>
    </div>
  );
};
