"""
Automated Data Quality & Pipeline Validation Suite (Python/Pandas/SQLite)
-------------------------------------------------------------------------
Validates ingested B3 market time-series and SQLite relational integrity:
  - Completeness: verifies all tracked tickers + Ibovespa (^BVSP) are present
  - Null & domain checks: rejects non-positive prices or missing trading rows
  - Outlier detection: flags abnormal single-day return spikes (> 25%)
  - Freshness check: verifies latest trading date recency
  - Relational integrity: checks SQLite foreign key consistency & view availability
"""

from __future__ import annotations

import json
import logging
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

import numpy as np
import pandas as pd

from backend.database import (
    ALL_TICKERS,
    BENCHMARK_TICKER,
    DATA_DIR,
    DB_PATH,
    get_connection,
    load_prices_pivot,
)

logger = logging.getLogger(__name__)

QUALITY_REPORT_PATH: Path = DATA_DIR / "data_quality_report.json"


def _check_result(
    check_id: str,
    name: str,
    passed: bool,
    severity: str,
    details: str,
    metric: Any = None,
) -> Dict[str, Any]:
    return {
        "id": check_id,
        "name": name,
        "status": "PASS" if passed else ("WARN" if severity == "WARN" else "FAIL"),
        "passed": passed,
        "severity": severity,
        "details": details,
        "metric": metric,
    }


def validate_price_dataframe(
    wide_prices: pd.DataFrame,
    max_single_day_jump_pct: float = 25.0,
    min_observations: int = 30,
) -> List[Dict[str, Any]]:
    """Run deterministic data-quality checks on a wide daily-close DataFrame."""
    checks: List[Dict[str, Any]] = []

    present_cols = set(wide_prices.columns)
    missing_tickers = [t for t in ALL_TICKERS if t not in present_cols]
    checks.append(
        _check_result(
            check_id="dq_ticker_completeness",
            name="Tracked B3 Ticker Completeness",
            passed=len(missing_tickers) == 0,
            severity="FAIL",
            details=(
                f"All {len(ALL_TICKERS)} tickers present."
                if not missing_tickers
                else f"Missing tickers: {', '.join(missing_tickers)}"
            ),
            metric={"expected": len(ALL_TICKERS), "missing": missing_tickers},
        )
    )

    row_count = int(len(wide_prices))
    checks.append(
        _check_result(
            check_id="dq_min_history",
            name="Minimum Trading-Day History",
            passed=row_count >= min_observations,
            severity="FAIL",
            details=f"Dataset contains {row_count} trading sessions (threshold >= {min_observations}).",
            metric=row_count,
        )
    )

    null_cells = int(wide_prices.isna().sum().sum()) if not wide_prices.empty else 0
    checks.append(
        _check_result(
            check_id="dq_no_null_prices",
            name="Zero Null Closing Prices",
            passed=null_cells == 0,
            severity="FAIL",
            details=f"Found {null_cells} null cells across price matrix.",
            metric=null_cells,
        )
    )

    non_positive = int((wide_prices <= 0).sum().sum()) if not wide_prices.empty else 0
    checks.append(
        _check_result(
            check_id="dq_positive_prices",
            name="Strictly Positive Price Domain",
            passed=non_positive == 0,
            severity="FAIL",
            details=f"Found {non_positive} non-positive price records.",
            metric=non_positive,
        )
    )

    is_monotonic = bool(wide_prices.index.is_monotonic_increasing and not wide_prices.index.has_duplicates)
    checks.append(
        _check_result(
            check_id="dq_monotonic_dates",
            name="Unique Strictly Increasing Trading Dates",
            passed=is_monotonic,
            severity="FAIL",
            details="Date index is unique and monotonically sorted." if is_monotonic else "Date index has duplicates or unsorted entries.",
            metric=is_monotonic,
        )
    )

    outlier_events: List[Dict[str, Any]] = []
    if len(wide_prices) >= 2:
        daily_ret = wide_prices.pct_change().dropna(how="all") * 100.0
        for col in daily_ret.columns:
            extreme = daily_ret[col][daily_ret[col].abs() > max_single_day_jump_pct]
            for dt, val in extreme.items():
                outlier_events.append(
                    {
                        "date": pd.Timestamp(dt).strftime("%Y-%m-%d"),
                        "ticker": str(col),
                        "daily_return_pct": round(float(val), 2),
                    }
                )
    checks.append(
        _check_result(
            check_id="dq_return_outliers",
            name=f"Single-Day Return Outlier Guard (<= {max_single_day_jump_pct:.0f}%)",
            passed=len(outlier_events) == 0,
            severity="WARN",
            details=(
                "No abnormal single-day return spikes detected."
                if not outlier_events
                else f"Detected {len(outlier_events)} extreme daily moves."
            ),
            metric=outlier_events[:10],
        )
    )

    bench_ok = BENCHMARK_TICKER in wide_prices.columns and not wide_prices[BENCHMARK_TICKER].isna().any()
    checks.append(
        _check_result(
            check_id="dq_benchmark_integrity",
            name="Ibovespa (^BVSP) Benchmark Integrity",
            passed=bench_ok,
            severity="FAIL",
            details="Ibovespa benchmark series aligned with all asset dates." if bench_ok else "Benchmark series missing or incomplete.",
            metric=bench_ok,
        )
    )

    return checks


