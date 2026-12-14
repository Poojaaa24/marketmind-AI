import { FEATURES_LIST } from '../data/demoData'
import { FeatureIcon } from './Icons'

export default function Features() {
  return (
    <section id="features" className="section section--lavender">
      <div className="container">
        <div className="section-header">
          <span className="section-eyebrow">Platform Capabilities</span>
          <h2 className="section-title">
            Everything small businesses need to turn numbers into action
          </h2>
          <p className="section-subtitle">
            MarketMind AI brings enterprise-grade business intelligence and demand forecasting
            into an intuitive workspace anyone on your team can understand.
          </p>
        </div>

        <div className="features-grid">
          {FEATURES_LIST.map((feature) => (
            <article key={feature.id} className="feature-card">
              <div className="feature-card__top">
                <div className="feature-card__icon">
                  <FeatureIcon name={feature.icon} />
                </div>
                <span className="feature-card__tag">{feature.tag}</span>
              </div>
              <h3 className="feature-card__title">{feature.title}</h3>
              <p className="feature-card__description">{feature.description}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
