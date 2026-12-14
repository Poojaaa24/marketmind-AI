import { useState } from 'react'
import { DASHBOARD_TIMEFRAMES } from '../data/demoData'

function SalesTrendChart({ data }) {
  const [hoveredIndex, setHoveredIndex] = useState(null)

  const chartWidth = 560
  const chartHeight = 230
  const padding = { top: 24, right: 24, bottom: 36, left: 52 }
  const innerWidth = chartWidth - padding.left - padding.right
  const innerHeight = chartHeight - padding.top - padding.bottom

  const maxVal = 12000
  const minVal = 4000

  const getX = (index) => {
    if (data.length <= 1) return padding.left + innerWidth / 2
    return padding.left + (index / (data.length - 1)) * innerWidth
  }

  const getY = (value) => {
    const ratio = (value - minVal) / (maxVal - minVal)
    return padding.top + innerHeight - ratio * innerHeight
  }

  const salesPoints = data.map((item, index) => ({
    x: getX(index),
    y: getY(item.sales),
    ...item,
  }))

  const forecastPoints = data.map((item, index) => ({
    x: getX(index),
    y: getY(item.forecast),
  }))

  const salesLinePath = salesPoints
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x} ${pt.y}`)
    .join(' ')

  const forecastLinePath = forecastPoints
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x} ${pt.y}`)
    .join(' ')

  const areaPath = `${salesLinePath} L ${salesPoints[salesPoints.length - 1].x} ${
    padding.top + innerHeight
  } L ${salesPoints[0].x} ${padding.top + innerHeight} Z`

  const yTicks = [4000, 6000, 8000, 10000, 12000]

  return (
    <div className="chart-wrapper">
      <svg
        viewBox={`0 0 ${chartWidth} ${chartHeight}`}
        className="trend-chart"
        role="img"
        aria-label="Sample sales trend and demand forecast line chart"
      >
        <defs>
          <linearGradient id="salesAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#6366F1" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#6366F1" stopOpacity="0.01" />
          </linearGradient>
          <linearGradient id="salesStrokeGrad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#4F46E5" />
            <stop offset="60%" stopColor="#7C3AED" />
            <stop offset="100%" stopColor="#2563EB" />
          </linearGradient>
        </defs>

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
                x={padding.left - 10}
                y={y + 4}
                textAnchor="end"
                className="chart-axis-text"
              >
                ${tick / 1000}k
              </text>
            </g>
          )
        })}

        <path d={areaPath} fill="url(#salesAreaGrad)" />

        <path
          d={forecastLinePath}
          fill="none"
          stroke="#94A3B8"
          strokeWidth="2"
          strokeDasharray="5 5"
          strokeLinecap="round"
        />

        <path
          d={salesLinePath}
          fill="none"
          stroke="url(#salesStrokeGrad)"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {salesPoints.map((pt, index) => {
          const isHovered = hoveredIndex === index
          return (
            <g
              key={pt.month}
              className="chart-point-group"
              onMouseEnter={() => setHoveredIndex(index)}
              onMouseLeave={() => setHoveredIndex(null)}
            >
              <circle
                cx={pt.x}
                cy={pt.y}
                r={isHovered ? 7 : 5}
                fill="#FFFFFF"
                stroke="#4F46E5"
                strokeWidth="3"
              />
              <circle
                cx={pt.x}
                cy={pt.y}
                r="18"
                fill="transparent"
                style={{ cursor: 'pointer' }}
              />
              <text
                x={pt.x}
                y={chartHeight - 10}
                textAnchor="middle"
                className="chart-axis-text"
              >
                {pt.month}
              </text>

              {isHovered && (
                <g transform={`translate(${Math.min(Math.max(pt.x - 58, 8), chartWidth - 124)}, ${Math.max(pt.y - 54, 6)})`}>
                  <rect
                    width="116"
                    height="42"
                    rx="8"
                    fill="#0F172A"
                  />
                  <text x="58" y="17" textAnchor="middle" fill="#CBD5E1" fontSize="10.5">
                    {pt.month} (Demo)
                  </text>
                  <text x="58" y="33" textAnchor="middle" fill="#FFFFFF" fontSize="12" fontWeight="700">
                    ${pt.sales.toLocaleString()}
                  </text>
                </g>
              )}
            </g>
          )
        })}
      </svg>
    </div>
  )
}

