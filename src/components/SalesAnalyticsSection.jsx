import { useMemo, useState } from 'react'

function formatCurrency(value, currencySymbol = '₹') {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) {
    return '—'
  }
  return `${currencySymbol}${Number(value).toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`
}

function formatNumber(value) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) {
    return '—'
  }
  return Number(value).toLocaleString('en-IN', {
    maximumFractionDigits: 2,
  })
}

function RevenueTrendChart({ data, mode }) {
  const chartWidth = 560
  const chartHeight = 200
  const padding = { top: 18, right: 20, bottom: 38, left: 64 }
  const innerWidth = chartWidth - padding.left - padding.right
  const innerHeight = chartHeight - padding.top - padding.bottom

  const values = data.map((item) => Number(item.revenue) || 0)
  const maxVal = Math.max(10, Math.max(...values) * 1.15)

  const getX = (index) => {
    if (data.length <= 1) return padding.left + innerWidth / 2
    return padding.left + (index / (data.length - 1)) * innerWidth
  }

  const getY = (val) => padding.top + innerHeight - (val / maxVal) * innerHeight

  const linePath = data
    .map((item, idx) => `${idx === 0 ? 'M' : 'L'} ${getX(idx)} ${getY(Number(item.revenue) || 0)}`)
    .join(' ')

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => maxVal * ratio)
  const labelStep = data.length > 8 ? Math.ceil(data.length / 6) : 1

  return (
    <div className="chart-wrapper">
      <svg
        viewBox={`0 0 ${chartWidth} ${chartHeight}`}
        className="trend-chart"
        role="img"
        aria-label={`${mode === 'weekly' ? 'Weekly' : 'Daily'} actual sales revenue trend`}
      >
        {yTicks.map((tick) => {
          const y = getY(tick)
          return (
            <g key={tick}>
              <line
                x1={padding.left}
                y1={y}
                x2={chartWidth - padding.right}
                y2={y}
                stroke="#E8E6F3"
                strokeDasharray="4 4"
              />
              <text
                x={padding.left - 8}
                y={y + 4}
                textAnchor="end"
                className="chart-axis-text"
              >
                {Math.round(tick).toLocaleString('en-IN')}
              </text>
            </g>
          )
        })}

        <path
          d={linePath}
          fill="none"
          stroke="#7C3AED"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {data.map((item, idx) => {
          const label =
            mode === 'weekly'
              ? item.week_label
              : new Date(`${item.date}T00:00:00`).toLocaleDateString('en-IN', {
                  day: 'numeric',
                  month: 'short',
                })
          const showLabel = idx % labelStep === 0 || idx === data.length - 1

          return (
            <g key={mode === 'weekly' ? item.week_start : item.date}>
              <circle
                cx={getX(idx)}
                cy={getY(Number(item.revenue) || 0)}
                r={4}
                fill="#FFFFFF"
                stroke="#7C3AED"
                strokeWidth="2.5"
              />
              {showLabel && (
                <text
                  x={getX(idx)}
                  y={chartHeight - 10}
                  textAnchor="middle"
                  className="chart-axis-text"
                >
                  {label}
                </text>
              )}
            </g>
          )
        })}
      </svg>
    </div>
  )
}

