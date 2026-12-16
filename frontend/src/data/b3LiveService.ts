import { B3_HISTORICAL_ROWS, type B3DailyRow } from './b3RawPrices';

export interface B3LiveQuote {
  price: number;
  previous_close: number;
  change_pct: number;
  day_high: number;
  day_low: number;
  volume: number;
  currency: string;
  market_state: string;
  market_time: string;
}

export type LiveFeedOrigin = 'fastapi' | 'github_actions' | 'local_json' | 'bundled';

export interface B3LiveSnapshot {
  schema_version: number;
  updated_at: string;
  updated_at_iso: string;
  source: string;
  is_fallback: boolean;
  market_status: 'OPEN' | 'CLOSED' | string;
  selic_pct: number;
  selic_source: string;
  live_quotes: Record<string, B3LiveQuote>;
  historical_rows: B3DailyRow[];
  origin: LiveFeedOrigin;
}

const REQUIRED_TICKERS: (keyof B3DailyRow)[] = [
  'PETR4.SA',
  'VALE3.SA',
  'ITUB4.SA',
  'WEGE3.SA',
  'MXRF11.SA',
  '^BVSP',
];

const GITHUB_RAW_FEED_URL =
  'https://raw.githubusercontent.com/hizzui/b3-market-pulse/main/data/b3_live.json';

function isValidDailyRows(rows: unknown): rows is B3DailyRow[] {
  if (!Array.isArray(rows) || rows.length < 30) return false;
  const sample = [rows[0], rows[rows.length - 1]];
  return sample.every((r) => {
    if (!r || typeof r !== 'object') return false;
    const rec = r as Record<string, unknown>;
    if (typeof rec.date !== 'string' || rec.date.length < 10) return false;
    return REQUIRED_TICKERS.every((tk) => {
      const val = rec[tk];
      return typeof val === 'number' && Number.isFinite(val) && val > 0;
    });
  });
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 8000): Promise<unknown> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    return await resp.json();
  } finally {
    window.clearTimeout(timer);
  }
}

function normalizeSnapshot(raw: unknown, origin: LiveFeedOrigin): B3LiveSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (!isValidDailyRows(obj.historical_rows)) return null;

  const selic =
    typeof obj.selic_pct === 'number' && Number.isFinite(obj.selic_pct) && obj.selic_pct > 0
      ? obj.selic_pct
      : 13.75;

  return {
    schema_version: typeof obj.schema_version === 'number' ? obj.schema_version : 1,
    updated_at: typeof obj.updated_at === 'string' ? obj.updated_at : obj.historical_rows[obj.historical_rows.length - 1].date,
    updated_at_iso: typeof obj.updated_at_iso === 'string' ? obj.updated_at_iso : new Date().toISOString(),
    source: typeof obj.source === 'string' ? obj.source : 'Yahoo Finance · B3',
    is_fallback: Boolean(obj.is_fallback),
    market_status: typeof obj.market_status === 'string' ? obj.market_status : 'CLOSED',
    selic_pct: selic,
    selic_source: typeof obj.selic_source === 'string' ? obj.selic_source : 'BCB SGS 432',
    live_quotes: (obj.live_quotes && typeof obj.live_quotes === 'object'
      ? obj.live_quotes
      : {}) as Record<string, B3LiveQuote>,
    historical_rows: obj.historical_rows,
    origin,
  };
}

export function getBundledSnapshot(): B3LiveSnapshot {
  const lastDate = B3_HISTORICAL_ROWS[B3_HISTORICAL_ROWS.length - 1]?.date ?? '';
  return {
    schema_version: 1,
    updated_at: lastDate,
    updated_at_iso: new Date().toISOString(),
    source: 'B3 Snapshot',
    is_fallback: false,
    market_status: 'CLOSED',
    selic_pct: 13.75,
    selic_source: 'BCB SGS 432',
    live_quotes: {},
    historical_rows: B3_HISTORICAL_ROWS,
    origin: 'bundled',
  };
}

export async function fetchLiveB3Snapshot(force = false): Promise<B3LiveSnapshot> {
  const bust = `t=${Date.now()}`;
  const candidates: { url: string; origin: LiveFeedOrigin }[] = [];

  const apiBase = (import.meta.env.VITE_API_URL as string | undefined)?.trim().replace(/\/+$/, '');
  if (apiBase) {
    candidates.push({
      url: `${apiBase}/api/v1/live?force=${force ? 'true' : 'false'}&${bust}`,
      origin: 'fastapi',
    });
  }

  candidates.push({
    url: `${GITHUB_RAW_FEED_URL}?${bust}`,
    origin: 'github_actions',
  });

  candidates.push({
    url: `./data/b3_live.json?${bust}`,
    origin: 'local_json',
  });

  for (const candidate of candidates) {
    try {
      const raw = await fetchJsonWithTimeout(candidate.url);
      const parsed = normalizeSnapshot(raw, candidate.origin);
      if (parsed) return parsed;
    } catch {
      // Try next live source
    }
  }

  return getBundledSnapshot();
}
