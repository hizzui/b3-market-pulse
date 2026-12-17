"""
Automated ETL Pipeline for B3 Equities, FIIs, and Ibovespa (^BVSP)
------------------------------------------------------------------
Implements the Extract -> Transform -> Load workflow:
  1. Extract: Fetch 1Y daily closing prices and real-time intraday quotes from
     Yahoo Finance Chart API (with `yfinance` and deterministic synthetic
     fallbacks) plus the official Selic target rate from Banco Central (BCB).
  2. Transform: Clean time-series, compute daily returns, 20-day moving averages,
     rolling 20-day annualized volatility, and multi-horizon asset & portfolio KPIs.
  3. Load: Upsert normalized records into SQLite (`data/market_data.db`),
     export flat CSV artifacts (`data/historical_prices.csv`, `data/asset_metrics.csv`),
     and publish the live JSON feed (`data/b3_live.json` and `frontend/public/data/b3_live.json`).
"""

from __future__ import annotations

import argparse
import json
import logging
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import quote

import numpy as np
import pandas as pd
import requests
import yfinance as yf

from backend.data_quality import QUALITY_REPORT_PATH, run_data_quality_suite
from backend.powerbi_export import POWERBI_DIR, apply_sql_views, export_powerbi_star_schema
from backend.report_generator import SUMMARY_MD_PATH, generate_executive_markdown
from backend.database import (
    ALL_TICKERS,
    B3_ASSETS,
    BENCHMARK_NAME,
    BENCHMARK_TICKER,
    DB_PATH,
    FRONTEND_LIVE_JSON_PATH,
    LIVE_JSON_PATH,
    METRICS_CSV_PATH,
    PRICES_CSV_PATH,
    TIMEFRAME_DAYS,
    ensure_data_dir,
    load_prices_pivot,
    upsert_market_data,
)

logger = logging.getLogger(__name__)

BRT_TZ = timezone(timedelta(hours=-3))
DEFAULT_SELIC_PCT = 13.75
BCB_SELIC_URL = "https://api.bcb.gov.br/dados/serie/bcdata.sgs.432/dados/ultimos/1?formato=json"
YAHOO_CHART_URL = "https://query1.finance.yahoo.com/v8/finance/chart/{symbol}?interval=1d&range={range_str}"
HTTP_HEADERS = {
    "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    "Accept": "application/json",
}


# ---------------------------------------------------------------------------
# Extract Layer
# ---------------------------------------------------------------------------

def generate_fallback_prices(
    end_date: Optional[pd.Timestamp] = None,
    periods: int = 252,
    seed: int = 42,
) -> pd.DataFrame:
    """
    Generate deterministic synthetic 1-year daily closing prices for offline
    resilience when Yahoo Finance is unreachable or rate-limited.
    """
    end_dt = (end_date or pd.Timestamp.today()).normalize()
    dates = pd.bdate_range(end=end_dt, periods=periods)
    rng = np.random.default_rng(seed=seed)

    specs: Dict[str, Tuple[float, float, float]] = {
        "PETR4.SA": (34.50, 0.0007, 0.018),
        "VALE3.SA": (63.20, 0.0002, 0.017),
        "ITUB4.SA": (31.40, 0.0006, 0.013),
        "WEGE3.SA": (38.90, 0.0009, 0.016),
        "MXRF11.SA": (10.15, 0.0003, 0.006),
        "^BVSP": (124500.0, 0.0004, 0.011),
    }

    series_map: Dict[str, np.ndarray] = {}
    for ticker, (start_price, drift, vol) in specs.items():
        shocks = rng.normal(loc=drift, scale=vol, size=len(dates))
        path = start_price * np.exp(np.cumsum(shocks))
        series_map[ticker] = np.round(path, 2)

    df = pd.DataFrame(series_map, index=dates)
    df.index.name = "date"
    return df


