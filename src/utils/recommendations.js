const TREND_THRESHOLD_PERCENT = 8
const HIGH_RISE_THRESHOLD_PERCENT = 20
const VOLATILITY_THRESHOLD_RATIO = 0.35

/**
 * Compute per-product 7-day forecast summaries and trend labels
 * strictly from the active forecast rows returned by the API.
 */
export function analyzeProductForecasts(forecasts) {
  if (!Array.isArray(forecasts) || forecasts.length === 0) {
    return []
  }

  const byProduct = new Map()

  for (const row of forecasts) {
    if (!row || typeof row !== 'object') continue

    const product = typeof row.Product === 'string' ? row.Product.trim() : ''
    const date = typeof row.Date === 'string' ? row.Date.trim() : ''
    const units = Number(row.Predicted_Units)

    if (!product || !date || !Number.isFinite(units) || units < 0) continue

    if (!byProduct.has(product)) {
      byProduct.set(product, [])
    }

    byProduct.get(product).push({ date, units })
  }

  const summaries = []

  for (const [product, rows] of byProduct.entries()) {
    rows.sort((a, b) => a.date.localeCompare(b.date))

    const values = rows.map((entry) => entry.units)
    const count = values.length
    const totalUnits = values.reduce((sum, val) => sum + val, 0)
    const avgDailyUnits = count > 0 ? totalUnits / count : 0
    const minUnits = Math.min(...values)
    const maxUnits = Math.max(...values)

    // Compare early forecast days with later forecast days.
    // For odd counts (e.g., 7 days), compare first 3 vs last 3 days.
    let earlyAvg = avgDailyUnits
    let lateAvg = avgDailyUnits
    let percentChange = 0
    let trend = 'stable'

    if (count >= 2) {
      const windowSize = Math.max(1, Math.floor(count / 2))
      const earlySlice = values.slice(0, windowSize)
      const lateSlice = values.slice(count - windowSize)

      earlyAvg = earlySlice.reduce((sum, val) => sum + val, 0) / earlySlice.length
      lateAvg = lateSlice.reduce((sum, val) => sum + val, 0) / lateSlice.length

      if (earlyAvg > 0) {
        percentChange = ((lateAvg - earlyAvg) / earlyAvg) * 100
        if (percentChange >= TREND_THRESHOLD_PERCENT) {
          trend = 'rising'
        } else if (percentChange <= -TREND_THRESHOLD_PERCENT) {
          trend = 'falling'
        }
      } else if (lateAvg > 0) {
        percentChange = null
        trend = 'rising'
      }
    }

    const volatilityRatio =
      avgDailyUnits > 0 ? (maxUnits - minUnits) / avgDailyUnits : 0

    summaries.push({
      product,
      days: count,
      totalUnits: Math.round(totalUnits * 100) / 100,
      avgDailyUnits: Math.round(avgDailyUnits * 100) / 100,
      earlyAvg: Math.round(earlyAvg * 100) / 100,
      lateAvg: Math.round(lateAvg * 100) / 100,
      percentChange:
        percentChange === null ? null : Math.round(percentChange * 10) / 10,
      trend,
      volatilityRatio: Math.round(volatilityRatio * 100) / 100,
    })
  }

  return summaries.sort((a, b) => b.totalUnits - a.totalUnits)
}

function formatChange(percentChange) {
  if (percentChange === null) return 'from 0 baseline'
  const sign = percentChange > 0 ? '+' : ''
  return `${sign}${percentChange.toFixed(1)}%`
}

const PRIORITY_ORDER = { High: 0, Medium: 1, Low: 2 }

/**
 * Generate transparent, rule-based business recommendations from
 * the active 7-day demand forecast. Never fabricates external metrics.
 */
