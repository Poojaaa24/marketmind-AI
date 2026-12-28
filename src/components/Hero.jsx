import { ArrowRightIcon } from './Icons'

export default function Hero({ onOpenWorkspace }) {
  return (
    <section id="home" className="hero">
      <div className="hero__glow hero__glow--left" aria-hidden="true" />
      <div className="hero__glow hero__glow--right" aria-hidden="true" />

      <div className="container hero__inner">
        <div className="hero__badge">
          <span className="hero__badge-dot" aria-hidden="true" />
          AI Business Intelligence &amp; Demand Prediction for Small Businesses
        </div>

        <h1 className="hero__title">
          Turn Your Business Data Into{' '}
          <span className="gradient-text">Smarter Decisions.</span>
        </h1>

        <p className="hero__description">
          Understand sales, predict future demand and discover meaningful
          business insights with intelligent analytics.
        </p>

        <div className="hero__actions">
          <button
            type="button"
            className="btn btn--primary btn--lg"
            onClick={onOpenWorkspace}
          >
            Get Started
            <ArrowRightIcon />
          </button>
          <a href="#features" className="btn btn--secondary btn--lg">
            Explore Features
          </a>
        </div>

        <div className="hero__highlights" aria-label="Platform highlights">
          <span>Clear visual reports</span>
          <span className="hero__divider" aria-hidden="true" />
          <span>Demand trend previews</span>
          <span className="hero__divider" aria-hidden="true" />
          <span>Designed for small business owners</span>
        </div>
      </div>
    </section>
  )
}
