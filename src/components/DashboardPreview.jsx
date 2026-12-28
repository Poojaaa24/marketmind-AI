
import { useEffect, useMemo, useState } from 'react'
import AdvancedRecommendations from './AdvancedRecommendations'
import BusinessRecommendations from './BusinessRecommendations'
import CsvUploadSection from './CsvUploadSection'
import ForecastEvaluationCard from './ForecastEvaluationCard'
import InventoryIntelligenceSection from './InventoryIntelligenceSection'
import SalesAnalyticsSection from './SalesAnalyticsSection'

const API_URL = 'http://127.0.0.1:8000/api/forecast'
const UPLOAD_API_URL = 'http://127.0.0.1:8000/api/upload'
const UPLOADED_FORECAST_API_URL = 'http://127.0.0.1:8000/api/upload/forecast'
const UPLOADED_ANALYTICS_API_URL = 'http://127.0.0.1:8000/api/upload/analytics'
const UPLOADED_INVENTORY_API_URL = 'http://127.0.0.1:8000/api/upload/inventory'
const UPLOADED_RECOMMENDATIONS_API_URL = 'http://127.0.0.1:8000/api/upload/recommendations'
const DATASETS_API_URL = 'http://127.0.0.1:8000/api/datasets'

function SalesTrendChart({ data }) {
  const [hoveredIndex, setHoveredIndex] = useState(null)

  const chartWidth = 560
  const chartHeight = 230
  const padding = { top: 24, right: 24, bottom: 36, left: 52 }

  const innerWidth = chartWidth - padding.left - padding.right
  const innerHeight = chartHeight - padding.top - padding.bottom

  const values = data.map((item) => item.forecast)
  const maxVal = Math.max(10, Math.ceil(Math.max(...values) / 10) * 10)

  const getX = (index) => {
    if (data.length <= 1) return padding.left + innerWidth / 2

    return padding.left + (index / (data.length - 1)) * innerWidth
  }

  const getY = (value) => {
    const ratio = value / maxVal
    return padding.top + innerHeight - ratio * innerHeight
  }

  const forecastPoints = data.map((item, index) => ({
    x: getX(index),
    y: getY(item.forecast),
    ...item,
  }))

  const forecastLinePath = forecastPoints
    .map((point, index) =>
      `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`
    )
    .join(' ')

  const yTicks = Array.from(
    { length: 5 },
    (_, index) => (maxVal / 4) * index
  )

  return (
    <div className="chart-wrapper">
      <svg
        viewBox={`0 0 ${chartWidth} ${chartHeight}`}
        className="trend-chart"
        role="img"
        aria-label="Seven-day machine learning demand forecast"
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
                x={padding.left - 10}
                y={y + 4}
                textAnchor="end"
                className="chart-axis-text"
              >
                {tick.toFixed(0)}
              </text>
            </g>
          )
        })}

        <path
          d={forecastLinePath}
          fill="none"
          stroke="#4F46E5"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {forecastPoints.map((point, index) => {
          const isHovered = hoveredIndex === index

          return (
            <g
              key={point.month}
              className="chart-point-group"
              onMouseEnter={() => setHoveredIndex(index)}
              onMouseLeave={() => setHoveredIndex(null)}
            >
              <circle
                cx={point.x}
                cy={point.y}
                r={isHovered ? 7 : 5}
                fill="#FFFFFF"
                stroke="#4F46E5"
                strokeWidth="3"
              />

              <text
                x={point.x}
                y={chartHeight - 10}
                textAnchor="middle"
                className="chart-axis-text"
              >
                {point.month}
              </text>

              {isHovered && (
                <g
                  transform={`translate(${Math.min(
                    Math.max(point.x - 58, 8),
                    chartWidth - 124
                  )}, ${Math.max(point.y - 54, 6)})`}
                >
                  <rect width="116" height="42" rx="8" fill="#0F172A" />

                  <text
                    x="58"
                    y="17"
                    textAnchor="middle"
                    fill="#CBD5E1"
                    fontSize="10.5"
                  >
                    {point.month}
                  </text>

                  <text
                    x="58"
                    y="33"
                    textAnchor="middle"
                    fill="#FFFFFF"
                    fontSize="12"
                    fontWeight="700"
                  >
                    {point.forecast.toFixed(2)} units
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
  const [forecastData, setForecastData] = useState([])
  const [uploadedForecastData, setUploadedForecastData] = useState([])
  const [uploadedMetadata, setUploadedMetadata] = useState(null)
  const [uploadedForecastSummary, setUploadedForecastSummary] = useState(null)
  const [uploadedAnalytics, setUploadedAnalytics] = useState(null)
  const [analyticsLoading, setAnalyticsLoading] = useState(false)
  const [analyticsError, setAnalyticsError] = useState('')
  const [uploadedInventory, setUploadedInventory] = useState(null)
  const [inventoryLoading, setInventoryLoading] = useState(false)
  const [inventoryError, setInventoryError] = useState('')
  const [uploadedRecommendations, setUploadedRecommendations] = useState(null)
  const [recommendationsLoading, setRecommendationsLoading] = useState(false)
  const [recommendationsError, setRecommendationsError] = useState('')
  const [activeSource, setActiveSource] = useState('default') // 'default' | 'uploaded'
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()

    async function fetchForecast() {
      try {
        setLoading(true)
        setError('')

        const response = await fetch(API_URL, {
          signal: controller.signal,
        })

        if (!response.ok) {
          throw new Error('Unable to fetch forecast data.')
        }

        const result = await response.json()

        if (!Array.isArray(result.forecasts)) {
          throw new Error('Invalid forecast response.')
        }

        setForecastData(result.forecasts)
      } catch (err) {
        if (err.name !== 'AbortError') {
          setError(
            'Unable to connect to MarketMind AI backend. Please check whether the API server is running.'
          )
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      }
    }

    async function fetchLatestUploadedForecast() {
      try {
        const response = await fetch(UPLOADED_FORECAST_API_URL, {
          signal: controller.signal,
        })

        if (!response.ok) {
          // 404 is expected when no CSV has been uploaded yet.
          return
        }

        const result = await response.json()

        if (Array.isArray(result.forecasts)) {
          if (result.forecasts.length > 0 || result.metadata) {
            setUploadedForecastData(result.forecasts)
            setUploadedMetadata(result.metadata || null)
            setUploadedForecastSummary(result.forecast_summary || null)
          }
        }
      } catch {
        // Ignore network/abort errors for optional uploaded forecast preload.
      }
    }

    fetchForecast()
    fetchLatestUploadedForecast()

    return () => controller.abort()
  }, [])

  const hasUploadedDataset = Boolean(uploadedMetadata || uploadedForecastData.length > 0)
  const isViewingUploaded = activeSource === 'uploaded' && hasUploadedDataset
  const displayedForecastData = isViewingUploaded
    ? uploadedForecastData
    : forecastData

  useEffect(() => {
    const controller = new AbortController()

    async function loadActiveAnalytics() {
      if (!isViewingUploaded) return
      try {
        setAnalyticsLoading(true)
        setAnalyticsError('')
        const datasetId = uploadedMetadata?.dataset_id
        const url = datasetId
          ? `${DATASETS_API_URL}/${encodeURIComponent(datasetId)}/analytics`
          : UPLOADED_ANALYTICS_API_URL
        const response = await fetch(url, { signal: controller.signal })
        if (!response.ok) {
          setUploadedAnalytics(null)
          setAnalyticsError('Unable to calculate sales analytics for this dataset.')
          return
        }
        const result = await response.json()
        if (!controller.signal.aborted) {
          setUploadedAnalytics(result)
        }
      } catch (err) {
        if (err.name !== 'AbortError') {
          setUploadedAnalytics(null)
          setAnalyticsError('Unable to reach the backend to load real sales analytics.')
        }
      } finally {
        if (!controller.signal.aborted) {
          setAnalyticsLoading(false)
        }
      }
    }

    loadActiveAnalytics()

    return () => controller.abort()
  }, [isViewingUploaded, uploadedMetadata?.dataset_id])

  useEffect(() => {
    const controller = new AbortController()

    async function loadActiveInventory() {
      if (!isViewingUploaded) return
      try {
        setInventoryLoading(true)
        setInventoryError('')
        const datasetId = uploadedMetadata?.dataset_id
        const url = datasetId
          ? `${DATASETS_API_URL}/${encodeURIComponent(datasetId)}/inventory`
          : UPLOADED_INVENTORY_API_URL
        const response = await fetch(url, { signal: controller.signal })
        if (!response.ok) {
          setUploadedInventory(null)
          setInventoryError('Unable to analyze inventory data for this dataset.')
          return
        }
        const result = await response.json()
        if (!controller.signal.aborted) {
          setUploadedInventory(result)
        }
      } catch (err) {
        if (err.name !== 'AbortError') {
          setUploadedInventory(null)
          setInventoryError('Unable to reach the backend to load inventory intelligence.')
        }
      } finally {
        if (!controller.signal.aborted) {
          setInventoryLoading(false)
        }
      }
    }

    loadActiveInventory()

    return () => controller.abort()
  }, [isViewingUploaded, uploadedMetadata?.dataset_id])

  useEffect(() => {
    const controller = new AbortController()

    async function loadActiveRecommendations() {
      if (!isViewingUploaded) return
      try {
        setRecommendationsLoading(true)
        setRecommendationsError('')
        const datasetId = uploadedMetadata?.dataset_id
        const url = datasetId
          ? `${DATASETS_API_URL}/${encodeURIComponent(datasetId)}/recommendations`
          : UPLOADED_RECOMMENDATIONS_API_URL
        const response = await fetch(url, { signal: controller.signal })
        if (!response.ok) {
          setUploadedRecommendations(null)
          setRecommendationsError('Unable to load advanced recommendations for this dataset.')
          return
        }
        const result = await response.json()
        if (!controller.signal.aborted) {
          setUploadedRecommendations(result)
        }
      } catch (err) {
        if (err.name !== 'AbortError') {
          setUploadedRecommendations(null)
          setRecommendationsError('Unable to reach the backend for advanced recommendations.')
        }
      } finally {
        if (!controller.signal.aborted) {
          setRecommendationsLoading(false)
        }
      }
    }

    loadActiveRecommendations()

    return () => controller.abort()
  }, [isViewingUploaded, uploadedMetadata?.dataset_id])

  const handleUploadSuccess = (payload) => {
    if (Array.isArray(payload.forecasts)) {
      setUploadedForecastData(payload.forecasts)
      setUploadedMetadata(payload.metadata || null)
      setUploadedForecastSummary(payload.forecast_summary || null)
      setActiveSource('uploaded')
    }
  }

  // Group predictions by date for the chart
  const chartData = useMemo(() => {
    const grouped = {}

    displayedForecastData.forEach((item) => {
      if (!grouped[item.Date]) {
        grouped[item.Date] = 0
      }

      grouped[item.Date] += Number(item.Predicted_Units)
    })

    return Object.entries(grouped)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, forecast]) => ({
        month: new Date(`${date}T00:00:00`).toLocaleDateString(
          'en-IN',
          { day: 'numeric', month: 'short' }
        ),
        forecast,
      }))
  }, [displayedForecastData])

  // Calculate predicted demand for each product
  const productSummary = useMemo(() => {
    const summary = {}

    displayedForecastData.forEach((item) => {
      if (!summary[item.Product]) {
        summary[item.Product] = 0
      }

      summary[item.Product] += Number(item.Predicted_Units)
    })

    return Object.entries(summary)
      .map(([name, units]) => ({
        name,
        units: Math.round(units * 100) / 100,
      }))
      .sort((a, b) => b.units - a.units)
  }, [displayedForecastData])

  const totalPredictedUnits = productSummary.reduce(
    (total, product) => total + product.units,
    0
  )

  const maxProductUnits = Math.max(
    1,
    ...productSummary.map((product) => product.units)
  )

  return (
    <section id="dashboard" className="dashboard-section">
      <div className="container">
        <div className="dashboard-shell">

          <div className="dashboard-shell__topbar">
            <div
              className="dashboard-shell__window-dots"
              aria-hidden="true"
            >
              <span />
              <span />
              <span />
            </div>

            <div className="dashboard-shell__title-group">
              <span className="dashboard-shell__title">
                MarketMind AI Workspace
              </span>

              <span className="demo-badge">
                {loading
                  ? 'Loading ML Forecast...'
                  : error && !isViewingUploaded
                    ? 'Backend Offline'
                    : isViewingUploaded
                      ? 'Uploaded CSV Forecast'
                      : 'Live ML Forecast'}
              </span>
            </div>

            <div
              className="timeframe-switch"
              role="tablist"
              aria-label="Forecast data source"
            >
              <button
                type="button"
                role="tab"
                aria-selected={!isViewingUploaded}
                className={`timeframe-btn${!isViewingUploaded ? ' is-active' : ''}`}
                onClick={() => setActiveSource('default')}
              >
                Demo Forecast
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={isViewingUploaded}
                className={`timeframe-btn${isViewingUploaded ? ' is-active' : ''}`}
                onClick={() => setActiveSource('uploaded')}
                disabled={!hasUploadedDataset}
                title={
                  hasUploadedDataset
                    ? 'View forecast evaluation and analytics for your uploaded CSV'
                    : 'Upload a CSV file below to enable uploaded dataset views'
                }
              >
                Uploaded CSV
              </button>
            </div>
          </div>

          {error && !isViewingUploaded ? (
            <div className="panel-card">
              <p>{error}</p>

              <button
                type="button"
                className="btn btn--secondary dashboard-retry-btn"
                onClick={() => window.location.reload()}
              >
                Retry Connection
              </button>
            </div>
          ) : loading && !isViewingUploaded ? (
            <div className="panel-card">
              <p>Loading MarketMind AI demand predictions...</p>
            </div>
          ) : (
            <>
              <div className="dashboard-kpi-grid">

                <article className="kpi-card">
                  <div className="kpi-card__header">
                    <span className="kpi-card__label">
                      Forecasted Units
                    </span>
                    <span className="kpi-card__pill">7 Days</span>
                  </div>

                  <div className="kpi-card__value">
                    {totalPredictedUnits.toFixed(1)}
                  </div>

                  <p className="kpi-card__subtitle">
                    Total predicted demand
                  </p>
                </article>

                <article className="kpi-card">
                  <div className="kpi-card__header">
                    <span className="kpi-card__label">
                      Products Analyzed
                    </span>
                    <span className="kpi-card__pill">ML</span>
                  </div>

                  <div className="kpi-card__value">
                    {productSummary.length}
                  </div>

                  <p className="kpi-card__subtitle">
                    Products in the forecast
                  </p>
                </article>

                <article className="kpi-card">
                  <div className="kpi-card__header">
                    <span className="kpi-card__label">
                      Forecast Days
                    </span>
                    <span className="kpi-card__pill">Future</span>
                  </div>

                  <div className="kpi-card__value">
                    {chartData.length}
                  </div>

                  <p className="kpi-card__subtitle">
                    Days predicted by the model
                  </p>
                </article>

                <article className="kpi-card">
                  <div className="kpi-card__header">
                    <span className="kpi-card__label">
                      Top Demand
                    </span>
                    <span className="kpi-card__pill">Product</span>
                  </div>

                  <div className="kpi-card__value">
                    {productSummary[0]?.name || '-'}
                  </div>

                  <p className="kpi-card__subtitle">
                    Highest predicted units
                  </p>
                </article>

              </div>

              <ForecastEvaluationCard
                isViewingUploaded={isViewingUploaded}
                forecastSummary={uploadedForecastSummary}
              />

              <div className="dashboard-content-grid">

                <article className="panel-card panel-card--chart">
                  <div className="panel-card__header">
                    <div>
                      <h2 className="panel-card__title">
                        7-Day Demand Forecast
                      </h2>

                      <p className="panel-card__subtitle">
                        Daily demand predicted by the ML model
                      </p>
                    </div>

                    <div className="chart-legend">
                      <span className="legend-item">
                        <span className="legend-swatch legend-swatch--dashed" />
                        Predicted Demand
                      </span>
                    </div>
                  </div>

                  {chartData.length > 0 ? (
                    <SalesTrendChart data={chartData} />
                  ) : (
                    <p className="upload-history__empty">
                      {isViewingUploaded
                        ? 'No personalized forecast was generated because products lacked sufficient historical data (see Model Evaluation above).'
                        : 'No forecast data available.'}
                    </p>
                  )}
                </article>

                <article className="panel-card panel-card--products">
                  <div className="panel-card__header">
                    <div>
                      <h2 className="panel-card__title">
                        Product Demand Forecast
                      </h2>

                      <p className="panel-card__subtitle">
                        Ranked by predicted 7-day unit demand
                      </p>
                    </div>
                  </div>

                  <div className="products-list">
                    {productSummary.map((product) => (
                      <div
                        key={product.name}
                        className="product-row"
                      >
                        <div className="product-row__top">
                          <div>
                            <div className="product-row__name">
                              {product.name}
                            </div>

                            <div className="product-row__meta">
                              Predicted demand: {product.units.toFixed(2)} units
                            </div>
                          </div>

                          <div className="product-row__numbers">
                            <span className="product-row__revenue">
                              {product.units.toFixed(1)} units
                            </span>
                          </div>
                        </div>

                        <div
                          className="product-bar"
                          aria-hidden="true"
                        >
                          <div
                            className="product-bar__fill"
                            style={{
                              width: `${(product.units / maxProductUnits) * 100}%`,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </article>

              </div>

              <SalesAnalyticsSection
                analytics={uploadedAnalytics}
                loading={analyticsLoading}
                error={analyticsError}
                isViewingUploaded={isViewingUploaded}
              />

              <InventoryIntelligenceSection
                inventory={uploadedInventory}
                loading={inventoryLoading}
                error={inventoryError}
                isViewingUploaded={isViewingUploaded}
              />

              {isViewingUploaded ? (
                <AdvancedRecommendations
                  data={uploadedRecommendations}
                  loading={recommendationsLoading}
                  error={recommendationsError}
                />
              ) : (
                <BusinessRecommendations
                  forecasts={displayedForecastData}
                  isViewingUploaded={false}
                  unseenProducts={[]}
                />
              )}

              <p className="dashboard-disclaimer">
                {isViewingUploaded
                  ? `Showing 7-day predictions generated from your uploaded CSV${
                      uploadedMetadata?.original_filename
                        ? ` (${uploadedMetadata.original_filename})`
                        : ''
                    } using the existing MarketMind AI Random Forest model. The original demo dataset and model remain unchanged.`
                  : 'Forecasts are generated by the MarketMind AI Random Forest model using synthetic sample sales data. They are experimental predictions and not real business performance figures.'}
              </p>
            </>
          )}

          <CsvUploadSection
            uploadEndpoint={UPLOAD_API_URL}
            uploadedMetadata={uploadedMetadata}
            activeSource={isViewingUploaded ? 'uploaded' : 'default'}
            onUploadSuccess={handleUploadSuccess}
            onSelectDataset={handleUploadSuccess}
            onViewUploadedForecast={() => setActiveSource('uploaded')}
          />

        </div>
      </div>
    </section>
  )
}
