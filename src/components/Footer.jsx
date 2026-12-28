import { BrandLogoIcon } from './Icons'

export default function Footer({ onOpenWorkspace }) {
  const currentYear = new Date().getFullYear()

  return (
    <footer className="footer">
      <div className="container footer__inner">
        <div className="footer__brand-col">
          <a href="#home" className="navbar__brand">
            <BrandLogoIcon />
            <span className="navbar__brand-text">
              MarketMind <span className="gradient-text">AI</span>
            </span>
          </a>
          <p className="footer__tagline">
            AI-powered business intelligence and demand prediction built for small businesses.
          </p>
        </div>

        <div className="footer__links-group">
          <div className="footer__col">
            <h3 className="footer__heading">Navigation</h3>
            <ul className="footer__list">
              <li>
                <a href="#home">Home</a>
              </li>
              <li>
                <a href="#dashboard">Dashboard Preview</a>
              </li>
              <li>
                <a href="#features">Features</a>
              </li>
            </ul>
          </div>

          <div className="footer__col">
            <h3 className="footer__heading">Company</h3>
            <ul className="footer__list">
              <li>
                <a href="#about">About Us</a>
              </li>
              <li>
                <a href="#contact">Contact</a>
              </li>
              <li>
                <a
                  href="#workspace"
                  onClick={(e) => {
                    if (typeof onOpenWorkspace === 'function') {
                      e.preventDefault()
                      onOpenWorkspace()
                    }
                  }}
                >
                  Open Workspace
                </a>
              </li>
            </ul>
          </div>
        </div>
      </div>

      <div className="container footer__bottom">
        <p>&copy; {currentYear} MarketMind AI. All rights reserved.</p>
        <p className="footer__note">Small Business Intelligence MVP &middot; Local React + FastAPI</p>
      </div>
    </footer>
  )
}
