# b3-market-pulse

B3 market analytics dashboard and automated ETL pipeline tracking Brazilian equities and FIIs (`PETR4.SA`, `VALE3.SA`, `ITUB4.SA`, `WEGE3.SA`, `MXRF11.SA`) against the Ibovespa (`^BVSP`) benchmark and the official BCB Selic rate.

Live dashboard: https://hizzui.github.io/b3-market-pulse/

- `frontend/` — React 19 + TypeScript + Vite executive dashboard (portfolio simulation, Markowitz efficient frontier, monthly returns heatmap, risk/VaR, market alerts, CSV export) that syncs live data from `data/b3_live.json` or the FastAPI service.
- `backend/etl.py` — ETL pipeline pulling 1Y daily closes and intraday B3 quotes via Yahoo Finance plus the official Selic rate from Banco Central (`BCB SGS 432`), writing SQLite (`data/market_data.db`), CSVs, and `data/b3_live.json`.
- `backend/api.py` — FastAPI service exposing `/api/v1/live` (60s-cached real-time B3 snapshot), `/api/v1/prices`, `/api/v1/metrics`, `/api/v1/portfolio/analytics`, and `/api/v1/etl/refresh`.
- `app.py` — Legacy Streamlit dashboard backed by `data/market_data.db`.
- `.github/workflows/daily_etl.yml` — Runs every 15 minutes during B3 trading hours (Mon–Fri, 10:00–18:45 BRT) and after close to refresh `data/b3_live.json` and SQLite/CSV artifacts.
- `.github/workflows/deploy_pages.yml` — Builds `frontend/` and deploys it to GitHub Pages.

## Screenshots

### Overview — Portfolio vs Ibovespa
![B3 Market Overview](./docs/screenshots/overview.png)

### Assets & Weight Simulator
![Assets and Portfolio Simulator](./docs/screenshots/assets.png)

### Monthly Returns Heatmap & Correlation
![Monthly Returns Matrix](./docs/screenshots/returns.png)

### Risk, CAPM & Efficient Frontier
![Risk and Efficient Frontier](./docs/screenshots/risk.png)

## Usage

### Backend & ETL (Python)

```bash
pip install -r requirements.txt

# Refresh local SQLite, CSVs, and data/b3_live.json
python -m backend.etl

# Run FastAPI live server (http://127.0.0.1:8000/docs)
uvicorn backend.api:app --reload --port 8000

# Run tests
python -m pytest tests/ -v
```

### Frontend (React / Vite)

```bash
cd frontend
npm install
npm run dev
```

To point the frontend at a local FastAPI instance instead of the GitHub Actions JSON feed:

```bash
VITE_API_URL=http://127.0.0.1:8000 npm run dev
```

## Notes

- On GitHub Pages, the dashboard reads `data/b3_live.json` directly from the repository (`raw.githubusercontent.com`) and polls every 60 seconds, so 15-minute ETL updates appear without rebuilding the frontend.
- GitHub Actions scheduled cron runs have a small platform jitter (typically 1–5 minutes).
- If Yahoo Finance is unreachable, the ETL falls back to a deterministic offline dataset and marks `is_fallback: true` in the payload.
