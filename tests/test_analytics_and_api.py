"""
Unit and Integration Tests for Quantitative Analytics, SQL Views, Power BI Export, and FastAPI
"""

from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend.api import app
from backend.etl import generate_fallback_prices, run_etl_pipeline
from backend.powerbi_export import (
    ALLOWED_SQL_VIEWS,
    apply_sql_views,
    export_powerbi_star_schema,
    query_sql_view,
)
from backend.quant_analytics import (
    compute_asset_risk_profiles,
    compute_correlation_matrix,
    detect_market_alerts,
    simulate_efficient_frontier,
)


def test_quant_risk_profiles_and_metrics() -> None:
    prices = generate_fallback_prices(periods=252, seed=42)
    report = compute_asset_risk_profiles(prices, timeframe="1Y", selic_annual_pct=13.75)

    assert report["timeframe"] == "1Y"
    assert len(report["assets"]) == 5

    for asset in report["assets"]:
        assert asset["current_price"] > 0
        assert asset["annualized_volatility_pct"] > 0
        assert asset["max_drawdown_pct"] <= 0
        assert asset["cvar_95_daily_pct"] <= asset["var_95_daily_pct"]
        assert 0.0 <= asset["win_rate_pct"] <= 100.0


def test_correlation_matrix_symmetry_and_bounds() -> None:
    prices = generate_fallback_prices(periods=252, seed=7)
    corr = compute_correlation_matrix(prices, timeframe="1Y")

    n = len(corr["tickers"])
    assert n == 6
    matrix = corr["matrix"]
    assert len(matrix) == n
    for i in range(n):
        assert matrix[i][i] == pytest.approx(1.0, abs=1e-3)
        for j in range(n):
            assert -1.0 <= matrix[i][j] <= 1.0
            assert matrix[i][j] == pytest.approx(matrix[j][i], abs=1e-3)

    assert len(corr["pairs"]) == (n * (n - 1)) // 2


def test_efficient_frontier_allocations_sum_to_100() -> None:
    prices = generate_fallback_prices(periods=252, seed=11)
    frontier = simulate_efficient_frontier(prices, timeframe="1Y", simulations=300, seed=11)

    assert frontier["simulations"] == 300
    assert len(frontier["points"]) > 100
    for key in ("equal_weight", "max_sharpe", "min_volatility", "risk_parity"):
        portfolio = frontier[key]
        assert portfolio is not None
        assert portfolio["volatility_pct"] > 0
        weight_sum = sum(portfolio["weights"].values())
        assert 99.0 <= weight_sum <= 101.0


def test_market_alerts_structure() -> None:
    prices = generate_fallback_prices(periods=252, seed=99)
    alerts = detect_market_alerts(prices, timeframe="1Y")
    assert isinstance(alerts, list)
    for alert in alerts:
        assert alert["severity"] in {"HIGH", "MEDIUM", "INFO"}
        assert alert["ticker"].endswith(".SA")
        assert alert["message"]


def test_sql_views_and_powerbi_star_schema(tmp_path: Path) -> None:
    db_path = tmp_path / "market_test.db"
    summary = run_etl_pipeline(
        db_path=db_path,
        prices_csv_path=tmp_path / "prices.csv",
        metrics_csv_path=tmp_path / "metrics.csv",
        force_fallback=True,
    )
    assert summary["status"] == "success"

    views = apply_sql_views(db_path=db_path)
    for expected in ALLOWED_SQL_VIEWS:
        assert expected in views
        rows = query_sql_view(expected, db_path=db_path, limit=25)
        assert len(rows) > 0

    with pytest.raises(ValueError):
        query_sql_view("vw_nonexistent", db_path=db_path)

    pbi_dir = tmp_path / "powerbi_out"
    model = export_powerbi_star_schema(db_path=db_path, out_dir=pbi_dir)
    assert model["schema"] == "star_schema_v1"
    for fname in (
        "dim_assets.csv",
        "dim_calendar.csv",
        "fact_daily_prices.csv",
        "fact_asset_metrics.csv",
        "dax_measures.dax",
        "powerbi_model.json",
    ):
        assert (pbi_dir / fname).is_file()


def test_fastapi_quant_sql_and_powerbi_endpoints(
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
) -> None:
    db_path = tmp_path / "api_market.db"
    run_etl_pipeline(
        db_path=db_path,
        prices_csv_path=tmp_path / "prices.csv",
        metrics_csv_path=tmp_path / "metrics.csv",
        force_fallback=True,
    )
    monkeypatch.setenv("B3_DB_PATH", str(db_path))

    client = TestClient(app)

    r_risk = client.get("/api/v1/analytics/risk-profile?timeframe=1Y")
    assert r_risk.status_code == 200
    assert len(r_risk.json()["assets"]) == 5

    r_corr = client.get("/api/v1/analytics/correlation?timeframe=1Y")
    assert r_corr.status_code == 200
    assert len(r_corr.json()["tickers"]) == 6

    r_front = client.get("/api/v1/analytics/frontier?timeframe=1Y&simulations=200")
    assert r_front.status_code == 200
    assert r_front.json()["max_sharpe"]["sharpe"] is not None

    r_alerts = client.get("/api/v1/analytics/alerts?timeframe=1Y")
    assert r_alerts.status_code == 200
    assert "alerts" in r_alerts.json()

    r_views = client.get("/api/v1/sql/views")
    assert r_views.status_code == 200
    assert len(r_views.json()["views"]) == len(ALLOWED_SQL_VIEWS)

    r_view_data = client.get("/api/v1/sql/views/vw_pbi_asset_summary?timeframe=1Y")
    assert r_view_data.status_code == 200
    assert r_view_data.json()["row_count"] >= 5

    assert client.get("/api/v1/sql/views/unknown_view").status_code == 404

    r_pbi = client.get("/api/v1/powerbi/model")
    assert r_pbi.status_code == 200
    assert "dim_assets" in r_pbi.json()["tables"]
