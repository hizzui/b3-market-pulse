-- =============================================================================
-- B3 Market & Portfolio Pulse — Analytical SQL Views (SQLite / Power BI Ready)
-- =============================================================================
-- Provides star-schema consumption views directly on top of the normalized
-- relational tables (`assets`, `prices`, `asset_metrics`, `etl_metadata`).

DROP VIEW IF EXISTS vw_pbi_asset_summary;
CREATE VIEW vw_pbi_asset_summary AS
SELECT
    a.ticker,
    a.asset_name,
    a.asset_type,
    m.timeframe,
    ROUND(m.current_price, 2) AS current_price,
    ROUND(m.period_return_pct, 2) AS period_return_pct,
    ROUND(m.ma_20, 2) AS ma_20,
    ROUND(((m.current_price - m.ma_20) / NULLIF(m.ma_20, 0)) * 100.0, 2) AS distance_to_ma20_pct,
    ROUND(m.annualized_volatility_pct, 2) AS annualized_volatility_pct,
    ROUND(m.min_price, 2) AS period_min_price,
    ROUND(m.max_price, 2) AS period_max_price,
    ROUND(((m.current_price - m.max_price) / NULLIF(m.max_price, 0)) * 100.0, 2) AS drawdown_from_peak_pct,
    CASE
        WHEN m.annualized_volatility_pct > 0
        THEN ROUND(m.period_return_pct / m.annualized_volatility_pct, 3)
        ELSE 0.0
    END AS return_to_vol_ratio,
    m.observations,
    m.is_fallback,
    m.updated_at
FROM asset_metrics AS m
INNER JOIN assets AS a ON a.ticker = m.ticker;

DROP VIEW IF EXISTS vw_pbi_daily_performance;
CREATE VIEW vw_pbi_daily_performance AS
SELECT
    p.date,
    SUBSTR(p.date, 1, 4) AS year,
    SUBSTR(p.date, 1, 7) AS year_month,
    p.ticker,
    a.asset_name,
    a.asset_type,
    ROUND(p.close_price, 2) AS close_price,
    ROUND(COALESCE(p.daily_return, 0.0) * 100.0, 4) AS daily_return_pct,
    ROUND(p.ma_20, 2) AS ma_20,
    ROUND(COALESCE(p.volatility_20d, 0.0) * 100.0, 2) AS rolling_vol_20d_pct,
    ROUND(COALESCE(b.daily_return, 0.0) * 100.0, 4) AS ibov_daily_return_pct,
    ROUND((COALESCE(p.daily_return, 0.0) - COALESCE(b.daily_return, 0.0)) * 100.0, 4) AS excess_return_vs_ibov_pct
FROM prices AS p
INNER JOIN assets AS a ON a.ticker = p.ticker
LEFT JOIN prices AS b
    ON b.date = p.date
   AND b.ticker = '^BVSP'
WHERE p.ticker <> '^BVSP';

DROP VIEW IF EXISTS vw_pbi_asset_class_summary;
CREATE VIEW vw_pbi_asset_class_summary AS
SELECT
    a.asset_type,
    m.timeframe,
    COUNT(DISTINCT a.ticker) AS asset_count,
    ROUND(AVG(m.period_return_pct), 2) AS avg_return_pct,
    ROUND(MIN(m.period_return_pct), 2) AS min_return_pct,
    ROUND(MAX(m.period_return_pct), 2) AS max_return_pct,
    ROUND(AVG(m.annualized_volatility_pct), 2) AS avg_volatility_pct
FROM asset_metrics AS m
INNER JOIN assets AS a ON a.ticker = m.ticker
WHERE a.ticker <> '^BVSP'
GROUP BY a.asset_type, m.timeframe;

DROP VIEW IF EXISTS vw_pbi_volatility_alerts;
CREATE VIEW vw_pbi_volatility_alerts AS
SELECT
    s.ticker,
    s.asset_name,
    s.asset_type,
    s.current_price,
    s.ma_20,
    s.distance_to_ma20_pct,
    s.annualized_volatility_pct,
    s.drawdown_from_peak_pct,
    CASE
        WHEN s.drawdown_from_peak_pct <= -15.0 THEN 'CRITICAL_DRAWDOWN'
        WHEN s.annualized_volatility_pct >= 32.0 THEN 'HIGH_VOLATILITY'
        WHEN s.distance_to_ma20_pct <= -5.0 THEN 'BELOW_MA20_TREND'
        WHEN s.distance_to_ma20_pct >= 5.0 THEN 'MOMENTUM_BREAKOUT'
        ELSE 'NORMAL'
    END AS alert_signal
FROM vw_pbi_asset_summary AS s
WHERE s.timeframe = '1Y'
  AND s.ticker <> '^BVSP';

DROP VIEW IF EXISTS vw_pbi_monthly_returns;
CREATE VIEW vw_pbi_monthly_returns AS
WITH monthly_bounds AS (
    SELECT
        ticker,
        SUBSTR(date, 1, 7) AS year_month,
        MIN(date) AS first_date,
        MAX(date) AS last_date,
        COUNT(*) AS trading_days
    FROM prices
    GROUP BY ticker, SUBSTR(date, 1, 7)
)
SELECT
    mb.year_month,
    mb.ticker,
    a.asset_name,
    mb.trading_days,
    ROUND(p_start.close_price, 2) AS month_open_price,
    ROUND(p_end.close_price, 2) AS month_close_price,
    ROUND(((p_end.close_price / NULLIF(p_start.close_price, 0)) - 1.0) * 100.0, 2) AS monthly_return_pct
FROM monthly_bounds AS mb
INNER JOIN assets AS a ON a.ticker = mb.ticker
INNER JOIN prices AS p_start ON p_start.ticker = mb.ticker AND p_start.date = mb.first_date
INNER JOIN prices AS p_end ON p_end.ticker = mb.ticker AND p_end.date = mb.last_date
ORDER BY mb.year_month DESC, mb.ticker ASC;
