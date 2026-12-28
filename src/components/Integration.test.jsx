import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import BusinessReportsPage from './BusinessReportsPage'
import CsvUploadSection from './CsvUploadSection'

function jsonResponse(body, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => 'application/json' },
    json: () => Promise.resolve(body),
  })
}

const demoForecastPayload = {
  total_predictions: 2,
  forecasts: [
    { Date: '2026-06-30', Product: 'Mouse', Predicted_Units: 15 },
    { Date: '2026-07-01', Product: 'Mouse', Predicted_Units: 16 },
  ],
}

const ds1Bundle = {
  metadata: {
    dataset_id: 'ds_1',
    original_filename: 'store_one.csv',
    total_rows: 14,
    products: ['Laptop'],
    date_range: { start: '2026-01-01', end: '2026-01-14' },
    forecast_mode: 'insufficient_history',
  },
  forecast_summary: {
    forecast_mode: 'insufficient_history',
    min_observations_required: 28,
    missing_date_policy: 'recorded_dates_only',
    product_evaluations: [],
  },
  forecasts: [],
}

describe('Workspace, Upload, and Reports integration tests', () => {
  beforeEach(() => {
    window.location.hash = ''
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('navigates landing -> workspace -> pages -> switches dataset -> mobile drawer -> back to site', async () => {
    const user = userEvent.setup()

    vi.stubGlobal(
      'fetch',
      vi.fn((url) => {
        if (url.endsWith('/api/forecast')) return jsonResponse(demoForecastPayload)
        if (url.endsWith('/api/datasets')) {
          return jsonResponse({
            total_datasets: 1,
            datasets: [ds1Bundle.metadata],
          })
        }
        if (url.endsWith('/api/upload/forecast')) return jsonResponse({ detail: 'none' }, 404)
        if (url.endsWith('/api/datasets/ds_1')) return jsonResponse(ds1Bundle)
        if (url.endsWith('/api/datasets/ds_1/analytics')) {
          return jsonResponse({
            metadata: ds1Bundle.metadata,
            summary: { total_rows: 14, unique_products: 1, unique_days: 14, date_range: ds1Bundle.metadata.date_range, total_units_sold: 42, total_revenue: 42000, average_selling_price: 1000, total_cost: null, total_gross_profit: null, gross_margin_pct: null, avg_daily_revenue: 3000 },
            cost_profit_coverage: { has_cost_column: false, rows_with_cost: 0, total_rows: 14, is_complete: false },
            products: [{ product: 'Laptop', units_sold: 42, revenue: 42000, revenue_share_pct: 100, avg_selling_price: 1000, total_cost: null, gross_profit: null, gross_margin_pct: null }],
            best_performers: { by_revenue: { product: 'Laptop', revenue: 42000, revenue_share_pct: 100, units_sold: 42 } },
            lowest_performers: { by_revenue: null },
            daily_trends: [{ date: '2026-01-01', units_sold: 3, revenue: 3000 }],
            weekly_trends: [{ week_start: '2025-12-29', week_label: '29 Dec – 04 Jan', units_sold: 42, revenue: 42000 }],
            category_breakdown: [],
            unavailable_metrics: [],
          })
        }
        if (url.endsWith('/api/datasets/ds_1/inventory')) {
          return jsonResponse({
            summary: { has_stock_column: false, total_products: 1, products_with_known_stock: 0, out_of_stock_count: 0, low_stock_count: 0, healthy_stock_count: 0, unknown_stock_count: 1, overstock_warning_count: 0, safety_stock_assumption: '25%' },
            products: [{ product: 'Laptop', stock_on_hand: null, reorder_level: null, lead_time_days: null, avg_daily_units_sold: 3, days_of_stock_remaining: null, stock_status: 'Unknown', stockout_risk: null, suggested_reorder_qty: null }],
            recommendations: [],
            unavailable_data_notes: ['Stock_On_Hand missing.'],
          })
        }
        if (url.endsWith('/api/datasets/ds_1/recommendations')) {
          return jsonResponse({
            metadata: ds1Bundle.metadata,
            summary: { total_recommendations: 1, critical_count: 0, high_count: 0, medium_count: 1, low_count: 0 },
            recommendations: [{ id: 'lim-1', priority: 'MEDIUM', category: 'Business Alerts & Data Quality', product: null, title: 'Inventory missing', explanation: 'Add Stock_On_Hand.', supporting_data: {}, reasoning: 'No stock.', missing_data_limitations: ['Stock_On_Hand'], action: 'Upload stock.' }],
            alerts: [],
            assumptions: [],
          })
        }
        return jsonResponse({}, 404)
      })
    )

    render(<App />)
    // Click Get Started button in Navbar/Hero
    const getStartedButtons = screen.getAllByRole('button', { name: /Get Started/i })
    await user.click(getStartedButtons[0])

    expect(await screen.findByRole('heading', { name: 'Overview Dashboard' })).toBeInTheDocument()
    expect(screen.getByText('Original Demo Forecast (Synthetic Sample Data)')).toBeInTheDocument()

    // Switch dataset to ds_1 via top header select
    const switcher = screen.getByLabelText('Switch active dataset')
    await waitFor(() => expect(switcher.querySelectorAll('option').length).toBeGreaterThan(1))
    await user.selectOptions(switcher, 'ds_1')
    expect((await screen.findAllByText('₹42,000')).length).toBeGreaterThanOrEqual(1)

    // Sidebar navigation
    await user.click(screen.getByRole('button', { name: 'Sales Analytics' }))
    expect(screen.getByRole('heading', { name: 'Sales Analytics', level: 1 })).toBeInTheDocument()
    expect(screen.getAllByText('₹42,000').length).toBeGreaterThanOrEqual(1)

    await user.click(screen.getByRole('button', { name: 'Demand Forecasting' }))
    expect(screen.getByText(/No Personalized Forecast Generated/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Inventory Intelligence' }))
    expect(screen.getByText(/Stock_On_Hand missing/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Recommendations' }))
    expect(screen.getByText('Inventory missing')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Business Reports' }))
    expect(screen.getByText('Download PDF Report')).toBeInTheDocument()

    // Mobile drawer toggle open/close
    await user.click(screen.getByLabelText('Open workspace navigation'))
    expect(document.querySelector('.ws-sidebar.is-open')).toBeInTheDocument()
    await user.click(screen.getByLabelText('Close sidebar'))
    expect(document.querySelector('.ws-sidebar.is-open')).not.toBeInTheDocument()

    // Back to landing page
    await user.click(screen.getByRole('button', { name: /Back to Website/i }))
    expect(await screen.findByRole('heading', { name: /Turn Your Business Data/i })).toBeInTheDocument()
  })

  it('shows offline backend error alert when API is unreachable', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network down'))))
    window.location.hash = '#workspace'
    render(<App />)
    expect(
      await screen.findByText(/Unable to connect to MarketMind AI backend/i)
    ).toBeInTheDocument()
  })

  it('handles CsvUploadSection validation, preview, XHR progress, and 400 errors', async () => {
    const user = userEvent.setup()
    const onUploadSuccess = vi.fn()

    vi.stubGlobal(
      'fetch',
      vi.fn((url) => {
        if (url.endsWith('/api/datasets')) return jsonResponse({ datasets: [] })
        if (url.endsWith('/api/datasets/preview')) {
          return jsonResponse({
            filename: 'good.csv',
            total_rows: 7,
            date_range: { start: '2026-01-01', end: '2026-01-07' },
            products: [{ name: 'Laptop', rows: 7, has_min_history: true }],
            detected_optional_columns: [],
            can_forecast: true,
            preview_columns: ['Date', 'Product', 'Units_Sold', 'Unit_Price'],
            preview_rows: [{ Date: '2026-01-01', Product: 'Laptop', Units_Sold: 5, Unit_Price: 1000 }],
            warnings: [],
          })
        }
        return jsonResponse({}, 404)
      })
    )

    // Mock XMLHttpRequest to verify progress & success callback
    let lastXhr = null
    class MockXHR {
      constructor() {
        this.upload = {}
        this.status = 200
        this.responseText = JSON.stringify({
          message: 'CSV uploaded ok.',
          metadata: { dataset_id: 'ds_new', original_filename: 'good.csv', total_rows: 7, products: ['Laptop'], date_range: { start: '2026-01-01', end: '2026-01-07' }, detected_optional_columns: [], warnings: [] },
          forecasts: [],
        })
        lastXhr = this
      }
      open() {}
      send() {
        if (this.upload.onprogress) {
          this.upload.onprogress({ lengthComputable: true, loaded: 50, total: 100 })
        }
        this.onload()
      }
      abort() {}
    }
    vi.stubGlobal('XMLHttpRequest', MockXHR)

    render(<CsvUploadSection onUploadSuccess={onUploadSuccess} />)
    const input = document.querySelector('#marketmind-csv-input')

    // Reject non-CSV client-side
    const txtFile = new File(['hello'], 'bad.txt', { type: 'text/plain' })
    fireEvent.change(input, { target: { files: [txtFile] } })
    expect(screen.getByText(/Only \.csv files are supported/i)).toBeInTheDocument()

    // Select valid CSV & preview
    const csvFile = new File(['Date,Product,Units_Sold,Unit_Price\n2026-01-01,Laptop,5,1000\n'], 'good.csv', { type: 'text/csv' })
    fireEvent.change(input, { target: { files: [csvFile] } })
    await user.click(screen.getByRole('button', { name: 'Preview Data' }))
    expect(await screen.findByText(/Dataset Preview \(Not Saved Yet\)/i)).toBeInTheDocument()

    // Upload succeeds via mocked XHR
    await user.click(screen.getByRole('button', { name: /Upload & Forecast/i }))
    expect(await screen.findByText('CSV uploaded ok.')).toBeInTheDocument()
    expect(onUploadSuccess).toHaveBeenCalledTimes(1)
    expect(lastXhr).not.toBeNull()

    // Upload 400 error displays backend detail
    class FailingXHR extends MockXHR {
      constructor() {
        super()
        this.status = 400
        this.responseText = JSON.stringify({ detail: 'Missing required column(s): Unit_Price.' })
      }
    }
    vi.stubGlobal('XMLHttpRequest', FailingXHR)
    fireEvent.change(input, { target: { files: [csvFile] } })
    await user.click(screen.getByRole('button', { name: /Upload & Forecast/i }))
    expect(await screen.findByText(/Missing required column\(s\): Unit_Price/i)).toBeInTheDocument()
  })

  it('handles BusinessReportsPage demo empty state, downloads, and API errors', async () => {
    const user = userEvent.setup()
    const { rerender } = render(<BusinessReportsPage isViewingUploaded={false} />)
    expect(screen.getByText(/No uploaded dataset is currently selected/i)).toBeInTheDocument()

    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    const origCreate = window.URL.createObjectURL
    const origRevoke = window.URL.revokeObjectURL
    window.URL.createObjectURL = vi.fn(() => 'blob:mock-report')
    window.URL.revokeObjectURL = vi.fn()

    try {
      vi.stubGlobal(
        'fetch',
        vi.fn((url) => {
          if (url.endsWith('/reports/pdf')) {
            return Promise.resolve({
              ok: true,
              status: 200,
              headers: { get: () => 'attachment; filename="marketmind_shop_business_report.pdf"' },
              blob: () => Promise.resolve(new Blob(['%PDF-1.4'], { type: 'application/pdf' })),
            })
          }
          return jsonResponse({ detail: 'Dataset not found.' }, 404)
        })
      )

      rerender(
        <BusinessReportsPage
          isViewingUploaded
          metadata={ds1Bundle.metadata}
          forecastSummary={ds1Bundle.forecast_summary}
        />
      )

      await user.click(screen.getByRole('button', { name: 'Download PDF Report' }))
      expect(await screen.findByText(/Downloaded "marketmind_shop_business_report\.pdf" successfully/i)).toBeInTheDocument()
      expect(clickSpy).toHaveBeenCalledTimes(1)

      // Trigger CSV error handling
      const csvButtons = screen.getAllByRole('button', { name: 'Download CSV' })
      await user.click(csvButtons[0])
      expect(await screen.findByText('Dataset not found.')).toBeInTheDocument()
    } finally {
      window.URL.createObjectURL = origCreate
      window.URL.revokeObjectURL = origRevoke
      clickSpy.mockRestore()
    }
  })
})
