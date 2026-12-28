import { useState } from 'react'
import { NAV_LINKS } from '../data/demoData'
import { BrandLogoIcon, MenuIcon } from './Icons'

export default function Navbar({ onOpenWorkspace }) {
  const [menuOpen, setMenuOpen] = useState(false)

  const handleLinkClick = () => {
    setMenuOpen(false)
  }

  return (
    <header className="navbar">
      <div className="container navbar__inner">
        <a href="#home" className="navbar__brand" onClick={handleLinkClick}>
          <BrandLogoIcon />
          <span className="navbar__brand-text">
            MarketMind <span className="gradient-text">AI</span>
          </span>
        </a>

        <nav className="navbar__links" aria-label="Primary navigation">
          {NAV_LINKS.map((link) => (
            <a key={link.href} href={link.href} className="navbar__link">
              {link.label}
            </a>
          ))}
        </nav>

        <div className="navbar__actions">
          <button
            type="button"
            className="btn btn--primary navbar__cta"
            onClick={onOpenWorkspace}
          >
            Get Started
          </button>
          <button
            type="button"
            className="navbar__toggle"
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            <MenuIcon isOpen={menuOpen} />
          </button>
        </div>
      </div>

      {menuOpen && (
        <div className="navbar__mobile-menu">
          <div className="container navbar__mobile-inner">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="navbar__mobile-link"
                onClick={handleLinkClick}
              >
                {link.label}
              </a>
            ))}
            <button
              type="button"
              className="btn btn--primary navbar__mobile-cta"
              onClick={() => {
                handleLinkClick()
                if (typeof onOpenWorkspace === 'function') onOpenWorkspace()
              }}
            >
              Get Started
            </button>
          </div>
        </div>
      )}
    </header>
  )
}
