const MODE_LABELS = {
  demo_synthetic: { text: 'Synthetic Demo Model', tone: 'low' },
  business_trained: { text: 'Business-Trained RF', tone: 'high-good' },
  business_trained_mixed_models: { text: 'Mixed (RF + Baseline)', tone: 'medium' },
  baseline_preferred: { text: 'Baseline Selected', tone: 'medium' },
  mixed: { text: 'Mixed (Some Insufficient)', tone: 'medium' },
  insufficient_history: { text: 'Insufficient History', tone: 'high' },
}

const VERDICT_LABELS = {
  rf_outperformed_baseline: 'RF beat baseline',
  baseline_outperformed_rf: 'Baseline beat RF',
  tied_with_baseline: 'Tied (baseline chosen)',
  insufficient_history: 'Not enough history',
}

export default function ForecastEvaluationCard({
  isViewingUploaded = false,
  forecastSummary = null,
}) {
  if (!isViewingUploaded) {
    return (
      <div className="eval-card eval-card--demo" role="note">
        <div className="eval-card__header">
          <span className="eval-card__title">Forecast Model Source</span>
          <span className="priority-badge priority-badge--low">
            Synthetic Demo Model
          </span>
        </div>
        <p className="eval-card__text">
          You are viewing predictions from the original demo Random Forest model
          trained on synthetic sample data (<code>sales_history.csv</code>). Upload
          your own sales CSV (28+ days per product recommended; 60+ for stronger
          evaluation) to train and chronologically evaluate a business-specific
          model against a simple baseline.
        </p>
      </div>
    )
  }

  if (!forecastSummary) {
    return null
  }

  const modeInfo = MODE_LABELS[forecastSummary.forecast_mode] || {
    text: forecastSummary.forecast_mode || 'Unknown',
    tone: 'low',
  }
  const evaluations = Array.isArray(forecastSummary.product_evaluations)
    ? forecastSummary.product_evaluations
    : []

  const badgeClass =
    modeInfo.tone === 'high-good'
      ? 'trend-chip--rising'
      : modeInfo.tone === 'high'
        ? 'priority-badge--high'
        : modeInfo.tone === 'medium'
          ? 'priority-badge--medium'
          : 'priority-badge--low'

  return (
    <div className="eval-card" aria-label="Forecast model evaluation">
      <div className="eval-card__header">
        <div>
          <h3 className="eval-card__title">
            Model Evaluation &amp; Forecast Transparency
          </h3>
          <p className="eval-card__subtitle">
            Chronological train/test split compared against{' '}
            {forecastSummary.baseline_name || '7-observation moving average'}.
            Missing-date policy:{' '}
            <strong>
              {forecastSummary.missing_date_policy === 'filled_as_zero'
                ? 'Filled missing dates as 0 (opt-in)'
                : 'Recorded dates only (missing dates NOT assumed 0)'}
            </strong>
            .
          </p>
        </div>
        <span className={`priority-badge ${badgeClass}`}>{modeInfo.text}</span>
      </div>

      {forecastSummary.forecast_mode === 'insufficient_history' && (
        <div className="upload-alert upload-alert--warning" role="note">
          <strong>No Personalized Forecast Generated:</strong> Every product in
          this dataset has fewer than{' '}
          {forecastSummary.min_observations_required || 28} observations. To
          avoid misleading predictions, the synthetic demo model was{' '}
          <strong>not</strong> substituted. Real sales analytics are still
          available below.
        </div>
      )}

      {evaluations.length > 0 && (
        <div className="upload-table-wrap">
          <table className="upload-preview-table">
            <thead>
              <tr>
                <th>Product</th>
                <th>Status / Model</th>
                <th>Train / Test</th>
                <th>RF MAE / RMSE</th>
                <th>Baseline MAE / RMSE</th>
                <th>Verdict</th>
                <th>Missing Dates</th>
              </tr>
            </thead>
            <tbody>
              {evaluations.map((item) => (
                <tr key={item.product}>
                  <td>
                    <strong>{item.product}</strong>
                  </td>
                  <td>
                    {item.selected_model === 'random_forest'
                      ? 'Business RF'
                      : item.selected_model === 'moving_average_7_baseline'
                        ? 'MA-7 Baseline'
                        : 'Insufficient'}
                  </td>
                  <td>
                    {item.train_rows > 0
                      ? `${item.train_rows} / ${item.test_rows}`
                      : `${item.observations_used} total`}
                  </td>
                  <td>
                    {item.rf_mae !== null
                      ? `${item.rf_mae} / ${item.rf_rmse}`
                      : '—'}
                  </td>
                  <td>
                    {item.baseline_mae !== null
                      ? `${item.baseline_mae} / ${item.baseline_rmse}`
                      : '—'}
                  </td>
                  <td>{VERDICT_LABELS[item.evaluation_verdict] || item.evaluation_verdict}</td>
                  <td>{item.missing_dates_count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="eval-notes">
        {evaluations
          .filter((item) => item.status === 'insufficient_history' || item.limitations?.length > 0)
          .map((item) => (
            <p key={item.product} className="eval-note-line">
              <strong>{item.product}:</strong>{' '}
              {item.status === 'insufficient_history'
                ? item.reason
                : item.limitations.join(' ')}
            </p>
          ))}
        {forecastSummary.disclaimer && (
          <p className="eval-disclaimer">{forecastSummary.disclaimer}</p>
        )}
      </div>
    </div>
  )
}
