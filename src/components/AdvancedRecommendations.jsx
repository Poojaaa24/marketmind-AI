import { useMemo, useState } from 'react'

const PRIORITY_OPTIONS = ['ALL', 'CRITICAL', 'HIGH', 'MEDIUM', 'LOW']

function formatMetricLabel(key) {
  return key
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase())
}

function formatMetricValue(key, value) {
  if (value === null || value === undefined) return '—'
  if (Array.isArray(value)) return value.join(', ')
  if (key.includes('pct')) return `${value}%`
  if (key.includes('days_of_stock')) return `${value} days`
  if (key === 'lead_time_days') return `${value} day${value === 1 ? '' : 's'}`
  return String(value)
}

function getPriorityClass(priority) {
  switch (priority) {
    case 'CRITICAL':
      return 'critical'
    case 'HIGH':
      return 'high'
    case 'MEDIUM':
      return 'medium'
    default:
      return 'low'
  }
}

export default function AdvancedRecommendations({
  data = null,
  loading = false,
  error = '',
}) {
  const [priorityFilter, setPriorityFilter] = useState('ALL')
  const [categoryFilter, setCategoryFilter] = useState('ALL')

  const recommendations = useMemo(
    () => (Array.isArray(data?.recommendations) ? data.recommendations : []),
    [data]
  )

  const categories = useMemo(() => {
    const unique = new Set(recommendations.map((rec) => rec.category).filter(Boolean))
    return ['ALL', ...Array.from(unique)]
  }, [recommendations])

  const filteredRecommendations = useMemo(() => {
    return recommendations.filter((rec) => {
      if (priorityFilter !== 'ALL' && rec.priority !== priorityFilter) {
        return false
      }
      if (categoryFilter !== 'ALL' && rec.category !== categoryFilter) {
        return false
      }
      return true
    })
  }, [recommendations, priorityFilter, categoryFilter])

  if (loading) {
    return (
      <section className="panel-card recommendations-panel" aria-labelledby="adv-rec-heading">
        <h2 id="adv-rec-heading" className="panel-card__title">
          Advanced Business Recommendations
        </h2>
        <p className="panel-card__subtitle">
          Combining sales analytics, data-aware forecasts, and inventory health...
        </p>
      </section>
    )
  }

  if (error) {
    return (
      <section className="panel-card recommendations-panel" aria-labelledby="adv-rec-heading">
        <h2 id="adv-rec-heading" className="panel-card__title">
          Advanced Business Recommendations
        </h2>
        <div className="upload-alert upload-alert--error" role="alert">
          {error}
        </div>
      </section>
    )
  }

  if (!data || !data.summary) {
    return (
      <section className="panel-card recommendations-panel" aria-labelledby="adv-rec-heading">
        <div className="panel-card__header">
          <div>
            <h2 id="adv-rec-heading" className="panel-card__title">
              Advanced Business Recommendations
            </h2>
            <p className="panel-card__subtitle">
              Evidence-based suggestions combining sales, forecast, and inventory data.
            </p>
          </div>
        </div>
        <div className="recommendations-empty" role="status">
          <p className="recommendations-empty__title">
            No recommendation data available for this dataset yet.
          </p>
          <p className="recommendations-empty__text">
            Upload or select a dataset with valid sales records to generate
            prioritized, evidence-backed recommendations.
          </p>
        </div>
      </section>
    )
  }

  const { summary, assumptions = [] } = data

  return (
    <section className="panel-card recommendations-panel" aria-labelledby="adv-rec-heading">
      <div className="panel-card__header recommendations-panel__header">
        <div>
          <h2 id="adv-rec-heading" className="panel-card__title">
            Advanced Business Recommendations
          </h2>
          <p className="panel-card__subtitle">
            Evidence-based guidance for{' '}
            <strong>{data.metadata?.original_filename || 'selected dataset'}</strong>{' '}
            combining actual sales, data-aware forecasts, and inventory status.
          </p>
        </div>
        <span className="demo-badge">
          {summary.total_recommendations} Total
        </span>
      </div>

      <div className="adv-rec-kpis">
        <div className="adv-rec-kpi adv-rec-kpi--critical">
          <span className="adv-rec-kpi__value">{summary.critical_count}</span>
          <span className="adv-rec-kpi__label">Critical</span>
        </div>
        <div className="adv-rec-kpi adv-rec-kpi--high">
          <span className="adv-rec-kpi__value">{summary.high_count}</span>
          <span className="adv-rec-kpi__label">High</span>
        </div>
        <div className="adv-rec-kpi adv-rec-kpi--medium">
          <span className="adv-rec-kpi__value">{summary.medium_count}</span>
          <span className="adv-rec-kpi__label">Medium</span>
        </div>
        <div className="adv-rec-kpi adv-rec-kpi--low">
          <span className="adv-rec-kpi__value">{summary.low_count}</span>
          <span className="adv-rec-kpi__label">Low</span>
        </div>
      </div>

      <div className="adv-rec-filters">
        <div className="adv-rec-filter-group" role="group" aria-label="Filter by priority">
          <span className="adv-rec-filter-label">Priority:</span>
          {PRIORITY_OPTIONS.map((option) => (
            <button
              key={option}
              type="button"
              className={`adv-filter-chip${priorityFilter === option ? ' is-active' : ''}`}
              onClick={() => setPriorityFilter(option)}
            >
              {option === 'ALL' ? 'All' : option}
            </button>
          ))}
        </div>

        <label className="adv-rec-select-wrap" htmlFor="adv-rec-category-select">
          <span className="adv-rec-filter-label">Category:</span>
          <select
            id="adv-rec-category-select"
            className="adv-rec-select"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
          >
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat === 'ALL' ? 'All Categories' : cat}
              </option>
            ))}
          </select>
        </label>
      </div>

      {filteredRecommendations.length === 0 ? (
        <div className="recommendations-empty" role="status">
          <p className="recommendations-empty__title">
            No recommendations match the current filter.
          </p>
          <p className="recommendations-empty__text">
            Reset the priority or category filter to view all{' '}
            {recommendations.length} recommendation(s).
          </p>
        </div>
      ) : (
        <div className="recommendations-grid">
          {filteredRecommendations.map((rec) => {
            const pClass = getPriorityClass(rec.priority)
            const metricEntries = Object.entries(rec.supporting_data || {}).filter(
              ([, val]) => val !== null && val !== undefined && val !== ''
            )

            return (
              <article key={rec.id} className={`rec-card rec-card--${pClass}`}>
                <div className="rec-card__top">
                  <span className={`priority-badge adv-priority--${pClass}`}>
                    {rec.priority}
                  </span>
                  <span className="rec-card__category">{rec.category}</span>
                </div>

                <h3 className="rec-card__title">{rec.title}</h3>

                {rec.product && (
                  <div className="rec-card__meta">
                    <span className="rec-card__product">{rec.product}</span>
                  </div>
                )}

                <p className="rec-card__explanation">{rec.explanation}</p>

                {metricEntries.length > 0 && (
                  <div className="adv-evidence-grid">
                    {metricEntries.slice(0, 6).map(([key, value]) => (
                      <div key={key} className="adv-evidence-chip">
                        <span className="adv-evidence-chip__key">
                          {formatMetricLabel(key)}
                        </span>
                        <strong className="adv-evidence-chip__val">
                          {formatMetricValue(key, value)}
                        </strong>
                      </div>
                    ))}
                  </div>
                )}

                {rec.reasoning && (
                  <p className="inv-calc-note">
                    <strong>Reasoning:</strong> {rec.reasoning}
                  </p>
                )}

                {rec.missing_data_limitations?.length > 0 && (
                  <p className="adv-limitation-note">
                    <strong>Data limitation:</strong>{' '}
                    {rec.missing_data_limitations.join(', ')}
                  </p>
                )}

                <div className="rec-card__action">
                  <span className="rec-card__action-label">Recommended action</span>
                  <p>{rec.action}</p>
                </div>
              </article>
            )
          })}
        </div>
      )}

      {assumptions.length > 0 && (
        <details className="adv-assumptions">
          <summary>View transparent rules &amp; assumptions</summary>
          <ul>
            {assumptions.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </details>
      )}
    </section>
  )
}
