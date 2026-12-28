import { useEffect, useMemo, useState } from 'react'
import AdvancedRecommendations from './AdvancedRecommendations'
import BusinessRecommendations from './BusinessRecommendations'
import BusinessReportsPage from './BusinessReportsPage'
import CsvUploadSection from './CsvUploadSection'
import ForecastEvaluationCard from './ForecastEvaluationCard'
import { BrandLogoIcon, MenuIcon } from './Icons'
import InventoryIntelligenceSection from './InventoryIntelligenceSection'
import OverviewPage from './OverviewPage'
import SalesAnalyticsSection from './SalesAnalyticsSection'
import WorkspaceSettings from './WorkspaceSettings'

const API_BASE = 'http://127.0.0.1:8000'
const FORECAST_API_URL = `${API_BASE}/api/forecast`
const UPLOAD_API_URL = `${API_BASE}/api/upload`
const UPLOADED_FORECAST_API_URL = `${API_BASE}/api/upload/forecast`
const UPLOADED_ANALYTICS_API_URL = `${API_BASE}/api/upload/analytics`
const UPLOADED_INVENTORY_API_URL = `${API_BASE}/api/upload/inventory`
const UPLOADED_RECOMMENDATIONS_API_URL = `${API_BASE}/api/upload/recommendations`
const DATASETS_API_URL = `${API_BASE}/api/datasets`

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', title: 'Overview Dashboard', subtitle: 'Summary of actual sales, forecast status, inventory health, and key alerts' },
  { id: 'analytics', label: 'Sales Analytics', title: 'Sales Analytics', subtitle: 'Revenue, units sold, average price, profit margin, and daily/weekly trends' },
  { id: 'forecasting', label: 'Demand Forecasting', title: 'Demand Forecasting', subtitle: '7-day predictions, chronological evaluation, and baseline comparison' },
  { id: 'inventory', label: 'Inventory Intelligence', title: 'Inventory Intelligence', subtitle: 'Stock levels, coverage duration, alerts, and reorder guidance' },
  { id: 'recommendations', label: 'Recommendations', title: 'Business Recommendations', subtitle: 'Prioritized, evidence-based actions from your selected dataset' },
  { id: 'reports', label: 'Business Reports', title: 'Business Reports', subtitle: 'Download PDF business summaries and CSV data exports' },
  { id: 'upload', label: 'Upload Sales Data', title: 'Upload Sales Data', subtitle: 'Download template, preview CSV, upload, and manage saved datasets' },
  { id: 'settings', label: 'Settings', title: 'Workspace Settings', subtitle: 'Basic display preferences for your MarketMind AI workspace' },
]

function NavIcon({ id }) {
  switch (id) {
    case 'overview':
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="3" y="3" width="7" height="7" rx="1.5" stroke="currentColor" strokeWidth="1.8" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" stroke="currentColor" strokeWidth="1.8" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" stroke="currentColor" strokeWidth="1.8" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" stroke="currentColor" strokeWidth="1.8" />
        </svg>
      )
    case 'analytics':
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M4 19V5M4 19H20M8 15V11M12 15V8M16 15V10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )
    case 'forecasting':
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M3 17L9 11L13 15L21 7M21 7H15.5M21 7V12.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )
    case 'inventory':
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M20 7L12 3L4 7V17L12 21L20 17V7Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M4 7L12 11L20 7M12 11V21" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
        </svg>
      )
    case 'recommendations':
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M9 18H15M10 21H14M12 3C8.69 3 6 5.69 6 9C6 11.22 7.21 13.16 9 14.2V15.5H15V14.2C16.79 13.16 18 11.22 18 9C18 5.69 15.31 3 12 3Z" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )
    case 'reports':
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M14 2H6A2 2 0 0 0 4 4V20A2 2 0 0 0 6 22H18A2 2 0 0 0 20 20V8L14 2Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M14 2V8H20M8 13H16M8 17H13" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      )
    case 'upload':
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M12 16V4M12 4L7.5 8.5M12 4L16.5 8.5M4 16V18C4 19.1 4.9 20 6 20H18C19.1 20 20 19.1 20 18V16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )
    default:
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.8" />
          <path d="M19.4 15A1.65 1.65 0 0 0 19.73 16.82L19.79 16.88A2 2 0 1 1 16.96 19.71L16.9 19.65A1.65 1.65 0 0 0 15.08 19.32A1.65 1.65 0 0 0 14 20.84V21A2 2 0 1 1 10 21V20.91A1.65 1.65 0 0 0 8.92 19.39A1.65 1.65 0 0 0 7.1 19.72L7.04 19.78A2 2 0 1 1 4.21 16.95L4.27 16.89A1.65 1.65 0 0 0 4.6 15.07A1.65 1.65 0 0 0 3.08 14H3A2 2 0 1 1 3 10H3.09A1.65 1.65 0 0 0 4.61 8.92A1.65 1.65 0 0 0 4.28 7.1L4.22 7.04A2 2 0 1 1 7.05 4.21L7.11 4.27A1.65 1.65 0 0 0 8.93 4.6H9A1.65 1.65 0 0 0 10 3.09V3A2 2 0 1 1 14 3V3.09A1.65 1.65 0 0 0 15.08 4.61A1.65 1.65 0 0 0 16.9 4.28L16.96 4.22A2 2 0 1 1 19.79 7.05L19.73 7.11A1.65 1.65 0 0 0 19.4 8.93V9A1.65 1.65 0 0 0 20.91 10H21A2 2 0 1 1 21 14H20.91A1.65 1.65 0 0 0 19.4 15Z" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      )
  }
}

