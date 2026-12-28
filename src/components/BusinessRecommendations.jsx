import { useMemo } from 'react'
import { generateRecommendations } from '../utils/recommendations'

const TREND_LABELS = {
  rising: 'Rising',
  falling: 'Falling',
  stable: 'Stable',
}

export default function BusinessRecommendations({
  forecasts = [],
  isViewingUploaded = false,
  unseenProducts = [],
}) {
  const { recommendations, productMetrics, counts } = useMemo(
    () =>
      generateRecommendations(forecasts, {
        isViewingUploaded,
        unseenProducts,
      }),
    [forecasts, isViewingUploaded, unseenProducts]
  )

  const sourceLabel = isViewingUploaded ? 'Uploaded CSV' : 'Demo Forecast'

  return (
    <section
      className="panel-card recommendations-panel"
      aria-labelledby="recommendations-heading"
    >
      <div className="panel-card__header recommendations-panel__header">
        <div>
          <h2 id="recommendations-heading" className="panel-card__title">
            AI Business Recommendations
          </h2>
          <p className="panel-card__subtitle">
            Rule-based suggestions derived from the active {sourceLabel} 7-day
            demand predictions.
          </p>
        </div>

        <div
          className="recommendations-counts"
          aria-label="Recommendation counts by priority"
        >
          <span className="priority-badge priority-badge--high">
            {counts.High} High
          </span>
          <span className="priority-badge priority-badge--medium">
            {counts.Medium} Medium
          </span>
          <span className="priority-badge priority-badge--low">
            {counts.Low} Low
          </span>
        </div>
      </div>

      {recommendations.length === 0 ? (
        <div className="recommendations-empty" role="status">
          <p className="recommendations-empty__title">
            No forecast data available for recommendations yet.
          </p>
          <p className="recommendations-empty__text">
            Once predictions load from the Demo Forecast or an uploaded CSV,
            MarketMind AI will highlight stock, trend, and planning suggestions
            here.
          </p>
        </div>
      ) : (
        <>
          <div className="recommendations-trends" aria-label="Product demand trends">
            <span className="recommendations-trends__label">
              Forecast trends:
            </span>
            {productMetrics.map((item) => (
              <span
                key={item.product}
                className={`trend-chip trend-chip--${item.trend}`}
                title={`Early avg ${item.earlyAvg} vs late avg ${item.lateAvg} units/day`}
              >
                <span className="trend-chip__name">{item.product}</span>
                <span className="trend-chip__state">
                  {TREND_LABELS[item.trend]}
                </span>
              </span>
            ))}
          </div>

          <div className="recommendations-grid">
            {recommendations.map((rec) => {
              const priorityKey = rec.priority.toLowerCase()

              return (
                <article
                  key={rec.id}
                  className={`rec-card rec-card--${priorityKey}`}
                >
                  <div className="rec-card__top">
                    <span
                      className={`priority-badge priority-badge--${priorityKey}`}
                    >
                      {rec.priority} Priority
                    </span>
                    <span className="rec-card__category">{rec.category}</span>
                  </div>

                  <h3 className="rec-card__title">{rec.title}</h3>

                  {(rec.product || rec.metric) && (
                    <div className="rec-card__meta">
                      {rec.product && (
                        <span className="rec-card__product">{rec.product}</span>
                      )}
                      {rec.metric && (
                        <span className="rec-card__metric">{rec.metric}</span>
                      )}
                    </div>
                  )}

                  <p className="rec-card__explanation">{rec.explanation}</p>

                  <div className="rec-card__action">
                    <span className="rec-card__action-label">
                      Suggested action
                    </span>
                    <p>{rec.action}</p>
                  </div>
                </article>
              )
            })}
          </div>

          <p className="recommendations-note">
            Generated locally using transparent rule-based checks on the active
            7-day forecast (no external AI API or extra ML model). Predictions
            are estimates, not guarantees—verify with actual stock and sales
            data before making purchasing decisions.
          </p>
        </>
      )}
    </section>
  )
}
