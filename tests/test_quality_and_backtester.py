"""
Unit and Integration Tests for Data Quality Validation, Rebalancing Backtester,
Executive Report Generator, and FastAPI Backtest/Quality Endpoints.
"""

from __future__ import annotations

from pathlib import Path

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from backend.api import app
from backend.backtester import compare_all_strategies, run_rebalance_backtest
from backend.data_quality import (
    run_data_quality_suite,
    validate_price_dataframe,
)
from backend.etl import generate_fallback_prices, run_etl_pipeline
from backend.report_generator import generate_executive_markdown


def test_data_quality_passes_clean_data_and_catches_outliers() -> None:
    prices = generate_fallback_prices(periods=120, seed=42)
    checks = validate_price_dataframe(prices)
    assert all(c["passed"] for c in checks)

    corrupted = prices.copy()
    corrupted.iloc[10, 0] = corrupted.iloc[9, 0] * 1.45  # +45% single-day spike
    corrupted.iloc[15, 1] = -5.0  # negative price
    bad_checks = {c["id"]: c for c in validate_price_dataframe(corrupted)}
    assert bad_checks["dq_return_outliers"]["passed"] is False
    assert bad_checks["dq_positive_prices"]["passed"] is False


def test_data_quality_suite_on_sqlite_db(tmp_path: Path) -> None:
    db_path = tmp_path / "dq_test.db"
    run_etl_pipeline(
        db_path=db_path,
        prices_csv_path=tmp_path / "prices.csv",
        metrics_csv_path=tmp_path / "metrics.csv",
        force_fallback=True,
    )
    report_file = tmp_path / "dq_report.json"
    report = run_data_quality_suite(db_path=db_path, report_path=report_file)
    assert report["overall_status"] == "PASS"
    assert report["quality_score_pct"] >= 85.0
    assert report_file.is_file()


def test_rebalance_backtester_and_strategy_comparison() -> None:
    prices = generate_fallback_prices(periods=252, seed=42)
    res = run_rebalance_backtest(
        wide_prices=prices,
        timeframe="1Y",
        strategy="monthly",
        initial_capital=100_000.0,
        transaction_cost_bps=10.0,
    )
    assert res["strategy"] == "monthly"
    assert res["rebalance_events"] >= 10
    assert res["transaction_costs_brl"] > 0
    assert len(res["equity_curve"]) == res["trading_days"]
    assert 99.0 <= sum(res["ending_weights_pct"].values()) <= 101.0

    comp = compare_all_strategies(prices, timeframe="1Y")
    assert len(comp["comparison"]) == 4
    assert comp["best_strategy"] in {"buy_and_hold", "monthly", "quarterly", "risk_parity"}

    with pytest.raises(ValueError):
        run_rebalance_backtest(prices, strategy="invalid_mode")


def test_executive_markdown_report_generation(tmp_path: Path) -> None:
    db_path = tmp_path / "rep_test.db"
    run_etl_pipeline(
        db_path=db_path,
        prices_csv_path=tmp_path / "prices.csv",
        metrics_csv_path=tmp_path / "metrics.csv",
        force_fallback=True,
    )
    out_md = tmp_path / "summary.md"
    info = generate_executive_markdown(db_path=db_path, timeframe="1Y", output_path=out_md)
    assert out_md.is_file()
    content = out_md.read_text(encoding="utf-8")
    assert "Asset Risk & Return Scorecard" in content
    assert "Rebalancing Strategy Backtest" in content
    assert info["quality_score_pct"] >= 85.0


def test_fastapi_backtest_and_quality_routes(
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
) -> None:
    db_path = tmp_path / "api_bt.db"
    run_etl_pipeline(
        db_path=db_path,
        prices_csv_path=tmp_path / "prices.csv",
        metrics_csv_path=tmp_path / "metrics.csv",
        force_fallback=True,
    )
    monkeypatch.setenv("B3_DB_PATH", str(db_path))

    client = TestClient(app)

    dq_resp = client.get("/api/v1/quality/report")
    assert dq_resp.status_code == 200
    assert dq_resp.json()["overall_status"] == "PASS"

    bt_resp = client.get("/api/v1/analytics/backtest?strategy=risk_parity&timeframe=1Y")
    assert bt_resp.status_code == 200
    assert bt_resp.json()["strategy"] == "risk_parity"
    assert len(bt_resp.json()["equity_curve"]) > 100

    cmp_resp = client.get("/api/v1/analytics/backtest/compare?timeframe=1Y")
    assert cmp_resp.status_code == 200
    assert len(cmp_resp.json()["comparison"]) == 4


def test_python_cli_commands(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    from backend.cli import main as cli_main

    db_path = tmp_path / "cli_market.db"
    assert cli_main(["--db-path", str(db_path), "etl", "--offline"]) == 0
    assert cli_main(["--db-path", str(db_path), "--json", "risk", "--timeframe", "1Y"]) == 0
    assert cli_main(["--db-path", str(db_path), "backtest", "--strategy", "compare"]) == 0
    assert cli_main(["--db-path", str(db_path), "sql", "vw_pbi_asset_summary", "--limit", "5"]) == 0
    assert cli_main(["--db-path", str(db_path), "quality", "--no-write"]) == 0
    captured = capsys.readouterr().out
    assert "DATA QUALITY PASS" in captured
