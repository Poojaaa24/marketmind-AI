export const DEMO_FORECAST = {
  total_predictions: 14,
  forecasts: [
    ...[15, 16, 15, 17, 16, 18, 17].map((u, i) => ({
      Date: `2026-06-${30 - (i === 0 ? 0 : 0)}`,
      Product: 'Mouse',
      Predicted_Units: u,
    })).map((r, i) => ({
      ...r,
      Date: ['2026-06-30', '2026-07-01', '2026-07-02', '2026-07-03', '2026-07-04', '2026-07-05', '2026-07-06'][i],
    })),
    ...[8, 9, 8, 9, 10, 9, 10].map((u, i) => ({
      Date: ['2026-06-30', '2026-07-01', '2026-07-02', '2026-07-03', '2026-07-04', '2026-07-05', '2026-07-06'][i],
      Product: 'Keyboard',
      Predicted_Units: u,
    })),
  ],
}

export const DATASET_A = {
  metadata: {
    dataset_id: 'e2e_ds_a',
    original_filename: 'synthetic_store_a.csv',
    total_rows: 14,
    products: ['Laptop', 'Headset'],
    date_range: { start: '2026-01-01', end: '2026-01-07' },
    forecast_mode: 'insufficient_history',
    detected_optional_columns: ['Cost_Price', 'Stock_On_Hand', 'Reorder_Level', 'Lead_Time_Days'],
    warnings: [],
  },
  forecast_summary: {
    forecast_mode: 'insufficient_history',
    min_observations_required: 28,
    missing_date_policy: 'recorded_dates_only',
    baseline_name: '7-observation moving average',
    product_evaluations: [
      {
        product: 'Laptop',
        status: 'insufficient_history',
        selected_model: null,
        observations_used: 7,
        train_rows: 0,
        test_rows: 0,
        rf_mae: null,
        rf_rmse: null,
        baseline_mae: null,
        baseline_rmse: null,
        evaluation_verdict: 'insufficient_history',
        missing_dates_count: 0,
        reason: 'Only 7 observations available; 28 required.',
        limitations: [],
      },
      {
        product: 'Headset',
        status: 'insufficient_history',
        selected_model: null,
        observations_used: 7,
        train_rows: 0,
        test_rows: 0,
        rf_mae: null,
        rf_rmse: null,
        baseline_mae: null,
        baseline_rmse: null,
        evaluation_verdict: 'insufficient_history',
        missing_dates_count: 0,
        reason: 'Only 7 observations available; 28 required.',
        limitations: [],
      },
    ],
    disclaimer: 'Estimates for planning support only.',
  },
  forecasts: [],
  analytics: {
    metadata: { original_filename: 'synthetic_store_a.csv' },
    summary: {
      total_rows: 14,
      unique_products: 2,
      unique_days: 7,
      date_range: { start: '2026-01-01', end: '2026-01-07' },
      total_units_sold: 35,
      total_revenue: 75000,
      average_selling_price: 2142.86,
      total_cost: 45000,
      total_gross_profit: 30000,
      gross_margin_pct: 40,
      avg_daily_revenue: 10714.29,
    },
    cost_profit_coverage: { has_cost_column: true, rows_with_cost: 14, total_rows: 14, is_complete: true },
    products: [
      { product: 'Laptop', units_sold: 10, revenue: 50000, revenue_share_pct: 66.7, avg_selling_price: 5000, total_cost: 30000, gross_profit: 20000, gross_margin_pct: 40 },
      { product: 'Headset', units_sold: 25, revenue: 25000, revenue_share_pct: 33.3, avg_selling_price: 1000, total_cost: 15000, gross_profit: 10000, gross_margin_pct: 40 },
    ],
    best_performers: { by_revenue: { product: 'Laptop', revenue: 50000, revenue_share_pct: 66.7, units_sold: 10 } },
    lowest_performers: { by_revenue: { product: 'Headset', revenue: 25000, revenue_share_pct: 33.3, units_sold: 25 } },
    daily_trends: [
      { date: '2026-01-01', units_sold: 5, revenue: 10000 },
      { date: '2026-01-02', units_sold: 5, revenue: 11000 },
    ],
    weekly_trends: [{ week_start: '2025-12-29', week_label: '29 Dec – 04 Jan', units_sold: 35, revenue: 75000 }],
    category_breakdown: [],
    unavailable_metrics: [{ metric: 'Category Breakdown', reason: 'Category column not included.' }],
  },
  inventory: {
    summary: {
      has_stock_column: true,
      total_products: 2,
      products_with_known_stock: 1,
      out_of_stock_count: 1,
      low_stock_count: 0,
      healthy_stock_count: 0,
      unknown_stock_count: 1,
      overstock_warning_count: 0,
      safety_stock_assumption: '25% safety-stock buffer on lead-time demand.',
    },
    products: [
      {
        product: 'Laptop',
        stock_on_hand: 0,
        stock_as_of_date: '2026-01-07',
        reorder_level: 5,
        lead_time_days: 4,
        avg_daily_units_sold: 1.43,
        days_of_stock_remaining: 0,
        stock_status: 'Out of Stock',
        stockout_risk: 'High',
        suggested_reorder_qty: 8,
        calculation_explanation: 'Target = 8 units.',
      },
      {
        product: 'Headset',
        stock_on_hand: null,
        reorder_level: null,
        lead_time_days: null,
        avg_daily_units_sold: 3.57,
        days_of_stock_remaining: null,
        days_remaining_note: 'Stock_On_Hand missing.',
        stock_status: 'Unknown',
        stockout_risk: null,
        suggested_reorder_qty: null,
      },
    ],
    recommendations: [
      {
        product: 'Laptop',
        priority: 'High',
        stock_status: 'Out of Stock',
        title: 'Urgent restock review — Out of Stock',
        reason: 'Latest stock is 0.',
        suggested_reorder_qty: 8,
        calculation_explanation: 'Target = 8 units.',
        action: 'Verify stock and consider ordering 8 units.',
      },
    ],
    unavailable_data_notes: ['Stock_On_Hand missing for Headset.'],
  },
  recommendations: {
    metadata: { original_filename: 'synthetic_store_a.csv' },
    summary: { total_recommendations: 2, critical_count: 1, high_count: 0, medium_count: 1, low_count: 0 },
    recommendations: [
      {
        id: 'crit-laptop',
        priority: 'CRITICAL',
        category: 'Inventory & Stockout Risk',
        product: 'Laptop',
        title: 'Urgent restock needed — Laptop',
        explanation: 'Laptop stock is 0 units with active sales.',
        supporting_data: { stock_on_hand: 0, lead_time_days: 4 },
        reasoning: 'Out of stock with positive average daily demand.',
        missing_data_limitations: [],
        action: 'Order replenishment for Laptop.',
      },
      {
        id: 'med-history',
        priority: 'MEDIUM',
        category: 'Business Alerts & Data Quality',
        product: null,
        title: 'Insufficient history for forecasting',
        explanation: 'Products have fewer than 28 observations.',
        supporting_data: { min_observations_required: 28 },
        reasoning: 'Refuses synthetic demo fallback.',
        missing_data_limitations: ['28+ daily observations'],
        action: 'Upload more historical days.',
      },
    ],
    alerts: [
      {
        id: 'crit-laptop',
        priority: 'CRITICAL',
        product: 'Laptop',
        title: 'Urgent restock needed — Laptop',
        explanation: 'Laptop stock is 0 units with active sales.',
      },
    ],
    assumptions: ['All rules run locally with zero external AI API calls.'],
  },
}

