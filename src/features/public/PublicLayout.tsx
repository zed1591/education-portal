import { useEffect, useState, type ReactNode } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowUpRight,
  BookOpen,
  Calendar,
  ClipboardCheck,
  Home,
  Lock,
  Mail,
  MapPin,
  Megaphone,
  Menu,
  Receipt,
  ShieldCheck,
  X,
} from 'lucide-react'
import './public-pages.css'

const PUBLIC_NAV_ITEMS = [
  { to: '/', label: 'University Home', shortLabel: 'Home', alsoMatch: '/public', icon: Home },
  { to: '/programs', label: 'Programs & Catalog', shortLabel: 'Programs', icon: BookOpen },
  { to: '/admissions-guide', label: 'Admissions & Inquiry', shortLabel: 'Admissions', icon: ClipboardCheck },
  { to: '/tuition-fees', label: 'Tuition & Scholarships', shortLabel: 'Tuition', icon: Receipt },
  { to: '/calendar', label: 'Academic Calendar', shortLabel: 'Calendar', icon: Calendar },
  { to: '/news', label: 'News & Events', shortLabel: 'News', icon: Megaphone },
  { to: '/verify', label: 'Verify Document', shortLabel: 'Verify', icon: ShieldCheck },
  { to: '/contact', label: 'Contact & FAQs', shortLabel: 'Contact', icon: MapPin },
]

function resolvePublicPageTitle(pathname: string): string {
  if (pathname === '/' || pathname === '/public') return 'University Home'
  if (pathname === '/login') return 'Portal Sign In'
  if (pathname.startsWith('/programs/')) return 'Program Details'
  if (pathname.startsWith('/news/')) return 'Official Announcement'
  const matched = PUBLIC_NAV_ITEMS.find(
    (item) => item.to !== '/' && (pathname === item.to || pathname.startsWith(`${item.to}/`)),
  )
  return matched?.label ?? 'MudayHub University'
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
 * International higher-education editorial layout with sticky primary navigation,
 * full-bleed showcase bands, and 4-column footer.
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
  const isLoginRoute = pathname === '/login'

  useEffect(() => {
    document.title = `MudayHub University · ${pageTitle}`
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [pageTitle, pathname])

  return (
    <div className="public-site-shell">
      <a href="#public-main-content" className="skip-link">
        Skip to main content
      </a>

      {/* Primary Top Navigation Header */}
      <header className="public-site-header">
        <div className="public-shell-container public-header-inner">
          <button
            type="button"
            className="public-brand-lockup"
            aria-label="MudayHub University Home"
            onClick={() => {
              setMobileMenuOpen(false)
              navigate('/')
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
              <span>Scholarship, Innovation &amp; Verified Records</span>
            </div>
          </button>

          <nav className="public-topnav" aria-label="Primary university navigation">
            {PUBLIC_NAV_ITEMS.map((item) => {
              const isActive =
                item.to === '/'
                  ? pathname === '/' || pathname === '/public'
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
              className="public-header-cta-secondary"
              onClick={() => navigate('/admissions-guide')}
            >
              <span>Apply / Inquiry</span>
              <ArrowUpRight size={14} />
            </button>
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
                  item.to === '/'
                    ? pathname === '/' || pathname === '/public'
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
              <div className="public-mobile-actions">
                <button
                  type="button"
                  className="public-header-cta-secondary w-full justify-center"
                  onClick={() => {
                    setMobileMenuOpen(false)
                    navigate('/admissions-guide')
                  }}
                >
                  Apply / Inquiry
                </button>
                <button
                  type="button"
                  className="public-header-cta-primary w-full justify-center"
                  onClick={() => {
                    setMobileMenuOpen(false)
                    navigate('/login')
                  }}
                >
                  <Lock size={14} />
                  Portal Sign In
                </button>
              </div>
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
                <span>Founded 2012 (2004 E.C.) · Addis Ababa, Ethiopia</span>
              </div>
            </div>
            <p className="public-footer-about">
              An accredited higher-education institution uniting applied engineering, business leadership, legal education, and cryptographic registrar verification.
            </p>
            <a href="mailto:registrar@mudayhub.et" className="public-footer-contact">
              <Mail size={14} />
              <span>registrar@mudayhub.et</span>
            </a>
          </div>

          <div className="public-footer-col">
            <h3>Academics</h3>
            <NavLink to="/programs">Programs &amp; Cutoffs</NavLink>
            <NavLink to="/programs#catalog">Course Catalog</NavLink>
            <NavLink to="/programs#units">Colleges &amp; Institutes</NavLink>
            <NavLink to="/calendar">Academic Calendar</NavLink>
          </div>

          <div className="public-footer-col">
            <h3>Admissions &amp; Aid</h3>
            <NavLink to="/admissions-guide">Admissions Requirements</NavLink>
            <NavLink to="/admissions-guide?inquiry=open">Online Admission Inquiry</NavLink>
            <NavLink to="/tuition-fees">Tuition &amp; Scholarships</NavLink>
            <NavLink to="/login">Student &amp; Staff Portal</NavLink>
          </div>

          <div className="public-footer-col">
            <h3>Verification &amp; Campus</h3>
            <NavLink to="/verify">Verify Official Document</NavLink>
            <NavLink to="/news">News &amp; Events</NavLink>
            <NavLink to="/contact">Campus Directory &amp; FAQs</NavLink>
            <a href="/docs/mudayhub-university-history.pdf" target="_blank" rel="noreferrer">
              Institutional Charter (PDF)
            </a>
          </div>
        </div>

        <div className="public-shell-container public-footer-bottom">
          <span>&copy; 2012–2026 MudayHub University · Office of the Registrar &amp; Academic Affairs</span>
          <span>Addis Ababa Main Campus · 24/7 QR &amp; PDF Credential Ledger</span>
        </div>
      </footer>
    </div>
  )
}
