import { useState } from 'react'

const API_BASE = 'http://127.0.0.1:8000'

function extractFilename(contentDisposition, fallback) {
  if (!contentDisposition) return fallback
  const match = contentDisposition.match(/filename="([^"]+)"/i)
  return match?.[1] || fallback
}

export default function BusinessReportsPage({
  isViewingUploaded = false,
  metadata = null,
  analytics = null,
  inventory = null,
  recommendationsData = null,
  forecastSummary = null,
  onNavigateUpload,
}) {
  const [downloadingKey, setDownloadingKey] = useState('')
  const [statusMessage, setStatusMessage] = useState('')
  const [errorMessage, setErrorMessage] = useState('')

  const datasetId = metadata?.dataset_id

  if (!isViewingUploaded || !datasetId) {
    return (
      <div className="ws-page">
        <section className="ws-card">
          <div className="ws-card__header">
            <div>
              <h2 className="ws-card__title">Business Reports &amp; Exports</h2>
              <p className="ws-card__subtitle">
                Download a complete PDF report or individual CSV exports from your
                actual uploaded sales datasets.
              </p>
            </div>
            <span className="demo-badge">Requires Uploaded CSV</span>
          </div>
          <div className="ws-empty-inline">
            No uploaded dataset is currently selected. Reports never mix synthetic
            demo data into real business exports. Upload a CSV or choose a saved
            dataset from the top header dropdown to enable downloads.
          </div>
          {typeof onNavigateUpload === 'function' && (
            <div style={{ marginTop: 14 }}>
              <button
                type="button"
                className="btn btn--primary upload-btn"
                onClick={onNavigateUpload}
              >
                Upload Sales Data
              </button>
            </div>
          )}
        </section>
      </div>
    )
  }

  const triggerDownload = async (key, endpointPath, fallbackFilename) => {
    try {
      setDownloadingKey(key)
      setStatusMessage('')
      setErrorMessage('')

      const response = await fetch(`${API_BASE}${endpointPath}`)
      if (!response.ok) {
        let detail = `Download failed (HTTP ${response.status}).`
        try {
          const errJson = await response.json()
          if (errJson?.detail) detail = errJson.detail
        } catch {
          // keep default message
        }
        setErrorMessage(detail)
        return
      }

      const blob = await response.blob()
      const filename = extractFilename(
        response.headers.get('content-disposition'),
        fallbackFilename
      )
      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = filename
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(url)

      setStatusMessage(`Downloaded "${filename}" successfully.`)
    } catch {
      setErrorMessage(
        'Unable to reach the MarketMind AI backend to generate this report.'
      )
    } finally {
      setDownloadingKey('')
    }
  }

  const csvExports = [
    {
      key: 'sales',
      title: 'Sales Analytics CSV',
      description:
        'Daily units sold, revenue, and gross profit (blank when Cost_Price is missing).',
      path: `/api/datasets/${encodeURIComponent(datasetId)}/exports/sales`,
      fallback: `marketmind_${datasetId}_sales_analytics.csv`,
      badge: analytics?.summary ? `${analytics.daily_trends?.length || 0} days` : 'Ready',
    },
    {
      key: 'products',
      title: 'Product Performance CSV',
      description:
        'Product-wise units sold, revenue, revenue share, average price, cost, profit, and margin.',
      path: `/api/datasets/${encodeURIComponent(datasetId)}/exports/products`,
      fallback: `marketmind_${datasetId}_product_performance.csv`,
      badge: `${analytics?.products?.length || metadata.products?.length || 0} products`,
    },
    {
      key: 'forecast',
      title: 'Demand Forecasts CSV',
      description:
        '7-day predictions with model name and forecast status (lists insufficient-history products transparently).',
      path: `/api/datasets/${encodeURIComponent(datasetId)}/exports/forecast`,
      fallback: `marketmind_${datasetId}_demand_forecast.csv`,
      badge:
        forecastSummary?.forecast_mode === 'insufficient_history'
          ? 'Insufficient history'
          : forecastSummary?.forecast_mode || 'Evaluated',
    },
    {
      key: 'inventory',
      title: 'Inventory Intelligence CSV',
      description:
        'Latest stock snapshot, reorder level, lead time, days remaining, status, and supported reorder quantities.',
      path: `/api/datasets/${encodeURIComponent(datasetId)}/exports/inventory`,
      fallback: `marketmind_${datasetId}_inventory_intelligence.csv`,
      badge: inventory?.summary?.has_stock_column ? 'Stock included' : 'No stock column',
    },
    {
      key: 'recommendations',
      title: 'Business Recommendations CSV',
      description:
        'Prioritized recommendations with category, explanation, reasoning, limitations, and supporting metrics.',
      path: `/api/datasets/${encodeURIComponent(datasetId)}/exports/recommendations`,
      fallback: `marketmind_${datasetId}_recommendations.csv`,
      badge: `${recommendationsData?.summary?.total_recommendations ?? '—'} items`,
    },
  ]

  return (
    <div className="ws-page">
      <div className="ws-dataset-banner">
        <div>
          <span className="ws-dataset-banner__label">Report Source Dataset</span>
          <strong className="ws-dataset-banner__name">
            {metadata.original_filename}
          </strong>
          <span className="ws-dataset-banner__meta">
            {metadata.total_rows} rows &middot; {metadata.products?.length || 0} product
            {metadata.products?.length === 1 ? '' : 's'}
            {metadata.date_range
              ? ` · ${metadata.date_range.start} to ${metadata.date_range.end}`
              : ''}
          </span>
        </div>
        <span className="ws-mode-pill ws-mode-pill--real">Uploaded CSV Only</span>
      </div>

      {statusMessage && (
        <div className="upload-alert upload-alert--success ws-global-alert" role="status">
          {statusMessage}
        </div>
      )}

      {errorMessage && (
        <div className="upload-alert upload-alert--error ws-global-alert" role="alert">
          {errorMessage}
        </div>
      )}

      <section className="ws-card reports-pdf-card">
        <div className="reports-pdf-card__top">
          <div>
            <span className="ws-tag ws-tag--accent">Executive PDF</span>
            <h2 className="ws-card__title" style={{ marginTop: 8 }}>
              MarketMind AI – Business Intelligence Report (PDF)
            </h2>
            <p className="ws-card__subtitle">
              Multi-page downloadable PDF with page numbers, tables, model evaluation,
              inventory health, prioritized recommendations, and explicit data limitations.
            </p>
          </div>

          <button
            type="button"
            className="btn btn--primary"
            disabled={downloadingKey !== ''}
            onClick={() =>
              triggerDownload(
                'pdf',
                `/api/datasets/${encodeURIComponent(datasetId)}/reports/pdf`,
                `marketmind_${datasetId}_business_report.pdf`
              )
            }
          >
            {downloadingKey === 'pdf' ? 'Generating PDF...' : 'Download PDF Report'}
          </button>
        </div>

        <div className="reports-includes">
          <span>Executive Summary</span>
          <span>Actual Sales Analytics</span>
          <span>Product Performance</span>
          <span>Forecast &amp; RF vs Baseline</span>
          <span>Inventory Status</span>
          <span>Prioritized Recommendations</span>
          <span>Limitations &amp; Assumptions</span>
        </div>
      </section>

      <section className="ws-card">
        <div className="ws-card__header">
          <div>
            <h2 className="ws-card__title">Individual CSV Exports</h2>
            <p className="ws-card__subtitle">
              Clean, properly escaped UTF-8 CSV files generated solely from the
              currently selected dataset. Missing optional values remain blank.
            </p>
          </div>
        </div>

        <div className="reports-grid">
          {csvExports.map((item) => (
            <article key={item.key} className="reports-item">
              <div className="reports-item__top">
                <h3 className="reports-item__title">{item.title}</h3>
                <span className="ws-tag">{item.badge}</span>
              </div>
              <p className="reports-item__desc">{item.description}</p>
              <button
                type="button"
                className="btn btn--secondary upload-btn"
                disabled={downloadingKey !== ''}
                onClick={() => triggerDownload(item.key, item.path, item.fallback)}
              >
                {downloadingKey === item.key ? 'Preparing...' : 'Download CSV'}
              </button>
            </article>
          ))}
        </div>
      </section>
    </div>
  )
}