export default function SalesAnalyticsSection({
  analytics = null,
  loading = false,
  error = '',
  isViewingUploaded = false,
  currencySymbol = '₹',
}) {
  const [trendMode, setTrendMode] = useState('daily')

  const activeTrends = useMemo(() => {
    if (!analytics) return []
    return trendMode === 'weekly'
      ? analytics.weekly_trends || []
      : analytics.daily_trends || []
  }, [analytics, trendMode])

  if (!isViewingUploaded) {
    return (
      <section className="panel-card analytics-panel" aria-labelledby="analytics-heading">
        <div className="panel-card__header">
          <div>
            <h2 id="analytics-heading" className="panel-card__title">
              Real Sales Analytics
            </h2>
            <p className="panel-card__subtitle">
              Calculated strictly from actual uploaded CSV records (not forecast
              predictions).
            </p>
          </div>
          <span className="demo-badge">Requires Uploaded CSV</span>
        </div>
        <div className="recommendations-empty" role="status">
          <p className="recommendations-empty__title">
            Switch to an uploaded CSV dataset to view real sales analytics.
          </p>
          <p className="recommendations-empty__text">
            Upload a CSV or click <strong>Analyze</strong> on a previously
            uploaded dataset below to calculate actual revenue, units sold,
            average selling price, product share, and daily/weekly trends.
          </p>
        </div>
      </section>
    )
  }

  if (loading) {
    return (
      <section className="panel-card analytics-panel" aria-labelledby="analytics-heading">
        <h2 id="analytics-heading" className="panel-card__title">
          Real Sales Analytics
        </h2>
        <p className="panel-card__subtitle">Calculating metrics from uploaded sales records...</p>
      </section>
    )
  }

  if (error) {
    return (
      <section className="panel-card analytics-panel" aria-labelledby="analytics-heading">
        <h2 id="analytics-heading" className="panel-card__title">
          Real Sales Analytics
        </h2>
        <div className="upload-alert upload-alert--error" role="alert">
          {error}
        </div>
      </section>
    )
  }

  if (!analytics || !analytics.summary) {
    return null
  }

  const {
    summary,
    cost_profit_coverage: costCoverage,
    products = [],
    best_performers: best = {},
    lowest_performers: lowest = {},
    category_breakdown: categories = [],
    unavailable_metrics: unavailable = [],
  } = analytics

  const maxProductRevenue = Math.max(1, ...products.map((p) => Number(p.revenue) || 0))

  return (
    <section className="panel-card analytics-panel" aria-labelledby="analytics-heading">
      <div className="panel-card__header analytics-panel__header">
        <div>
          <h2 id="analytics-heading" className="panel-card__title">
            Real Sales Analytics
          </h2>
          <p className="panel-card__subtitle">
            Actual historical metrics from{' '}
            <strong>{analytics.metadata?.original_filename || 'uploaded dataset'}</strong>{' '}
            ({summary.date_range.start} to {summary.date_range.end}).
          </p>
        </div>

        <div className="timeframe-switch" role="tablist" aria-label="Sales trend grouping">
          <button
            type="button"
            role="tab"
            aria-selected={trendMode === 'daily'}
            className={`timeframe-btn${trendMode === 'daily' ? ' is-active' : ''}`}
            onClick={() => setTrendMode('daily')}
          >
            Daily
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={trendMode === 'weekly'}
            className={`timeframe-btn${trendMode === 'weekly' ? ' is-active' : ''}`}
            onClick={() => setTrendMode('weekly')}
          >
            Weekly
          </button>
        </div>
      </div>

      <div className="analytics-kpi-grid">
        <article className="kpi-card">
          <div className="kpi-card__header">
            <span className="kpi-card__label">Total Sales Revenue</span>
            <span className="kpi-card__pill">Actual</span>
          </div>
          <div className="kpi-card__value">{formatCurrency(summary.total_revenue, currencySymbol)}</div>
          <p className="kpi-card__subtitle">
            Avg {formatCurrency(summary.avg_daily_revenue, currencySymbol)} / active day
          </p>
        </article>

        <article className="kpi-card">
          <div className="kpi-card__header">
            <span className="kpi-card__label">Total Units Sold</span>
            <span className="kpi-card__pill">{summary.unique_days} Days</span>
          </div>
          <div className="kpi-card__value">{formatNumber(summary.total_units_sold)}</div>
          <p className="kpi-card__subtitle">
            {summary.total_rows} historical record{summary.total_rows === 1 ? '' : 's'}
          </p>
        </article>

        <article className="kpi-card">
          <div className="kpi-card__header">
            <span className="kpi-card__label">Avg Selling Price</span>
            <span className="kpi-card__pill">Weighted</span>
          </div>
          <div className="kpi-card__value">
            {formatCurrency(summary.average_selling_price, currencySymbol)}
          </div>
          <p className="kpi-card__subtitle">Total revenue ÷ total units sold</p>
        </article>

        <article className="kpi-card">
          <div className="kpi-card__header">
            <span className="kpi-card__label">Gross Profit</span>
            <span className="kpi-card__pill">
              {costCoverage?.rows_with_cost > 0
                ? costCoverage.is_complete
                  ? 'Full Cost'
                  : 'Partial'
                : 'No Cost'}
            </span>
          </div>
          <div className="kpi-card__value">
            {summary.total_gross_profit !== null
              ? formatCurrency(summary.total_gross_profit, currencySymbol)
              : 'Unavailable'}
          </div>
          <p className="kpi-card__subtitle">
            {summary.gross_margin_pct !== null
              ? `Margin: ${summary.gross_margin_pct.toFixed(1)}% (cost: ${formatCurrency(summary.total_cost, currencySymbol)})`
              : 'Add optional Cost_Price to calculate'}
          </p>
        </article>
      </div>

      <div className="analytics-content-grid">
        <div className="analytics-card">
          <div className="panel-card__header">
            <div>
              <h3 className="analytics-card__title">
                {trendMode === 'weekly' ? 'Weekly' : 'Daily'} Revenue Trend
              </h3>
              <p className="panel-card__subtitle">
                Actual sales revenue grouped by {trendMode === 'weekly' ? 'week (Mon–Sun)' : 'date'}
              </p>
            </div>
          </div>

          {activeTrends.length > 0 ? (
            <RevenueTrendChart data={activeTrends} mode={trendMode} />
          ) : (
            <p className="upload-history__empty">No trend data available.</p>
          )}
        </div>

        <div className="analytics-card">
          <h3 className="analytics-card__title">Best &amp; Lowest Performers</h3>
          <div className="analytics-highlight-list">
            <div className="analytics-highlight analytics-highlight--best">
              <span className="analytics-highlight__label">Top Revenue Product</span>
              <span className="analytics-highlight__name">
                {best.by_revenue?.product || '—'}
              </span>
              <span className="analytics-highlight__meta">
                {best.by_revenue
                  ? `${formatCurrency(best.by_revenue.revenue, currencySymbol)} (${best.by_revenue.revenue_share_pct}% share) · ${formatNumber(best.by_revenue.units_sold)} units`
                  : 'Not available'}
              </span>
            </div>

            <div className="analytics-highlight analytics-highlight--low">
              <span className="analytics-highlight__label">Lowest Revenue Product</span>
              <span className="analytics-highlight__name">
                {lowest.by_revenue?.product || 'Not applicable'}
              </span>
              <span className="analytics-highlight__meta">
                {lowest.by_revenue
                  ? `${formatCurrency(lowest.by_revenue.revenue, currencySymbol)} (${lowest.by_revenue.revenue_share_pct}% share) · ${formatNumber(lowest.by_revenue.units_sold)} units`
                  : 'Requires at least 2 products to compare'}
              </span>
            </div>
          </div>

          {categories.length > 0 && (
            <div className="analytics-categories">
              <h4 className="analytics-categories__title">Category Revenue Share</h4>
              {categories.map((cat) => (
                <div key={cat.category} className="analytics-cat-row">
                  <span>
                    {cat.category} ({cat.products_count})
                  </span>
                  <strong>
                    {formatCurrency(cat.revenue, currencySymbol)} · {cat.revenue_share_pct}%
                  </strong>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="analytics-card analytics-table-card">
        <h3 className="analytics-card__title">Product-Wise Performance</h3>
        <div className="upload-table-wrap">
          <table className="upload-preview-table">
            <thead>
              <tr>
                <th>Product</th>
                <th>Units Sold</th>
                <th>Revenue</th>
                <th>Revenue Share</th>
                <th>Avg Price</th>
                <th>Cost</th>
                <th>Gross Profit</th>
                <th>Margin</th>
              </tr>
            </thead>
            <tbody>
              {products.map((item) => (
                <tr key={item.product}>
                  <td>
                    <strong>{item.product}</strong>
                  </td>
                  <td>{formatNumber(item.units_sold)}</td>
                  <td>
                    <div>{formatCurrency(item.revenue, currencySymbol)}</div>
                    <div className="analytics-inline-bar" aria-hidden="true">
                      <div
                        className="analytics-inline-bar__fill"
                        style={{
                          width: `${((Number(item.revenue) || 0) / maxProductRevenue) * 100}%`,
                        }}
                      />
                    </div>
                  </td>
                  <td>{item.revenue_share_pct}%</td>
                  <td>{formatCurrency(item.avg_selling_price, currencySymbol)}</td>
                  <td>{formatCurrency(item.total_cost, currencySymbol)}</td>
                  <td>{formatCurrency(item.gross_profit, currencySymbol)}</td>
                  <td>
                    {item.gross_margin_pct !== null ? `${item.gross_margin_pct}%` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {unavailable.length > 0 && (
        <div className="upload-alert upload-alert--warning analytics-unavailable" role="note">
          <strong>Unavailable / Partial Metrics:</strong>
          <ul className="analytics-unavailable__list">
            {unavailable.map((item) => (
              <li key={item.metric}>
                <strong>{item.metric}:</strong> {item.reason}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