def fetch_selic_rate(force_fallback: bool = False, timeout: int = 10) -> Tuple[float, str]:
    """Fetch the current official Selic target rate (% p.a.) from Banco Central do Brasil."""
    if force_fallback:
        return DEFAULT_SELIC_PCT, "Fallback"
    try:
        resp = requests.get(BCB_SELIC_URL, headers=HTTP_HEADERS, timeout=timeout)
        resp.raise_for_status()
        payload = resp.json()
        if isinstance(payload, list) and payload and "valor" in payload[-1]:
            val = float(str(payload[-1]["valor"]).replace(",", "."))
            if 0.0 < val < 50.0:
                return round(val, 2), "BCB SGS 432"
    except Exception as exc:
        logger.warning("Failed to fetch Selic from BCB (%s); using default %.2f%%.", exc, DEFAULT_SELIC_PCT)
    return DEFAULT_SELIC_PCT, "Fallback"


def _infer_b3_market_status(live_quotes: Dict[str, Dict[str, Any]]) -> str:
    """Infer whether B3 regular trading is currently open based on Yahoo metadata or BRT clock."""
    states = {
        str(q.get("market_state", "")).upper()
        for q in live_quotes.values()
        if q.get("market_state")
    }
    if "REGULAR" in states:
        return "OPEN"
    if states:
        return "CLOSED"

    now_brt = datetime.now(BRT_TZ)
    is_weekday = now_brt.weekday() < 5
    in_hours = 10 <= now_brt.hour < 18
    return "OPEN" if (is_weekday and in_hours) else "CLOSED"


def fetch_yahoo_chart_live(
    tickers: List[str],
    period: str = "1y",
    timeout: int = 15,
) -> Tuple[pd.DataFrame, Dict[str, Dict[str, Any]]]:
    """
    Fetch 1-year daily closing prices and real-time intraday quotes directly
    from Yahoo Finance's Chart API for each ticker.
    """
    series_dict: Dict[str, pd.Series] = {}
    live_quotes: Dict[str, Dict[str, Any]] = {}

    for ticker in tickers:
        url = YAHOO_CHART_URL.format(symbol=quote(ticker, safe=""), range_str=period)
        resp = requests.get(url, headers=HTTP_HEADERS, timeout=timeout)
        resp.raise_for_status()
        data = resp.json()

        results = data.get("chart", {}).get("result") or []
        if not results:
            continue
        result = results[0]
        meta = result.get("meta") or {}
        timestamps = result.get("timestamp") or []
        quote_block = (result.get("indicators", {}).get("quote") or [{}])[0]
        adj_block = (result.get("indicators", {}).get("adjclose") or [{}])[0]
        closes = quote_block.get("close") or adj_block.get("adjclose") or []

        rows: Dict[pd.Timestamp, float] = {}
        for ts, val in zip(timestamps, closes):
            if val is None or (isinstance(val, float) and np.isnan(val)):
                continue
            dt_brt = datetime.fromtimestamp(int(ts), tz=BRT_TZ)
            day_key = pd.Timestamp(dt_brt.strftime("%Y-%m-%d"))
            rows[day_key] = round(float(val), 4)

        reg_price = meta.get("regularMarketPrice")
        reg_time = meta.get("regularMarketTime")
        prev_close = meta.get("chartPreviousClose") or meta.get("previousClose")

        if reg_price is not None and reg_time is not None:
            rt_brt = datetime.fromtimestamp(int(reg_time), tz=BRT_TZ)
            rt_day = pd.Timestamp(rt_brt.strftime("%Y-%m-%d"))
            rows[rt_day] = round(float(reg_price), 4)

        if len(rows) >= 30:
            s = pd.Series(rows).sort_index()
            series_dict[ticker] = s

            # Previous trading session close (before latest bar if available)
            if len(s) >= 2:
                prev_day_close = float(s.iloc[-2])
            elif prev_close is not None:
                prev_day_close = float(prev_close)
            else:
                prev_day_close = float(s.iloc[-1])

            curr_price = float(reg_price) if reg_price is not None else float(s.iloc[-1])
            change_pct = ((curr_price / prev_day_close) - 1.0) * 100.0 if prev_day_close > 0 else 0.0
            market_time_iso = (
                datetime.fromtimestamp(int(reg_time), tz=timezone.utc).isoformat()
                if reg_time is not None
                else datetime.now(timezone.utc).isoformat()
            )
            live_quotes[ticker] = {
                "price": round(curr_price, 2),
                "previous_close": round(prev_day_close, 2),
                "change_pct": round(change_pct, 2),
                "day_high": round(float(meta["regularMarketDayHigh"]), 2)
                if meta.get("regularMarketDayHigh") is not None
                else round(curr_price, 2),
                "day_low": round(float(meta["regularMarketDayLow"]), 2)
                if meta.get("regularMarketDayLow") is not None
                else round(curr_price, 2),
                "volume": int(meta["regularMarketVolume"])
                if meta.get("regularMarketVolume") is not None
                else 0,
                "currency": str(meta.get("currency", "BRL")),
                "market_state": str(meta.get("marketState", "")),
                "market_time": market_time_iso,
            }

    if not series_dict:
        return pd.DataFrame(), {}

    wide_df = pd.DataFrame(series_dict).sort_index().ffill().bfill()
    wide_df.index.name = "date"
    return wide_df, live_quotes


