import { B3_HISTORICAL_ROWS, type B3DailyRow } from './b3RawPrices';

let activeB3Rows: B3DailyRow[] = B3_HISTORICAL_ROWS;

export function getActiveB3Rows(): B3DailyRow[] {
  return activeB3Rows;
}

export function setActiveB3Rows(rows: B3DailyRow[]): void {
  if (Array.isArray(rows) && rows.length >= 30) {
    activeB3Rows = rows;
  }
}

export type B3AssetTicker = 'PETR4.SA' | 'VALE3.SA' | 'ITUB4.SA' | 'WEGE3.SA' | 'MXRF11.SA';
export type B3Ticker = B3AssetTicker | '^BVSP';
export type B3Timeframe = '1M' | '3M' | '6M' | '1Y';
export type AllocationPreset = 'equal' | 'max_sharpe' | 'min_vol' | 'custom';

export interface B3AssetMeta {
  ticker: B3AssetTicker;
  short: string;
  name: string;
  sector: string;
  assetClass: 'Ação' | 'FII';
  color: string;
}

export const B3_ASSETS_META: B3AssetMeta[] = [
  { ticker: 'PETR4.SA', short: 'PETR4', name: 'Petrobras PN', sector: 'Energia & Óleo', assetClass: 'Ação', color: '#3161df' },
  { ticker: 'VALE3.SA', short: 'VALE3', name: 'Vale ON', sector: 'Mineração', assetClass: 'Ação', color: '#168761' },
  { ticker: 'ITUB4.SA', short: 'ITUB4', name: 'Itaú Unibanco PN', sector: 'Financeiro', assetClass: 'Ação', color: '#0284c7' },
  { ticker: 'WEGE3.SA', short: 'WEGE3', name: 'WEG ON', sector: 'Bens Industriais', assetClass: 'Ação', color: '#d97706' },
  { ticker: 'MXRF11.SA', short: 'MXRF11', name: 'Maxi Renda FII', sector: 'Fundo Imobiliário', assetClass: 'FII', color: '#475569' },
];

export const BENCHMARK_TICKER: B3Ticker = '^BVSP';
export const DEFAULT_B3_TICKERS: B3AssetTicker[] = B3_ASSETS_META.map((a) => a.ticker);

export const TIMEFRAME_TRADING_DAYS: Record<B3Timeframe, number> = {
  '1M': 23,
  '3M': 65,
  '6M': 129,
  '1Y': 252,
};

export interface B3AssetSummary {
  ticker: B3AssetTicker;
  short: string;
  name: string;
  sector: string;
  assetClass: 'Ação' | 'FII';
  color: string;
  weightPct: number;
  currentPrice: number;
  startPrice: number;
  periodReturnPct: number;
  ma20: number;
  distMa20Pct: number;
  volatilityPct: number;
  sharpe: number;
  beta: number;
  alphaPct: number;
  rSquared: number;
  maxDrawdownPct: number;
  rsi14: number;
  zScore20: number;
  minPrice: number;
  maxPrice: number;
  sparkline: number[];
}

export interface B3PortfolioSeriesPoint {
  date: string;
  portfolioBase100: number;
  ibovBase100: number;
  spreadPp: number;
  portfolioEquity: number;
  drawdownPct: number;
}

export interface B3PortfolioAnalytics {
  timeframe: B3Timeframe;
  selectedTickers: B3AssetTicker[];
  initialCapital: number;
  selicPct: number;
  observations: number;
  startDate: string;
  endDate: string;
  portfolioReturnPct: number;
  ibovReturnPct: number;
  alphaPct: number;
  finalValue: number;
  netPnl: number;
  portVolPct: number;
  ibovVolPct: number;
  sharpeRatio: number;
  sortinoRatio: number;
  maxDrawdownPct: number;
  portfolioBeta: number;
  var95DailyPct: number;
  var99DailyPct: number;
  var95DailyBrl: number;
  cvar95DailyPct: number;
  cvar95DailyBrl: number;
  series: B3PortfolioSeriesPoint[];
  assets: B3AssetSummary[];
  dailyReturnBins: { label: string; count: number; isTail: boolean }[];
}

export interface FrontierPoint {
  volPct: number;
  retPct: number;
  sharpe: number;
  weights: Record<B3AssetTicker, number>;
  label?: string;
}

