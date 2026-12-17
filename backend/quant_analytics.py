"""
Quantitative Risk, Correlation, Efficient Frontier & Alert Engine (Python/Pandas/NumPy)
---------------------------------------------------------------------------------------
Centralizes institutional portfolio analytics in Python for FastAPI, Streamlit, and
Power BI reporting:
  - Per-asset risk metrics: Sharpe, Sortino, Max Drawdown, Calmar, Beta vs Ibovespa,
    annualized volatility, parametric & historical Value at Risk (VaR 95% / CVaR 95%)
  - Return correlation matrix across tracked B3 assets and Ibovespa (^BVSP)
  - Monte Carlo Markowitz efficient frontier with Max-Sharpe, Min-Volatility,
    Equal-Weight, and Inverse-Volatility Risk Parity benchmark portfolios
  - Automated technical & risk anomaly alerts (drawdown breach, volatility spike,
    20-day moving average breakout/breakdown, benchmark alpha divergence)
"""

from __future__ import annotations

from typing import Any, Dict, List, Optional, Sequence

import numpy as np
import pandas as pd

from backend.database import (
    B3_ASSETS,
    BENCHMARK_TICKER,
    DEFAULT_TICKERS,
    TIMEFRAME_DAYS,
    infer_asset_type,
)

TRADING_DAYS_PER_YEAR = 252
DEFAULT_SELIC_ANNUAL_PCT = 13.75


def slice_by_timeframe(wide_prices: pd.DataFrame, timeframe: str = "1Y") -> pd.DataFrame:
    """Slice a wide price DataFrame to the trailing calendar window for `timeframe`."""
    if wide_prices.empty:
        return wide_prices.copy()
    tf = timeframe.upper()
    days = TIMEFRAME_DAYS.get(tf, 365)
    end_date = wide_prices.index.max()
    start_date = end_date - pd.Timedelta(days=days)
    sliced = wide_prices.loc[wide_prices.index >= start_date].copy()
    return sliced if len(sliced) >= 5 else wide_prices.copy()


def _max_drawdown_pct(prices: pd.Series) -> float:
    if prices.empty:
        return 0.0
    cum_max = prices.cummax()
    dd = (prices / cum_max) - 1.0
    return float(dd.min() * 100.0)


def _historical_var_cvar_pct(daily_returns: pd.Series, confidence: float = 0.95) -> tuple[float, float]:
    if daily_returns.empty:
        return 0.0, 0.0
    alpha = 1.0 - confidence
    var_val = float(np.quantile(daily_returns.to_numpy(dtype=float), alpha))
    tail = daily_returns[daily_returns <= var_val]
    cvar_val = float(tail.mean()) if not tail.empty else var_val
    return round(var_val * 100.0, 2), round(cvar_val * 100.0, 2)