function ForecastLineChart({ data }) {
  const [hoveredIndex, setHoveredIndex] = useState(null)
  const chartWidth = 560
  const chartHeight = 230
  const padding = { top: 24, right: 24, bottom: 36, left: 52 }
  const innerWidth = chartWidth - padding.left - padding.right
  const innerHeight = chartHeight - padding.top - padding.bottom

  const values = data.map((item) => item.forecast)
  const maxVal = Math.max(10, Math.ceil(Math.max(...values) / 10) * 10)

  const getX = (index) =>
    data.length <= 1
      ? padding.left + innerWidth / 2
      : padding.left + (index / (data.length - 1)) * innerWidth
  const getY = (value) => padding.top + innerHeight - (value / maxVal) * innerHeight

  const points = data.map((item, idx) => ({
    x: getX(idx),
    y: getY(item.forecast),
    ...item,
  }))
  const linePath = points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
    .join(' ')
  const yTicks = Array.from({ length: 5 }, (_, idx) => (maxVal / 4) * idx)

  return (
    <div className="chart-wrapper">
      <svg
        viewBox={`0 0 ${chartWidth} ${chartHeight}`}
        className="trend-chart"
        role="img"
        aria-label="Seven-day demand forecast chart"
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
              <text x={padding.left - 10} y={y + 4} textAnchor="end" className="chart-axis-text">
                {tick.toFixed(0)}
              </text>
            </g>
          )
        })}
        <path
          d={linePath}
          fill="none"
          stroke="#4F46E5"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {points.map((point, index) => {
          const isHovered = hoveredIndex === index
          return (
            <g
              key={point.label}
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
              <text x={point.x} y={chartHeight - 10} textAnchor="middle" className="chart-axis-text">
                {point.label}
              </text>
              {isHovered && (
                <g
                  transform={`translate(${Math.min(Math.max(point.x - 58, 8), chartWidth - 124)}, ${Math.max(point.y - 54, 6)})`}
                >
                  <rect width="116" height="42" rx="8" fill="#0F172A" />
                  <text x="58" y="17" textAnchor="middle" fill="#CBD5E1" fontSize="10.5">
                    {point.label}
                  </text>
                  <text x="58" y="33" textAnchor="middle" fill="#FFFFFF" fontSize="12" fontWeight="700">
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

export default function WorkspaceShell({ onBackToSite }) {
  const [activePage, setActivePage] = useState('overview')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [currencySymbol, setCurrencySymbol] = useState('₹')
  const [compactMode, setCompactMode] = useState(false)

  const [activeSource, setActiveSource] = useState('default') // 'default' | 'uploaded'
  const [demoForecasts, setDemoForecasts] = useState([])
  const [demoLoading, setDemoLoading] = useState(true)
  const [demoError, setDemoError] = useState('')

  const [datasets, setDatasets] = useState([])
  const [uploadedForecasts, setUploadedForecasts] = useState([])
  const [uploadedMetadata, setUploadedMetadata] = useState(null)
  const [uploadedForecastSummary, setUploadedForecastSummary] = useState(null)

  const [analytics, setAnalytics] = useState(null)
  const [analyticsLoading, setAnalyticsLoading] = useState(false)
  const [analyticsError, setAnalyticsError] = useState('')

  const [inventory, setInventory] = useState(null)
  const [inventoryLoading, setInventoryLoading] = useState(false)
  const [inventoryError, setInventoryError] = useState('')

  const [recommendationsData, setRecommendationsData] = useState(null)
  const [recommendationsLoading, setRecommendationsLoading] = useState(false)
  const [recommendationsError, setRecommendationsError] = useState('')

  // Initial load: demo forecast, saved dataset catalog, and latest upload metadata.
  useEffect(() => {
    const controller = new AbortController()

    async function loadInitialWorkspaceData() {
      try {
        setDemoLoading(true)
        setDemoError('')
        const demoRes = await fetch(FORECAST_API_URL, { signal: controller.signal })
        if (!demoRes.ok) throw new Error('demo fetch failed')
        const demoJson = await demoRes.json()
        if (!controller.signal.aborted && Array.isArray(demoJson.forecasts)) {
          setDemoForecasts(demoJson.forecasts)
        }
      } catch (err) {
        if (err.name !== 'AbortError') {
          setDemoError(
            'Unable to connect to MarketMind AI backend. Please verify FastAPI is running on http://127.0.0.1:8000.'
          )
        }
      } finally {
        if (!controller.signal.aborted) {
          setDemoLoading(false)
        }
      }

      try {
        const dsRes = await fetch(DATASETS_API_URL, { signal: controller.signal })
        if (dsRes.ok) {
          const dsJson = await dsRes.json()
          if (!controller.signal.aborted && Array.isArray(dsJson.datasets)) {
            setDatasets(dsJson.datasets)
          }
        }
      } catch {
        // Optional catalog preload; silent on offline.
      }

      try {
        const upRes = await fetch(UPLOADED_FORECAST_API_URL, { signal: controller.signal })
        if (upRes.ok) {
          const upJson = await upRes.json()
          if (!controller.signal.aborted && Array.isArray(upJson.forecasts) && (upJson.forecasts.length > 0 || upJson.metadata)) {
            setUploadedForecasts(upJson.forecasts)
            setUploadedMetadata(upJson.metadata || null)
            setUploadedForecastSummary(upJson.forecast_summary || null)
          }
        }
      } catch {
        // 404 expected when no upload exists yet.
      }
    }

    loadInitialWorkspaceData()
    return () => controller.abort()
  }, [])

  const hasUploadedDataset = Boolean(uploadedMetadata || uploadedForecasts.length > 0)
  const isViewingUploaded = activeSource === 'uploaded' && hasUploadedDataset
  const activeDatasetId = uploadedMetadata?.dataset_id

  // Fetch analytics, inventory, and recommendations once per selected uploaded dataset.
  useEffect(() => {
    if (!isViewingUploaded) return
    const controller = new AbortController()

    async function loadDatasetModules() {
      setAnalyticsLoading(true)
      setAnalyticsError('')
      setInventoryLoading(true)
      setInventoryError('')
      setRecommendationsLoading(true)
      setRecommendationsError('')

      const anUrl = activeDatasetId
        ? `${DATASETS_API_URL}/${encodeURIComponent(activeDatasetId)}/analytics`
        : UPLOADED_ANALYTICS_API_URL
      const invUrl = activeDatasetId
        ? `${DATASETS_API_URL}/${encodeURIComponent(activeDatasetId)}/inventory`
        : UPLOADED_INVENTORY_API_URL
      const recUrl = activeDatasetId
        ? `${DATASETS_API_URL}/${encodeURIComponent(activeDatasetId)}/recommendations`
        : UPLOADED_RECOMMENDATIONS_API_URL

      const [anRes, invRes, recRes] = await Promise.allSettled([
        fetch(anUrl, { signal: controller.signal }),
        fetch(invUrl, { signal: controller.signal }),
        fetch(recUrl, { signal: controller.signal }),
      ])

      if (controller.signal.aborted) return

      if (anRes.status === 'fulfilled' && anRes.value.ok) {
        setAnalytics(await anRes.value.json())
      } else {
        setAnalytics(null)
        setAnalyticsError('Unable to load real sales analytics for this dataset.')
      }
      setAnalyticsLoading(false)

      if (invRes.status === 'fulfilled' && invRes.value.ok) {
        setInventory(await invRes.value.json())
      } else {
        setInventory(null)
        setInventoryError('Unable to load inventory intelligence for this dataset.')
      }
      setInventoryLoading(false)

      if (recRes.status === 'fulfilled' && recRes.value.ok) {
        setRecommendationsData(await recRes.value.json())
      } else {
        setRecommendationsData(null)
        setRecommendationsError('Unable to load advanced recommendations for this dataset.')
      }
      setRecommendationsLoading(false)
    }

    loadDatasetModules()
    return () => controller.abort()
  }, [isViewingUploaded, activeDatasetId])

  const displayedForecastData = isViewingUploaded ? uploadedForecasts : demoForecasts

  const chartData = useMemo(() => {
    const grouped = {}
    displayedForecastData.forEach((item) => {
      grouped[item.Date] = (grouped[item.Date] || 0) + Number(item.Predicted_Units)
    })
    return Object.entries(grouped)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, forecast]) => ({
        label: new Date(`${date}T00:00:00`).toLocaleDateString('en-IN', {
          day: 'numeric',
          month: 'short',
        }),
        forecast,
      }))
  }, [displayedForecastData])

  const productSummary = useMemo(() => {
    const summary = {}
    displayedForecastData.forEach((item) => {
      summary[item.Product] = (summary[item.Product] || 0) + Number(item.Predicted_Units)
    })
    return Object.entries(summary)
      .map(([name, units]) => ({ name, units: Math.round(units * 100) / 100 }))
      .sort((a, b) => b.units - a.units)
  }, [displayedForecastData])

  const totalPredictedUnits = productSummary.reduce((sum, p) => sum + p.units, 0)
  const maxProductUnits = Math.max(1, ...productSummary.map((p) => p.units))

  const handleNavigate = (pageId) => {
    setActivePage(pageId)
    setSidebarOpen(false)
  }

  const refreshDatasetsCatalog = async () => {
    try {
      const res = await fetch(DATASETS_API_URL)
      if (res.ok) {
        const json = await res.json()
        if (Array.isArray(json.datasets)) setDatasets(json.datasets)
      }
    } catch {
      // ignore transient error
    }
  }

  const handleUploadOrSelectDataset = (payload) => {
    if (Array.isArray(payload.forecasts)) {
      setUploadedForecasts(payload.forecasts)
      setUploadedMetadata(payload.metadata || null)
      setUploadedForecastSummary(payload.forecast_summary || null)
      setActiveSource('uploaded')
      refreshDatasetsCatalog()
    }
  }

  const handleQuickDatasetSwitch = async (value) => {
    if (value === 'default') {
      setActiveSource('default')
      return
    }
    try {
      const res = await fetch(`${DATASETS_API_URL}/${encodeURIComponent(value)}`)
      if (res.ok) {
        const payload = await res.json()
        handleUploadOrSelectDataset(payload)
      }
    } catch {
      // keep current dataset if request fails
    }
  }

  const currentNav = NAV_ITEMS.find((item) => item.id === activePage) || NAV_ITEMS[0]

  return (
    <div className={`ws-shell${compactMode ? ' ws-shell--compact' : ''}`}>
      {sidebarOpen && (
        <div
          className="ws-backdrop"
          aria-hidden="true"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={`ws-sidebar${sidebarOpen ? ' is-open' : ''}`}
        aria-label="Workspace navigation"
      >
        <div className="ws-sidebar__brand">
          <button
            type="button"
            className="ws-brand-btn"
            onClick={onBackToSite}
            title="Return to marketing homepage"
          >
            <BrandLogoIcon />
            <span className="navbar__brand-text">
              MarketMind <span className="gradient-text">AI</span>
            </span>
          </button>
          <button
            type="button"
            className="ws-sidebar__close"
            aria-label="Close sidebar"
            onClick={() => setSidebarOpen(false)}
          >
            <MenuIcon isOpen />
          </button>
        </div>

        <nav className="ws-nav">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`ws-nav__item${activePage === item.id ? ' is-active' : ''}`}
              aria-current={activePage === item.id ? 'page' : undefined}
              onClick={() => handleNavigate(item.id)}
            >
              <NavIcon id={item.id} />
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="ws-sidebar__footer">
          <button type="button" className="ws-back-link" onClick={onBackToSite}>
            &larr; Back to Website
          </button>
        </div>
      </aside>

      <div className="ws-main">
        <header className="ws-topbar">
          <div className="ws-topbar__left">
            <button
              type="button"
              className="ws-menu-btn"
              aria-label="Open workspace navigation"
              onClick={() => setSidebarOpen(true)}
            >
              <MenuIcon isOpen={false} />
            </button>
            <div>
              <h1 className="ws-topbar__title">{currentNav.title}</h1>
              <p className="ws-topbar__subtitle">{currentNav.subtitle}</p>
            </div>
          </div>

          <div className="ws-topbar__actions">
            <span className={`ws-mode-pill${isViewingUploaded ? ' ws-mode-pill--real' : ''}`}>
              {isViewingUploaded ? 'Uploaded CSV' : 'Demo Forecast'}
            </span>

            <select
              aria-label="Switch active dataset"
              className="adv-rec-select ws-dataset-select"
              value={isViewingUploaded && activeDatasetId ? activeDatasetId : 'default'}
              onChange={(e) => handleQuickDatasetSwitch(e.target.value)}
            >
              <option value="default">Demo Forecast (Synthetic)</option>
              {datasets.map((ds) => (
                <option key={ds.dataset_id} value={ds.dataset_id}>
                  {ds.original_filename} ({ds.total_rows} rows)
                </option>
              ))}
            </select>

            <button
              type="button"
              className="btn btn--primary upload-btn"
              onClick={() => handleNavigate('upload')}
            >
              Upload CSV
            </button>
          </div>
        </header>

        <main className="ws-content">
          {demoError && !isViewingUploaded && activePage !== 'upload' && activePage !== 'settings' && (
            <div className="upload-alert upload-alert--error ws-global-alert" role="alert">
              {demoError}
            </div>
          )}

          {activePage === 'overview' && (
            <OverviewPage
              isViewingUploaded={isViewingUploaded}
              metadata={uploadedMetadata}
              analytics={analytics}
              inventory={inventory}
              recommendationsData={recommendationsData}
              forecastSummary={uploadedForecastSummary}
              displayedForecastData={displayedForecastData}
              currencySymbol={currencySymbol}
              onNavigate={handleNavigate}
            />
          )}

          {activePage === 'analytics' && (
            <SalesAnalyticsSection
              analytics={analytics}
              loading={analyticsLoading}
              error={analyticsError}
              isViewingUploaded={isViewingUploaded}
              currencySymbol={currencySymbol}
            />
          )}

          {activePage === 'forecasting' && (
            <div className="ws-page">
              <ForecastEvaluationCard
                isViewingUploaded={isViewingUploaded}
                forecastSummary={uploadedForecastSummary}
              />

              {demoLoading && !isViewingUploaded ? (
                <div className="ws-card">
                  <p className="panel-card__subtitle">Loading demo forecast predictions...</p>
                </div>
              ) : (
                <>
                  <div className="ws-kpi-grid ws-kpi-grid--compact">
                    <article className="ws-card ws-kpi">
                      <span className="ws-kpi__label">Forecasted Units</span>
                      <div className="ws-kpi__value">{totalPredictedUnits.toFixed(1)}</div>
                      <p className="ws-kpi__hint">Total predicted demand</p>
                    </article>
                    <article className="ws-card ws-kpi">
                      <span className="ws-kpi__label">Products Forecasted</span>
                      <div className="ws-kpi__value">{productSummary.length}</div>
                      <p className="ws-kpi__hint">
                        {isViewingUploaded ? 'From uploaded CSV' : 'Synthetic demo items'}
                      </p>
                    </article>
                    <article className="ws-card ws-kpi">
                      <span className="ws-kpi__label">Forecast Days</span>
                      <div className="ws-kpi__value">{chartData.length}</div>
                      <p className="ws-kpi__hint">Horizon length</p>
                    </article>
                    <article className="ws-card ws-kpi">
                      <span className="ws-kpi__label">Top Demand</span>
                      <div className="ws-kpi__value ws-kpi__value--text">
                        {productSummary[0]?.name || '—'}
                      </div>
                      <p className="ws-kpi__hint">Highest predicted units</p>
                    </article>
                  </div>

                  <div className="dashboard-content-grid">
                    <article className="ws-card">
                      <div className="ws-card__header">
                        <div>
                          <h2 className="ws-card__title">7-Day Demand Forecast</h2>
                          <p className="ws-card__subtitle">
                            {isViewingUploaded
                              ? 'Predicted daily demand from the selected dataset model'
                              : 'Predicted daily demand from synthetic demo model'}
                          </p>
                        </div>
                      </div>
                      {chartData.length > 0 ? (
                        <ForecastLineChart data={chartData} />
                      ) : (
                        <div className="ws-empty-inline">
                          No personalized forecast was generated because products lacked
                          sufficient historical data (28+ observations required).
                        </div>
                      )}
                    </article>

                    <article className="ws-card">
                      <div className="ws-card__header">
                        <div>
                          <h2 className="ws-card__title">Product Demand Ranking</h2>
                          <p className="ws-card__subtitle">Ranked by predicted unit demand</p>
                        </div>
                      </div>
                      {productSummary.length === 0 ? (
                        <div className="ws-empty-inline">No forecast rankings available.</div>
                      ) : (
                        <div className="products-list">
                          {productSummary.map((product) => (
                            <div key={product.name} className="product-row">
                              <div className="product-row__top">
                                <div className="product-row__name">{product.name}</div>
                                <span className="product-row__revenue">
                                  {product.units.toFixed(1)} units
                                </span>
                              </div>
                              <div className="product-bar" aria-hidden="true">
                                <div
                                  className="product-bar__fill"
                                  style={{ width: `${(product.units / maxProductUnits) * 100}%` }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </article>
                  </div>
                </>
              )}
            </div>
          )}

          {activePage === 'inventory' && (
            <InventoryIntelligenceSection
              inventory={inventory}
              loading={inventoryLoading}
              error={inventoryError}
              isViewingUploaded={isViewingUploaded}
            />
          )}

          {activePage === 'recommendations' && (
            isViewingUploaded ? (
              <AdvancedRecommendations
                data={recommendationsData}
                loading={recommendationsLoading}
                error={recommendationsError}
              />
            ) : (
              <BusinessRecommendations
                forecasts={demoForecasts}
                isViewingUploaded={false}
                unseenProducts={[]}
              />
            )
          )}

          {activePage === 'reports' && (
            <BusinessReportsPage
              isViewingUploaded={isViewingUploaded}
              metadata={uploadedMetadata}
              analytics={analytics}
              inventory={inventory}
              recommendationsData={recommendationsData}
              forecastSummary={uploadedForecastSummary}
              onNavigateUpload={() => handleNavigate('upload')}
            />
          )}

          {activePage === 'upload' && (
            <CsvUploadSection
              uploadEndpoint={UPLOAD_API_URL}
              previewEndpoint={`${API_BASE}/api/datasets/preview`}
              templateEndpoint={`${API_BASE}/api/template/csv`}
              datasetsEndpoint={DATASETS_API_URL}
              uploadedMetadata={uploadedMetadata}
              activeSource={isViewingUploaded ? 'uploaded' : 'default'}
              onUploadSuccess={handleUploadOrSelectDataset}
              onSelectDataset={handleUploadOrSelectDataset}
              onViewUploadedForecast={() => handleNavigate('overview')}
            />
          )}

          {activePage === 'settings' && (
            <WorkspaceSettings
              currencySymbol={currencySymbol}
              onCurrencyChange={setCurrencySymbol}
              compactMode={compactMode}
              onCompactModeChange={setCompactMode}
              onBackToSite={onBackToSite}
            />
          )}
        </main>
      </div>
    </div>
  )
}
