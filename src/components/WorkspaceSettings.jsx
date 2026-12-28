export default function WorkspaceSettings({
  currencySymbol,
  onCurrencyChange,
  compactMode,
  onCompactModeChange,
  onBackToSite,
}) {
  return (
    <div className="ws-page">
      <section className="ws-card">
        <div className="ws-card__header">
          <div>
            <h2 className="ws-card__title">Workspace Preferences</h2>
            <p className="ws-card__subtitle">
              Basic display settings saved in your browser for this session.
            </p>
          </div>
        </div>

        <div className="ws-settings-list">
          <div className="ws-setting-row">
            <div>
              <strong>Currency Symbol</strong>
              <p className="ws-setting-row__desc">
                Formats revenue, selling price, cost, and gross profit displays.
                Does not convert currency values.
              </p>
            </div>
            <select
              aria-label="Currency symbol"
              className="adv-rec-select"
              value={currencySymbol}
              onChange={(e) => onCurrencyChange(e.target.value)}
            >
              <option value="₹">₹ (INR)</option>
              <option value="$">$ (USD)</option>
              <option value="€">€ (EUR)</option>
              <option value="£">£ (GBP)</option>
            </select>
          </div>

          <div className="ws-setting-row">
            <div>
              <strong>Compact Layout Spacing</strong>
              <p className="ws-setting-row__desc">
                Reduces card padding slightly on desktop screens to fit more
                tables and insights above the fold.
              </p>
            </div>
            <label className="ws-toggle-label">
              <input
                type="checkbox"
                checked={compactMode}
                onChange={(e) => onCompactModeChange(e.target.checked)}
              />
              <span>{compactMode ? 'Compact' : 'Comfortable'}</span>
            </label>
          </div>

          <div className="ws-setting-row">
            <div>
              <strong>Backend API Endpoint</strong>
              <p className="ws-setting-row__desc">
                Connected to local FastAPI service for forecasting, analytics,
                inventory, and recommendations.
              </p>
            </div>
            <code className="ws-code-pill">http://127.0.0.1:8000</code>
          </div>
        </div>
      </section>

      <section className="ws-card">
        <h2 className="ws-card__title">About This MVP</h2>
        <p className="ws-card__subtitle" style={{ marginTop: 8 }}>
          Authentication, user accounts, and cloud database storage are not
          enabled in Phase 7. Uploaded CSV datasets remain isolated under your
          local backend storage, and the original demo model stays untouched.
        </p>
        <div style={{ marginTop: 16 }}>
          <button
            type="button"
            className="btn btn--secondary upload-btn"
            onClick={onBackToSite}
          >
            Back to Marketing Website
          </button>
        </div>
      </section>
    </div>
  )
}