export interface MonthlyReturnCell {
  monthKey: string; // e.g. '2026-01'
  labelPt: string;
  labelEn: string;
  returnPct: number;
  startPrice: number;
  endPrice: number;
  ibovReturnPct: number;
  sessions: number;
}

export interface MonthlyReturnRow {
  ticker: B3Ticker | 'PORTFOLIO';
  short: string;
  name: string;
  color: string;
  cumulativePct: number;
  cells: MonthlyReturnCell[];
}

export interface AssetPriceHistoryPoint {
  date: string;
  close: number;
  ma20: number;
  dailyReturnPct: number;
}

export interface MarketSignalAlert {
  id: string;
  ticker: B3AssetTicker | 'CARTEIRA';
  category: 'opportunity' | 'risk';
  severity: 'high' | 'medium' | 'low';
  titlePt: string;
  titleEn: string;
  detailPt: string;
  detailEn: string;
  metricValue: string;
  date: string;
}

// ---------- Math Helpers ----------

function mean(arr: number[]): number {
  if (!arr.length) return 0;
  return arr.reduce((s, v) => s + v, 0) / arr.length;
}

function stdSample(arr: number[]): number {
  if (arr.length < 2) return 0;
  const m = mean(arr);
  const sumSq = arr.reduce((s, v) => s + (v - m) ** 2, 0);
  return Math.sqrt(sumSq / (arr.length - 1));
}

function covariance(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  if (n < 2) return 0;
  const ma = mean(a.slice(0, n));
  const mb = mean(b.slice(0, n));
  let s = 0;
  for (let i = 0; i < n; i++) s += (a[i] - ma) * (b[i] - mb);
  return s / (n - 1);
}

export function correlation(a: number[], b: number[]): number {
  const sa = stdSample(a);
  const sb = stdSample(b);
  if (sa === 0 || sb === 0) return 0;
  return covariance(a, b) / (sa * sb);
}

function computeDailyReturns(prices: number[]): number[] {
  const out: number[] = [];
  for (let i = 1; i < prices.length; i++) {
    const prev = prices[i - 1];
    out.push(prev > 0 ? (prices[i] - prev) / prev : 0);
  }
  return out;
}

function computeRsi14(prices: number[]): number {
  const period = 14;
  if (prices.length <= period) return 50;
  const slice = prices.slice(-(period + 1));
  let gains = 0;
  let losses = 0;
  for (let i = 1; i < slice.length; i++) {
    const diff = slice[i] - slice[i - 1];
    if (diff >= 0) gains += diff;
    else losses += Math.abs(diff);
  }
  if (losses === 0) return 100;
  return Number((100 - 100 / (1 + gains / losses)).toFixed(1));
}

function computeMaxDrawdown(series: number[]): number {
  let peak = -Infinity;
  let maxDd = 0;
  for (const val of series) {
    if (val > peak) peak = val;
    if (peak > 0) {
      const dd = ((val - peak) / peak) * 100;
      if (dd < maxDd) maxDd = dd;
    }
  }
  return Number(maxDd.toFixed(2));
}

function sliceRows(timeframe: B3Timeframe): B3DailyRow[] {
  return activeB3Rows.slice(-TIMEFRAME_TRADING_DAYS[timeframe]);
}