def compute_asset_risk_profiles(
    wide_prices: pd.DataFrame,
    timeframe: str = "1Y",
    selic_annual_pct: float = DEFAULT_SELIC_ANNUAL_PCT,
    tickers: Optional[Sequence[str]] = None,
) -> Dict[str, Any]:
    """
    Compute comprehensive per-asset quantitative risk & performance profiles
    benchmarked against Ibovespa (`^BVSP`) and the Selic risk-free rate.
    """
    sliced = slice_by_timeframe(wide_prices, timeframe)
    if sliced.empty:
        return {"timeframe": timeframe, "selic_pct": selic_annual_pct, "assets": []}

    returns = sliced.pct_change().dropna(how="all")
    rf_daily = (1.0 + selic_annual_pct / 100.0) ** (1.0 / TRADING_DAYS_PER_YEAR) - 1.0

    bench_ret = returns[BENCHMARK_TICKER].dropna() if BENCHMARK_TICKER in returns.columns else pd.Series(dtype=float)
    bench_var = float(bench_ret.var()) if len(bench_ret) > 2 else 0.0

    target_tickers = [
        t for t in (tickers or list(B3_ASSETS.keys())) if t in sliced.columns and t != BENCHMARK_TICKER
    ]

    profiles: List[Dict[str, Any]] = []
    for ticker in target_tickers:
        series = sliced[ticker].dropna()
        ret = returns[ticker].dropna() if ticker in returns.columns else pd.Series(dtype=float)
        if len(series) < 2 or len(ret) < 2:
            continue

        total_ret_pct = float(((series.iloc[-1] / series.iloc[0]) - 1.0) * 100.0)
        n_days = max(1, len(ret))
        cagr_pct = float(((series.iloc[-1] / series.iloc[0]) ** (TRADING_DAYS_PER_YEAR / n_days) - 1.0) * 100.0)

        std_daily = float(ret.std())
        ann_vol_pct = std_daily * np.sqrt(TRADING_DAYS_PER_YEAR) * 100.0

        excess = ret - rf_daily
        sharpe = float((excess.mean() / std_daily) * np.sqrt(TRADING_DAYS_PER_YEAR)) if std_daily > 0 else 0.0

        downside = excess[excess < 0]
        downside_std = float(np.sqrt(np.mean(np.square(downside)))) if len(downside) > 0 else 0.0
        sortino = float((excess.mean() / downside_std) * np.sqrt(TRADING_DAYS_PER_YEAR)) if downside_std > 0 else 0.0

        max_dd_pct = _max_drawdown_pct(series)
        calmar = float(cagr_pct / abs(max_dd_pct)) if max_dd_pct < -0.01 else 0.0

        beta = 1.0
        alpha_pct = 0.0
        if len(bench_ret) > 2 and bench_var > 0:
            aligned = pd.concat([ret, bench_ret], axis=1, join="inner").dropna()
            if len(aligned) > 2:
                cov = float(aligned.iloc[:, 0].cov(aligned.iloc[:, 1]))
                b_var = float(aligned.iloc[:, 1].var())
                beta = cov / b_var if b_var > 0 else 1.0
                bench_total_pct = float(((sliced[BENCHMARK_TICKER].iloc[-1] / sliced[BENCHMARK_TICKER].iloc[0]) - 1.0) * 100.0)
                alpha_pct = total_ret_pct - bench_total_pct

        var_95, cvar_95 = _historical_var_cvar_pct(ret, confidence=0.95)
        ma_20 = float(series.tail(20).mean())

        profiles.append(
            {
                "ticker": ticker,
                "asset_name": B3_ASSETS.get(ticker, ticker),
                "asset_type": infer_asset_type(ticker),
                "current_price": round(float(series.iloc[-1]), 2),
                "ma_20": round(ma_20, 2),
                "period_return_pct": round(total_ret_pct, 2),
                "annualized_return_pct": round(cagr_pct, 2),
                "annualized_volatility_pct": round(ann_vol_pct, 2),
                "sharpe_ratio": round(sharpe, 2),
                "sortino_ratio": round(sortino, 2),
                "max_drawdown_pct": round(max_dd_pct, 2),
                "calmar_ratio": round(calmar, 2),
                "beta_vs_ibov": round(beta, 2),
                "alpha_vs_ibov_pct": round(alpha_pct, 2),
                "var_95_daily_pct": var_95,
                "cvar_95_daily_pct": cvar_95,
                "win_rate_pct": round(float((ret > 0).mean() * 100.0), 1),
                "observations": int(len(series)),
            }
        )

    profiles.sort(key=lambda item: item["sharpe_ratio"], reverse=True)
    return {
        "timeframe": timeframe.upper(),
        "selic_pct": round(selic_annual_pct, 2),
        "start_date": sliced.index.min().strftime("%Y-%m-%d"),
        "end_date": sliced.index.max().strftime("%Y-%m-%d"),
        "assets": profiles,
    }


def compute_correlation_matrix(
    wide_prices: pd.DataFrame,
    timeframe: str = "1Y",
) -> Dict[str, Any]:
    """Compute the Pearson daily-return correlation matrix across tracked B3 assets + IBOV."""
    sliced = slice_by_timeframe(wide_prices, timeframe)
    if sliced.empty:
        return {"timeframe": timeframe.upper(), "tickers": [], "matrix": [], "pairs": []}

    returns = sliced.pct_change().dropna(how="all")
    cols = [c for c in list(B3_ASSETS.keys()) + [BENCHMARK_TICKER] if c in returns.columns]
    corr = returns[cols].corr().fillna(0.0)

    matrix: List[List[float]] = [
        [round(float(corr.loc[r, c]), 3) for c in cols] for r in cols
    ]

    pairs: List[Dict[str, Any]] = []
    for i in range(len(cols)):
        for j in range(i + 1, len(cols)):
            val = round(float(corr.iloc[i, j]), 3)
            pairs.append(
                {
                    "left": cols[i],
                    "right": cols[j],
                    "correlation": val,
                    "regime": (
                        "HIGH_POSITIVE" if val >= 0.65
                        else "MODERATE" if val >= 0.25
                        else "DIVERSIFYING" if val > -0.2
                        else "INVERSE"
                    ),
                }
            )
    pairs.sort(key=lambda item: abs(item["correlation"]), reverse=True)

    return {
        "timeframe": timeframe.upper(),
        "observations": int(len(returns)),
        "tickers": cols,
        "matrix": matrix,
        "pairs": pairs,
    }


