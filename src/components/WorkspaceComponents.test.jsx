import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import AdvancedRecommendations from './AdvancedRecommendations'
import BusinessRecommendations from './BusinessRecommendations'
import ForecastEvaluationCard from './ForecastEvaluationCard'
import InventoryIntelligenceSection from './InventoryIntelligenceSection'
import OverviewPage from './OverviewPage'
import SalesAnalyticsSection from './SalesAnalyticsSection'
import WorkspaceSettings from './WorkspaceSettings'

const sampleAnalytics = {
  metadata: { original_filename: 'shop.csv' },
  summary: {
    total_rows: 14,
    unique_products: 2,
    unique_days: 7,
    date_range: { start: '2026-01-01', end: '2026-01-07' },
    total_units_sold: 70,
    total_revenue: 15000,
    average_selling_price: 214.29,
    total_cost: null,
    total_gross_profit: null,
    gross_margin_pct: null,
    avg_daily_revenue: 2142.86,
  },
  cost_profit_coverage: { has_cost_column: false, rows_with_cost: 0, total_rows: 14, is_complete: false },
  products: [
    { product: 'Laptop', units_sold: 10, revenue: 10000, revenue_share_pct: 66.7, avg_selling_price: 1000, total_cost: null, gross_profit: null, gross_margin_pct: null },
    { product: 'Mouse', units_sold: 60, revenue: 5000, revenue_share_pct: 33.3, avg_selling_price: 83.33, total_cost: null, gross_profit: null, gross_margin_pct: null },
  ],
  best_performers: { by_revenue: { product: 'Laptop', revenue: 10000, revenue_share_pct: 66.7, units_sold: 10 } },
  lowest_performers: { by_revenue: { product: 'Mouse', revenue: 5000, revenue_share_pct: 33.3, units_sold: 60 } },
  daily_trends: [{ date: '2026-01-01', units_sold: 10, revenue: 2000 }],
  weekly_trends: [{ week_start: '2025-12-29', week_label: '29 Dec – 04 Jan', units_sold: 70, revenue: 15000 }],
  category_breakdown: [],
  unavailable_metrics: [{ metric: 'Gross Profit', reason: 'Cost_Price column was not included.' }],
}

const sampleInventory = {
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
      avg_daily_units_sold: 2,
      days_of_stock_remaining: 0,
      stock_status: 'Out of Stock',
      stockout_risk: 'High',
      suggested_reorder_qty: 10,
      calculation_explanation: 'Target = 10 units.',
    },
    {
      product: 'Mouse',
      stock_on_hand: null,
      reorder_level: null,
      lead_time_days: null,
      avg_daily_units_sold: 8,
      days_of_stock_remaining: null,
      days_remaining_note: 'Stock_On_Hand is missing.',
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
      suggested_reorder_qty: 10,
      calculation_explanation: 'Target = 10 units.',
      action: 'Verify physical stock and order 10 units.',
    },
  ],
  unavailable_data_notes: ['Reorder_Level missing for Mouse.'],
}

const sampleAdvancedRecs = {
  metadata: { original_filename: 'shop.csv' },
  summary: { total_recommendations: 2, critical_count: 1, high_count: 0, medium_count: 0, low_count: 1 },
  recommendations: [
    {
      id: 'crit-1',
      priority: 'CRITICAL',
      category: 'Inventory & Stockout Risk',
      product: 'Laptop',
      title: 'Urgent restock needed',
      explanation: 'Laptop is out of stock.',
      supporting_data: { stock_on_hand: 0 },
      reasoning: 'Stock is 0 with positive demand.',
      missing_data_limitations: [],
      action: 'Order replenishment.',
    },
    {
      id: 'low-1',
      priority: 'LOW',
      category: 'Business Alerts & Data Quality',
      product: null,
      title: 'Profitability unavailable',
      explanation: 'Cost_Price missing.',
      supporting_data: { rows_with_cost: 0 },
      reasoning: 'Never infer profitability without cost.',
      missing_data_limitations: ['Cost_Price'],
      action: 'Add Cost_Price column.',
    },
  ],
  alerts: [
    { id: 'crit-1', priority: 'CRITICAL', product: 'Laptop', title: 'Urgent restock needed', explanation: 'Laptop is out of stock.' },
  ],
  assumptions: ['All rules run locally.'],
}