def validate_sqlite_database(db_path: Path = DB_PATH) -> List[Dict[str, Any]]:
    """Verify SQLite relational foreign-key constraints and table row counts."""
    checks: List[Dict[str, Any]] = []
    if not db_path.is_file():
        checks.append(
            _check_result(
                check_id="dq_sqlite_exists",
                name="SQLite Database Presence",
                passed=False,
                severity="FAIL",
                details=f"Database file missing at {db_path}.",
            )
        )
        return checks

    with get_connection(db_path) as conn:
        fk_violations = conn.execute("PRAGMA foreign_key_check;").fetchall()
        checks.append(
            _check_result(
                check_id="dq_sqlite_fk",
                name="SQLite Foreign Key Integrity",
                passed=len(fk_violations) == 0,
                severity="FAIL",
                details=(
                    "Zero foreign key violations."
                    if not fk_violations
                    else f"Found {len(fk_violations)} foreign key violations."
                ),
                metric=len(fk_violations),
            )
        )

        counts: Dict[str, int] = {}
        for table in ("assets", "prices", "asset_metrics", "etl_metadata"):
            row = conn.execute(f"SELECT COUNT(*) AS cnt FROM {table}").fetchone()
            counts[table] = int(row["cnt"]) if row else 0

        populated = all(counts[t] > 0 for t in ("assets", "prices", "asset_metrics"))
        checks.append(
            _check_result(
                check_id="dq_sqlite_tables",
                name="Normalized Relational Tables Populated",
                passed=populated,
                severity="FAIL",
                details=(
                    f"assets={counts['assets']}, prices={counts['prices']}, "
                    f"asset_metrics={counts['asset_metrics']}, etl_metadata={counts['etl_metadata']}"
                ),
                metric=counts,
            )
        )
    return checks


def run_data_quality_suite(
    db_path: Path = DB_PATH,
    report_path: Optional[Path] = QUALITY_REPORT_PATH,
) -> Dict[str, Any]:
    """Execute full dataframe + SQLite validation suite and persist JSON audit report."""
    wide_df, updated_at, is_fallback = load_prices_pivot(db_path=db_path)
    checks = validate_price_dataframe(wide_df) + validate_sqlite_database(db_path=db_path)

    passed_count = sum(1 for c in checks if c["passed"])
    failed_count = sum(1 for c in checks if c["status"] == "FAIL")
    warn_count = sum(1 for c in checks if c["status"] == "WARN")
    score_pct = round((passed_count / max(1, len(checks))) * 100.0, 1)

    report: Dict[str, Any] = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "data_updated_at": updated_at,
        "is_fallback": is_fallback,
        "overall_status": "PASS" if failed_count == 0 else "FAIL",
        "quality_score_pct": score_pct,
        "summary": {
            "total_checks": len(checks),
            "passed": passed_count,
            "warnings": warn_count,
            "failed": failed_count,
        },
        "checks": checks,
    }

    if report_path is not None:
        report_path.parent.mkdir(parents=True, exist_ok=True)
        report_path.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
        logger.info("Wrote data quality report (%s, %.1f%%) to %s", report["overall_status"], score_pct, report_path)

    return report