export function formatBRL(value: number, lang: 'pt' | 'en' = 'pt'): string {
  if (lang === 'en') {
    return `R$ ${value.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  return value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 2,
  });
}

export function formatPct(value: number, showPlus = true): string {
  const sign = showPlus && value > 0 ? '+' : '';
  return `${sign}${value.toFixed(2)}%`;
}

// ---------- Core Portfolio Analytics ----------

export function computeB3Portfolio(
  selectedTickers: B3AssetTicker[],
  timeframe: B3Timeframe,
  initialCapital: number,
  selicPct = 13.75,
  customWeights?: Partial<Record<B3AssetTicker, number>>,
): B3PortfolioAnalytics {
  const activeTickers: B3AssetTicker[] =
    selectedTickers.length > 0 ? selectedTickers : DEFAULT_B3_TICKERS;
  const rows = sliceRows(timeframe);
  const fullRows = activeB3Rows;

  const rawWeights = activeTickers.map((t) =>
    customWeights && customWeights[t] !== undefined ? Math.max(0, customWeights[t]!) : 1,
  );
  const weightSum = rawWeights.reduce((s, w) => s + w, 0) || 1;
  const normWeights: Record<string, number> = {};
  activeTickers.forEach((t, i) => {
    normWeights[t] = rawWeights[i] / weightSum;
  });

  const ibovPrices = rows.map((r) => r['^BVSP']);
  const ibovReturns = computeDailyReturns(ibovPrices);
  const ibovStart = ibovPrices[0] || 1;
  const ibovEnd = ibovPrices[ibovPrices.length - 1] || 1;
  const ibovReturnPct = Number((((ibovEnd / ibovStart) - 1) * 100).toFixed(2));
  const ibovVolPct = Number((stdSample(ibovReturns) * Math.sqrt(252) * 100).toFixed(2));

  const firstRow = rows[0];
  let runningPeak = 100;
  const series: B3PortfolioSeriesPoint[] = rows.map((row) => {
    let portB100 = 0;
    for (const t of activeTickers) {
      const startP = firstRow[t] || 1;
      portB100 += (row[t] / startP) * 100 * normWeights[t];
    }
    const ibovB100 = (row['^BVSP'] / ibovStart) * 100;
    if (portB100 > runningPeak) runningPeak = portB100;
    const dd = runningPeak > 0 ? ((portB100 - runningPeak) / runningPeak) * 100 : 0;

    return {
      date: row.date,
      portfolioBase100: Number(portB100.toFixed(2)),
      ibovBase100: Number(ibovB100.toFixed(2)),
      spreadPp: Number((portB100 - ibovB100).toFixed(2)),
      portfolioEquity: Number(((initialCapital * portB100) / 100).toFixed(2)),
      drawdownPct: Number(dd.toFixed(2)),
    };
  });

  const portB100Series = series.map((s) => s.portfolioBase100);
  const portDailyReturns = computeDailyReturns(portB100Series);
  const portfolioReturnPct = Number(((series[series.length - 1]?.portfolioBase100 ?? 100) - 100).toFixed(2));
  const alphaPct = Number((portfolioReturnPct - ibovReturnPct).toFixed(2));
  const finalValue = Number((initialCapital * (1 + portfolioReturnPct / 100)).toFixed(2));
  const netPnl = Number((finalValue - initialCapital).toFixed(2));

  const dailyVol = stdSample(portDailyReturns);
  const portVolPct = Number((dailyVol * Math.sqrt(252) * 100).toFixed(2));

  const annualFactor = 252 / Math.max(1, portDailyReturns.length);
  const annualizedReturnPct = (Math.pow(1 + portfolioReturnPct / 100, annualFactor) - 1) * 100;
  const sharpeRatio = portVolPct > 0 ? Number(((annualizedReturnPct - selicPct) / portVolPct).toFixed(2)) : 0;

  const downsideReturns = portDailyReturns.filter((r) => r < 0);
  const downsideDev = stdSample(downsideReturns) * Math.sqrt(252) * 100;
  const sortinoRatio = downsideDev > 0 ? Number(((annualizedReturnPct - selicPct) / downsideDev).toFixed(2)) : 0;
  const maxDrawdownPct = computeMaxDrawdown(portB100Series);

  const ibovVar = stdSample(ibovReturns) ** 2;
  const portfolioBeta = ibovVar > 0 ? Number((covariance(portDailyReturns, ibovReturns) / ibovVar).toFixed(2)) : 1;

  const sortedRets = [...portDailyReturns].sort((a, b) => a - b);
  const idx95 = Math.max(0, Math.floor(sortedRets.length * 0.05));
  const idx99 = Math.max(0, Math.floor(sortedRets.length * 0.01));
  const var95Daily = sortedRets[idx95] ?? -0.02;
  const var99Daily = sortedRets[idx99] ?? -0.03;
  const tailSlice = sortedRets.slice(0, Math.max(1, idx95 + 1));
  const cvar95Daily = mean(tailSlice);

  const var95DailyPct = Number((var95Daily * 100).toFixed(2));
  const var99DailyPct = Number((var99Daily * 100).toFixed(2));
  const cvar95DailyPct = Number((cvar95Daily * 100).toFixed(2));
  const var95DailyBrl = Number((initialCapital * Math.abs(var95Daily)).toFixed(2));
  const cvar95DailyBrl = Number((initialCapital * Math.abs(cvar95Daily)).toFixed(2));

  // Histogram bins for daily return distribution
  const pctRets = portDailyReturns.map((r) => r * 100);
  const minR = Math.min(...pctRets, -3.5);
  const maxR = Math.max(...pctRets, 3.5);
  const binCount = 14;
  const step = (maxR - minR) / binCount || 0.5;
  const dailyReturnBins = Array.from({ length: binCount }, (_, i) => {
    const lo = minR + i * step;
    const hi = lo + step;
    const count = pctRets.filter((v) => v >= lo && (i === binCount - 1 ? v <= hi : v < hi)).length;
    return {
      label: `${lo.toFixed(1)}%`,
      count,
      isTail: hi <= var95DailyPct + 0.15,
    };
  });

  const assets: B3AssetSummary[] = activeTickers.map((ticker) => {
    const meta = B3_ASSETS_META.find((a) => a.ticker === ticker)!;
    const prices = rows.map((r) => r[ticker]);
    const fullPrices = fullRows.map((r) => r[ticker]);
    const rets = computeDailyReturns(prices);
    const currentPrice = prices[prices.length - 1] ?? 0;
    const startPrice = prices[0] ?? 1;
    const periodReturnPct = Number((((currentPrice / startPrice) - 1) * 100).toFixed(2));

    const last20 = fullPrices.slice(-20);
    const ma20 = Number(mean(last20).toFixed(2));
    const std20 = stdSample(last20);
    const distMa20Pct = ma20 > 0 ? Number((((currentPrice - ma20) / ma20) * 100).toFixed(2)) : 0;
    const zScore20 = std20 > 0 ? Number(((currentPrice - ma20) / std20).toFixed(2)) : 0;

    const volPct = Number((stdSample(rets) * Math.sqrt(252) * 100).toFixed(2));
    const annRet = (Math.pow(1 + periodReturnPct / 100, annualFactor) - 1) * 100;
    const sharpe = volPct > 0 ? Number(((annRet - selicPct) / volPct).toFixed(2)) : 0;

    const beta = ibovVar > 0 ? Number((covariance(rets, ibovReturns) / ibovVar).toFixed(2)) : 1;
    const corr = correlation(rets, ibovReturns);
    const rSquared = Number((corr * corr).toFixed(2));
    const capmExpected =
      selicPct + beta * ((Math.pow(1 + ibovReturnPct / 100, annualFactor) - 1) * 100 - selicPct);
    const alphaAnnual = Number((annRet - capmExpected).toFixed(2));
    const maxDd = computeMaxDrawdown(prices);
    const rsi14 = computeRsi14(fullPrices);

    const sampleStep = Math.max(1, Math.floor(prices.length / 18));
    const sparkline: number[] = [];
    for (let i = 0; i < prices.length; i += sampleStep) sparkline.push(prices[i]);
    if (sparkline[sparkline.length - 1] !== currentPrice) sparkline.push(currentPrice);

    return {
      ticker,
      short: meta.short,
      name: meta.name,
      sector: meta.sector,
      assetClass: meta.assetClass,
      color: meta.color,
      weightPct: Number((normWeights[ticker] * 100).toFixed(1)),
      currentPrice,
      startPrice,
      periodReturnPct,
      ma20,
      distMa20Pct,
      volatilityPct: volPct,
      sharpe,
      beta,
      alphaPct: alphaAnnual,
      rSquared,
      maxDrawdownPct: maxDd,
      rsi14,
      zScore20,
      minPrice: Math.min(...prices),
      maxPrice: Math.max(...prices),
      sparkline,
    };
  });

  return {
    timeframe,
    selectedTickers: activeTickers,
    initialCapital,
    selicPct,
    observations: rows.length,
    startDate: rows[0]?.date ?? '',
    endDate: rows[rows.length - 1]?.date ?? '',
    portfolioReturnPct,
    ibovReturnPct,
    alphaPct,
    finalValue,
    netPnl,
    portVolPct,
    ibovVolPct,
    sharpeRatio,
    sortinoRatio,
    maxDrawdownPct,
    portfolioBeta,
    var95DailyPct,
    var99DailyPct,
    var95DailyBrl,
    cvar95DailyPct,
    cvar95DailyBrl,
    series,
    assets,
    dailyReturnBins,
  };
}

// ---------- Monthly Returns Matrix (Real 12-Month Calendar from 252 trading days) ----------

const PT_MONTHS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const EN_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function computeMonthlyReturnsMatrix(
  weights?: Partial<Record<B3AssetTicker, number>>,
): { monthLabelsPt: string[]; monthLabelsEn: string[]; rows: MonthlyReturnRow[] } {
  const byMonth = new Map<string, B3DailyRow[]>();
  for (const row of activeB3Rows) {
    const key = row.date.slice(0, 7); // YYYY-MM
    if (!byMonth.has(key)) byMonth.set(key, []);
    byMonth.get(key)!.push(row);
  }

  const monthKeys = Array.from(byMonth.keys()).sort();
  const monthLabelsPt = monthKeys.map((k) => {
    const [y, m] = k.split('-');
    return `${PT_MONTHS[Number(m) - 1]}/${y.slice(2)}`;
  });
  const monthLabelsEn = monthKeys.map((k) => {
    const [y, m] = k.split('-');
    return `${EN_MONTHS[Number(m) - 1]} ${y.slice(2)}`;
  });

  // Compute Ibovespa monthly returns first for comparison
  const ibovMonthRet: Record<string, number> = {};
  monthKeys.forEach((k) => {
    const list = byMonth.get(k)!;
    const s = list[0]['^BVSP'];
    const e = list[list.length - 1]['^BVSP'];
    ibovMonthRet[k] = Number((((e / s) - 1) * 100).toFixed(2));
  });

  // Normalize portfolio weights
  const rawW = DEFAULT_B3_TICKERS.map((t) => (weights && weights[t] !== undefined ? weights[t]! : 20));
  const wSum = rawW.reduce((a, b) => a + b, 0) || 1;
  const normW: Record<B3AssetTicker, number> = {
    'PETR4.SA': rawW[0] / wSum,
    'VALE3.SA': rawW[1] / wSum,
    'ITUB4.SA': rawW[2] / wSum,
    'WEGE3.SA': rawW[3] / wSum,
    'MXRF11.SA': rawW[4] / wSum,
  };

  // Portfolio row
  let portCum = 1;
  const portfolioCells: MonthlyReturnCell[] = monthKeys.map((k, idx) => {
    const list = byMonth.get(k)!;
    let mRet = 0;
    for (const tk of DEFAULT_B3_TICKERS) {
      const s = list[0][tk];
      const e = list[list.length - 1][tk];
      mRet += ((e / s) - 1) * normW[tk];
    }
    const retPct = Number((mRet * 100).toFixed(2));
    const startVal = Number((portCum * 100).toFixed(2));
    portCum *= 1 + mRet;
    const endVal = Number((portCum * 100).toFixed(2));
    return {
      monthKey: k,
      labelPt: monthLabelsPt[idx],
      labelEn: monthLabelsEn[idx],
      returnPct: retPct,
      startPrice: startVal,
      endPrice: endVal,
      ibovReturnPct: ibovMonthRet[k],
      sessions: list.length,
    };
  });

  const rows: MonthlyReturnRow[] = [
    {
      ticker: 'PORTFOLIO',
      short: 'CARTEIRA',
      name: 'B3 Portfolio',
      color: '#168761',
      cumulativePct: Number(((portCum - 1) * 100).toFixed(2)),
      cells: portfolioCells,
    },
  ];

  // Individual assets
  for (const meta of B3_ASSETS_META) {
    const fullFirst = activeB3Rows[0][meta.ticker];
    const fullLast = activeB3Rows[activeB3Rows.length - 1][meta.ticker];
    const cells: MonthlyReturnCell[] = monthKeys.map((k, idx) => {
      const list = byMonth.get(k)!;
      const s = list[0][meta.ticker];
      const e = list[list.length - 1][meta.ticker];
      return {
        monthKey: k,
        labelPt: monthLabelsPt[idx],
        labelEn: monthLabelsEn[idx],
        returnPct: Number((((e / s) - 1) * 100).toFixed(2)),
        startPrice: s,
        endPrice: e,
        ibovReturnPct: ibovMonthRet[k],
        sessions: list.length,
      };
    });
    rows.push({
      ticker: meta.ticker,
      short: meta.short,
      name: meta.name,
      color: meta.color,
      cumulativePct: Number((((fullLast / fullFirst) - 1) * 100).toFixed(2)),
      cells,
    });
  }

  // Ibovespa benchmark row
  const ibovFirst = activeB3Rows[0]['^BVSP'];
  const ibovLast = activeB3Rows[activeB3Rows.length - 1]['^BVSP'];
  rows.push({
    ticker: '^BVSP',
    short: 'IBOV',
    name: 'Ibovespa Index',
    color: '#7A7D94',
    cumulativePct: Number((((ibovLast / ibovFirst) - 1) * 100).toFixed(2)),
    cells: monthKeys.map((k, idx) => {
      const list = byMonth.get(k)!;
      return {
        monthKey: k,
        labelPt: monthLabelsPt[idx],
        labelEn: monthLabelsEn[idx],
        returnPct: ibovMonthRet[k],
        startPrice: list[0]['^BVSP'],
        endPrice: list[list.length - 1]['^BVSP'],
        ibovReturnPct: ibovMonthRet[k],
        sessions: list.length,
      };
    }),
  });

  return { monthLabelsPt, monthLabelsEn, rows };
}

// ---------- Correlation Matrix & Pair Spread ----------

export function computeCorrelationMatrix(timeframe: B3Timeframe): {
  tickers: B3Ticker[];
  labels: string[];
  matrix: number[][];
} {
  const rows = sliceRows(timeframe);
  const tickers: B3Ticker[] = [...DEFAULT_B3_TICKERS, '^BVSP'];
  const rets = tickers.map((tk) => computeDailyReturns(rows.map((r) => r[tk])));
  const matrix = tickers.map((_, i) =>
    tickers.map((__, j) => Number(correlation(rets[i], rets[j]).toFixed(2))),
  );
  return {
    tickers,
    labels: tickers.map((t) => (t === '^BVSP' ? 'IBOV' : t.replace('.SA', ''))),
    matrix,
  };
}

export function computePairZScore(
  pairA: B3AssetTicker,
  pairB: B3AssetTicker,
  timeframe: B3Timeframe,
): { dates: string[]; zScores: number[]; latestZ: number; corr: number } {
  const rows = sliceRows(timeframe);
  const safeB = pairB === pairA ? (pairA === 'PETR4.SA' ? 'VALE3.SA' : 'PETR4.SA') : pairB;
  const ratios = rows.map((r) => r[pairA] / Math.max(0.01, r[safeB]));
  const zScores = ratios.map((val, idx) => {
    const win = ratios.slice(Math.max(0, idx - 19), idx + 1);
    const m = mean(win);
    const s = stdSample(win);
    return s > 0 ? Number(((val - m) / s).toFixed(2)) : 0;
  });
  const corr = Number(
    correlation(
      computeDailyReturns(rows.map((r) => r[pairA])),
      computeDailyReturns(rows.map((r) => r[safeB])),
    ).toFixed(2),
  );
  return {
    dates: rows.map((r) => r.date),
    zScores,
    latestZ: zScores[zScores.length - 1] ?? 0,
    corr,
  };
}

// ---------- Single Asset Price vs MA20 History ----------

export function computeAssetPriceHistory(
  ticker: B3AssetTicker,
  timeframe: B3Timeframe,
): AssetPriceHistoryPoint[] {
  const fullPrices = activeB3Rows.map((r) => r[ticker]);
  const n = TIMEFRAME_TRADING_DAYS[timeframe];
  const startIdx = Math.max(0, activeB3Rows.length - n);
  const out: AssetPriceHistoryPoint[] = [];

  for (let i = startIdx; i < activeB3Rows.length; i++) {
    const close = fullPrices[i];
    const prev = i > 0 ? fullPrices[i - 1] : close;
    const win = fullPrices.slice(Math.max(0, i - 19), i + 1);
    out.push({
      date: activeB3Rows[i].date,
      close,
      ma20: Number(mean(win).toFixed(2)),
      dailyReturnPct: prev > 0 ? Number((((close / prev) - 1) * 100).toFixed(2)) : 0,
    });
  }
  return out;
}

// ---------- Markowitz Efficient Frontier ----------

export function computeEfficientFrontier(
  timeframe: B3Timeframe,
  selicPct: number,
  numPortfolios = 180,
): {
  points: FrontierPoint[];
  maxSharpe: FrontierPoint;
  minVol: FrontierPoint;
  equalWeight: FrontierPoint;
} {
  const rows = sliceRows(timeframe);
  const tickers = DEFAULT_B3_TICKERS;
  const retMap: Record<B3AssetTicker, number[]> = {
    'PETR4.SA': computeDailyReturns(rows.map((r) => r['PETR4.SA'])),
    'VALE3.SA': computeDailyReturns(rows.map((r) => r['VALE3.SA'])),
    'ITUB4.SA': computeDailyReturns(rows.map((r) => r['ITUB4.SA'])),
    'WEGE3.SA': computeDailyReturns(rows.map((r) => r['WEGE3.SA'])),
    'MXRF11.SA': computeDailyReturns(rows.map((r) => r['MXRF11.SA'])),
  };

  const meanAnnual = tickers.map((t) => mean(retMap[t]) * 252 * 100);
  const covMatrix = tickers.map((ti) =>
    tickers.map((tj) => covariance(retMap[ti], retMap[tj]) * 252 * 10000),
  );

  const evalWeights = (ws: number[], label?: string): FrontierPoint => {
    let ret = 0;
    let variance = 0;
    for (let i = 0; i < tickers.length; i++) {
      ret += ws[i] * meanAnnual[i];
      for (let j = 0; j < tickers.length; j++) {
        variance += ws[i] * ws[j] * covMatrix[i][j];
      }
    }
    const vol = Math.sqrt(Math.max(0.01, variance));
    const sharpe = (ret - selicPct) / vol;
    const wObj = {} as Record<B3AssetTicker, number>;
    tickers.forEach((t, i) => {
      wObj[t] = Number((ws[i] * 100).toFixed(1));
    });
    return {
      volPct: Number(vol.toFixed(2)),
      retPct: Number(ret.toFixed(2)),
      sharpe: Number(sharpe.toFixed(2)),
      weights: wObj,
      label,
    };
  };

  let seed = 4201337;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const points: FrontierPoint[] = [];
  for (let k = 0; k < numPortfolios; k++) {
    const raw = tickers.map(() => -Math.log(Math.max(0.0001, rand())));
    const sum = raw.reduce((a, b) => a + b, 0);
    points.push(evalWeights(raw.map((x) => x / sum)));
  }

  tickers.forEach((_, idx) => {
    points.push(evalWeights(tickers.map((__, j) => (j === idx ? 0.72 : 0.07))));
  });

  const equalWeight = evalWeights(tickers.map(() => 0.2), 'Equal Weight');
  let maxSharpe = points[0];
  let minVol = points[0];
  for (const pt of points) {
    if (pt.sharpe > maxSharpe.sharpe) maxSharpe = pt;
    if (pt.volPct < minVol.volPct) minVol = pt;
  }

  return { points, maxSharpe, minVol, equalWeight };
}

// ---------- Automated Market Signals & Alerts ----------

export function computeMarketAlerts(analytics: B3PortfolioAnalytics): MarketSignalAlert[] {
  const alerts: MarketSignalAlert[] = [];
  const endDate = analytics.endDate;

  for (const a of analytics.assets) {
    if (a.distMa20Pct >= 0.8) {
      alerts.push({
        id: `ma20-up-${a.ticker}`,
        ticker: a.ticker,
        category: 'opportunity',
        severity: a.distMa20Pct > 2.5 ? 'high' : 'medium',
        titlePt: `${a.short} negocia acima da MA20 (${formatPct(a.distMa20Pct)})`,
        titleEn: `${a.short} trading above 20D moving average (${formatPct(a.distMa20Pct)})`,
        detailPt: `Fechamento em R$ ${a.currentPrice.toFixed(2)} frente à média de 20 pregões de R$ ${a.ma20.toFixed(2)}, com RSI-14 em ${a.rsi14}.`,
        detailEn: `Closed at R$ ${a.currentPrice.toFixed(2)} vs 20-day average of R$ ${a.ma20.toFixed(2)}, with RSI-14 at ${a.rsi14}.`,
        metricValue: `R$ ${a.currentPrice.toFixed(2)}`,
        date: endDate,
      });
    } else if (a.distMa20Pct <= -0.8) {
      alerts.push({
        id: `ma20-dn-${a.ticker}`,
        ticker: a.ticker,
        category: 'risk',
        severity: a.distMa20Pct < -2.5 ? 'high' : 'medium',
        titlePt: `${a.short} abaixo da média móvel de 20 dias`,
        titleEn: `${a.short} trading below 20-day moving average`,
        detailPt: `Preço atual R$ ${a.currentPrice.toFixed(2)} está ${formatPct(a.distMa20Pct)} abaixo da MA20 (R$ ${a.ma20.toFixed(2)}).`,
        detailEn: `Current price R$ ${a.currentPrice.toFixed(2)} sits ${formatPct(a.distMa20Pct)} below MA20 (R$ ${a.ma20.toFixed(2)}).`,
        metricValue: formatPct(a.distMa20Pct),
        date: endDate,
      });
    }

    if (a.volatilityPct >= 26) {
      alerts.push({
        id: `vol-${a.ticker}`,
        ticker: a.ticker,
        category: 'risk',
        severity: 'medium',
        titlePt: `Volatilidade elevada em ${a.short} (${a.volatilityPct.toFixed(1)}% a.a.)`,
        titleEn: `Elevated annualized volatility on ${a.short} (${a.volatilityPct.toFixed(1)}%)`,
        detailPt: `Oscilação anualizada acima do benchmark Ibovespa (${analytics.ibovVolPct.toFixed(1)}%). Drawdown máximo na janela: ${a.maxDrawdownPct.toFixed(1)}%.`,
        detailEn: `Annualized volatility exceeds Ibovespa (${analytics.ibovVolPct.toFixed(1)}%). Window max drawdown: ${a.maxDrawdownPct.toFixed(1)}%.`,
        metricValue: `${a.volatilityPct.toFixed(1)}%`,
        date: endDate,
      });
    }

    if (a.assetClass === 'FII' && a.volatilityPct < 12) {
      alerts.push({
        id: `def-${a.ticker}`,
        ticker: a.ticker,
        category: 'opportunity',
        severity: 'low',
        titlePt: `${a.short} mantém baixa volatilidade defensiva (${a.volatilityPct.toFixed(1)}%)`,
        titleEn: `${a.short} holds low defensive volatility (${a.volatilityPct.toFixed(1)}%)`,
        detailPt: `Beta de ${a.beta.toFixed(2)} contra o Ibovespa ajuda a amortecer o drawdown agregado da carteira.`,
        detailEn: `Beta of ${a.beta.toFixed(2)} vs Ibovespa cushions overall portfolio drawdown.`,
        metricValue: `β ${a.beta.toFixed(2)}`,
        date: endDate,
      });
    }
  }

  return alerts;
}

// ---------- CSV Exporters ----------

export function buildB3MetricsCsv(analytics: B3PortfolioAnalytics): string {
  const header =
    'ticker,asset,sector,weight_pct,current_price_brl,period_return_pct,ma_20_brl,volatility_pct,sharpe,beta,max_drawdown_pct';
  const rows = analytics.assets.map((a) =>
    [
      a.ticker,
      `"${a.name}"`,
      `"${a.sector}"`,
      a.weightPct,
      a.currentPrice.toFixed(2),
      a.periodReturnPct.toFixed(2),
      a.ma20.toFixed(2),
      a.volatilityPct.toFixed(2),
      a.sharpe.toFixed(2),
      a.beta.toFixed(2),
      a.maxDrawdownPct.toFixed(2),
    ].join(','),
  );
  return [header, ...rows].join('\n');
}

export function buildB3HistoricalCsv(): string {
  const header = 'date,PETR4.SA,VALE3.SA,ITUB4.SA,WEGE3.SA,MXRF11.SA,^BVSP';
  const rows = activeB3Rows.map((r) =>
    [r.date, r['PETR4.SA'], r['VALE3.SA'], r['ITUB4.SA'], r['WEGE3.SA'], r['MXRF11.SA'], r['^BVSP']].join(','),
  );
  return [header, ...rows].join('\n');
}

export function triggerCsvDownload(filename: string, csvContent: string) {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
