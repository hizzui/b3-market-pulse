"""
SQL Analytical View Runner & Power BI Star-Schema Exporter
----------------------------------------------------------
Applies `sql/analytics_views.sql` onto SQLite (`data/market_data.db`), exposes safe
allowlisted SQL view querying for FastAPI, and exports Power BI-ready Star Schema
tables (`dim_assets.csv`, `dim_calendar.csv`, `fact_daily_prices.csv`,
`fact_asset_metrics.csv`, plus DAX measure definitions and relationship metadata).
"""

from __future__ import annotations

import json
import logging
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

import pandas as pd

from backend.database import BASE_DIR, DATA_DIR, DB_PATH, get_connection

logger = logging.getLogger(__name__)

SQL_VIEWS_PATH: Path = BASE_DIR / "sql" / "analytics_views.sql"
POWERBI_DIR: Path = DATA_DIR / "powerbi"

ALLOWED_SQL_VIEWS: Dict[str, str] = {
    "vw_pbi_asset_summary": "Asset KPIs by timeframe with MA20 distance, drawdown, and return/vol ratio.",
    "vw_pbi_daily_performance": "Daily fact table with close price, daily return %, MA20, rolling vol, and IBOV excess return.",
    "vw_pbi_asset_class_summary": "Aggregated return and volatility statistics grouped by B3 asset class.",
    "vw_pbi_volatility_alerts": "Rule-based drawdown, volatility, and trend-breakout signals for 1Y horizon.",
    "vw_pbi_monthly_returns": "Monthly open/close returns per ticker for calendar return heatmaps.",
}

POWERBI_DAX_MEASURES = """// =============================================================================
// B3 Market & Portfolio Pulse — Power BI DAX Measures
// Model: Star Schema (dim_assets, dim_calendar, fact_daily_prices, fact_asset_metrics)
// =============================================================================

Latest Close Price =
VAR MaxDate = MAX ( fact_daily_prices[date] )
RETURN
    CALCULATE (
        AVERAGE ( fact_daily_prices[close_price] ),
        fact_daily_prices[date] = MaxDate
    )

Avg Daily Return % =
AVERAGE ( fact_daily_prices[daily_return_pct] )

Avg Excess Return vs IBOV % =
AVERAGE ( fact_daily_prices[excess_return_vs_ibov_pct] )

Portfolio Period Return % =
AVERAGE ( fact_asset_metrics[period_return_pct] )

Portfolio Annualized Volatility % =
AVERAGE ( fact_asset_metrics[annualized_volatility_pct] )

Return to Volatility Ratio =
DIVIDE ( [Portfolio Period Return %], [Portfolio Annualized Volatility %], 0 )

Worst Drawdown % =
MIN ( fact_asset_metrics[drawdown_from_peak_pct] )

Active Assets Tracked =
DISTINCTCOUNT ( dim_assets[ticker] )
"""


def apply_sql_views(
    db_path: Path = DB_PATH,
    sql_path: Path = SQL_VIEWS_PATH,
) -> List[str]:
    """Execute `sql/analytics_views.sql` against SQLite and return installed view names."""
    if not sql_path.is_file():
        logger.warning("SQL views file not found at %s", sql_path)
        return []

    sql_script = sql_path.read_text(encoding="utf-8")
    with get_connection(db_path) as conn:
        conn.executescript(sql_script)
        rows = conn.execute(
            "SELECT name FROM sqlite_master WHERE type = 'view' ORDER BY name"
        ).fetchall()
    views = [str(r["name"]) for r in rows]
    logger.info("Applied %d analytical SQL views on %s", len(views), db_path)
    return views


def query_sql_view(
    view_name: str,
    db_path: Path = DB_PATH,
    limit: int = 200,
    ticker: Optional[str] = None,
    timeframe: Optional[str] = None,
) -> List[Dict[str, Any]]:
    """Safely query an allowlisted analytical SQL view with optional ticker/timeframe filters."""
    if view_name not in ALLOWED_SQL_VIEWS:
        raise ValueError(f"Unknown SQL view '{view_name}'. Allowed: {sorted(ALLOWED_SQL_VIEWS)}")

    apply_sql_views(db_path=db_path)

    clauses: List[str] = []
    params: List[Any] = []

    with get_connection(db_path) as conn:
        col_rows = conn.execute(f"PRAGMA table_info({view_name})").fetchall()
        available_cols = {str(r["name"]) for r in col_rows}

        if ticker and "ticker" in available_cols:
            clauses.append("ticker = ?")
            params.append(ticker)
        if timeframe and "timeframe" in available_cols:
            clauses.append("timeframe = ?")
            params.append(timeframe.upper())

        where_sql = f" WHERE {' AND '.join(clauses)}" if clauses else ""
        safe_limit = max(1, min(int(limit), 2000))
        rows = conn.execute(
            f"SELECT * FROM {view_name}{where_sql} LIMIT ?",
            params + [safe_limit],
        ).fetchall()
        return [dict(r) for r in rows]