def extract_close_matrix(raw_df: pd.DataFrame, tickers: List[str]) -> pd.DataFrame:
    """
    Normalize raw `yfinance.download` output (single-level or MultiIndex columns)
    into a clean Date x Ticker DataFrame of adjusted closing prices.
    """
    if raw_df is None or raw_df.empty:
        return pd.DataFrame()

    if isinstance(raw_df.columns, pd.MultiIndex):
        level_0 = raw_df.columns.get_level_values(0)
        if "Close" in level_0:
            close_df = raw_df["Close"].copy()
        elif "Adj Close" in level_0:
            close_df = raw_df["Adj Close"].copy()
        else:
            return pd.DataFrame()
    else:
        col_name = "Close" if "Close" in raw_df.columns else "Adj Close"
        if col_name not in raw_df.columns:
            return pd.DataFrame()
        close_df = raw_df[[col_name]].copy()
        close_df.columns = [tickers[0]]

    if isinstance(close_df, pd.Series):
        close_df = close_df.to_frame()

    close_df.index = pd.to_datetime(close_df.index).tz_localize(None)
    close_df.index.name = "date"
    close_df = close_df.sort_index().ffill().dropna(how="all")
    return close_df


def _build_quotes_from_wide(wide_prices: pd.DataFrame) -> Dict[str, Dict[str, Any]]:
    """Derive quote summaries from the last two rows of a wide price DataFrame."""
    quotes: Dict[str, Dict[str, Any]] = {}
    now_iso = datetime.now(timezone.utc).isoformat()
    for ticker in wide_prices.columns:
        s = wide_prices[ticker].dropna()
        if s.empty:
            continue
        curr = float(s.iloc[-1])
        prev = float(s.iloc[-2]) if len(s) >= 2 else curr
        chg = ((curr / prev) - 1.0) * 100.0 if prev > 0 else 0.0
        quotes[ticker] = {
            "price": round(curr, 2),
            "previous_close": round(prev, 2),
            "change_pct": round(chg, 2),
            "day_high": round(curr, 2),
            "day_low": round(curr, 2),
            "volume": 0,
            "currency": "BRL",
            "market_state": "",
            "market_time": now_iso,
        }
    return quotes


def _enrich_live_quotes_yfinance(
    tickers: List[str],
    wide_prices: pd.DataFrame,
) -> Dict[str, Dict[str, Any]]:
    """Enrich derived quotes with real-time intraday metadata from yfinance fast_info."""
    quotes = _build_quotes_from_wide(wide_prices)
    for ticker in tickers:
        try:
            fi = yf.Ticker(ticker).fast_info
            last_price = fi.get("lastPrice") or fi.get("last_price")
            prev_close = fi.get("previousClose") or fi.get("previous_close")
            day_high = fi.get("dayHigh") or fi.get("day_high")
            day_low = fi.get("dayLow") or fi.get("day_low")
            vol = fi.get("lastVolume") or fi.get("last_volume") or 0
            if last_price is not None and float(last_price) > 0:
                curr = round(float(last_price), 2)
                prev = round(float(prev_close), 2) if prev_close else quotes.get(ticker, {}).get("previous_close", curr)
                chg = round(((curr / prev) - 1.0) * 100.0, 2) if prev > 0 else 0.0
                quotes[ticker] = {
                    "price": curr,
                    "previous_close": prev,
                    "change_pct": chg,
                    "day_high": round(float(day_high), 2) if day_high else curr,
                    "day_low": round(float(day_low), 2) if day_low else curr,
                    "volume": int(vol) if vol else 0,
                    "currency": str(fi.get("currency") or "BRL"),
                    "market_state": "",
                    "market_time": datetime.now(timezone.utc).isoformat(),
                }
                # Sync latest day row in wide_prices with the live intraday price
                today_brt = pd.Timestamp(datetime.now(BRT_TZ).strftime("%Y-%m-%d"))
                if today_brt.weekday() < 5:
                    wide_prices.loc[today_brt, ticker] = curr
        except Exception as exc:
            logger.debug("fast_info skipped for %s: %s", ticker, exc)
    return quotes


