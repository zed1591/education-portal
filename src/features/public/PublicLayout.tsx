import type { ReactNode } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  BookOpen,
  Calendar,
  ClipboardCheck,
  GraduationCap,
  Home,
  Lock,
  MapPin,
  Megaphone,
  Receipt,
  ShieldCheck,
} from 'lucide-react'
import { LanguageSelector } from '../../components/ui/LanguageSelector'
import './public-pages.css'

const PUBLIC_NAV_ITEMS = [
  { to: '/', label: 'University Home', alsoMatch: '/public', icon: Home },
  { to: '/programs', label: 'Programs & Catalog', icon: BookOpen },
  { to: '/admissions-guide', label: 'Admissions & Inquiry', icon: ClipboardCheck },
  { to: '/tuition-fees', label: 'Tuition & Scholarships', icon: Receipt },
  { to: '/calendar', label: 'Academic Calendar', icon: Calendar },
  { to: '/news', label: 'News & Events', icon: Megaphone },
  { to: '/verify', label: 'Verify Document', icon: ShieldCheck },
  { to: '/contact', label: 'Contact & FAQs', icon: MapPin },
]

export function PublicSidebar({
  showSignInActive = false,
  topSlot,
}: {
  showSignInActive?: boolean
  topSlot?: ReactNode
}) {
  const navigate = useNavigate()
  const { pathname } = useLocation()

  return (
    <aside className="public-sidebar" aria-label="Public portal navigation">
      <button type="button" className="public-brand" onClick={() => navigate('/')}>
        <span className="public-brand-icon">
          <GraduationCap size={22} />
        </span>
        <span className="public-brand-text">
          <strong>MudayHub University</strong>
          <small>Founded 2012 · Addis Ababa</small>
        </span>
      </button>

      <nav className="public-sidebar-nav" aria-label="Public pages">
        <span className="public-nav-heading">Explore University</span>
        {PUBLIC_NAV_ITEMS.map((item) => {
          const Icon = item.icon
          const isHomeMatch =
            item.to === '/'
              ? (pathname === '/' || pathname === '/public') && !showSignInActive
              : pathname === item.to || pathname.startsWith(`${item.to}/`)
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={() => `public-nav-link ${isHomeMatch ? 'is-active' : ''}`}
            >
              <Icon size={16} />
              <span>{item.label}</span>
            </NavLink>
          )
        })}

        <span className="public-nav-heading public-nav-heading-spaced">Portal Access</span>
        <NavLink
          to="/login"
          className={({ isActive }) =>
            `public-nav-link public-nav-signin ${isActive || showSignInActive ? 'is-active' : ''}`
          }
        >
          <Lock size={16} />
          <span>Portal Sign In</span>
        </NavLink>
      </nav>

      <div className="public-sidebar-slot">
        {topSlot ?? <LanguageSelector variant="dropdown" showLabel />}
      </div>

      <div className="public-sidebar-footer">
        <small>Office of the Registrar</small>
        <span>Addis Ababa, Ethiopia</span>
      </div>
    </aside>
  )
}

export function PublicLayout({
  children,
}: {
  children: ReactNode
}) {
  return (
    <div className="public-layout-shell">
      <PublicSidebar />

      <div className="public-content-column">
        <main className="public-main">{children}</main>

        <footer className="public-footer">
          <div className="public-footer-inner">
            <div>
              <strong>MudayHub University</strong>
              <p>Founded 2012 (2004 E.C.) · Addis Ababa, Ethiopia</p>
            </div>
            <div className="public-footer-links">
              <NavLink to="/">Home</NavLink>
              <NavLink to="/programs">Programs</NavLink>
              <NavLink to="/admissions-guide">Admissions</NavLink>
              <NavLink to="/tuition-fees">Tuition</NavLink>
              <NavLink to="/calendar">Calendar</NavLink>
              <NavLink to="/news">News</NavLink>
              <NavLink to="/verify">Verify</NavLink>
              <NavLink to="/contact">Contact</NavLink>
              <NavLink to="/login">Sign In</NavLink>
            </div>
          </div>
        </footer>
      </div>
    </div>
  )
}