export default function DashboardPreview() {
  const [timeframe, setTimeframe] = useState('6m')
  const currentData = DASHBOARD_TIMEFRAMES[timeframe]

  return (
    <section id="dashboard" className="dashboard-section">
      <div className="container">
        <div className="dashboard-shell">
          <div className="dashboard-shell__topbar">
            <div className="dashboard-shell__window-dots" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>

            <div className="dashboard-shell__title-group">
              <span className="dashboard-shell__title">MarketMind AI Workspace</span>
              <span className="demo-badge">Sample Demonstration Data</span>
            </div>

            <div className="timeframe-switch" role="group" aria-label="Select demonstration timeframe">
              <button
                type="button"
                className={`timeframe-btn ${timeframe === '6m' ? 'is-active' : ''}`}
                onClick={() => setTimeframe('6m')}
              >
                6 Months
              </button>
              <button
                type="button"
                className={`timeframe-btn ${timeframe === '3m' ? 'is-active' : ''}`}
                onClick={() => setTimeframe('3m')}
              >
                3 Months
              </button>
            </div>
          </div>

          <div className="dashboard-kpi-grid">
            {currentData.kpis.map((kpi) => (
              <article key={kpi.id} className="kpi-card">
                <div className="kpi-card__header">
                  <span className="kpi-card__label">{kpi.label}</span>
                  <span className="kpi-card__pill">{kpi.change}</span>
                </div>
                <div className="kpi-card__value">{kpi.value}</div>
                <p className="kpi-card__subtitle">{kpi.subtitle}</p>
              </article>
            ))}
          </div>

          <div className="dashboard-content-grid">
            <article className="panel-card panel-card--chart">
              <div className="panel-card__header">
                <div>
                  <h2 className="panel-card__title">Sales Trend &amp; Demand Forecast</h2>
                  <p className="panel-card__subtitle">
                    Illustrative monthly sales compared with projected demand ({currentData.label})
                  </p>
                </div>
                <div className="chart-legend">
                  <span className="legend-item">
                    <span className="legend-swatch legend-swatch--solid" />
                    Sample Sales
                  </span>
                  <span className="legend-item">
                    <span className="legend-swatch legend-swatch--dashed" />
                    Demo Forecast
                  </span>
                </div>
              </div>

              <SalesTrendChart data={currentData.trend} />
            </article>

            <article className="panel-card panel-card--products">
              <div className="panel-card__header">
                <div>
                  <h2 className="panel-card__title">Top Performing Products</h2>
                  <p className="panel-card__subtitle">
                    Ranked by sample unit volume &amp; revenue
                  </p>
                </div>
              </div>

              <div className="products-list">
                {currentData.topProducts.map((product) => (
                  <div key={product.name} className="product-row">
                    <div className="product-row__top">
                      <div>
                        <div className="product-row__name">{product.name}</div>
                        <div className="product-row__meta">
                          {product.category} &middot; {product.units} units sold
                        </div>
                      </div>
                      <div className="product-row__numbers">
                        <span className="product-row__revenue">{product.revenue}</span>
                        <span className="product-row__growth">{product.growth}</span>
                      </div>
                    </div>
                    <div className="product-bar" aria-hidden="true">
                      <div
                        className="product-bar__fill"
                        style={{ width: `${product.share}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </article>
          </div>

          <p className="dashboard-disclaimer">
            Demonstration Preview: All revenue, order, growth, chart, and product figures displayed
            above are illustrative sample data only—no live store or AI backend is connected yet.
          </p>
        </div>
      </div>
    </section>
  )
}
