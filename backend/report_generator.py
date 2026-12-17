"""
Automated Executive Report Generator (Python / Pandas / Markdown)
-----------------------------------------------------------------
Synthesizes SQLite market metrics, quantitative risk profiles, strategy backtest
comparisons, and data quality audit results into a structured Markdown executive
brief (`data/reports/b3_executive_summary.md`).
"""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict

from backend.backtester import compare_all_strategies
from backend.data_quality import run_data_quality_suite
from backend.database import DATA_DIR, DB_PATH, load_prices_pivot
from backend.quant_analytics import (
    compute_asset_risk_profiles,
    compute_correlation_matrix,
    detect_market_alerts,
    simulate_efficient_frontier,
)

logger = logging.getLogger(__name__)

REPORTS_DIR: Path = DATA_DIR / "reports"
SUMMARY_MD_PATH: Path = REPORTS_DIR / "b3_executive_summary.md"


def generate_executive_markdown(
    db_path: Path = DB_PATH,
    timeframe: str = "1Y",
    selic_pct: float = 13.75,
    output_path: Path = SUMMARY_MD_PATH,
) -> Dict[str, Any]:
    """Generate a quantitative executive report in Markdown from SQLite market data."""
    wide_df, updated_at, is_fallback = load_prices_pivot(db_path=db_path)
    risk = compute_asset_risk_profiles(wide_df, timeframe=timeframe, selic_annual_pct=selic_pct)
    corr = compute_correlation_matrix(wide_df, timeframe=timeframe)
    frontier = simulate_efficient_frontier(wide_df, timeframe=timeframe, selic_annual_pct=selic_pct, simulations=400)
    alerts = detect_market_alerts(wide_df, timeframe=timeframe, selic_annual_pct=selic_pct)
    backtests = compare_all_strategies(wide_df, timeframe=timeframe)
    dq = run_data_quality_suite(db_path=db_path, report_path=None)

    lines = [
        f"# B3 Market & Portfolio Pulse — Executive Summary ({timeframe.upper()})",
        "",
        f"- **Generated (UTC):** {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M')}",
        f"- **Market Data Timestamp:** {updated_at} ({'Fallback' if is_fallback else 'Live Yahoo Finance'})",
        f"- **Risk-Free Benchmark (Selic):** {selic_pct:.2f}% p.a.",
        f"- **Data Quality Score:** {dq['quality_score_pct']:.1f}% ({dq['overall_status']})",
        "",
        "## 1. Asset Risk & Return Scorecard",
        "",
        "| Ticker | Asset | Close (R$) | Return % | Ann. Vol % | Sharpe | Sortino | Max DD % | Beta | VaR 95% |",
        "| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
    ]

    for a in risk["assets"]:
        lines.append(
            f"| `{a['ticker']}` | {a['asset_name']} | {a['current_price']:.2f} | "
            f"{a['period_return_pct']:+.2f}% | {a['annualized_volatility_pct']:.2f}% | "
            f"{a['sharpe_ratio']:.2f} | {a['sortino_ratio']:.2f} | "
            f"{a['max_drawdown_pct']:.2f}% | {a['beta_vs_ibov']:.2f} | {a['var_95_daily_pct']:.2f}% |"
        )

    lines.extend(
        [
            "",
            "## 2. Rebalancing Strategy Backtest (R$ 100,000 Initial Capital)",
            "",
            "| Strategy | Final Capital (R$) | Return % | Ann. Vol % | Sharpe | Max DD % | Alpha vs IBOV | Costs (R$) |",
            "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
        ]
    )
    for row in backtests["comparison"]:
        lines.append(
            f"| `{row['strategy']}` | {row['final_capital']:,.2f} | "
            f"{row['total_return_pct']:+.2f}% | {row['annualized_volatility_pct']:.2f}% | "
            f"{row['sharpe_ratio']:.2f} | {row['max_drawdown_pct']:.2f}% | "
            f"{row['alpha_vs_ibov_pct']:+.2f}% | {row['transaction_costs_brl']:.2f} |"
        )

    max_sh = frontier.get("max_sharpe") or {}
    if max_sh:
        weights_str = ", ".join(f"{k}: {v:.1f}%" for k, v in max_sh.get("weights", {}).items())
        lines.extend(
            [
                "",
                "## 3. Markowitz Max-Sharpe Optimal Allocation",
                "",
                f"- **Expected Return:** {max_sh.get('return_pct', 0):.2f}% | **Volatility:** {max_sh.get('volatility_pct', 0):.2f}% | **Sharpe:** {max_sh.get('sharpe', 0):.2f}",
                f"- **Weights:** {weights_str}",
            ]
        )

    top_pairs = corr.get("pairs", [])[:3]
    if top_pairs:
        lines.extend(["", "## 4. Top Return Correlations", ""])
        for pair in top_pairs:
            lines.append(
                f"- `{pair['left']}` vs `{pair['right']}`: **{pair['correlation']:+.3f}** ({pair['regime']})"
            )

    lines.extend(["", "## 5. Active Technical & Risk Alerts", ""])
    if alerts:
        for al in alerts[:6]:
            lines.append(f"- **[{al['severity']}]** `{al['ticker']}` — {al['message']}")
    else:
        lines.append("- No active drawdown or volatility breaches detected.")

    markdown = "\n".join(lines) + "\n"
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(markdown, encoding="utf-8")
    logger.info("Generated executive summary report at %s", output_path)
    return {
        "output_path": str(output_path),
        "timeframe": timeframe.upper(),
        "quality_score_pct": dq["quality_score_pct"],
        "best_strategy": backtests["best_strategy"],
        "alert_count": len(alerts),
    }