export const DATASET_B = {
  ...DATASET_A,
  metadata: {
    dataset_id: 'e2e_ds_b',
    original_filename: 'synthetic_store_b.csv',
    total_rows: 30,
    products: ['Lamp'],
    date_range: { start: '2026-02-01', end: '2026-03-02' },
    forecast_mode: 'business_trained',
    detected_optional_columns: [],
    warnings: [],
  },
  forecast_summary: {
    forecast_mode: 'business_trained',
    min_observations_required: 28,
    missing_date_policy: 'recorded_dates_only',
    baseline_name: '7-observation moving average',
    product_evaluations: [
      {
        product: 'Lamp',
        status: 'business_trained',
        selected_model: 'random_forest',
        observations_used: 30,
        train_rows: 18,
        test_rows: 5,
        rf_mae: 1.2,
        rf_rmse: 1.5,
        baseline_mae: 2.4,
        baseline_rmse: 2.9,
        evaluation_verdict: 'rf_outperformed_baseline',
        missing_dates_count: 0,
        limitations: ['Limited test window.'],
      },
    ],
    disclaimer: 'Passing 28 days does not guarantee accuracy.',
  },
  forecasts: [
    { Date: '2026-03-03', Product: 'Lamp', Predicted_Units: 12 },
    { Date: '2026-03-04', Product: 'Lamp', Predicted_Units: 13 },
  ],
  analytics: {
    ...DATASET_A.analytics,
    metadata: { original_filename: 'synthetic_store_b.csv' },
    summary: {
      ...DATASET_A.analytics.summary,
      total_rows: 30,
      unique_products: 1,
      unique_days: 30,
      date_range: { start: '2026-02-01', end: '2026-03-02' },
      total_units_sold: 120,
      total_revenue: 96000,
      average_selling_price: 800,
      total_cost: null,
      total_gross_profit: null,
      gross_margin_pct: null,
    },
    products: [
      { product: 'Lamp', units_sold: 120, revenue: 96000, revenue_share_pct: 100, avg_selling_price: 800, total_cost: null, gross_profit: null, gross_margin_pct: null },
    ],
    best_performers: { by_revenue: { product: 'Lamp', revenue: 96000, revenue_share_pct: 100, units_sold: 120 } },
    lowest_performers: { by_revenue: null },
    unavailable_metrics: [{ metric: 'Gross Profit', reason: 'Cost_Price column not included.' }],
  },
  inventory: {
    summary: {
      has_stock_column: false,
      total_products: 1,
      products_with_known_stock: 0,
      out_of_stock_count: 0,
      low_stock_count: 0,
      healthy_stock_count: 0,
      unknown_stock_count: 1,
      overstock_warning_count: 0,
      safety_stock_assumption: '25% safety-stock buffer.',
    },
    products: [
      { product: 'Lamp', stock_on_hand: null, reorder_level: null, lead_time_days: null, avg_daily_units_sold: 4, days_of_stock_remaining: null, stock_status: 'Unknown', stockout_risk: null, suggested_reorder_qty: null },
    ],
    recommendations: [],
    unavailable_data_notes: ['Stock_On_Hand column is absent.'],
  },
  recommendations: {
    metadata: { original_filename: 'synthetic_store_b.csv' },
    summary: { total_recommendations: 1, critical_count: 0, high_count: 0, medium_count: 1, low_count: 0 },
    recommendations: [
      {
        id: 'med-lamp',
        priority: 'MEDIUM',
        category: 'Business Alerts & Data Quality',
        product: null,
        title: 'Inventory data missing for Lamp',
        explanation: 'Stock_On_Hand not uploaded.',
        supporting_data: {},
        reasoning: 'Never treat missing stock as zero.',
        missing_data_limitations: ['Stock_On_Hand'],
        action: 'Add stock column.',
      },
    ],
    alerts: [],
    assumptions: ['All rules run locally.'],
  },
}

