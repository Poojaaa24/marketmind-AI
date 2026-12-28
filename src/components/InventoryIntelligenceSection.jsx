function getStatusBadgeClass(status) {
  switch (status) {
    case 'Out of Stock':
      return 'inv-badge--out'
    case 'Low Stock':
      return 'inv-badge--low'
    case 'Healthy Stock':
      return 'inv-badge--healthy'
    default:
      return 'inv-badge--unknown'
  }
}

export default function InventoryIntelligenceSection({
  inventory = null,
  loading = false,
  error = '',
  isViewingUploaded = false,
}) {
  if (!isViewingUploaded) {
    return (
      <section className="panel-card inventory-panel" aria-labelledby="inventory-heading">
        <div className="panel-card__header">
          <div>
            <h2 id="inventory-heading" className="panel-card__title">
              Inventory Intelligence
            </h2>
            <p className="panel-card__subtitle">
              Stock status, estimated days remaining, and reorder guidance calculated
              from actual uploaded inventory columns.
            </p>
          </div>
          <span className="demo-badge">Requires Uploaded CSV</span>
        </div>
        <div className="recommendations-empty" role="status">
          <p className="recommendations-empty__title">
            Switch to an uploaded CSV dataset to view inventory intelligence.
          </p>
          <p className="recommendations-empty__text">
            Include optional <code>Stock_On_Hand</code>, <code>Reorder_Level</code>, and{' '}
            <code>Lead_Time_Days</code> columns in your CSV to unlock stock alerts
            and reorder guidance.
          </p>
        </div>
      </section>
    )
  }

  if (loading) {
    return (
      <section className="panel-card inventory-panel" aria-labelledby="inventory-heading">
        <h2 id="inventory-heading" className="panel-card__title">
          Inventory Intelligence
        </h2>
        <p className="panel-card__subtitle">Analyzing latest stock levels and reorder thresholds...</p>
      </section>
    )
  }

  if (error) {
    return (
      <section className="panel-card inventory-panel" aria-labelledby="inventory-heading">
        <h2 id="inventory-heading" className="panel-card__title">
          Inventory Intelligence
        </h2>
        <div className="upload-alert upload-alert--error" role="alert">
          {error}
        </div>
      </section>
    )
  }

  if (!inventory || !inventory.summary) {
    return null
  }

  const {
    summary,
    products = [],
    recommendations = [],
    unavailable_data_notes: unavailableNotes = [],
  } = inventory

  return (
    <section className="panel-card inventory-panel" aria-labelledby="inventory-heading">
      <div className="panel-card__header inventory-panel__header">
        <div>
          <h2 id="inventory-heading" className="panel-card__title">
            Inventory Intelligence
          </h2>
          <p className="panel-card__subtitle">
            Uses the latest valid stock snapshot per product (never sums repeated
            daily snapshots).
          </p>
        </div>
        <span className="demo-badge">
          {summary.has_stock_column
            ? `${summary.products_with_known_stock} / ${summary.total_products} Known`
            : 'No Stock Data'}
        </span>
      </div>

      <div className="analytics-kpi-grid">
        <article className="kpi-card">
          <div className="kpi-card__header">
            <span className="kpi-card__label">Known Stock</span>
            <span className="kpi-card__pill">Products</span>
          </div>
          <div className="kpi-card__value">{summary.products_with_known_stock}</div>
          <p className="kpi-card__subtitle">
            {summary.unknown_stock_count > 0
              ? `${summary.unknown_stock_count} product(s) marked Unknown`
              : 'All products have stock data'}
          </p>
        </article>

        <article className="kpi-card">
          <div className="kpi-card__header">
            <span className="kpi-card__label">Out of Stock</span>
            <span className="kpi-card__pill inv-pill--out">Alert</span>
          </div>
          <div className="kpi-card__value">{summary.out_of_stock_count}</div>
          <p className="kpi-card__subtitle">Latest stock equals 0</p>
        </article>

        <article className="kpi-card">
          <div className="kpi-card__header">
            <span className="kpi-card__label">Low Stock</span>
            <span className="kpi-card__pill inv-pill--low">Reorder</span>
          </div>
          <div className="kpi-card__value">{summary.low_stock_count}</div>
          <p className="kpi-card__subtitle">At or below reorder level</p>
        </article>

        <article className="kpi-card">
          <div className="kpi-card__header">
            <span className="kpi-card__label">Healthy Stock</span>
            <span className="kpi-card__pill">OK</span>
          </div>
          <div className="kpi-card__value">{summary.healthy_stock_count}</div>
          <p className="kpi-card__subtitle">
            {summary.overstock_warning_count > 0
              ? `${summary.overstock_warning_count} overstock warning(s)`
              : 'Above reorder level'}
          </p>
        </article>
      </div>

      {unavailableNotes.length > 0 && (
        <div className="upload-alert upload-alert--warning" role="note">
          <strong>Missing / Optional Inventory Data:</strong>
          <ul className="analytics-unavailable__list">
            {unavailableNotes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </div>
      )}

      {products.length > 0 && (
        <div className="analytics-card inventory-table-card">
          <h3 className="analytics-card__title">Product-Wise Inventory Status</h3>
          <div className="upload-table-wrap">
            <table className="upload-preview-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Latest Stock</th>
                  <th>Reorder Level</th>
                  <th>Lead Time</th>
                  <th>Avg Daily Sales</th>
                  <th>Days Remaining</th>
                  <th>Status</th>
                  <th>Risk</th>
                  <th>Suggested Order</th>
                </tr>
              </thead>
              <tbody>
                {products.map((item) => (
                  <tr key={item.product}>
                    <td>
                      <strong>{item.product}</strong>
                    </td>
                    <td>
                      {item.stock_on_hand !== null ? (
                        <div>
                          <div>{item.stock_on_hand}</div>
                          {item.stock_as_of_date && (
                            <span className="inv-subtext">as of {item.stock_as_of_date}</span>
                          )}
                        </div>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>{item.reorder_level !== null ? item.reorder_level : '—'}</td>
                    <td>
                      {item.lead_time_days !== null ? `${item.lead_time_days}d` : '—'}
                    </td>
                    <td>{item.avg_daily_units_sold ?? '—'}</td>
                    <td title={item.days_remaining_note || undefined}>
                      {item.days_of_stock_remaining !== null
                        ? `${item.days_of_stock_remaining}d`
                        : '—'}
                    </td>
                    <td>
                      <span
                        className={`priority-badge ${getStatusBadgeClass(item.stock_status)}`}
                        title={item.status_reason}
                      >
                        {item.stock_status}
                      </span>
                    </td>
                    <td>{item.stockout_risk || '—'}</td>
                    <td title={item.calculation_explanation || undefined}>
                      {item.suggested_reorder_qty !== null
                        ? `${item.suggested_reorder_qty} units`
                        : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {recommendations.length > 0 && (
        <div className="inventory-recs">
          <h3 className="analytics-card__title">Reorder Recommendations</h3>
          <div className="recommendations-grid">
            {recommendations.map((rec) => {
              const pKey = rec.priority.toLowerCase()
              return (
                <article
                  key={`${rec.product}-${rec.title}`}
                  className={`rec-card rec-card--${pKey}`}
                >
                  <div className="rec-card__top">
                    <span className={`priority-badge priority-badge--${pKey}`}>
                      {rec.priority} Priority
                    </span>
                    <span className="rec-card__category">{rec.stock_status}</span>
                  </div>
                  <h4 className="rec-card__title">{rec.title}</h4>
                  <div className="rec-card__meta">
                    <span className="rec-card__product">{rec.product}</span>
                    {rec.suggested_reorder_qty !== null && (
                      <span className="rec-card__metric">
                        Suggested: {rec.suggested_reorder_qty} units
                      </span>
                    )}
                  </div>
                  <p className="rec-card__explanation">{rec.reason}</p>
                  {rec.calculation_explanation && (
                    <p className="inv-calc-note">{rec.calculation_explanation}</p>
                  )}
                  <div className="rec-card__action">
                    <span className="rec-card__action-label">Recommended action</span>
                    <p>{rec.action}</p>
                  </div>
                </article>
              )
            })}
          </div>
        </div>
      )}

      <p className="recommendations-note">{summary.safety_stock_assumption}</p>
    </section>
  )
}
