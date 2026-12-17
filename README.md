# B3 Market & Portfolio Pulse

Python data engineering, SQL analytics, FastAPI, and Power BI Star-Schema platform for Brazilian B3 equities and FIIs (`PETR4.SA`, `VALE3.SA`, `ITUB4.SA`, `WEGE3.SA`, `MXRF11.SA`) benchmarked against the Ibovespa (`^BVSP`) and the official BCB Selic rate.

Live dashboard (GitHub Pages): https://hizzui.github.io/b3-market-pulse/

![Executive Overview](docs/screenshots/overview.png)

![Assets & Portfolio](docs/screenshots/assets.png)

![Monthly Returns](docs/screenshots/returns.png)

![Risk & Efficient Frontier](docs/screenshots/risk.png)

## Components

- `backend/etl.py` - Automated ETL pipeline extracting daily B3 prices and intraday quotes from Yahoo Finance plus the official Selic rate from Banco Central (BCB SGS 432), computing returns, MA20, and rolling 20-day volatility, and loading into SQLite, CSV, and JSON.
- `backend/database.py` - Normalized SQLite schema (`assets`, `prices`, `asset_metrics`, `etl_metadata`) with foreign-key enforcement and WAL mode.
- `sql/analytics_views.sql` - Analytical SQL views (`vw_pbi_asset_summary`, `vw_pbi_daily_performance`, `vw_pbi_asset_class_summary`, `vw_pbi_volatility_alerts`, `vw_pbi_monthly_returns`) ready for SQLite and BI tools.
- `backend/powerbi_export.py` - Exports a Power BI Star Schema (`data/powerbi/`: `dim_assets.csv`, `dim_calendar.csv`, `fact_daily_prices.csv`, `fact_asset_metrics.csv`, `dax_measures.dax`, `powerbi_model.json`).
- `backend/quant_analytics.py` - Pandas and NumPy quantitative engine computing Sharpe, Sortino, Max Drawdown, Calmar, Beta, Alpha vs Ibovespa, VaR/CVaR 95%, Pearson correlation matrix, Monte Carlo Markowitz frontier, and risk alerts.
- `backend/backtester.py` - Walk-forward rebalancing backtester comparing `buy_and_hold`, `monthly`, `quarterly`, and `risk_parity` strategies with configurable transaction costs in basis points.
- `backend/data_quality.py` - Automated data-quality validation suite checking ticker completeness, null/non-positive prices, monotonic dates, single-day outlier spikes, and SQLite foreign-key integrity.
- `backend/report_generator.py` - Generates a Markdown executive brief (`data/reports/b3_executive_summary.md`) combining risk scorecards, strategy backtests, correlations, and quality scores.
- `backend/api.py` - FastAPI service exposing market feeds, portfolio simulations, risk profiles, correlation matrix, efficient frontier, backtesting, allowlisted SQL views, Power BI model metadata, and data-quality reports.
- `backend/cli.py` - Command-line interface (`etl`, `risk`, `corr`, `backtest`, `sql`, `powerbi`, `quality`, `report`).
- `app.py` - Interactive Streamlit analytics app backed directly by SQLite and Pandas.
- `frontend/` - Lightweight React + TypeScript client consuming `data/b3_live.json` on GitHub Pages or the live FastAPI backend.
- `tests/` - Pytest suites covering ETL, SQL views, Power BI exports, quant analytics, backtester, data quality, CLI, and FastAPI endpoints.

## Usage

### Run the ETL pipeline and CLI

```bash
python -m backend.cli etl
python -m backend.cli risk --timeframe 1Y
python -m backend.cli backtest --strategy compare
python -m backend.cli sql vw_pbi_asset_summary --timeframe 1Y
python -m backend.cli powerbi
python -m backend.cli quality
python -m backend.cli report
```

### Start FastAPI or Streamlit

```bash
uvicorn backend.api:app --reload --port 8000
streamlit run app.py
```

### Run tests

```bash
pytest tests/ -v
```

## Notes

- `.github/workflows/daily_etl.yml` runs every 15 minutes during B3 trading hours (Mon-Fri, 13:00-21:45 UTC) and once after close (22:00 UTC), refreshing SQLite, Power BI CSVs, quality reports, and `data/b3_live.json`.
- `.github/workflows/ci.yml` runs the full `pytest` suite on every push and pull request.
- If Yahoo Finance or BCB APIs are unreachable, the ETL falls back to deterministic synthetic prices and marks `is_fallback: true` across SQLite, JSON, and API responses.
