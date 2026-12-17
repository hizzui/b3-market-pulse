"""
Walk-Forward Portfolio Rebalancing Backtester (Python / Pandas / NumPy)
-----------------------------------------------------------------------
Simulates historical B3 portfolio strategies with configurable rebalancing cadence,
transaction costs (basis points), custom weights, and benchmark comparison against
Ibovespa (`^BVSP`):
  - `buy_and_hold`: Initial allocation held with zero rebalancing turnover
  - `monthly`: Rebalanced to target weights on the first trading day of each month
  - `quarterly`: Rebalanced to target weights on the first trading day of each quarter
  - `risk_parity`: Monthly inverse-volatility weighting computed on trailing 20-day vol
"""

from __future__ import annotations

from typing import Any, Dict, List, Optional, Sequence

import numpy as np
import pandas as pd

from backend.database import B3_ASSETS, BENCHMARK_TICKER, DEFAULT_TICKERS
from backend.quant_analytics import (
    DEFAULT_SELIC_ANNUAL_PCT,
    TRADING_DAYS_PER_YEAR,
    slice_by_timeframe,
)

VALID_STRATEGIES = {"buy_and_hold", "monthly", "quarterly", "risk_parity"}


def _normalize_weights(
    tickers: Sequence[str],
    custom_weights: Optional[Dict[str, float]] = None,
) -> np.ndarray:
    n = len(tickers)
    if not custom_weights:
        return np.full(n, 1.0 / n, dtype=float)
    raw = np.array([max(0.0, float(custom_weights.get(t, 0.0))) for t in tickers], dtype=float)
    total = float(raw.sum())
    if total <= 0:
        return np.full(n, 1.0 / n, dtype=float)
    return raw / total


