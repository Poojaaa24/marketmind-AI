import { Buffer } from 'node:buffer'
import { expect, test } from '@playwright/test'
import { mockIsolatedApi } from './fixtures.js'

test.describe('MarketMind AI End-to-End Journeys', () => {
  test('A & B: Landing page, workspace navigation across all 8 sidebar pages, and back to site', async ({ page }) => {
    await mockIsolatedApi(page)
    await page.goto('/')

    await expect(page.getByRole('heading', { name: /Turn Your Business Data/i })).toBeVisible()
    await expect(page.locator('#features')).toBeVisible()
    await expect(page.locator('#about')).toBeVisible()
    await expect(page.locator('#contact')).toBeVisible()

    // Open workspace via Get Started
    await page.getByRole('button', { name: /Get Started/i }).first().click()
    await expect(page).toHaveURL(/#workspace$/)
    await expect(page.getByRole('heading', { name: 'Overview Dashboard' })).toBeVisible()

    const pages = [
      ['Sales Analytics', 'Sales Analytics'],
      ['Demand Forecasting', 'Demand Forecasting'],
      ['Inventory Intelligence', 'Inventory Intelligence'],
      ['Recommendations', 'Business Recommendations'],
      ['Business Reports', 'Business Reports'],
      ['Upload Sales Data', 'Upload Sales Data'],
      ['Settings', 'Workspace Settings'],
      ['Overview', 'Overview Dashboard'],
    ]

    for (const [buttonLabel, headingText] of pages) {
      const navBtn = page.locator('.ws-nav').getByRole('button', { name: buttonLabel })
      await navBtn.click()
      await expect(navBtn).toHaveAttribute('aria-current', 'page')
      await expect(page.locator('.ws-topbar__title')).toHaveText(headingText)
    }

    // Return to landing website
    await page.getByRole('button', { name: /Back to Website/i }).click()
    await expect(page.getByRole('heading', { name: /Turn Your Business Data/i })).toBeVisible()
  })

  test('C, E & F: Dataset switching, insufficient history vs business-trained, analytics, inventory Unknown, and filters', async ({ page }) => {
    await mockIsolatedApi(page)
    await page.goto('/#workspace')

    // Starts in Demo Forecast mode — never offers uploaded PDF reports
    await expect(page.getByText('Original Demo Forecast (Synthetic Sample Data)')).toBeVisible()
    await page.locator('.ws-nav').getByRole('button', { name: 'Business Reports' }).click()
    await expect(page.getByText(/No uploaded dataset is currently selected/i)).toBeVisible()

    // Switch to Dataset A (insufficient history + mixed inventory + Critical rec)
    const switcher = page.getByLabel('Switch active dataset')
    await switcher.selectOption('e2e_ds_a')
    await expect(page.locator('.ws-dataset-banner__name')).toHaveText('synthetic_store_a.csv')

    await page.locator('.ws-nav').getByRole('button', { name: 'Sales Analytics' }).click()
    await expect(page.locator('.kpi-card__value', { hasText: '₹75,000' })).toBeVisible()
    await expect(page.locator('.kpi-card__value', { hasText: '₹30,000' })).toBeVisible()
    await page.getByRole('tab', { name: 'Weekly' }).click()
    await expect(page.getByText(/Actual sales revenue grouped by week/i)).toBeVisible()

    await page.locator('.ws-nav').getByRole('button', { name: 'Demand Forecasting' }).click()
    await expect(page.getByText(/No Personalized Forecast Generated/i)).toBeVisible()

    await page.locator('.ws-nav').getByRole('button', { name: 'Inventory Intelligence' }).click()
    await expect(page.getByText('Out of Stock').first()).toBeVisible()
    await expect(page.getByText('Unknown', { exact: true })).toBeVisible()

    await page.locator('.ws-nav').getByRole('button', { name: 'Recommendations' }).click()
    await expect(page.getByText('Urgent restock needed — Laptop')).toBeVisible()
    await page.getByRole('button', { name: 'CRITICAL' }).click()
    await expect(page.getByText('Urgent restock needed — Laptop')).toBeVisible()
    await expect(page.getByText('Insufficient history for forecasting')).toBeHidden()
    await page.getByRole('button', { name: 'All' }).click()
    await expect(page.getByText('Insufficient history for forecasting')).toBeVisible()

    // Switch to Dataset B (business-trained RF + missing stock)
    await switcher.selectOption('e2e_ds_b')
    await page.locator('.ws-nav').getByRole('button', { name: 'Demand Forecasting' }).click()
    await expect(page.getByText('Business-Trained RF')).toBeVisible()
    await expect(page.getByText('RF beat baseline')).toBeVisible()

    await page.locator('.ws-nav').getByRole('button', { name: 'Inventory Intelligence' }).click()
    await expect(page.getByText(/Stock_On_Hand column is absent/i)).toBeVisible()
  })

  test('C (failed switch): Keeps safe state without crashing when dataset switch returns 500', async ({ page }) => {
    await mockIsolatedApi(page, { failDatasetId: 'e2e_ds_b' })
    await page.goto('/#workspace')

    const switcher = page.getByLabel('Switch active dataset')
    await switcher.selectOption('e2e_ds_a')
    await expect(page.locator('.ws-dataset-banner__name')).toHaveText('synthetic_store_a.csv')

    // Switch to failing Dataset B: must NOT render Dataset B or leak Dataset A as Dataset B
    await switcher.selectOption('e2e_ds_b')
    await expect(page.locator('.ws-dataset-banner__name')).not.toHaveText('synthetic_store_b.csv')
    await expect(page.locator('.ws-dataset-banner__name')).toHaveText('synthetic_store_a.csv')
  })

  test('C (error handling): Backend offline alert renders cleanly', async ({ page }) => {
    await mockIsolatedApi(page, { demoOffline: true })
    await page.goto('/#workspace')
    await expect(page.getByText(/Unable to connect to MarketMind AI backend/i)).toBeVisible()
  })

  test('D: CSV upload client validation, preview, valid upload, backend 400 error, and network failure', async ({ page }) => {
    await mockIsolatedApi(page, { uploadMode: 'success' })
    await page.goto('/#workspace')
    await page.locator('.ws-nav').getByRole('button', { name: 'Upload Sales Data' }).click()

    const fileInput = page.locator('#marketmind-csv-input')

    // Non-CSV rejected client-side
    await fileInput.setInputFiles({
      name: 'notes.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('not a csv'),
    })
    await expect(page.getByText(/Only \.csv files are supported/i)).toBeVisible()

    // Empty CSV rejected client-side
    await fileInput.setInputFiles({
      name: 'empty.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(''),
    })
    await expect(page.getByText(/selected CSV file is empty/i)).toBeVisible()

    // Valid synthetic CSV -> preview -> upload success
    await fileInput.setInputFiles({
      name: 'synthetic_upload.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('Date,Product,Units_Sold,Unit_Price\n2026-04-01,Desk,4,3000\n'),
    })
    await page.getByRole('button', { name: 'Preview Data' }).click()
    await expect(page.getByText(/Dataset Preview \(Not Saved Yet\)/i)).toBeVisible()
    // Check upload progress/status element exists cleanly during upload
    await page.route('http://127.0.0.1:8000/api/upload', async (route) => {
      await route.fulfill({
        json: {
          message: 'Synthetic CSV uploaded successfully.',
          metadata: {
            dataset_id: 'e2e_ds_new',
            original_filename: 'synthetic_upload.csv',
            total_rows: 7,
            products: ['Desk'],
            date_range: { start: '2026-04-01', end: '2026-04-07' },
            forecast_mode: 'insufficient_history',
            detected_optional_columns: [],
            warnings: [],
          },
          forecast_summary: {
            forecast_mode: 'insufficient_history',
            min_observations_required: 28,
            missing_date_policy: 'recorded_dates_only',
            product_evaluations: [],
          },
          total_predictions: 0,
          forecasts: [],
        },
      })
    })
    await page.getByRole('button', { name: /Upload & Forecast/i }).click()
    await expect(page.getByText('Synthetic CSV uploaded successfully.')).toBeVisible()

    // Backend 400 validation error
    await page.unroute('http://127.0.0.1:8000/**')
    await mockIsolatedApi(page, { uploadMode: 'validation_error' })
    await fileInput.setInputFiles({
      name: 'missing_price.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('Date,Product,Units_Sold\n2026-04-01,Desk,4\n'),
    })
    await page.getByRole('button', { name: /Upload & Forecast/i }).click()
    await expect(page.getByText(/Missing required column\(s\): Unit_Price/i)).toBeVisible()

    // Network failure
    await page.unroute('http://127.0.0.1:8000/**')
    await mockIsolatedApi(page, { uploadMode: 'network_fail' })
    await fileInput.setInputFiles({
      name: 'net_fail.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('Date,Product,Units_Sold,Unit_Price\n2026-04-01,Desk,4,3000\n'),
    })
    await page.getByRole('button', { name: /Upload & Forecast/i }).click()
    await expect(page.getByText(/Unable to reach the MarketMind AI backend/i)).toBeVisible()
  })

  test('G: Business Reports PDF & CSV downloads trigger real browser downloads and show errors on failure', async ({ page }) => {
    await mockIsolatedApi(page, { failCsvExport: true })
    await page.goto('/#workspace')

    await page.getByLabel('Switch active dataset').selectOption('e2e_ds_a')
    await page.locator('.ws-nav').getByRole('button', { name: 'Business Reports' }).click()

    const [pdfDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download PDF Report' }).click(),
    ])
    expect(pdfDownload.suggestedFilename()).toBe('marketmind_e2e_ds_a_business_report.pdf')
    await expect(page.getByText(/Downloaded "marketmind_e2e_ds_a_business_report\.pdf" successfully/i)).toBeVisible()

    // Simulated CSV export failure shows clear error banner
    await page.getByRole('button', { name: 'Download CSV' }).first().click()
    await expect(page.getByText('CSV export failed (simulated).')).toBeVisible()

    // Verify successful CSV download when API succeeds
    await page.unroute('http://127.0.0.1:8000/**')
    await mockIsolatedApi(page, { failCsvExport: false })
    const [csvDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download CSV' }).first().click(),
    ])
    expect(csvDownload.suggestedFilename()).toBe('marketmind_e2e_ds_a_sales_analytics.csv')
  })

  for (const vp of [
    { name: 'Desktop', width: 1440, height: 900 },
    { name: 'Laptop', width: 1366, height: 768 },
    { name: 'Tablet', width: 768, height: 1024 },
    { name: 'Mobile', width: 390, height: 844 },
  ]) {
    test(`Responsive layout check: ${vp.name} (${vp.width}x${vp.height})`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height })
      await mockIsolatedApi(page)
      await page.goto('/#workspace')

      await page.getByLabel('Switch active dataset').selectOption('e2e_ds_a')
      await expect(page.locator('.ws-dataset-banner__name')).toHaveText('synthetic_store_a.csv')

      // Mobile & Tablet drawer interaction
      if (vp.width <= 960) {
        await page.getByLabel('Open workspace navigation').click()
        await expect(page.locator('.ws-sidebar.is-open')).toBeVisible()
        await page.locator('.ws-nav').getByRole('button', { name: 'Sales Analytics' }).click()
        await expect(page.locator('.ws-sidebar.is-open')).toBeHidden()
      } else {
        await expect(page.locator('.ws-sidebar')).toBeVisible()
        await page.locator('.ws-nav').getByRole('button', { name: 'Sales Analytics' }).click()
      }

      // Check zero horizontal document overflow
      const hasOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1
      )
      expect(hasOverflow, `Horizontal overflow detected at ${vp.width}x${vp.height}`).toBe(false)
    })
  }
})
