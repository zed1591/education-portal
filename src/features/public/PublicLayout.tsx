import { useEffect, useState, type ReactNode } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  ClipboardCheck,
  Lock,
  Mail,
  Menu,
  ShieldCheck,
  X,
} from 'lucide-react'
import './public-pages.css'

const PUBLIC_NAV_ITEMS = [
  { to: '/login', label: 'Portal Sign In', shortLabel: 'Sign In', icon: Lock },
  { to: '/apply', label: 'Apply Online', shortLabel: 'Apply Online', icon: ClipboardCheck },
  { to: '/verify', label: 'Verify Official Document', shortLabel: 'Verify Document', icon: ShieldCheck },
]

function resolvePublicPageTitle(pathname: string): string {
  if (pathname === '/' || pathname === '/login') return 'Portal Sign In'
  if (pathname === '/apply') return 'Apply Online'
  if (pathname.startsWith('/verify')) return 'Document Verification'
  return 'MudayHub University Portal'
}

function UniversityCrestIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M12 2L4 5.5V11C4 16.5 12 21 12 21S20 16.5 20 11V5.5L12 2Z" fill="currentColor" opacity="0.2" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
      <g transform="translate(6, 7)">
        <path d="M6 8V4M2 4L6 1L10 4" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M1 4H11" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
        <circle cx="6" cy="4" r="0.5" fill="currentColor" />
      </g>
    </svg>
  )
}

/**
 * Portal-first layout for Login and Public Document Verification routes.
 */
export function PublicLayout({
  children,
}: {
  children: ReactNode
}) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const pageTitle = resolvePublicPageTitle(pathname)
  const isLoginRoute = pathname === '/login' || pathname === '/'

  useEffect(() => {
    document.title = `MudayHub University · ${pageTitle}`
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [pageTitle, pathname])

  return (
    <div className="public-site-shell">
      <a href="#public-main-content" className="skip-link">
        Skip to main content
      </a>

      <header className="public-site-header">
        <div className="public-shell-container public-header-inner">
          <button
            type="button"
            className="public-brand-lockup"
            aria-label="MudayHub University Portal"
            onClick={() => {
              setMobileMenuOpen(false)
              navigate('/login')
            }}
          >
            <div className="brand-mark">
              <UniversityCrestIcon />
            </div>
            <div className="public-brand-copy">
              <strong>
                <span className="brand-name-main">MudayHub</span>{' '}
                <span className="brand-name-accent">University</span>
              </strong>
              <span>Academic Portal &amp; Credential Verification</span>
            </div>
          </button>

          <nav className="public-topnav" aria-label="Portal public navigation">
            {PUBLIC_NAV_ITEMS.map((item) => {
              const isActive =
                item.to === '/login'
                  ? pathname === '/' || pathname === '/login'
                  : pathname === item.to || pathname.startsWith(`${item.to}/`)
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={isActive ? 'public-topnav-link is-active' : 'public-topnav-link'}
                  aria-current={isActive ? 'page' : undefined}
                >
                  {item.shortLabel}
                </NavLink>
              )
            })}
          </nav>

          <div className="public-header-actions">
            <button
              type="button"
              className={`public-header-cta-primary ${isLoginRoute ? 'is-active' : ''}`}
              aria-current={isLoginRoute ? 'page' : undefined}
              onClick={() => navigate('/login')}
            >
              <Lock size={14} />
              <span>Portal Sign In</span>
            </button>
            <button
              type="button"
              className="public-mobile-toggle"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((open) => !open)}
            >
              {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="public-mobile-drawer" role="region" aria-label="Mobile navigation">
            <nav className="public-mobile-nav">
              {PUBLIC_NAV_ITEMS.map((item) => {
                const Icon = item.icon
                const isActive =
                  item.to === '/login'
                    ? pathname === '/' || pathname === '/login'
                    : pathname === item.to || pathname.startsWith(`${item.to}/`)
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={isActive ? 'public-mobile-link is-active' : 'public-mobile-link'}
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    <Icon size={16} />
                    <span>{item.label}</span>
                  </NavLink>
                )
              })}
            </nav>
          </div>
        )}
      </header>

      <main className="public-main" id="public-main-content" tabIndex={-1}>
        {children}
      </main>

      <footer className="public-footer">
        <div className="public-shell-container public-footer-grid">
          <div className="public-footer-brand">
            <div className="public-brand-lockup public-footer-lockup">
              <div className="brand-mark">
                <UniversityCrestIcon />
              </div>
              <div className="public-brand-copy">
                <strong>MudayHub University</strong>
                <span>Registrar &amp; Academic Information Portal · Addis Ababa</span>
              </div>
            </div>
            <a href="mailto:registrar@mudayhub.et" className="public-footer-contact">
              <Mail size={14} />
              <span>registrar@mudayhub.et</span>
            </a>
          </div>

          <div className="public-footer-col">
            <h3>Portal Access</h3>
            <NavLink to="/login">Student &amp; Staff Sign In</NavLink>
            <NavLink to="/apply">Apply Online (New Applicants)</NavLink>
            <NavLink to="/verify">Verify Official Document</NavLink>
          </div>
        </div>

        <div className="public-shell-container public-footer-bottom">
          <span>&copy; 2012–2026 MudayHub University · Office of the Registrar</span>
          <span>Addis Ababa, Ethiopia · QR &amp; PDF Credential Verification</span>
        </div>
      </footer>
    </div>
  )
}
