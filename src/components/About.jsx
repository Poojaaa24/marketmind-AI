import { ABOUT_HIGHLIGHTS } from '../data/demoData'
import { CheckCircleIcon } from './Icons'

export default function About() {
  return (
    <section id="about" className="section">
      <div className="container about-grid">
        <div className="about-content">
          <span className="section-eyebrow">About MarketMind AI</span>
          <h2 className="section-title about-content__title">
            Empowering small businesses with clear, data-driven decisions
          </h2>
          <p className="about-content__text">
            Large corporations rely on dedicated analytics teams to forecast inventory and spot
            customer trends—while small business owners are often left guessing from scattered
            spreadsheets.
          </p>
          <p className="about-content__text">
            MarketMind AI bridges that gap. Our platform is designed to transform everyday sales
            and order records into easy-to-read visual insights, demand predictions, and practical
            next steps so independent shops, cafes, and growing brands can compete with clarity.
          </p>

          <div className="about-checklist">
            <div className="about-checklist__item">
              <CheckCircleIcon />
              <span>Designed for non-technical founders and store managers</span>
            </div>
            <div className="about-checklist__item">
              <CheckCircleIcon />
              <span>Focuses on practical revenue, inventory, and customer clarity</span>
            </div>
          </div>
        </div>

        <div className="about-cards">
          {ABOUT_HIGHLIGHTS.map((item, index) => (
            <article key={item.title} className="about-card">
              <span className="about-card__step">0{index + 1}</span>
              <div>
                <h3 className="about-card__title">{item.title}</h3>
                <p className="about-card__description">{item.description}</p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