def _is_rebalance_day(prev_dt: pd.Timestamp, cur_dt: pd.Timestamp, cadence: str) -> bool:
    if cadence == "monthly":
        return (cur_dt.year, cur_dt.month) != (prev_dt.year, prev_dt.month)
    if cadence == "quarterly":
        return (cur_dt.year, (cur_dt.month - 1) // 3) != (prev_dt.year, (prev_dt.month - 1) // 3)
    return False


def run_rebalance_backtest(
    wide_prices: pd.DataFrame,
    tickers: Optional[Sequence[str]] = None,
    timeframe: str = "1Y",
    strategy: str = "monthly",
    initial_capital: float = 100_000.0,
    transaction_cost_bps: float = 10.0,
    selic_annual_pct: float = DEFAULT_SELIC_ANNUAL_PCT,
    custom_weights: Optional[Dict[str, float]] = None,
) -> Dict[str, Any]:
    """
    Execute a walk-forward portfolio backtest with realistic turnover and slippage.

    Args:
        wide_prices: Date-indexed DataFrame of daily closing prices.
        tickers: B3 tickers to include (defaults to tracked equities).
        timeframe: Trailing horizon ('1M', '3M', '6M', '1Y').
        strategy: 'buy_and_hold', 'monthly', 'quarterly', or 'risk_parity'.
        initial_capital: Starting portfolio value in BRL (R$).
        transaction_cost_bps: Round-trip brokerage/slippage cost per rebalanced notional in bps.
        selic_annual_pct: Annual Selic risk-free benchmark (%).
        custom_weights: Optional target weight dictionary per ticker.
    """
    strat = strategy.lower().strip()
    if strat not in VALID_STRATEGIES:
        raise ValueError(f"Unsupported strategy '{strategy}'. Choose from {sorted(VALID_STRATEGIES)}.")

    sliced = slice_by_timeframe(wide_prices, timeframe)
    selected = [t for t in (tickers or list(DEFAULT_TICKERS)) if t in sliced.columns and t != BENCHMARK_TICKER]
    if not selected:
        selected = [t for t in B3_ASSETS.keys() if t in sliced.columns]
    if len(selected) == 0 or len(sliced) < 5:
        raise ValueError("Insufficient historical price data for backtesting.")

    prices = sliced[selected].dropna()
    dates = prices.index
    n_assets = len(selected)
    target_w = _normalize_weights(selected, custom_weights)
    cost_rate = max(0.0, float(transaction_cost_bps)) / 10_000.0

    # Trailing 20-day daily return volatility for risk_parity strategy
    rolling_vol = prices.pct_change().rolling(20, min_periods=5).std()

    first_prices = prices.iloc[0].to_numpy(dtype=float)
    shares = (initial_capital * target_w) / first_prices
    total_turnover = 0.0
    total_costs_brl = 0.0
    rebalance_events = 0

    equity_values: List[float] = []
    for idx in range(len(prices)):
        cur_prices = prices.iloc[idx].to_numpy(dtype=float)
        cur_val = float(np.dot(shares, cur_prices))

        if idx > 0:
            cadence = "monthly" if strat == "risk_parity" else strat
            if cadence in {"monthly", "quarterly"} and _is_rebalance_day(dates[idx - 1], dates[idx], cadence):
                if strat == "risk_parity":
                    vols = rolling_vol.iloc[idx].to_numpy(dtype=float)
                    valid_vols = np.where(np.isfinite(vols) & (vols > 1e-6), vols, np.nan)
                    if np.all(np.isfinite(valid_vols)):
                        inv = 1.0 / valid_vols
                        step_w = inv / float(inv.sum())
                    else:
                        step_w = target_w
                else:
                    step_w = target_w

                current_w = (shares * cur_prices) / max(cur_val, 1e-9)
                turnover = float(np.abs(step_w - current_w).sum()) / 2.0
                trade_cost = cur_val * turnover * cost_rate
                cur_val = max(0.0, cur_val - trade_cost)
                shares = (cur_val * step_w) / cur_prices
                total_turnover += turnover
                total_costs_brl += trade_cost
                rebalance_events += 1

        equity_values.append(round(cur_val, 2))

    eq_series = pd.Series(equity_values, index=dates, dtype=float)
    eq_ret = eq_series.pct_change().dropna()

    total_return_pct = float(((eq_series.iloc[-1] / initial_capital) - 1.0) * 100.0)
    n_days = max(1, len(eq_ret))
    cagr_pct = float(((eq_series.iloc[-1] / initial_capital) ** (TRADING_DAYS_PER_YEAR / n_days) - 1.0) * 100.0)
    ann_vol_pct = float(eq_ret.std() * np.sqrt(TRADING_DAYS_PER_YEAR) * 100.0) if len(eq_ret) > 1 else 0.0

    rf_daily = (1.0 + selic_annual_pct / 100.0) ** (1.0 / TRADING_DAYS_PER_YEAR) - 1.0
    sharpe = (
        float(((eq_ret - rf_daily).mean() / eq_ret.std()) * np.sqrt(TRADING_DAYS_PER_YEAR))
        if len(eq_ret) > 1 and float(eq_ret.std()) > 0
        else 0.0
    )

    cum_max = eq_series.cummax()
    max_dd_pct = float(((eq_series / cum_max) - 1.0).min() * 100.0)

    ibov_return_pct = 0.0
    ibov_curve: List[float] = []
    if BENCHMARK_TICKER in sliced.columns:
        bench = sliced[BENCHMARK_TICKER].reindex(dates).ffill().bfill()
        ibov_norm = (bench / bench.iloc[0]) * initial_capital
        ibov_return_pct = float(((bench.iloc[-1] / bench.iloc[0]) - 1.0) * 100.0)
        ibov_curve = [round(float(v), 2) for v in ibov_norm.tolist()]

    final_weights = (shares * prices.iloc[-1].to_numpy(dtype=float)) / max(eq_series.iloc[-1], 1e-9)

    return {
        "strategy": strat,
        "timeframe": timeframe.upper(),
        "start_date": dates[0].strftime("%Y-%m-%d"),
        "end_date": dates[-1].strftime("%Y-%m-%d"),
        "trading_days": int(len(dates)),
        "tickers": selected,
        "initial_capital": round(initial_capital, 2),
        "final_capital": round(float(eq_series.iloc[-1]), 2),
        "total_return_pct": round(total_return_pct, 2),
        "cagr_pct": round(cagr_pct, 2),
        "annualized_volatility_pct": round(ann_vol_pct, 2),
        "sharpe_ratio": round(sharpe, 2),
        "max_drawdown_pct": round(max_dd_pct, 2),
        "ibov_return_pct": round(ibov_return_pct, 2),
        "alpha_vs_ibov_pct": round(total_return_pct - ibov_return_pct, 2),
        "rebalance_events": rebalance_events,
        "cumulative_turnover_pct": round(total_turnover * 100.0, 2),
        "transaction_costs_brl": round(total_costs_brl, 2),
        "ending_weights_pct": {selected[i]: round(float(final_weights[i] * 100.0), 1) for i in range(n_assets)},
        "equity_curve": [
            {
                "date": dates[i].strftime("%Y-%m-%d"),
                "portfolio_brl": equity_values[i],
                "ibov_brl": ibov_curve[i] if i < len(ibov_curve) else None,
            }
            for i in range(len(dates))
        ],
    }


def compare_all_strategies(
    wide_prices: pd.DataFrame,
    tickers: Optional[Sequence[str]] = None,
    timeframe: str = "1Y",
    initial_capital: float = 100_000.0,
    transaction_cost_bps: float = 10.0,
) -> Dict[str, Any]:
    """Run and rank all 4 rebalancing strategies side-by-side."""
    rows: List[Dict[str, Any]] = []
    for strat in ("buy_and_hold", "monthly", "quarterly", "risk_parity"):
        res = run_rebalance_backtest(
            wide_prices=wide_prices,
            tickers=tickers,
            timeframe=timeframe,
            strategy=strat,
            initial_capital=initial_capital,
            transaction_cost_bps=transaction_cost_bps,
        )
        rows.append(
            {
                "strategy": strat,
                "final_capital": res["final_capital"],
                "total_return_pct": res["total_return_pct"],
                "annualized_volatility_pct": res["annualized_volatility_pct"],
                "sharpe_ratio": res["sharpe_ratio"],
                "max_drawdown_pct": res["max_drawdown_pct"],
                "alpha_vs_ibov_pct": res["alpha_vs_ibov_pct"],
                "rebalance_events": res["rebalance_events"],
                "transaction_costs_brl": res["transaction_costs_brl"],
            }
        )
    rows.sort(key=lambda r: r["sharpe_ratio"], reverse=True)
    return {
        "timeframe": timeframe.upper(),
        "initial_capital": round(initial_capital, 2),
        "best_strategy": rows[0]["strategy"] if rows else None,
        "comparison": rows,
    }