def extract_market_data_with_quotes(
    tickers: Optional[List[str]] = None,
    period: str = "1y",
    interval: str = "1d",
    force_fallback: bool = False,
) -> Tuple[pd.DataFrame, str, bool, Dict[str, Dict[str, Any]]]:
    """
    Extract 1 year of daily closing prices plus intraday live quotes.
    Tries `yfinance` first (uses browser TLS impersonation via curl_cffi),
    then Yahoo Chart API, then synthetic fallback.
    """
    target_tickers = tickers or ALL_TICKERS
    brt_now = datetime.now(BRT_TZ)
    updated_at = brt_now.strftime("%Y-%m-%d %H:%M BRT")

    if force_fallback:
        logger.info("Using deterministic synthetic fallback dataset (force_fallback=True).")
        fb = generate_fallback_prices()
        return fb, updated_at, True, _build_quotes_from_wide(fb)

    # 1. yfinance bulk download + fast_info live enrichment (most reliable against Yahoo 429)
    try:
        logger.info("Downloading market data via yfinance for tickers: %s", target_tickers)
        raw = yf.download(
            tickers=target_tickers,
            period=period,
            interval=interval,
            auto_adjust=True,
            progress=False,
            threads=True,
        )
        prices = extract_close_matrix(raw, target_tickers)

        valid_cols = [
            col
            for col in target_tickers
            if col in prices.columns and prices[col].dropna().shape[0] >= 30
        ]
        if BENCHMARK_TICKER in valid_cols and len(valid_cols) >= len(target_tickers):
            prices = prices[valid_cols].sort_index().ffill().bfill()
            live_quotes = _enrich_live_quotes_yfinance(valid_cols, prices)
            prices = prices.sort_index().ffill().bfill()
            prices.index.name = "date"
            return prices, updated_at, False, live_quotes
        logger.warning("yfinance returned incomplete tickers (%s); trying direct Chart API.", valid_cols)
    except Exception as exc:
        logger.warning("yfinance extraction failed (%s); trying direct Chart API.", exc)

    # 2. Secondary fallback: direct Yahoo Finance Chart API
    try:
        logger.info("Fetching live B3 chart data from Yahoo Chart API for: %s", target_tickers)
        prices, live_quotes = fetch_yahoo_chart_live(target_tickers, period=period)
        valid_cols = [
            col
            for col in target_tickers
            if col in prices.columns and prices[col].dropna().shape[0] >= 30
        ]
        if BENCHMARK_TICKER in valid_cols and len(valid_cols) >= 3:
            prices = prices[valid_cols].ffill().bfill()
            prices.index.name = "date"
            return prices, updated_at, False, live_quotes
        raise ValueError("Incomplete market feed returned by Chart API.")
    except Exception as exc:
        logger.warning("Yahoo Finance extraction failed (%s). Falling back to synthetic dataset.", exc)
        fallback_df = generate_fallback_prices()
        return fallback_df, updated_at, True, _build_quotes_from_wide(fallback_df)


def extract_market_data(
    tickers: Optional[List[str]] = None,
    period: str = "1y",
    interval: str = "1d",
    force_fallback: bool = False,
) -> Tuple[pd.DataFrame, str, bool]:
    """Backward-compatible wrapper returning (wide_prices_df, updated_at_label, is_fallback)."""
    prices, updated_at, is_fallback, _ = extract_market_data_with_quotes(
        tickers=tickers,
        period=period,
        interval=interval,
        force_fallback=force_fallback,
    )
    return prices, updated_at, is_fallback