export function generateRecommendations(
  forecasts,
  { isViewingUploaded = false, unseenProducts = [] } = {}
) {
  const productMetrics = analyzeProductForecasts(forecasts)

  if (productMetrics.length === 0) {
    return {
      recommendations: [],
      productMetrics: [],
      counts: { High: 0, Medium: 0, Low: 0 },
    }
  }

  const recommendations = []
  const totalPortfolioUnits = productMetrics.reduce(
    (sum, item) => sum + item.totalUnits,
    0
  )

  // 1. Highest predicted demand product -> High priority stock check
  const topProduct = productMetrics[0]
  const topShare =
    totalPortfolioUnits > 0
      ? (topProduct.totalUnits / totalPortfolioUnits) * 100
      : 0

  recommendations.push({
    id: `top-demand-${topProduct.product}`,
    title: 'Prioritize stock check for highest-demand product',
    product: topProduct.product,
    priority: 'High',
    category: 'Stock Planning',
    metric:
      productMetrics.length > 1
        ? `${topProduct.totalUnits.toFixed(1)} units (${topShare.toFixed(0)}% share)`
        : `${topProduct.totalUnits.toFixed(1)} units`,
    explanation: `${topProduct.product} has the highest predicted ${topProduct.days}-day demand at ${topProduct.totalUnits.toFixed(1)} units (about ${topProduct.avgDailyUnits.toFixed(1)} units/day).`,
    action: `Review current stock levels and supplier lead times for ${topProduct.product} before making any replenishment decision.`,
  })

  // 2. Notable second-highest demand product -> Medium priority review
  if (productMetrics.length >= 3) {
    const secondProduct = productMetrics[1]
    const secondShare =
      totalPortfolioUnits > 0
        ? (secondProduct.totalUnits / totalPortfolioUnits) * 100
        : 0

    if (
      secondShare >= 20 ||
      (topProduct.totalUnits > 0 &&
        secondProduct.totalUnits / topProduct.totalUnits >= 0.6)
    ) {
      recommendations.push({
        id: `second-demand-${secondProduct.product}`,
        title: 'Keep secondary high-demand product well monitored',
        product: secondProduct.product,
        priority: 'Medium',
        category: 'Stock Planning',
        metric: `${secondProduct.totalUnits.toFixed(1)} units (${secondShare.toFixed(0)}% share)`,
        explanation: `${secondProduct.product} ranks second with ${secondProduct.totalUnits.toFixed(1)} predicted units over ${secondProduct.days} days.`,
        action: `Double-check available inventory and reorder points for ${secondProduct.product} alongside ${topProduct.product}.`,
      })
    }
  }

  // 3. Rising demand products (cap at 2 cards to keep the UI scannable)
  const risingProducts = productMetrics
    .filter((item) => item.trend === 'rising')
    .sort((a, b) => (b.percentChange ?? Infinity) - (a.percentChange ?? Infinity))

  for (const item of risingProducts.slice(0, 2)) {
    const isStrongRise =
      item.percentChange === null ||
      item.percentChange >= HIGH_RISE_THRESHOLD_PERCENT

    recommendations.push({
      id: `rising-${item.product}`,
      title: 'Monitor rising predicted demand',
      product: item.product,
      priority: isStrongRise ? 'High' : 'Medium',
      category: 'Growth Watch',
      metric: `${formatChange(item.percentChange)} late vs early`,
      explanation: `Later forecast days for ${item.product} average ${item.lateAvg.toFixed(1)} units/day compared with ${item.earlyAvg.toFixed(1)} units/day earlier in the window.`,
      action: `Track daily actual sales for ${item.product} and check whether buffer stock would help if demand continues upward.`,
    })
  }

  // 4. Falling demand products (cap at 2 cards)
  const fallingProducts = productMetrics
    .filter((item) => item.trend === 'falling')
    .sort((a, b) => (a.percentChange ?? 0) - (b.percentChange ?? 0))

  for (const item of fallingProducts.slice(0, 2)) {
    recommendations.push({
      id: `falling-${item.product}`,
      title: 'Review purchasing plans for declining demand',
      product: item.product,
      priority: 'Medium',
      category: 'Purchasing Review',
      metric: `${formatChange(item.percentChange)} late vs early`,
      explanation: `Later forecast days for ${item.product} dip to ${item.lateAvg.toFixed(1)} units/day from ${item.earlyAvg.toFixed(1)} units/day earlier in the forecast.`,
      action: `Avoid increasing purchase orders for ${item.product} until actual sales confirm whether the softer demand persists.`,
    })
  }

  // 5. All-stable summary
  if (risingProducts.length === 0 && fallingProducts.length === 0) {
    recommendations.push({
      id: 'stable-demand',
      title: 'Predicted demand looks relatively steady',
      product: null,
      priority: 'Low',
      category: 'Demand Stability',
      metric: `${productMetrics.length} stable product${productMetrics.length === 1 ? '' : 's'}`,
      explanation: `No product shows an early-to-late shift of ${TREND_THRESHOLD_PERCENT}% or more in this forecast window.`,
      action: 'Maintain routine stock monitoring and avoid making abrupt purchasing changes based on minor day-to-day differences.',
    })
  }

  // 6. Unseen product caution (uploaded CSV only)
  const safeUnseen = Array.isArray(unseenProducts)
    ? unseenProducts.filter((name) => typeof name === 'string' && name.trim())
    : []

  if (isViewingUploaded && safeUnseen.length > 0) {
    recommendations.push({
      id: 'unseen-products-caution',
      title: 'Treat unseen-product forecasts with extra caution',
      product: safeUnseen.length === 1 ? safeUnseen[0] : safeUnseen.join(', '),
      priority: 'Medium',
      category: 'Forecast Caution',
      metric: `${safeUnseen.length} unseen product${safeUnseen.length === 1 ? '' : 's'}`,
      explanation: `${safeUnseen.join(', ')} ${safeUnseen.length === 1 ? 'was' : 'were'} not included in the original Random Forest training data, so predictions carry higher uncertainty.`,
      action: 'Compare these projections with your recent real sales records before placing large inventory orders.',
    })
  }

  // 7. Day-to-day volatility or general uncertainty reminder
  const volatileProduct = productMetrics.find(
    (item) => item.volatilityRatio >= VOLATILITY_THRESHOLD_RATIO
  )

  if (volatileProduct) {
    recommendations.push({
      id: `volatility-${volatileProduct.product}`,
      title: 'Watch for fluctuating daily predictions',
      product: volatileProduct.product,
      priority: 'Low',
      category: 'Forecast Caution',
      metric: `${Math.round(volatileProduct.volatilityRatio * 100)}% swing`,
      explanation: `Daily predicted units for ${volatileProduct.product} vary noticeably across the forecast period.`,
      action: 'Avoid committing to large, one-time stock adjustments from a single peak or dip; re-check actual sales as the week progresses.',
    })
  } else {
    recommendations.push({
      id: 'general-caution',
      title: 'Validate forecasts before large inventory decisions',
      product: null,
      priority: 'Low',
      category: 'Forecast Caution',
      metric: 'Decision support',
      explanation: 'These suggestions come from rule-based checks on model predictions, which are estimates rather than guaranteed outcomes.',
      action: 'Combine this forecast with real stock on hand, supplier timing, and recent sales before finalizing purchase orders.',
    })
  }

  recommendations.sort(
    (a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]
  )

  const counts = recommendations.reduce(
    (acc, rec) => {
      acc[rec.priority] = (acc[rec.priority] || 0) + 1
      return acc
    },
    { High: 0, Medium: 0, Low: 0 }
  )

  return { recommendations, productMetrics, counts }
}
