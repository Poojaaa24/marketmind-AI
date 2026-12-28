import { describe, expect, it } from 'vitest'
import {
  analyzeProductForecasts,
  generateRecommendations,
} from './recommendations'

describe('recommendations utility', () => {
  it('handles empty, null, and malformed inputs safely', () => {
    expect(analyzeProductForecasts(null)).toEqual([])
    expect(analyzeProductForecasts([])).toEqual([])
    expect(
      generateRecommendations([
        null,
        { Date: '', Product: 'Bad', Predicted_Units: 5 },
        { Date: '2026-01-01', Product: 'Neg', Predicted_Units: -3 },
        { Date: '2026-01-01', Product: 'NaNItem', Predicted_Units: 'abc' },
      ]).recommendations
    ).toEqual([])
  })

  it('detects rising, falling, and stable trends accurately', () => {
    const forecasts = [
      // Rising strongly (+50% late vs early)
      ...[10, 10, 10, 12, 14, 15, 16].map((u, i) => ({
        Date: `2026-01-0${i + 1}`,
        Product: 'RisingItem',
        Predicted_Units: u,
      })),
      // Falling (-28.8%)
      ...[20, 20, 19, 17, 15, 14, 13].map((u, i) => ({
        Date: `2026-01-0${i + 1}`,
        Product: 'FallingItem',
        Predicted_Units: u,
      })),
      // Stable (~0%)
      ...[10, 10, 10, 10, 10, 10, 10].map((u, i) => ({
        Date: `2026-01-0${i + 1}`,
        Product: 'StableItem',
        Predicted_Units: u,
      })),
    ]

    const result = generateRecommendations(forecasts)
    const byProd = Object.fromEntries(result.productMetrics.map((m) => [m.product, m]))

    expect(byProd.RisingItem.trend).toBe('rising')
    expect(byProd.FallingItem.trend).toBe('falling')
    expect(byProd.StableItem.trend).toBe('stable')
    expect(result.recommendations.some((r) => r.id === 'rising-RisingItem' && r.priority === 'High')).toBe(true)
    expect(result.recommendations.some((r) => r.id === 'falling-FallingItem' && r.priority === 'Medium')).toBe(true)
  })

  it('handles zero baseline rising demand without dividing by zero', () => {
    const forecasts = [0, 0, 0, 2, 4, 5, 6].map((u, i) => ({
      Date: `2026-01-0${i + 1}`,
      Product: 'ZeroStart',
      Predicted_Units: u,
    }))
    const result = generateRecommendations(forecasts)
    expect(result.productMetrics[0].trend).toBe('rising')
    expect(result.productMetrics[0].percentChange).toBeNull()
    expect(result.recommendations.some((r) => r.id === 'rising-ZeroStart' && r.priority === 'High')).toBe(true)
  })

  it('handles single-day data as stable', () => {
    const result = generateRecommendations([
      { Date: '2026-01-01', Product: 'OneDay', Predicted_Units: 12 },
    ])
    expect(result.productMetrics[0].trend).toBe('stable')
    expect(result.recommendations.some((r) => r.id === 'stable-demand')).toBe(true)
  })

  it('flags high volatility and unseen products in uploaded mode', () => {
    const forecasts = [2, 20, 4, 22, 3, 21, 5].map((u, i) => ({
      Date: `2026-01-0${i + 1}`,
      Product: 'UnseenVolatile',
      Predicted_Units: u,
    }))
    const result = generateRecommendations(forecasts, {
      isViewingUploaded: true,
      unseenProducts: ['UnseenVolatile'],
    })
    expect(result.productMetrics[0].volatilityRatio).toBeGreaterThanOrEqual(0.35)
    expect(result.recommendations.some((r) => r.id === 'unseen-products-caution')).toBe(true)
    expect(result.recommendations.some((r) => r.id === 'volatility-UnseenVolatile')).toBe(true)
  })
})