# ---------------------------------------------------------------------------
# Transform Layer
# ---------------------------------------------------------------------------

def transform_prices_to_long(wide_prices: pd.DataFrame) -> pd.DataFrame:
    """
    Transform a wide Date x Ticker price matrix into a normalized long-format
    DataFrame enriched with daily returns, 20-day moving average, and 20-day
    annualized volatility.
    """
    if wide_prices.empty:
        return pd.DataFrame(
            columns=["date", "ticker", "close_price", "daily_return", "ma_20", "volatility_20d"]
        )

    cleaned = wide_prices.sort_index().ffill().bfill()
    records: List[pd.DataFrame] = []

    for ticker in cleaned.columns:
        series = cleaned[ticker].dropna()
        if series.empty:
            continue

        daily_ret = series.pct_change()
        ma_20 = series.rolling(window=20, min_periods=1).mean()
        vol_20d = daily_ret.rolling(window=20, min_periods=2).std() * np.sqrt(252) * 100.0

        ticker_df = pd.DataFrame(
            {
                "date": pd.to_datetime(series.index).strftime("%Y-%m-%d"),
                "ticker": ticker,
                "close_price": series.round(4).values,
                "daily_return": daily_ret.round(6).values,
                "ma_20": ma_20.round(4).values,
                "volatility_20d": vol_20d.round(4).values,
            }
        )
        records.append(ticker_df)

    if not records:
        return pd.DataFrame(
            columns=["date", "ticker", "close_price", "daily_return", "ma_20", "volatility_20d"]
        )

    long_df = pd.concat(records, ignore_index=True)
    return long_df.sort_values(by=["date", "ticker"]).reset_index(drop=True)


def transform_asset_metrics(wide_prices: pd.DataFrame) -> pd.DataFrame:
    """
    Compute pre-aggregated financial KPIs per ticker across all supported
    timeframes ('1M', '3M', '6M', '1Y').
    """
    if wide_prices.empty:
        return pd.DataFrame(
            columns=[
                "ticker",
                "timeframe",
                "asset_name",
                "current_price",
                "period_return_pct",
                "ma_20",
                "annualized_volatility_pct",
                "min_price",
                "max_price",
                "observations",
            ]
        )

    cleaned = wide_prices.sort_index().ffill().bfill()
    latest_date = pd.to_datetime(cleaned.index.max())
    ma20_latest = cleaned.rolling(window=20, min_periods=1).mean().iloc[-1]

    rows: List[Dict[str, Any]] = []
    for timeframe, days in TIMEFRAME_DAYS.items():
        cutoff_date = latest_date - pd.Timedelta(days=days)
        sliced = cleaned.loc[cleaned.index >= cutoff_date]
        if len(sliced) < 2:
            sliced = cleaned.tail(2)

        for ticker in cleaned.columns:
            series = sliced[ticker].dropna()
            if len(series) < 2:
                continue

            daily_ret = series.pct_change().dropna()
            period_ret_pct = float((series.iloc[-1] / series.iloc[0] - 1.0) * 100.0)
            ann_vol_pct = (
                float(daily_ret.std() * np.sqrt(252) * 100.0) if len(daily_ret) > 1 else 0.0
            )
            asset_name = (
                BENCHMARK_NAME
                if ticker == BENCHMARK_TICKER
                else B3_ASSETS.get(ticker, ticker)
            )

            rows.append(
                {
                    "ticker": ticker,
                    "timeframe": timeframe,
                    "asset_name": asset_name,
                    "current_price": round(float(series.iloc[-1]), 2),
                    "period_return_pct": round(period_ret_pct, 2),
                    "ma_20": round(float(ma20_latest[ticker]), 2),
                    "annualized_volatility_pct": round(ann_vol_pct, 2),
                    "min_price": round(float(series.min()), 2),
                    "max_price": round(float(series.max()), 2),
                    "observations": int(len(series)),
                }
            )

    return pd.DataFrame(rows)


