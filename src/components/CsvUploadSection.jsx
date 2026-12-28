import { useCallback, useEffect, useRef, useState } from 'react'

const REQUIRED_COLUMNS = ['Date', 'Product', 'Units_Sold', 'Unit_Price']
const OPTIONAL_COLUMNS = [
  'Cost_Price',
  'Stock_On_Hand',
  'Reorder_Level',
  'Lead_Time_Days',
  'Category',
]

function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function formatUploadTime(isoString) {
  if (!isoString) return ''
  const parsed = new Date(isoString)
  if (Number.isNaN(parsed.getTime())) return ''
  return parsed.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export default function CsvUploadSection({
  uploadEndpoint = 'http://127.0.0.1:8000/api/upload',
  previewEndpoint = 'http://127.0.0.1:8000/api/datasets/preview',
  templateEndpoint = 'http://127.0.0.1:8000/api/template/csv',
  datasetsEndpoint = 'http://127.0.0.1:8000/api/datasets',
  uploadedMetadata = null,
  activeSource = 'default',
  onUploadSuccess,
  onSelectDataset,
  onViewUploadedForecast,
}) {
  const [selectedFile, setSelectedFile] = useState(null)
  const [fillMissingDates, setFillMissingDates] = useState(false)
  const [isDragging, setIsDragging] = useState(false)
  const [uploadStatus, setUploadStatus] = useState('idle') // idle | uploading | processing | success | error
  const [progress, setProgress] = useState(0)
  const [feedbackMessage, setFeedbackMessage] = useState('')

  const [previewData, setPreviewData] = useState(null)
  const [previewLoading, setPreviewLoading] = useState(false)

  const [datasets, setDatasets] = useState([])
  const [datasetsLoading, setDatasetsLoading] = useState(false)
  const [loadingDatasetId, setLoadingDatasetId] = useState('')
  const [historyError, setHistoryError] = useState('')

  const fileInputRef = useRef(null)
  const xhrRef = useRef(null)

  const fetchDatasets = useCallback(async () => {
    try {
      setDatasetsLoading(true)
      setHistoryError('')
      const response = await fetch(datasetsEndpoint)
      if (!response.ok) return
      const payload = await response.json()
      if (Array.isArray(payload.datasets)) {
        setDatasets(payload.datasets)
      }
    } catch {
      setHistoryError('Unable to load previous uploaded datasets right now.')
    } finally {
      setDatasetsLoading(false)
    }
  }, [datasetsEndpoint])

  useEffect(() => {
    const controller = new AbortController()

    async function loadInitialDatasets() {
      try {
        const response = await fetch(datasetsEndpoint, {
          signal: controller.signal,
        })
        if (!response.ok) return
        const payload = await response.json()
        if (!controller.signal.aborted && Array.isArray(payload.datasets)) {
          setDatasets(payload.datasets)
        }
      } catch (err) {
        if (err.name !== 'AbortError') {
          setHistoryError('Unable to load previous uploaded datasets right now.')
        }
      }
    }

    loadInitialDatasets()

    return () => controller.abort()
  }, [datasetsEndpoint])

  useEffect(() => {
    return () => {
      if (xhrRef.current) {
        xhrRef.current.abort()
        xhrRef.current = null
      }
    }
  }, [])

  const isBusy =
    uploadStatus === 'uploading' ||
    uploadStatus === 'processing' ||
    previewLoading

  const resetFileInput = () => {
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  const handleSelectFile = (file) => {
    if (!file) return

    setPreviewData(null)

    if (!file.name.toLowerCase().endsWith('.csv')) {
      setSelectedFile(null)
      resetFileInput()
      setUploadStatus('error')
      setProgress(0)
      setFeedbackMessage('Only .csv files are supported. Please select a valid CSV file.')
      return
    }

    if (file.size === 0) {
      setSelectedFile(null)
      resetFileInput()
      setUploadStatus('error')
      setProgress(0)
      setFeedbackMessage('The selected CSV file is empty.')
      return
    }

    setSelectedFile(file)
    setUploadStatus('idle')
    setProgress(0)
    setFeedbackMessage('')
  }

  const handleInputChange = (event) => {
    const file = event.target.files?.[0]
    handleSelectFile(file)
  }

  const handleDragOver = (event) => {
    event.preventDefault()
    if (!isBusy) {
      setIsDragging(true)
    }
  }

  const handleDragLeave = (event) => {
    event.preventDefault()
    setIsDragging(false)
  }

  const handleDrop = (event) => {
    event.preventDefault()
    setIsDragging(false)
    if (isBusy) return
    const file = event.dataTransfer.files?.[0]
    handleSelectFile(file)
  }

  const handleClearFile = () => {
    setSelectedFile(null)
    setPreviewData(null)
    resetFileInput()
    setUploadStatus('idle')
    setProgress(0)
    setFeedbackMessage('')
  }

  const handlePreview = async () => {
    if (!selectedFile || isBusy) return

    const formData = new FormData()
    formData.append('file', selectedFile)
    formData.append('fill_missing_dates', fillMissingDates ? 'true' : 'false')

    try {
      setPreviewLoading(true)
      setUploadStatus('idle')
      setFeedbackMessage('')

      const response = await fetch(previewEndpoint, {
        method: 'POST',
        body: formData,
      })

      let payload
      try {
        payload = await response.json()
      } catch {
        payload = null
      }

      if (!response.ok) {
        setPreviewData(null)
        setUploadStatus('error')
        setFeedbackMessage(
          payload?.detail ||
            `Preview failed (HTTP ${response.status}). Please check the CSV file.`
        )
        return
      }

      setPreviewData(payload)
    } catch {
      setPreviewData(null)
      setUploadStatus('error')
      setFeedbackMessage(
        'Unable to reach the MarketMind AI backend to preview this CSV.'
      )
    } finally {
      setPreviewLoading(false)
    }
  }

  const handleUpload = () => {
    if (!selectedFile || isBusy) return

    const formData = new FormData()
    formData.append('file', selectedFile)
    formData.append('fill_missing_dates', fillMissingDates ? 'true' : 'false')

    const xhr = new XMLHttpRequest()
    xhrRef.current = xhr

    setUploadStatus('uploading')
    setProgress(0)
    setFeedbackMessage('')

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        const percent = Math.round((event.loaded / event.total) * 100)
        setProgress(percent)
        if (percent >= 100) {
          setUploadStatus('processing')
        }
      }
    }

    xhr.onload = () => {
      xhrRef.current = null
      let payload

      try {
        payload = xhr.responseText ? JSON.parse(xhr.responseText) : null
      } catch {
        payload = null
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        if (!payload || !Array.isArray(payload.forecasts)) {
          setUploadStatus('error')
          setProgress(0)
          setFeedbackMessage('Received an invalid forecast response from the backend.')
          return
        }

        setProgress(100)
        setUploadStatus('success')
        setFeedbackMessage(
          payload.message || 'CSV uploaded, validated, and forecasted successfully.'
        )
        setSelectedFile(null)
        setPreviewData(null)
        resetFileInput()
        fetchDatasets()

        if (typeof onUploadSuccess === 'function') {
          onUploadSuccess(payload)
        }
        return
      }

      const detail =
        payload?.detail ||
        `Upload failed (HTTP ${xhr.status}). Please check the CSV file and try again.`

      setUploadStatus('error')
      setProgress(0)
      setFeedbackMessage(detail)
    }

    xhr.onerror = () => {
      xhrRef.current = null
      setUploadStatus('error')
      setProgress(0)
      setFeedbackMessage(
        'Unable to reach the MarketMind AI backend. Please verify the API server is running on http://127.0.0.1:8000.'
      )
    }

    xhr.onabort = () => {
      xhrRef.current = null
    }

    xhr.open('POST', uploadEndpoint, true)
    xhr.send(formData)
  }

  const handleLoadDataset = async (datasetId) => {
    if (!datasetId || loadingDatasetId) return

    try {
      setLoadingDatasetId(datasetId)
      setHistoryError('')
      setUploadStatus('idle')
      setFeedbackMessage('')

      const response = await fetch(`${datasetsEndpoint}/${encodeURIComponent(datasetId)}`)
      let payload
      try {
        payload = await response.json()
      } catch {
        payload = null
      }

      if (!response.ok || !Array.isArray(payload?.forecasts)) {
        setHistoryError(
          payload?.detail || 'Unable to load the selected dataset.'
        )
        return
      }

      if (typeof onSelectDataset === 'function') {
        onSelectDataset(payload)
      } else if (typeof onUploadSuccess === 'function') {
        onUploadSuccess(payload)
      }
      setUploadStatus('success')
      setFeedbackMessage(
        `Loaded saved dataset "${payload.metadata?.original_filename || datasetId}".`
      )
    } catch {
      setHistoryError('Unable to reach the backend while loading the saved dataset.')
    } finally {
      setLoadingDatasetId('')
    }
  }

  const productList = Array.isArray(uploadedMetadata?.products)
    ? uploadedMetadata.products
    : []
  const warnings = Array.isArray(uploadedMetadata?.warnings)
    ? uploadedMetadata.warnings
    : []
  const detectedOptional = Array.isArray(uploadedMetadata?.detected_optional_columns)
    ? uploadedMetadata.detected_optional_columns
    : []

  return (
    <div className="panel-card upload-panel">
      <div className="panel-card__header upload-panel__header">
        <div>
          <h2 className="panel-card__title">Upload Sales CSV</h2>
          <p className="panel-card__subtitle">
            Upload your historical sales CSV to preview data, save it separately,
            and generate a 7-day forecast without overwriting the demo dataset.
          </p>
        </div>

        <a
          href={templateEndpoint}
          download="marketmind_sales_template.csv"
          className="btn btn--secondary upload-btn"
        >
          Download CSV Template
        </a>
      </div>

      <div className="upload-schema-groups">
        <div className="upload-schema-row">
          <span className="upload-schema-label">Required columns:</span>
          <div className="upload-schema-pills" aria-label="Required CSV columns">
            {REQUIRED_COLUMNS.map((col) => (
              <span key={col} className="upload-schema-pill">
                {col}
              </span>
            ))}
            <span className="upload-schema-pill upload-schema-pill--note">
              7+ rows / product
            </span>
          </div>
        </div>

        <div className="upload-schema-row">
          <span className="upload-schema-label">Optional columns:</span>
          <div className="upload-schema-pills" aria-label="Optional CSV columns">
            {OPTIONAL_COLUMNS.map((col) => (
              <span key={col} className="upload-schema-pill upload-schema-pill--optional">
                {col}
              </span>
            ))}
          </div>
        </div>
        <p className="upload-schema-help">
          Optional columns are never required. If included, blank cells are
          allowed and reported during preview; non-blank values are validated.
        </p>
      </div>

      <div
        className={`upload-dropzone${isDragging ? ' is-dragging' : ''}${
          isBusy ? ' is-disabled' : ''
        }`}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <input
          ref={fileInputRef}
          id="marketmind-csv-input"
          type="file"
          accept=".csv,text/csv"
          className="upload-dropzone__input"
          onChange={handleInputChange}
          disabled={isBusy}
        />

        <div className="upload-dropzone__icon" aria-hidden="true">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
            <path
              d="M12 16V4M12 4L7.5 8.5M12 4L16.5 8.5M4 16V18C4 19.1046 4.89543 20 6 20H18C19.1046 20 20 19.1046 20 18V16"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>

        <div className="upload-dropzone__body">
          {selectedFile ? (
            <>
              <p className="upload-dropzone__filename">{selectedFile.name}</p>
              <p className="upload-dropzone__hint">
                {formatFileSize(selectedFile.size)} &middot; Preview before
                processing or upload directly
              </p>
            </>
          ) : (
            <>
              <p className="upload-dropzone__title">
                Drag and drop your sales CSV here, or browse from your device
              </p>
              <p className="upload-dropzone__hint">
                UTF-8 CSV up to 10 MB &middot; No duplicate Product + Date rows
                &middot; Positive Unit_Price &amp; non-negative Units_Sold
              </p>
            </>
          )}
        </div>

        <div className="upload-dropzone__actions">
          <label
            htmlFor="marketmind-csv-input"
            className={`btn btn--secondary upload-btn${isBusy ? ' is-disabled' : ''}`}
          >
            {selectedFile ? 'Change File' : 'Select CSV'}
          </label>

          {selectedFile && !isBusy && (
            <>
              <button
                type="button"
                className="btn btn--secondary upload-btn"
                onClick={handlePreview}
              >
                Preview Data
              </button>
              <button
                type="button"
                className="btn btn--secondary upload-btn"
                onClick={handleClearFile}
              >
                Clear
              </button>
            </>
          )}

          <button
            type="button"
            className="btn btn--primary upload-btn"
            onClick={handleUpload}
            disabled={!selectedFile || isBusy}
          >
            {previewLoading
              ? 'Previewing...'
              : uploadStatus === 'uploading'
                ? `Uploading ${progress}%`
                : uploadStatus === 'processing'
                  ? 'Forecasting...'
                  : 'Upload & Forecast'}
          </button>
        </div>
      </div>

      <label className="upload-option-row" htmlFor="fill-missing-dates-checkbox">
        <input
          id="fill-missing-dates-checkbox"
          type="checkbox"
          checked={fillMissingDates}
          onChange={(e) => setFillMissingDates(e.target.checked)}
          disabled={isBusy}
        />
        <span>
          Treat missing calendar dates between each product&apos;s first and last
          date as <strong>0 units sold</strong> (unchecked by default so missing
          dates are never silently assumed to mean zero sales).
        </span>
      </label>

      {(uploadStatus === 'uploading' || uploadStatus === 'processing') && (
        <div className="upload-progress-wrap" role="status" aria-live="polite">
          <div className="upload-progress-label">
            <span>
              {uploadStatus === 'processing'
                ? 'Validating CSV and generating 7-day Random Forest forecast...'
                : 'Uploading CSV file...'}
            </span>
            <span>{progress}%</span>
          </div>
          <div
            className="upload-progress"
            role="progressbar"
            aria-valuenow={progress}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="CSV upload progress"
          >
            <div
              className={`upload-progress__fill${
                uploadStatus === 'processing' ? ' is-processing' : ''
              }`}
              style={{ width: `${Math.max(progress, 4)}%` }}
            />
          </div>
        </div>
      )}

      {uploadStatus === 'error' && feedbackMessage && (
        <div className="upload-alert upload-alert--error" role="alert">
          <strong>Validation / Upload Error:</strong> {feedbackMessage}
        </div>
      )}

      {uploadStatus === 'success' && feedbackMessage && (
        <div className="upload-alert upload-alert--success" role="status">
          <span>{feedbackMessage}</span>
          {activeSource !== 'uploaded' &&
            typeof onViewUploadedForecast === 'function' && (
              <button
                type="button"
                className="upload-alert__link"
                onClick={onViewUploadedForecast}
              >
                View Uploaded Forecast
              </button>
            )}
        </div>
      )}

      {previewData && (
        <div className="upload-preview" aria-label="Dataset preview">
          <div className="upload-summary__header">
            <span className="upload-summary__title">
              Dataset Preview (Not Saved Yet)
            </span>
            <span className="upload-summary__file">
              {previewData.filename} &middot; {previewData.total_rows} rows
            </span>
          </div>

          <div className="upload-meta-grid">
            <div className="upload-meta-card">
              <span className="upload-meta-card__label">Date Range</span>
              <span className="upload-meta-card__value upload-meta-card__value--small">
                {previewData.date_range.start} to {previewData.date_range.end}
              </span>
            </div>

            <div className="upload-meta-card">
              <span className="upload-meta-card__label">
                Products ({previewData.products.length})
              </span>
              <span className="upload-meta-card__value upload-meta-card__value--small">
                {previewData.products
                  .map((p) => `${p.name} (${p.rows})`)
                  .join(', ')}
              </span>
            </div>

            <div className="upload-meta-card">
              <span className="upload-meta-card__label">Optional Detected</span>
              <span className="upload-meta-card__value upload-meta-card__value--small">
                {previewData.detected_optional_columns.length > 0
                  ? previewData.detected_optional_columns.join(', ')
                  : 'None'}
              </span>
            </div>

            <div className="upload-meta-card">
              <span className="upload-meta-card__label">Forecast Ready</span>
              <span className="upload-meta-card__value upload-meta-card__value--small">
                {previewData.can_forecast
                  ? 'Yes (7+ rows/product)'
                  : 'No — insufficient rows'}
              </span>
            </div>
          </div>

          {previewData.warnings.length > 0 && (
            <div className="upload-alert upload-alert--warning" role="note">
              <strong>Preview Notice:</strong> {previewData.warnings.join(' ')}
            </div>
          )}

          <div className="upload-table-wrap">
            <table className="upload-preview-table">
              <thead>
                <tr>
                  {previewData.preview_columns.map((col) => (
                    <th key={col}>{col}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {previewData.preview_rows.map((row, idx) => (
                  <tr key={`${row.Product}-${row.Date}-${idx}`}>
                    {previewData.preview_columns.map((col) => (
                      <td key={col}>
                        {row[col] === null || row[col] === undefined
                          ? '—'
                          : String(row[col])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="upload-preview__caption">
            Showing first {previewData.preview_rows.length} of{' '}
            {previewData.total_rows} validated rows (sorted by Product and Date).
          </p>
        </div>
      )}

      {uploadedMetadata && (
        <div className="upload-summary">
          <div className="upload-summary__header">
            <span className="upload-summary__title">
              Active Uploaded Dataset
            </span>
            <span className="upload-summary__file">
              {uploadedMetadata.original_filename}
            </span>
          </div>

          <div className="upload-meta-grid">
            <div className="upload-meta-card">
              <span className="upload-meta-card__label">Rows</span>
              <span className="upload-meta-card__value">
                {uploadedMetadata.total_rows}
              </span>
            </div>

            <div className="upload-meta-card">
              <span className="upload-meta-card__label">
                Products ({productList.length})
              </span>
              <span className="upload-meta-card__value upload-meta-card__value--small">
                {productList.length > 0 ? productList.join(', ') : '-'}
              </span>
            </div>

            <div className="upload-meta-card">
              <span className="upload-meta-card__label">Date Range</span>
              <span className="upload-meta-card__value upload-meta-card__value--small">
                {uploadedMetadata.date_range
                  ? `${uploadedMetadata.date_range.start} to ${uploadedMetadata.date_range.end}`
                  : '-'}
              </span>
            </div>

            <div className="upload-meta-card">
              <span className="upload-meta-card__label">Optional Columns</span>
              <span className="upload-meta-card__value upload-meta-card__value--small">
                {detectedOptional.length > 0
                  ? detectedOptional.join(', ')
                  : 'None provided'}
              </span>
            </div>
          </div>

          {warnings.length > 0 && (
            <div className="upload-alert upload-alert--warning" role="note">
              <strong>Note:</strong> {warnings.join(' ')}
            </div>
          )}
        </div>
      )}

      <div className="upload-history">
        <div className="upload-summary__header">
          <span className="upload-summary__title">
            Previously Uploaded Datasets ({datasets.length})
          </span>
          <button
            type="button"
            className="upload-alert__link upload-history__refresh"
            onClick={fetchDatasets}
            disabled={datasetsLoading}
          >
            {datasetsLoading ? 'Refreshing...' : 'Refresh List'}
          </button>
        </div>

        {historyError && (
          <div className="upload-alert upload-alert--error" role="alert">
            {historyError}
          </div>
        )}

        {datasets.length === 0 ? (
          <p className="upload-history__empty">
            No uploaded datasets saved yet. Uploaded files are preserved here so
            you can switch back and re-analyze them anytime.
          </p>
        ) : (
          <div className="upload-history__list">
            {datasets.map((item) => {
              const isSelected =
                activeSource === 'uploaded' &&
                uploadedMetadata?.dataset_id &&
                uploadedMetadata.dataset_id === item.dataset_id

              return (
                <div
                  key={item.dataset_id}
                  className={`upload-history__item${isSelected ? ' is-selected' : ''}`}
                >
                  <div className="upload-history__info">
                    <div className="upload-history__name">
                      {item.original_filename}
                      {item.legacy && (
                        <span className="upload-history__tag">Saved Upload</span>
                      )}
                    </div>
                    <div className="upload-history__meta">
                      {item.total_rows} rows &middot;{' '}
                      {Array.isArray(item.products) ? item.products.length : 0}{' '}
                      product{item.products?.length === 1 ? '' : 's'}
                      {item.date_range
                        ? ` · ${item.date_range.start} to ${item.date_range.end}`
                        : ''}
                      {item.uploaded_at
                        ? ` · ${formatUploadTime(item.uploaded_at)}`
                        : ''}
                    </div>
                  </div>

                  <button
                    type="button"
                    className={`btn ${isSelected ? 'btn--primary' : 'btn--secondary'} upload-btn`}
                    onClick={() => handleLoadDataset(item.dataset_id)}
                    disabled={loadingDatasetId === item.dataset_id}
                  >
                    {loadingDatasetId === item.dataset_id
                      ? 'Loading...'
                      : isSelected
                        ? 'Active'
                        : 'Analyze'}
                  </button>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