describe('Workspace UI components', () => {
  it('OverviewPage renders Demo unavailable states and Uploaded actual values', () => {
    const onNavigate = vi.fn()
    const { rerender } = render(
      <OverviewPage
        isViewingUploaded={false}
        displayedForecastData={[{ Date: '2026-06-30', Product: 'Mouse', Predicted_Units: 15 }]}
        onNavigate={onNavigate}
      />
    )
    expect(screen.getByText('Demo Forecast Mode')).toBeInTheDocument()
    expect(screen.getByText('Upload a CSV to view actual revenue')).toBeInTheDocument()

    rerender(
      <OverviewPage
        isViewingUploaded
        metadata={{ original_filename: 'shop.csv', total_rows: 14, products: ['Laptop', 'Mouse'], date_range: { start: '2026-01-01', end: '2026-01-07' } }}
        analytics={sampleAnalytics}
        inventory={sampleInventory}
        recommendationsData={sampleAdvancedRecs}
        forecastSummary={{ forecast_mode: 'insufficient_history' }}
        displayedForecastData={[]}
        currencySymbol="$"
        onNavigate={onNavigate}
      />
    )
    expect(screen.getByText('$15,000')).toBeInTheDocument()
    expect(screen.getByText('Insufficient History')).toBeInTheDocument()
    expect(screen.getAllByText('Urgent restock needed').length).toBeGreaterThanOrEqual(1)
  })

  it('SalesAnalyticsSection toggles Daily/Weekly and shows unavailable metrics', async () => {
    const user = userEvent.setup()
    const { rerender } = render(<SalesAnalyticsSection isViewingUploaded={false} />)
    expect(screen.getByText(/Switch to an uploaded CSV dataset/i)).toBeInTheDocument()

    rerender(<SalesAnalyticsSection isViewingUploaded analytics={sampleAnalytics} currencySymbol="₹" />)
    expect(screen.getByText('₹15,000')).toBeInTheDocument()
    expect(screen.getByText('Unavailable')).toBeInTheDocument()
    expect(screen.getByText(/Cost_Price column was not included/i)).toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: 'Weekly' }))
    expect(screen.getByText(/Actual sales revenue grouped by week/i)).toBeInTheDocument()
  })

  it('ForecastEvaluationCard distinguishes Demo synthetic and insufficient history', () => {
    const { rerender } = render(<ForecastEvaluationCard isViewingUploaded={false} />)
    expect(screen.getByText('Synthetic Demo Model')).toBeInTheDocument()

    rerender(
      <ForecastEvaluationCard
        isViewingUploaded
        forecastSummary={{
          forecast_mode: 'insufficient_history',
          min_observations_required: 28,
          missing_date_policy: 'recorded_dates_only',
          product_evaluations: [
            { product: 'Laptop', status: 'insufficient_history', selected_model: null, observations_used: 7, train_rows: 0, test_rows: 0, rf_mae: null, rf_rmse: null, baseline_mae: null, baseline_rmse: null, evaluation_verdict: 'insufficient_history', missing_dates_count: 0, reason: 'Only 7 observations.' },
          ],
          disclaimer: 'Estimates only.',
        }}
      />
    )
    expect(screen.getByText(/No Personalized Forecast Generated/i)).toBeInTheDocument()
    expect(screen.getByText(/Only 7 observations/i)).toBeInTheDocument()
  })

  it('InventoryIntelligenceSection displays statuses, Unknown badges, and missing notes', () => {
    render(<InventoryIntelligenceSection isViewingUploaded inventory={sampleInventory} />)
    expect(screen.getAllByText('Out of Stock').length).toBeGreaterThanOrEqual(2)
    expect(screen.getByText('Unknown')).toBeInTheDocument()
    expect(screen.getByText(/Reorder_Level missing for Mouse/i)).toBeInTheDocument()
    expect(screen.getByText('10 units')).toBeInTheDocument()
  })

  it('AdvancedRecommendations filters by priority and category and handles empty state', async () => {
    const user = userEvent.setup()
    const { rerender } = render(<AdvancedRecommendations data={null} />)
    expect(screen.getByText(/No recommendation data available/i)).toBeInTheDocument()

    rerender(<AdvancedRecommendations data={sampleAdvancedRecs} />)
    expect(screen.getByText('Urgent restock needed')).toBeInTheDocument()
    expect(screen.getByText('Profitability unavailable')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'CRITICAL' }))
    expect(screen.getByText('Urgent restock needed')).toBeInTheDocument()
    expect(screen.queryByText('Profitability unavailable')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'All' }))
    await user.selectOptions(screen.getByLabelText(/Category/i), 'Business Alerts & Data Quality')
    expect(screen.queryByText('Urgent restock needed')).not.toBeInTheDocument()
    expect(screen.getByText('Profitability unavailable')).toBeInTheDocument()
  })

  it('BusinessRecommendations renders demo rules and empty state', () => {
    const { rerender } = render(<BusinessRecommendations forecasts={[]} />)
    expect(screen.getByText(/No forecast data available/i)).toBeInTheDocument()

    rerender(
      <BusinessRecommendations
        forecasts={[
          { Date: '2026-01-01', Product: 'Mouse', Predicted_Units: 15 },
          { Date: '2026-01-02', Product: 'Mouse', Predicted_Units: 16 },
        ]}
      />
    )
    expect(screen.getByText(/Prioritize stock check for highest-demand product/i)).toBeInTheDocument()
  })

  it('WorkspaceSettings updates currency, compact toggle, and navigates back', async () => {
    const user = userEvent.setup()
    const onCurrency = vi.fn()
    const onCompact = vi.fn()
    const onBack = vi.fn()
    render(
      <WorkspaceSettings
        currencySymbol="₹"
        onCurrencyChange={onCurrency}
        compactMode={false}
        onCompactModeChange={onCompact}
        onBackToSite={onBack}
      />
    )

    await user.selectOptions(screen.getByLabelText('Currency symbol'), '$')
    expect(onCurrency).toHaveBeenCalledWith('$')

    await user.click(screen.getByRole('checkbox'))
    expect(onCompact).toHaveBeenCalledWith(true)

    await user.click(screen.getByRole('button', { name: /Back to Marketing Website/i }))
    expect(onBack).toHaveBeenCalledTimes(1)
  })
})