def build_live_snapshot(
    wide_prices: pd.DataFrame,
    updated_at: str,
    is_fallback: bool,
    live_quotes: Optional[Dict[str, Dict[str, Any]]] = None,
    selic_pct: float = DEFAULT_SELIC_PCT,
    selic_source: str = "BCB SGS 432",
) -> Dict[str, Any]:
    """
    Build the frontend-ready JSON snapshot (`b3_live.json`) combining real-time
    intraday quote metadata, official BCB Selic rate, and aligned daily rows.
    """
    cleaned = wide_prices.sort_index().ffill().bfill()
    quotes = live_quotes or _build_quotes_from_wide(cleaned)

    historical_rows: List[Dict[str, Any]] = []
    for idx, row in cleaned.iterrows():
        entry: Dict[str, Any] = {"date": pd.Timestamp(idx).strftime("%Y-%m-%d")}
        for ticker in ALL_TICKERS:
            if ticker in cleaned.columns and not pd.isna(row[ticker]):
                entry[ticker] = round(float(row[ticker]), 2)
        if len(entry) == len(ALL_TICKERS) + 1:
            historical_rows.append(entry)

    return {
        "schema_version": 1,
        "updated_at": updated_at,
        "updated_at_iso": datetime.now(timezone.utc).isoformat(),
        "source": "Simulated Baseline" if is_fallback else "Yahoo Finance · B3",
        "is_fallback": bool(is_fallback),
        "market_status": _infer_b3_market_status(quotes),
        "selic_pct": round(float(selic_pct), 2),
        "selic_source": selic_source,
        "live_quotes": quotes,
        "historical_rows": historical_rows,
    }


def compute_portfolio_analytics(
    full_prices: pd.DataFrame,
    selected_tickers: List[str],
    timeframe: str = "1Y",
    initial_capital: float = 10_000.0,
) -> Dict[str, Any]:
    """
    Compute equal-weight portfolio performance, benchmark comparison (Ibovespa),
    risk/return KPIs, and per-asset breakdown for the selected timeframe.
    """
    if timeframe not in TIMEFRAME_DAYS:
        raise ValueError(f"Unsupported timeframe '{timeframe}'. Choose from {list(TIMEFRAME_DAYS)}.")

    valid_tickers = [t for t in selected_tickers if t in full_prices.columns]
    if not valid_tickers:
        raise ValueError("None of the selected tickers are present in the price dataset.")

    if BENCHMARK_TICKER not in full_prices.columns:
        raise ValueError(f"Benchmark ticker '{BENCHMARK_TICKER}' is missing from price dataset.")

    days = TIMEFRAME_DAYS[timeframe]
    latest_date = pd.to_datetime(full_prices.index.max())
    cutoff_date = latest_date - pd.Timedelta(days=days)

    sliced = full_prices.loc[full_prices.index >= cutoff_date].copy()
    if len(sliced) < 2:
        sliced = full_prices.tail(2).copy()

    ma20_series = full_prices[valid_tickers].rolling(window=20, min_periods=1).mean().iloc[-1]

    asset_prices = sliced[valid_tickers]
    ibov_prices = sliced[BENCHMARK_TICKER]

    norm_assets = (asset_prices / asset_prices.iloc[0]) * 100.0
    portfolio_norm = norm_assets.mean(axis=1)
    ibov_norm = (ibov_prices / ibov_prices.iloc[0]) * 100.0

    portfolio_return_pct = float(portfolio_norm.iloc[-1] - 100.0)
    ibov_return_pct = float(ibov_norm.iloc[-1] - 100.0)
    alpha_pct = portfolio_return_pct - ibov_return_pct

    final_value = float(initial_capital * (1.0 + portfolio_return_pct / 100.0))
    net_pnl = float(final_value - initial_capital)

    port_daily_ret = portfolio_norm.pct_change().dropna()
    ibov_daily_ret = ibov_norm.pct_change().dropna()

    port_vol_pct = (
        float(port_daily_ret.std() * np.sqrt(252) * 100.0) if len(port_daily_ret) > 1 else 0.0
    )
    ibov_vol_pct = (
        float(ibov_daily_ret.std() * np.sqrt(252) * 100.0) if len(ibov_daily_ret) > 1 else 0.0
    )

    weight_pct = 100.0 / len(valid_tickers)
    rows: List[Dict[str, Any]] = []
    for ticker in valid_tickers:
        s = asset_prices[ticker]
        daily_ret = s.pct_change().dropna()
        asset_ret = float((s.iloc[-1] / s.iloc[0] - 1.0) * 100.0)
        asset_vol = float(daily_ret.std() * np.sqrt(252) * 100.0) if len(daily_ret) > 1 else 0.0

        rows.append(
            {
                "Ticker": ticker,
                "Asset": B3_ASSETS.get(ticker, ticker),
                "Weight (%)": round(weight_pct, 1),
                "Current Price (R$)": round(float(s.iloc[-1]), 2),
                "Period Return (%)": round(asset_ret, 2),
                "20D Moving Avg (R$)": round(float(ma20_series[ticker]), 2),
                "Volatility (%)": round(asset_vol, 2),
            }
        )

    summary_df = (
        pd.DataFrame(rows)
        .sort_values(by="Period Return (%)", ascending=False)
        .reset_index(drop=True)
    )

    return {
        "dates": sliced.index,
        "portfolio_norm": portfolio_norm,
        "ibov_norm": ibov_norm,
        "portfolio_return_pct": portfolio_return_pct,
        "ibov_return_pct": ibov_return_pct,
        "alpha_pct": alpha_pct,
        "final_value": final_value,
        "net_pnl": net_pnl,
        "port_vol_pct": port_vol_pct,
        "ibov_vol_pct": ibov_vol_pct,
        "summary_df": summary_df,
    }


