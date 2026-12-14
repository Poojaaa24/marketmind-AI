import { useState } from 'react'
import { ArrowRightIcon, CheckCircleIcon } from './Icons'

export default function ContactSection() {
  const [formState, setFormState] = useState({
    name: '',
    email: '',
    business: '',
  })
  const [submitted, setSubmitted] = useState(false)

  const handleChange = (event) => {
    const { name, value } = event.target
    setFormState((prev) => ({ ...prev, [name]: value }))
  }

  const handleSubmit = (event) => {
    event.preventDefault()
    setSubmitted(true)
  }

  return (
    <section id="contact" className="section section--lavender">
      <div className="container">
        <div className="cta-box">
          <div className="cta-box__info">
            <span className="cta-box__eyebrow">Get Started</span>
            <h2 className="cta-box__title">
              Ready to see what your business data can tell you?
            </h2>
            <p className="cta-box__subtitle">
              Join our early access waitlist or reach out with questions about MarketMind AI.
              This form is a frontend preview—no backend server is connected yet.
            </p>
            <div className="cta-box__meta">
              <span>hello@marketmind.ai (demo)</span>
              <span>Built for small businesses</span>
            </div>
          </div>

          <div className="cta-box__form-card">
            {submitted ? (
              <div className="cta-success">
                <div className="cta-success__icon">
                  <CheckCircleIcon />
                </div>
                <h3>Thanks, {formState.name || 'there'}!</h3>
                <p>
                  Your demo request has been recorded in the browser UI. Because no backend is
                  connected yet, nothing was sent over the network.
                </p>
                <button
                  type="button"
                  className="btn btn--secondary"
                  onClick={() => {
                    setSubmitted(false)
                    setFormState({ name: '', email: '', business: '' })
                  }}
                >
                  Reset Demo Form
                </button>
              </div>
            ) : (
              <form className="cta-form" onSubmit={handleSubmit}>
                <div className="form-group">
                  <label htmlFor="contact-name">Your Name</label>
                  <input
                    id="contact-name"
                    name="name"
                    type="text"
                    placeholder="e.g., Maya Patel"
                    value={formState.name}
                    onChange={handleChange}
                    required
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="contact-email">Business Email</label>
                  <input
                    id="contact-email"
                    name="email"
                    type="email"
                    placeholder="maya@oakwoodbakery.com"
                    value={formState.email}
                    onChange={handleChange}
                    required
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="contact-business">Business Type</label>
                  <input
                    id="contact-business"
                    name="business"
                    type="text"
                    placeholder="e.g., Retail Shop, Cafe, Online Store"
                    value={formState.business}
                    onChange={handleChange}
                  />
                </div>

                <button type="submit" className="btn btn--primary cta-form__submit">
                  Request Early Access
                  <ArrowRightIcon />
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