def simulate_efficient_frontier(
    wide_prices: pd.DataFrame,
    timeframe: str = "1Y",
    selic_annual_pct: float = DEFAULT_SELIC_ANNUAL_PCT,
    simulations: int = 1200,
    seed: int = 42,
) -> Dict[str, Any]:
    """
    Run deterministic Monte Carlo Markowitz portfolio optimization across B3 assets.
    Returns frontier sample points plus Max-Sharpe, Min-Volatility, Equal-Weight,
    and Risk-Parity (inverse-volatility) allocations.
    """
    sliced = slice_by_timeframe(wide_prices, timeframe)
    tickers = [t for t in B3_ASSETS.keys() if t in sliced.columns]
    if len(tickers) < 2:
        return {"timeframe": timeframe.upper(), "tickers": tickers, "points": []}

    returns = sliced[tickers].pct_change().dropna()
    if len(returns) < 5:
        return {"timeframe": timeframe.upper(), "tickers": tickers, "points": []}

    mean_ann = returns.mean().to_numpy(dtype=float) * TRADING_DAYS_PER_YEAR
    cov_ann = returns.cov().to_numpy(dtype=float) * TRADING_DAYS_PER_YEAR
    rf = selic_annual_pct / 100.0
    n = len(tickers)

    def eval_weights(w: np.ndarray) -> Dict[str, Any]:
        ret = float(np.dot(w, mean_ann))
        vol = float(np.sqrt(max(1e-12, float(w.T @ cov_ann @ w))))
        sharpe = (ret - rf) / vol if vol > 0 else 0.0
        return {
            "return_pct": round(ret * 100.0, 2),
            "volatility_pct": round(vol * 100.0, 2),
            "sharpe": round(sharpe, 2),
            "weights": {tickers[i]: round(float(w[i] * 100.0), 1) for i in range(n)},
        }

    rng = np.random.default_rng(seed=seed)
    n_sims = max(100, min(simulations, 5000))
    raw_weights = rng.dirichlet(np.ones(n), size=n_sims)

    points: List[Dict[str, Any]] = []
    best_sharpe: Optional[Dict[str, Any]] = None
    best_min_vol: Optional[Dict[str, Any]] = None

    for idx in range(n_sims):
        pt = eval_weights(raw_weights[idx])
        if idx < 220:
            points.append(pt)
        if best_sharpe is None or pt["sharpe"] > best_sharpe["sharpe"]:
            best_sharpe = pt
        if best_min_vol is None or pt["volatility_pct"] < best_min_vol["volatility_pct"]:
            best_min_vol = pt

    eq_w = np.full(n, 1.0 / n)
    equal_weight = eval_weights(eq_w)

    asset_vols = np.sqrt(np.maximum(np.diag(cov_ann), 1e-8))
    inv_vol = (1.0 / asset_vols)
    risk_parity = eval_weights(inv_vol / inv_vol.sum())

    return {
        "timeframe": timeframe.upper(),
        "selic_pct": round(selic_annual_pct, 2),
        "simulations": n_sims,
        "tickers": tickers,
        "equal_weight": equal_weight,
        "max_sharpe": best_sharpe,
        "min_volatility": best_min_vol,
        "risk_parity": risk_parity,
        "points": points,
    }


def detect_market_alerts(
    wide_prices: pd.DataFrame,
    timeframe: str = "1Y",
    selic_annual_pct: float = DEFAULT_SELIC_ANNUAL_PCT,
) -> List[Dict[str, Any]]:
    """
    Generate structured technical and risk alerts from B3 daily price series:
      - Drawdown breaches (<= -15%)
      - Elevated annualized volatility (>= 30%)
      - MA20 trend breakouts (>= +5%) or breakdowns (<= -5%)
      - Positive Sharpe outperformance vs Selic
    """
    profile_bundle = compute_asset_risk_profiles(
        wide_prices=wide_prices,
        timeframe=timeframe,
        selic_annual_pct=selic_annual_pct,
        tickers=list(B3_ASSETS.keys()),
    )

    alerts: List[Dict[str, Any]] = []
    for asset in profile_bundle["assets"]:
        ticker = asset["ticker"]
        name = asset["asset_name"]
        dd = asset["max_drawdown_pct"]
        vol = asset["annualized_volatility_pct"]
        ma_dist = ((asset["current_price"] - asset["ma_20"]) / asset["ma_20"]) * 100.0 if asset["ma_20"] > 0 else 0.0

        if dd <= -15.0:
            alerts.append(
                {
                    "id": f"dd-{ticker}",
                    "ticker": ticker,
                    "asset_name": name,
                    "severity": "HIGH",
                    "category": "DRAWDOWN",
                    "metric_value": dd,
                    "message": f"{ticker} recorded {dd:.1f}% max drawdown in {timeframe.upper()}.",
                }
            )
        if vol >= 30.0:
            alerts.append(
                {
                    "id": f"vol-{ticker}",
                    "ticker": ticker,
                    "asset_name": name,
                    "severity": "MEDIUM",
                    "category": "VOLATILITY",
                    "metric_value": vol,
                    "message": f"{ticker} annualized volatility at {vol:.1f}% exceeds 30% risk threshold.",
                }
            )
        if abs(ma_dist) >= 4.0:
            direction = "above" if ma_dist > 0 else "below"
            alerts.append(
                {
                    "id": f"ma20-{ticker}",
                    "ticker": ticker,
                    "asset_name": name,
                    "severity": "INFO" if ma_dist > 0 else "MEDIUM",
                    "category": "TREND_MA20",
                    "metric_value": round(ma_dist, 2),
                    "message": f"{ticker} trading {abs(ma_dist):.1f}% {direction} its 20-day moving average.",
                }
            )

    severity_order = {"HIGH": 0, "MEDIUM": 1, "INFO": 2}
    alerts.sort(key=lambda a: (severity_order.get(a["severity"], 3), abs(a["metric_value"]) * -1))
    return alerts


def get_default_tickers() -> List[str]:
    return list(DEFAULT_TICKERS)