# ---------------------------------------------------------------------------
# Load Layer & Pipeline Orchestration
# ---------------------------------------------------------------------------

def load_to_storage(
    prices_long_df: pd.DataFrame,
    metrics_df: pd.DataFrame,
    updated_at: str,
    is_fallback: bool,
    db_path: Path = DB_PATH,
    prices_csv_path: Optional[Path] = PRICES_CSV_PATH,
    metrics_csv_path: Optional[Path] = METRICS_CSV_PATH,
    live_snapshot: Optional[Dict[str, Any]] = None,
    live_json_path: Optional[Path] = LIVE_JSON_PATH,
) -> None:
    """Persist transformed market data to SQLite, CSV snapshots, and live JSON feed."""
    ensure_data_dir(db_path)
    upsert_market_data(
        prices_long_df=prices_long_df,
        metrics_df=metrics_df,
        updated_at=updated_at,
        is_fallback=is_fallback,
        db_path=db_path,
    )

    if prices_csv_path is not None:
        prices_csv_path.parent.mkdir(parents=True, exist_ok=True)
        prices_long_df.to_csv(prices_csv_path, index=False)

    if metrics_csv_path is not None:
        metrics_csv_path.parent.mkdir(parents=True, exist_ok=True)
        metrics_df.to_csv(metrics_csv_path, index=False)

    if live_snapshot is not None and live_json_path is not None:
        serialized = json.dumps(live_snapshot, ensure_ascii=False, separators=(",", ":"))
        live_json_path.parent.mkdir(parents=True, exist_ok=True)
        live_json_path.write_text(serialized, encoding="utf-8")

        # Mirror to frontend/public/data/b3_live.json when running against default data dir
        if live_json_path == LIVE_JSON_PATH and FRONTEND_LIVE_JSON_PATH.parent.parent.exists():
            FRONTEND_LIVE_JSON_PATH.parent.mkdir(parents=True, exist_ok=True)
            FRONTEND_LIVE_JSON_PATH.write_text(serialized, encoding="utf-8")