/**
 * Install an airtight Playwright route interceptor so E2E tests NEVER touch
 * the real FastAPI backend, SQLite database, uploaded CSVs, or ML models.
 */
export async function mockIsolatedApi(page, options = {}) {
  const {
    failDatasetId = null,
    uploadMode = 'success',
    failCsvExport = false,
    demoOffline = false,
  } = options

  const datasetMap = {
    e2e_ds_a: DATASET_A,
    e2e_ds_b: DATASET_B,
  }
  const catalog = [DATASET_A.metadata, DATASET_B.metadata]

  await page.route('http://127.0.0.1:8000/**', async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    const path = url.pathname

    if (path === '/api/forecast') {
      if (demoOffline) return route.abort('failed')
      return route.fulfill({ json: DEMO_FORECAST })
    }
    if (path === '/api/upload/forecast') {
      return route.fulfill({ status: 404, json: { detail: 'No upload yet.' } })
    }
    if (path === '/api/datasets') {
      return route.fulfill({ json: { total_datasets: catalog.length, datasets: catalog } })
    }
    if (path === '/api/datasets/preview') {
      return route.fulfill({
        json: {
          filename: 'synthetic_upload.csv',
          total_rows: 7,
          date_range: { start: '2026-04-01', end: '2026-04-07' },
          products: [{ name: 'Desk', rows: 7, has_min_history: true }],
          detected_optional_columns: [],
          can_forecast: true,
          preview_columns: ['Date', 'Product', 'Units_Sold', 'Unit_Price'],
          preview_rows: [{ Date: '2026-04-01', Product: 'Desk', Units_Sold: 4, Unit_Price: 3000 }],
          warnings: [],
        },
      })
    }
    if (path === '/api/upload') {
      if (uploadMode === 'network_fail') return route.abort('failed')
      if (uploadMode === 'validation_error') {
        return route.fulfill({
          status: 400,
          json: { detail: 'Missing required column(s): Unit_Price.' },
        })
      }
      const newMeta = {
        dataset_id: 'e2e_ds_new',
        original_filename: 'synthetic_upload.csv',
        total_rows: 7,
        products: ['Desk'],
        date_range: { start: '2026-04-01', end: '2026-04-07' },
        forecast_mode: 'insufficient_history',
        detected_optional_columns: [],
        warnings: [],
      }
      const newBundle = {
        ...DATASET_A,
        metadata: newMeta,
        analytics: {
          ...DATASET_A.analytics,
          metadata: newMeta,
          summary: { ...DATASET_A.analytics.summary, total_rows: 7, unique_products: 1, total_revenue: 84000, total_units_sold: 28 },
        },
      }
      datasetMap.e2e_ds_new = newBundle
      if (!catalog.some((c) => c.dataset_id === 'e2e_ds_new')) catalog.unshift(newMeta)
      return route.fulfill({
        json: {
          message: 'Synthetic CSV uploaded successfully.',
          metadata: newMeta,
          forecast_summary: DATASET_A.forecast_summary,
          total_predictions: 0,
          forecasts: [],
        },
      })
    }

    const match = path.match(/^\/api\/datasets\/([^/]+)(?:\/(.*))?$/)
    if (match) {
      const dsId = decodeURIComponent(match[1])
      const sub = match[2] || ''
      if (failDatasetId && dsId === failDatasetId) {
        return route.fulfill({ status: 500, json: { detail: 'Simulated switch failure.' } })
      }
      const bundle = datasetMap[dsId]
      if (!bundle) {
        return route.fulfill({ status: 404, json: { detail: 'Dataset not found.' } })
      }
      if (!sub) return route.fulfill({ json: bundle })
      if (sub === 'analytics') return route.fulfill({ json: bundle.analytics })
      if (sub === 'inventory') return route.fulfill({ json: bundle.inventory })
      if (sub === 'recommendations') return route.fulfill({ json: bundle.recommendations })
      if (sub === 'reports/pdf') {
        return route.fulfill({
          status: 200,
          headers: {
            'Content-Type': 'application/pdf',
            'Content-Disposition': `attachment; filename="marketmind_${dsId}_business_report.pdf"`,
          },
          body: '%PDF-1.4\n%MockE2EPDF\n',
        })
      }
      if (sub.startsWith('exports/')) {
        if (failCsvExport) {
          return route.fulfill({ status: 500, json: { detail: 'CSV export failed (simulated).' } })
        }
        const slug = sub.split('/')[1]
        return route.fulfill({
          status: 200,
          headers: {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': `attachment; filename="marketmind_${dsId}_${slug}.csv"`,
          },
          body: 'ColA,ColB\n1,2\n',
        })
      }
    }

    return route.fulfill({ status: 404, json: { detail: 'Not mocked.' } })
  })
}
