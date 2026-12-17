"""
Unified Python CLI for B3 Market & Portfolio Pulse
--------------------------------------------------
Provides command-line access to the full Data Engineering & Quantitative stack:
  - `python -m backend.cli etl`       Run Extract -> Transform -> Load -> SQL Views -> Power BI Export
  - `python -m backend.cli risk`      Print Sharpe, Sortino, Drawdown, Beta, and VaR 95% scorecard
  - `python -m backend.cli backtest`  Compare Buy & Hold, Monthly, Quarterly, and Risk-Parity strategies
  - `python -m backend.cli sql`       Query an analytical SQLite/Power BI view (`vw_pbi_*`)
  - `python -m backend.cli powerbi`   Export Power BI Star Schema CSVs + DAX measures
  - `python -m backend.cli quality`   Execute automated data-quality & relational integrity checks
  - `python -m backend.cli report`    Generate Markdown executive summary report
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import List, Optional

from backend.backtester import compare_all_strategies, run_rebalance_backtest
from backend.data_quality import QUALITY_REPORT_PATH, run_data_quality_suite
from backend.database import DB_PATH, load_prices_pivot
from backend.etl import ensure_populated_db, run_etl_pipeline
from backend.powerbi_export import (
    ALLOWED_SQL_VIEWS,
    POWERBI_DIR,
    export_powerbi_star_schema,
    query_sql_view,
)
from backend.quant_analytics import compute_asset_risk_profiles, compute_correlation_matrix
from backend.report_generator import SUMMARY_MD_PATH, generate_executive_markdown


def _format_table(headers: List[str], rows: List[List[str]]) -> str:
    widths = [len(h) for h in headers]
    for row in rows:
        for idx, cell in enumerate(row):
            widths[idx] = max(widths[idx], len(cell))
    sep = "+-" + "-+-".join("-" * w for w in widths) + "-+"
    header_line = "| " + " | ".join(h.ljust(widths[i]) for i, h in enumerate(headers)) + " |"
    body_lines = [
        "| " + " | ".join(cell.ljust(widths[i]) for i, cell in enumerate(row)) + " |"
        for row in rows
    ]
    return "\n".join([sep, header_line, sep, *body_lines, sep])


def _cmd_etl(args: argparse.Namespace) -> int:
    summary = run_etl_pipeline(db_path=args.db_path, force_fallback=args.offline)
    if args.json:
        print(json.dumps(summary, indent=2, ensure_ascii=False))
    else:
        print(
            f"[ETL OK] updated={summary['updated_at']} | market={summary['market_status']} | "
            f"selic={summary['selic_pct']:.2f}% | prices={summary['price_rows']} | "
            f"metrics={summary['metric_rows']} | quality={summary.get('quality_score_pct', 0):.1f}%"
        )
    return 0


def _cmd_risk(args: argparse.Namespace) -> int:
    wide_df, _, _ = ensure_populated_db(db_path=args.db_path)
    report = compute_asset_risk_profiles(
        wide_prices=wide_df,
        timeframe=args.timeframe,
        selic_annual_pct=args.selic,
    )
    if args.json:
        print(json.dumps(report, indent=2, ensure_ascii=False))
        return 0

    headers = ["Ticker", "Close", "Return%", "Vol%", "Sharpe", "Sortino", "MaxDD%", "Beta", "VaR95%"]
    rows = [
        [
            a["ticker"],
            f"{a['current_price']:.2f}",
            f"{a['period_return_pct']:+.2f}",
            f"{a['annualized_volatility_pct']:.2f}",
            f"{a['sharpe_ratio']:.2f}",
            f"{a['sortino_ratio']:.2f}",
            f"{a['max_drawdown_pct']:.2f}",
            f"{a['beta_vs_ibov']:.2f}",
            f"{a['var_95_daily_pct']:.2f}",
        ]
        for a in report["assets"]
    ]
    print(f"B3 Quantitative Risk Scorecard ({report['timeframe']} | Selic {report['selic_pct']:.2f}%)")
    print(_format_table(headers, rows))
    return 0


def _cmd_backtest(args: argparse.Namespace) -> int:
    wide_df, _, _ = ensure_populated_db(db_path=args.db_path)
    if args.strategy == "compare":
        comp = compare_all_strategies(
            wide_prices=wide_df,
            timeframe=args.timeframe,
            initial_capital=args.capital,
            transaction_cost_bps=args.cost_bps,
        )
        if args.json:
            print(json.dumps(comp, indent=2, ensure_ascii=False))
            return 0
        headers = ["Strategy", "Final R$", "Return%", "Vol%", "Sharpe", "MaxDD%", "Alpha%", "Costs R$"]
        rows = [
            [
                r["strategy"],
                f"{r['final_capital']:,.2f}",
                f"{r['total_return_pct']:+.2f}",
                f"{r['annualized_volatility_pct']:.2f}",
                f"{r['sharpe_ratio']:.2f}",
                f"{r['max_drawdown_pct']:.2f}",
                f"{r['alpha_vs_ibov_pct']:+.2f}",
                f"{r['transaction_costs_brl']:.2f}",
            ]
            for r in comp["comparison"]
        ]
        print(f"Strategy Comparison ({comp['timeframe']} | Best: {comp['best_strategy']})")
        print(_format_table(headers, rows))
        return 0

    res = run_rebalance_backtest(
        wide_prices=wide_df,
        timeframe=args.timeframe,
        strategy=args.strategy,
        initial_capital=args.capital,
        transaction_cost_bps=args.cost_bps,
    )
    if args.json:
        print(json.dumps(res, indent=2, ensure_ascii=False))
    else:
        print(
            f"[BACKTEST {res['strategy'].upper()}] {res['start_date']} -> {res['end_date']} | "
            f"Final: R$ {res['final_capital']:,.2f} ({res['total_return_pct']:+.2f}%) | "
            f"Sharpe: {res['sharpe_ratio']:.2f} | MaxDD: {res['max_drawdown_pct']:.2f}% | "
            f"Alpha vs IBOV: {res['alpha_vs_ibov_pct']:+.2f}% | Rebalances: {res['rebalance_events']}"
        )
    return 0


def _cmd_sql(args: argparse.Namespace) -> int:
    ensure_populated_db(db_path=args.db_path)
    if args.list_views or not args.view:
        for name, desc in ALLOWED_SQL_VIEWS.items():
            print(f"- {name}: {desc}")
        return 0

    rows = query_sql_view(
        view_name=args.view,
        db_path=args.db_path,
        limit=args.limit,
        ticker=args.ticker,
        timeframe=args.timeframe,
    )
    if args.json:
        print(json.dumps(rows, indent=2, ensure_ascii=False))
    elif rows:
        headers = list(rows[0].keys())
        table_rows = [[str(r.get(h, "")) for h in headers] for r in rows]
        print(_format_table(headers, table_rows))
    else:
        print("(0 rows)")
    return 0


def _cmd_powerbi(args: argparse.Namespace) -> int:
    ensure_populated_db(db_path=args.db_path)
    model = export_powerbi_star_schema(db_path=args.db_path, out_dir=args.out_dir)
    if args.json:
        print(json.dumps(model, indent=2, ensure_ascii=False))
    else:
        print(f"[POWER BI EXPORT OK] Output: {args.out_dir}")
        for tbl, meta in model["tables"].items():
            print(f"  - {tbl}: {meta['rows']} rows -> {meta['file']}")
    return 0


def _cmd_quality(args: argparse.Namespace) -> int:
    ensure_populated_db(db_path=args.db_path)
    report_path = None if args.no_write else args.report_path
    report = run_data_quality_suite(db_path=args.db_path, report_path=report_path)
    if args.json:
        print(json.dumps(report, indent=2, ensure_ascii=False))
    else:
        print(f"[DATA QUALITY {report['overall_status']}] Score: {report['quality_score_pct']:.1f}%")
        for chk in report["checks"]:
            print(f"  [{chk['status']:4}] {chk['name']} — {chk['details']}")
    return 0 if report["overall_status"] == "PASS" else 1


def _cmd_report(args: argparse.Namespace) -> int:
    ensure_populated_db(db_path=args.db_path)
    info = generate_executive_markdown(
        db_path=args.db_path,
        timeframe=args.timeframe,
        selic_pct=args.selic,
        output_path=args.output,
    )
    if args.json:
        print(json.dumps(info, indent=2, ensure_ascii=False))
    else:
        print(f"[REPORT OK] Saved executive brief to {info['output_path']} (best={info['best_strategy']})")
    return 0


def _cmd_corr(args: argparse.Namespace) -> int:
    wide_df, _, _ = load_prices_pivot(db_path=args.db_path)
    if wide_df.empty:
        wide_df, _, _ = ensure_populated_db(db_path=args.db_path)
    corr = compute_correlation_matrix(wide_prices=wide_df, timeframe=args.timeframe)
    if args.json:
        print(json.dumps(corr, indent=2, ensure_ascii=False))
    else:
        headers = ["Ticker", *corr["tickers"]]
        rows = [
            [corr["tickers"][i], *[f"{v:+.2f}" for v in corr["matrix"][i]]]
            for i in range(len(corr["tickers"]))
        ]
        print(_format_table(headers, rows))
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="b3-market-pulse",
        description="B3 Market & Portfolio Pulse — Python Data Engineering & Quant CLI",
    )
    parser.add_argument("--db-path", type=Path, default=DB_PATH, help="Path to SQLite market database.")
    parser.add_argument("--json", action="store_true", help="Emit JSON output instead of formatted tables.")

    sub = parser.add_subparsers(dest="command", required=True)

    p_etl = sub.add_parser("etl", help="Run full B3 ETL, SQL views, Power BI export, and quality checks.")
    p_etl.add_argument("--offline", action="store_true", help="Use deterministic synthetic fallback prices.")
    p_etl.set_defaults(func=_cmd_etl)

    p_risk = sub.add_parser("risk", help="Print quantitative risk scorecard (Sharpe, Sortino, Beta, VaR).")
    p_risk.add_argument("--timeframe", default="1Y", choices=["1M", "3M", "6M", "1Y"])
    p_risk.add_argument("--selic", type=float, default=13.75)
    p_risk.set_defaults(func=_cmd_risk)

    p_corr = sub.add_parser("corr", help="Print daily-return correlation matrix.")
    p_corr.add_argument("--timeframe", default="1Y", choices=["1M", "3M", "6M", "1Y"])
    p_corr.set_defaults(func=_cmd_corr)

    p_bt = sub.add_parser("backtest", help="Run walk-forward portfolio rebalancing backtest.")
    p_bt.add_argument(
        "--strategy",
        default="compare",
        choices=["compare", "buy_and_hold", "monthly", "quarterly", "risk_parity"],
    )
    p_bt.add_argument("--timeframe", default="1Y", choices=["1M", "3M", "6M", "1Y"])
    p_bt.add_argument("--capital", type=float, default=100_000.0)
    p_bt.add_argument("--cost-bps", type=float, default=10.0)
    p_bt.set_defaults(func=_cmd_backtest)

    p_sql = sub.add_parser("sql", help="Query analytical SQL views on SQLite.")
    p_sql.add_argument("view", nargs="?", default=None, help="SQL view name (e.g. vw_pbi_asset_summary).")
    p_sql.add_argument("--list-views", action="store_true", help="List available SQL views.")
    p_sql.add_argument("--ticker", default=None)
    p_sql.add_argument("--timeframe", default=None)
    p_sql.add_argument("--limit", type=int, default=50)
    p_sql.set_defaults(func=_cmd_sql)

    p_pbi = sub.add_parser("powerbi", help="Export Power BI Star Schema CSVs and DAX measures.")
    p_pbi.add_argument("--out-dir", type=Path, default=POWERBI_DIR)
    p_pbi.set_defaults(func=_cmd_powerbi)

    p_dq = sub.add_parser("quality", help="Run automated data quality checks.")
    p_dq.add_argument("--report-path", type=Path, default=QUALITY_REPORT_PATH)
    p_dq.add_argument("--no-write", action="store_true")
    p_dq.set_defaults(func=_cmd_quality)

    p_rep = sub.add_parser("report", help="Generate Markdown executive summary report.")
    p_rep.add_argument("--timeframe", default="1Y", choices=["1M", "3M", "6M", "1Y"])
    p_rep.add_argument("--selic", type=float, default=13.75)
    p_rep.add_argument("--output", type=Path, default=SUMMARY_MD_PATH)
    p_rep.set_defaults(func=_cmd_report)

    return parser


def main(argv: Optional[List[str]] = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    return int(args.func(args))


if __name__ == "__main__":
    sys.exit(main())