def run_etl_pipeline(
    db_path: Path = DB_PATH,
    prices_csv_path: Optional[Path] = PRICES_CSV_PATH,
    metrics_csv_path: Optional[Path] = METRICS_CSV_PATH,
    live_json_path: Optional[Path] = LIVE_JSON_PATH,
    force_fallback: bool = False,
) -> Dict[str, Any]:
    """Execute the end-to-end Extract -> Transform -> Load pipeline."""
    wide_prices, updated_at, is_fallback, live_quotes = extract_market_data_with_quotes(
        force_fallback=force_fallback
    )
    selic_pct, selic_source = fetch_selic_rate(force_fallback=force_fallback)
    prices_long_df = transform_prices_to_long(wide_prices)
    metrics_df = transform_asset_metrics(wide_prices)
    live_snapshot = build_live_snapshot(
        wide_prices=wide_prices,
        updated_at=updated_at,
        is_fallback=is_fallback,
        live_quotes=live_quotes,
        selic_pct=selic_pct,
        selic_source=selic_source,
    )

    # Avoid mutating repo-level live_json_path during isolated temp-db test runs
    target_live_json = live_json_path
    if db_path != DB_PATH and live_json_path == LIVE_JSON_PATH:
        target_live_json = db_path.parent / "b3_live.json"

    load_to_storage(
        prices_long_df=prices_long_df,
        metrics_df=metrics_df,
        updated_at=updated_at,
        is_fallback=is_fallback,
        db_path=db_path,
        prices_csv_path=prices_csv_path,
        metrics_csv_path=metrics_csv_path,
        live_snapshot=live_snapshot,
        live_json_path=target_live_json,
    )

    apply_sql_views(db_path=db_path)
    pbi_dir = POWERBI_DIR if db_path == DB_PATH else db_path.parent / "powerbi"
    pbi_model = export_powerbi_star_schema(db_path=db_path, out_dir=pbi_dir)
    dq_path = QUALITY_REPORT_PATH if db_path == DB_PATH else db_path.parent / "data_quality_report.json"
    dq_report = run_data_quality_suite(db_path=db_path, report_path=dq_path)
    summary_md = SUMMARY_MD_PATH if db_path == DB_PATH else db_path.parent / "b3_executive_summary.md"
    generate_executive_markdown(db_path=db_path, selic_pct=selic_pct, output_path=summary_md)

    result = {
        "status": "success",
        "updated_at": updated_at,
        "is_fallback": is_fallback,
        "tickers_processed": list(wide_prices.columns),
        "price_rows": len(prices_long_df),
        "metric_rows": len(metrics_df),
        "db_path": str(db_path),
        "selic_pct": selic_pct,
        "market_status": live_snapshot["market_status"],
        "powerbi_tables": list(pbi_model["tables"].keys()),
        "quality_score_pct": dq_report["quality_score_pct"],
    }
    logger.info("ETL pipeline completed successfully: %s", result)
    return result


def ensure_populated_db(db_path: Path = DB_PATH) -> Tuple[pd.DataFrame, str, bool]:
    """
    Load the price matrix from SQLite, automatically triggering the ETL pipeline
    if the database does not exist yet or contains no records.
    """
    wide_df, updated_at, is_fallback = load_prices_pivot(db_path=db_path)
    if wide_df.empty or BENCHMARK_TICKER not in wide_df.columns:
        logger.info("SQLite database empty or missing; bootstrapping via ETL pipeline...")
        run_etl_pipeline(db_path=db_path)
        wide_df, updated_at, is_fallback = load_prices_pivot(db_path=db_path)
    return wide_df, updated_at, is_fallback


def main() -> None:
    """CLI entrypoint for running the B3 ETL pipeline."""
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s | %(levelname)-8s | %(name)s | %(message)s",
    )
    parser = argparse.ArgumentParser(
        description="Run the B3 Market & Portfolio Pulse ETL pipeline."
    )
    parser.add_argument(
        "--offline",
        action="store_true",
        help="Use deterministic synthetic data without querying Yahoo Finance.",
    )
    parser.add_argument(
        "--db-path",
        type=Path,
        default=DB_PATH,
        help="Custom path for the SQLite database file.",
    )
    args = parser.parse_args()

    summary = run_etl_pipeline(
        db_path=args.db_path,
        force_fallback=args.offline,
    )
    print(
        f"[ETL COMPLETE] Updated: {summary['updated_at']} | "
        f"Market: {summary['market_status']} | "
        f"Selic: {summary['selic_pct']:.2f}% | "
        f"Fallback: {summary['is_fallback']} | "
        f"Price Rows: {summary['price_rows']} | "
        f"Metric Rows: {summary['metric_rows']} | "
        f"DB: {summary['db_path']}"
    )


if __name__ == "__main__":
    main()
