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
    title: 'Smart Sales Analytics',
    description:
      'Track revenue, order volume, and product performance in one clear dashboard without wrestling with complex spreadsheets.',
    tag: 'Real-Time Clarity',
  },
  {
    id: 'forecasting',
    icon: 'spark',
    title: 'AI Demand Forecasting',
    description:
      'Anticipate upcoming seasonal spikes and quiet weeks early so you can plan inventory, staffing, and budgets with confidence.',
    tag: 'Predictive Planning',
  },
  {
    id: 'customers',
    icon: 'users',
    title: 'Customer Intelligence',
    description:
      'Discover repeat purchase patterns, top customer segments, and shifting preferences to build stronger loyalty.',
    tag: 'Audience Insights',
  },
  {
    id: 'recommendations',
    icon: 'bulb',
    title: 'Business Recommendations',
    description:
      'Receive plain-language suggestions on what to restock, promote, or bundle next—tailored for small business teams.',
    tag: 'Actionable Guidance',
  },
]

export const ABOUT_HIGHLIGHTS = [
  {
    title: 'Built for Small Teams',
    description:
      'No dedicated data analyst required. MarketMind AI translates raw store numbers into plain, visual takeaways.',
  },
  {
    title: 'Prevent Overstock & Stockouts',
    description:
      'Spot fast-moving items before shelves run empty and avoid tying up cash in slow-moving inventory.',
  },
  {
    title: 'Confident Daily Decisions',
    description:
      'Turn scattered sales receipts and order histories into a clear roadmap for sustainable growth.',
  },
]
