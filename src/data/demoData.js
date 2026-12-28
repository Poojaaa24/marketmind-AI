/**
 * Demonstration data for the MarketMind AI landing page.
 * All figures below are sample data for UI preview purposes only.
 */

export const NAV_LINKS = [
  { label: 'Home', href: '#home' },
  { label: 'Features', href: '#features' },
  { label: 'About', href: '#about' },
  { label: 'Contact', href: '#contact' },
]

export const DASHBOARD_TIMEFRAMES = {
  '6m': {
    label: 'Last 6 Months',
    kpis: [
      {
        id: 'revenue',
        label: 'Total Revenue',
        value: '$48,920',
        change: '+18.4%',
        subtitle: 'vs. previous 6 months (sample)',
      },
      {
        id: 'orders',
        label: 'Total Orders',
        value: '1,428',
        change: '+12.1%',
        subtitle: 'completed store orders (sample)',
      },
      {
        id: 'growth',
        label: 'Sales Growth',
        value: '+24.6%',
        change: 'Upward',
        subtitle: 'projected Q3 demand momentum',
      },
    ],
    trend: [
      { month: 'Jan', sales: 6100, forecast: 6300 },
      { month: 'Feb', sales: 6850, forecast: 6900 },
      { month: 'Mar', sales: 7400, forecast: 7350 },
      { month: 'Apr', sales: 8200, forecast: 8100 },
      { month: 'May', sales: 9650, forecast: 9400 },
      { month: 'Jun', sales: 10720, forecast: 11200 },
    ],
    topProducts: [
      {
        name: 'Artisan Roast Coffee Blend',
        category: 'Beverages',
        units: 462,
        revenue: '$14,784',
        growth: '+26%',
        share: 88,
      },
      {
        name: 'Eco-Ceramic Travel Tumbler',
        category: 'Accessories',
        units: 318,
        revenue: '$11,448',
        growth: '+19%',
        share: 72,
      },
      {
        name: 'Matcha Starter Kit',
        category: 'Bundles',
        units: 214,
        revenue: '$9,630',
        growth: '+14%',
        share: 58,
      },
      {
        name: 'Cold Brew Concentrate Pack',
        category: 'Seasonal',
        units: 189,
        revenue: '$6,426',
        growth: '+31%',
        share: 44,
      },
    ],
  },
  '3m': {
    label: 'Last 3 Months',
    kpis: [
      {
        id: 'revenue',
        label: 'Total Revenue',
        value: '$28,570',
        change: '+22.1%',
        subtitle: 'vs. previous 3 months (sample)',
      },
      {
        id: 'orders',
        label: 'Total Orders',
        value: '816',
        change: '+15.8%',
        subtitle: 'completed store orders (sample)',
      },
      {
        id: 'growth',
        label: 'Sales Growth',
        value: '+27.3%',
        change: 'Strong',
        subtitle: 'seasonal demand acceleration',
      },
    ],
    trend: [
      { month: 'Apr', sales: 8200, forecast: 8100 },
      { month: 'May', sales: 9650, forecast: 9400 },
      { month: 'Jun', sales: 10720, forecast: 11200 },
    ],
    topProducts: [
      {
        name: 'Cold Brew Concentrate Pack',
        category: 'Seasonal',
        units: 142,
        revenue: '$4,828',
        growth: '+34%',
        share: 90,
      },
      {
        name: 'Artisan Roast Coffee Blend',
        category: 'Beverages',
        units: 248,
        revenue: '$7,936',
        growth: '+21%',
        share: 78,
      },
      {
        name: 'Eco-Ceramic Travel Tumbler',
        category: 'Accessories',
        units: 175,
        revenue: '$6,300',
        growth: '+17%',
        share: 64,
      },
      {
        name: 'Matcha Starter Kit',
        category: 'Bundles',
        units: 121,
        revenue: '$5,445',
        growth: '+12%',
        share: 48,
      },
    ],
  },
}

export const FEATURES_LIST = [
  {
    id: 'analytics',
    icon: 'chart',
    title: 'Real Sales Analytics',
    description:
      'Calculate actual revenue, units sold, average selling price, product share, and daily or weekly trends directly from your uploaded CSV records.',
    tag: 'CSV Analytics',
  },
  {
    id: 'forecasting',
    icon: 'spark',
    title: 'Data-Aware Forecasting',
    description:
      'Train and chronologically evaluate product-level Random Forest forecasts against a simple moving-average baseline when sufficient history exists.',
    tag: 'Forecast Evaluation',
  },
  {
    id: 'inventory',
    icon: 'users',
    title: 'Inventory Intelligence',
    description:
      'Track latest stock snapshots, reorder levels, estimated days of cover, stockout risks, and transparent reorder guidance when stock columns are provided.',
    tag: 'Stock Planning',
  },
  {
    id: 'recommendations',
    icon: 'bulb',
    title: 'Business Recommendations',
    description:
      'Get prioritized, rule-based suggestions backed by actual sales, inventory, and forecast evidence—with clear disclosures when data is missing.',
    tag: 'Rule-Based Guidance',
  },
]

export const ABOUT_HIGHLIGHTS = [
  {
    title: 'Built for Small Teams',
    description:
      'No dedicated data analyst required. MarketMind AI turns everyday sales CSV files into clear tables, charts, and practical takeaways.',
  },
  {
    title: 'Prevent Overstock & Stockouts',
    description:
      'Spot low-stock and out-of-stock risks early using actual stock snapshots, sales pace, and supplier lead times when provided.',
  },
  {
    title: 'Transparent, Honest Insights',
    description:
      'Missing columns and short histories are flagged openly rather than replaced with guessed or synthetic numbers.',
  },
]
