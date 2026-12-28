function formatCurrencyValue(value, currencySymbol = '₹') {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) {
    return '—'
  }
  return `${currencySymbol}${Number(value).toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`
}

export default function OverviewPage({
  isViewingUploaded,
  metadata,
  analytics,
  inventory,
  recommendationsData,
  forecastSummary,
  displayedForecastData = [],
  currencySymbol = '₹',
  onNavigate,
}) {
  const summary = analytics?.summary || null
  const invSummary = inventory?.summary || null
  const recSummary = recommendationsData?.summary || null
  const topProducts = isViewingUploaded
    ? (analytics?.products || []).slice(0, 4)
    : []

  const alerts = isViewingUploaded
    ? (recommendationsData?.alerts || []).slice(0, 4)
    : []

  const recentRecs = isViewingUploaded
    ? (recommendationsData?.recommendations || []).slice(0, 4)
    : []

  const demoProducts = !isViewingUploaded
    ? Object.entries(
        displayedForecastData.reduce((acc, row) => {
          acc[row.Product] = (acc[row.Product] || 0) + Number(row.Predicted_Units || 0)
          return acc
        }, {})
      )
        .map(([product, units]) => ({ product, units: Math.round(units * 100) / 100 }))
        .sort((a, b) => b.units - a.units)
        .slice(0, 4)
    : []

  const forecastStatusLabel = !isViewingUploaded
    ? 'Demo Synthetic Model'
    : forecastSummary?.forecast_mode === 'business_trained'
      ? 'Business-Trained RF'
      : forecastSummary?.forecast_mode === 'baseline_preferred'
        ? 'Baseline Selected'
        : forecastSummary?.forecast_mode === 'business_trained_mixed_models'
          ? 'Mixed (RF + Baseline)'
          : forecastSummary?.forecast_mode === 'mixed'
            ? 'Mixed Coverage'
            : forecastSummary?.forecast_mode === 'insufficient_history'
              ? 'Insufficient History'
              : 'Not Evaluated'

  return (
    <div className="ws-page">
      <div className="ws-dataset-banner">
        <div>
          <span className="ws-dataset-banner__label">Active Dataset</span>
          <strong className="ws-dataset-banner__name">
            {isViewingUploaded
              ? metadata?.original_filename || 'Uploaded CSV Dataset'
              : 'Original Demo Forecast (Synthetic Sample Data)'}
          </strong>
          {isViewingUploaded && metadata?.date_range && (
            <span className="ws-dataset-banner__meta">
              {metadata.total_rows} rows &middot; {metadata.products?.length || 0} product
              {metadata.products?.length === 1 ? '' : 's'} &middot; {metadata.date_range.start} to{' '}
              {metadata.date_range.end}
            </span>
          )}
        </div>
        <span className={`ws-mode-pill${isViewingUploaded ? ' ws-mode-pill--real' : ''}`}>
          {isViewingUploaded ? 'Uploaded CSV Mode' : 'Demo Forecast Mode'}
        </span>
      </div>

      <div className="ws-kpi-grid">
        <article className="ws-card ws-kpi">
          <div className="ws-kpi__top">
            <span className="ws-kpi__label">Total Sales Revenue</span>
            <span className="ws-tag">{isViewingUploaded ? 'Actual' : 'Unavailable'}</span>
          </div>
          <div className="ws-kpi__value">
            {isViewingUploaded && summary
              ? formatCurrencyValue(summary.total_revenue, currencySymbol)
              : '—'}
          </div>
          <p className="ws-kpi__hint">
            {isViewingUploaded && summary
              ? `${summary.unique_days} active sales day(s)`
              : 'Upload a CSV to view actual revenue'}
          </p>
        </article>

        <article className="ws-card ws-kpi">
          <div className="ws-kpi__top">
            <span className="ws-kpi__label">Total Units Sold</span>
            <span className="ws-tag">{isViewingUploaded ? 'Actual' : 'Unavailable'}</span>
          </div>
          <div className="ws-kpi__value">
            {isViewingUploaded && summary
              ? Number(summary.total_units_sold).toLocaleString('en-IN')
              : '—'}
          </div>
          <p className="ws-kpi__hint">
            {isViewingUploaded && summary
              ? `Avg ${formatCurrencyValue(summary.average_selling_price, currencySymbol)} / unit`
              : 'Actual units require an uploaded CSV'}
          </p>
        </article>

        <article className="ws-card ws-kpi">
          <div className="ws-kpi__top">
            <span className="ws-kpi__label">Forecast Status</span>
            <span className="ws-tag ws-tag--accent">Predicted</span>
          </div>
          <div className="ws-kpi__value ws-kpi__value--text">{forecastStatusLabel}</div>
          <p className="ws-kpi__hint">
            {isViewingUploaded
              ? displayedForecastData.length > 0
                ? `${displayedForecastData.length} prediction row(s)`
                : 'Needs 28+ observations per product'
              : `${displayedForecastData.length} synthetic demo predictions`}
          </p>
        </article>

        <article className="ws-card ws-kpi">
          <div className="ws-kpi__top">
            <span className="ws-kpi__label">Inventory Health</span>
            <span className="ws-tag">{invSummary?.has_stock_column ? 'Stock' : 'No Stock'}</span>
          </div>
          <div className="ws-kpi__value ws-kpi__value--text">
            {isViewingUploaded && invSummary?.has_stock_column
              ? `${invSummary.out_of_stock_count} Out · ${invSummary.low_stock_count} Low`
              : 'Unavailable'}
          </div>
          <p className="ws-kpi__hint">
            {isViewingUploaded && invSummary?.has_stock_column
              ? `${invSummary.healthy_stock_count} healthy · ${invSummary.unknown_stock_count} unknown`
              : 'Add Stock_On_Hand column to analyze'}
          </p>
        </article>
      </div>

      <div className="ws-two-col">
        <section className="ws-card">
          <div className="ws-card__header">
            <div>
              <h2 className="ws-card__title">Critical &amp; High Alerts</h2>
              <p className="ws-card__subtitle">
                Immediate stock, profit, or demand signals from your selected dataset
              </p>
            </div>
            <button
              type="button"
              className="ws-link-btn"
              onClick={() => onNavigate('recommendations')}
            >
              View all
            </button>
          </div>

          {!isViewingUploaded ? (
            <div className="ws-empty-inline">
              No real business alerts in Demo Forecast mode. Switch to an uploaded
              CSV to review evidence-based alerts.
            </div>
          ) : alerts.length === 0 ? (
            <div className="ws-empty-inline">
              No CRITICAL or HIGH alerts were triggered for this dataset
              {recSummary ? ` (${recSummary.total_recommendations} total notes available).` : '.'}
            </div>
          ) : (
            <div className="ws-list">
              {alerts.map((alert) => (
                <div key={alert.id} className="ws-list-item">
                  <div className="ws-list-item__top">
                    <span
                      className={`priority-badge adv-priority--${alert.priority.toLowerCase()}`}
                    >
                      {alert.priority}
                    </span>
                    {alert.product && (
                      <span className="rec-card__product">{alert.product}</span>
                    )}
                  </div>
                  <strong className="ws-list-item__title">{alert.title}</strong>
                  <p className="ws-list-item__text">{alert.explanation}</p>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="ws-card">
          <div className="ws-card__header">
            <div>
              <h2 className="ws-card__title">
                {isViewingUploaded ? 'Top-Performing Products' : 'Top Forecasted Demo Products'}
              </h2>
              <p className="ws-card__subtitle">
                {isViewingUploaded
                  ? 'Ranked by actual historical sales revenue'
                  : 'Synthetic 7-day predicted unit demand (demo only)'}
              </p>
            </div>
            <button
              type="button"
              className="ws-link-btn"
              onClick={() => onNavigate(isViewingUploaded ? 'analytics' : 'forecasting')}
            >
              Details
            </button>
          </div>

          {isViewingUploaded ? (
            topProducts.length === 0 ? (
              <div className="ws-empty-inline">No actual product records found.</div>
            ) : (
              <div className="ws-list">
                {topProducts.map((item) => (
                  <div key={item.product} className="ws-product-line">
                    <div>
                      <strong>{item.product}</strong>
                      <span className="ws-product-line__meta">
                        {item.units_sold} units sold &middot; {item.revenue_share_pct}% share
                      </span>
                    </div>
                    <strong className="ws-product-line__val">
                      {formatCurrencyValue(item.revenue, currencySymbol)}
                    </strong>
                  </div>
                ))}
              </div>
            )
          ) : (
            <div className="ws-list">
              {demoProducts.map((item) => (
                <div key={item.product} className="ws-product-line">
                  <div>
                    <strong>{item.product}</strong>
                    <span className="ws-product-line__meta">Predicted 7-day demo demand</span>
                  </div>
                  <strong className="ws-product-line__val">{item.units.toFixed(1)} units</strong>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="ws-card">
        <div className="ws-card__header">
          <div>
            <h2 className="ws-card__title">Recent Recommendations</h2>
            <p className="ws-card__subtitle">
              {isViewingUploaded
                ? 'Top prioritized evidence-based actions for the selected dataset'
                : 'Upload or select a CSV dataset to generate evidence-based recommendations'}
            </p>
          </div>
          <button
            type="button"
            className="ws-link-btn"
            onClick={() => onNavigate(isViewingUploaded ? 'recommendations' : 'upload')}
          >
            {isViewingUploaded ? 'Open Recommendations' : 'Upload Sales CSV'}
          </button>
        </div>

        {!isViewingUploaded ? (
          <div className="ws-empty-inline">
            Want personalized sales, stock, and demand insights? Open{' '}
            <strong>Upload Sales Data</strong> to upload your own CSV without
            changing the original demo forecast.
          </div>
        ) : recentRecs.length === 0 ? (
          <div className="ws-empty-inline">No recommendations available yet.</div>
        ) : (
          <div className="ws-recs-preview">
            {recentRecs.map((rec) => (
              <div key={rec.id} className="ws-rec-mini">
                <div className="ws-list-item__top">
                  <span
                    className={`priority-badge adv-priority--${rec.priority.toLowerCase()}`}
                  >
                    {rec.priority}
                  </span>
                  <span className="rec-card__category">{rec.category}</span>
                </div>
                <strong className="ws-list-item__title">{rec.title}</strong>
                <p className="ws-list-item__text">{rec.action}</p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