def build_dim_calendar(dates: pd.Series) -> pd.DataFrame:
    """Build a Power BI Date Dimension table (`dim_calendar`) from trading dates."""
    dt = pd.to_datetime(dates.dropna().unique())
    dt = pd.DatetimeIndex(sorted(dt))
    if len(dt) == 0:
        return pd.DataFrame(
            columns=["date", "year", "quarter", "month", "month_name", "year_month", "day_of_week", "is_month_end"]
        )

    return pd.DataFrame(
        {
            "date": dt.strftime("%Y-%m-%d"),
            "year": dt.year,
            "quarter": [f"Q{q}" for q in dt.quarter],
            "month": dt.month,
            "month_name": dt.strftime("%b"),
            "year_month": dt.strftime("%Y-%m"),
            "day_of_week": dt.strftime("%a"),
            "is_month_end": dt.is_month_end.astype(int),
        }
    )


def export_powerbi_star_schema(
    db_path: Path = DB_PATH,
    out_dir: Path = POWERBI_DIR,
) -> Dict[str, Any]:
    """
    Apply analytical SQL views and export a complete Power BI Star Schema bundle:
      - `dim_assets.csv`
      - `dim_calendar.csv`
      - `fact_daily_prices.csv`
      - `fact_asset_metrics.csv`
      - `dax_measures.dax`
      - `powerbi_model.json`
    """
    apply_sql_views(db_path=db_path)
    out_dir.mkdir(parents=True, exist_ok=True)

    with get_connection(db_path) as conn:
        dim_assets = pd.read_sql_query(
            "SELECT ticker, asset_name, asset_type, updated_at FROM assets ORDER BY ticker",
            conn,
        )
        fact_prices = pd.read_sql_query("SELECT * FROM vw_pbi_daily_performance ORDER BY date, ticker", conn)
        fact_metrics = pd.read_sql_query("SELECT * FROM vw_pbi_asset_summary ORDER BY timeframe, ticker", conn)

    dim_calendar = build_dim_calendar(fact_prices["date"] if "date" in fact_prices.columns else pd.Series(dtype=str))

    dim_assets.to_csv(out_dir / "dim_assets.csv", index=False)
    dim_calendar.to_csv(out_dir / "dim_calendar.csv", index=False)
    fact_prices.to_csv(out_dir / "fact_daily_prices.csv", index=False)
    fact_metrics.to_csv(out_dir / "fact_asset_metrics.csv", index=False)
    (out_dir / "dax_measures.dax").write_text(POWERBI_DAX_MEASURES, encoding="utf-8")

    model_spec: Dict[str, Any] = {
        "schema": "star_schema_v1",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "source_database": str(db_path.name),
        "tables": {
            "dim_assets": {"rows": int(len(dim_assets)), "primary_key": "ticker", "file": "dim_assets.csv"},
            "dim_calendar": {"rows": int(len(dim_calendar)), "primary_key": "date", "file": "dim_calendar.csv"},
            "fact_daily_prices": {
                "rows": int(len(fact_prices)),
                "foreign_keys": ["date -> dim_calendar.date", "ticker -> dim_assets.ticker"],
                "file": "fact_daily_prices.csv",
            },
            "fact_asset_metrics": {
                "rows": int(len(fact_metrics)),
                "foreign_keys": ["ticker -> dim_assets.ticker"],
                "file": "fact_asset_metrics.csv",
            },
        },
        "sql_views": ALLOWED_SQL_VIEWS,
        "dax_file": "dax_measures.dax",
    }
    (out_dir / "powerbi_model.json").write_text(
        json.dumps(model_spec, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )
    logger.info("Exported Power BI Star Schema to %s", out_dir)
    return model_spec
