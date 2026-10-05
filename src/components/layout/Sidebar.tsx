import { useState } from 'react'
import { ChevronDown, LogOut, Menu, UserRound, X } from 'lucide-react'
import { useNavigate, useLocation, useSearchParams } from 'react-router-dom'
import { navItems, canAccess, getNavLabelKey, getSubItemsForRole } from '../../app/navigation'
import { usePortal } from '../../context/usePortal'
import { getRoleLabelKey, useTranslation } from '../../lib/i18n'
import type { View } from '../../types'

export function Sidebar() {
  const { role, currentUser, isSignedIn, sidebarOpen, setSidebarOpen, signOut } = usePortal()
  const { t } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const currentView = (location.pathname.replace('/', '') || 'overview') as View
  const [collapsedViews, setCollapsedViews] = useState<Partial<Record<View, boolean>>>({})
  const currentSubItems = getSubItemsForRole(role, currentView)
  const activeSubId = searchParams.get('tab') || currentSubItems[0]?.id || ''

  function isViewExpanded(viewId: View) {
    const subItems = getSubItemsForRole(role, viewId)
    if (subItems.length === 0) return false
    if (collapsedViews[viewId]) return false
    return viewId === currentView
  }

  function handleNav(viewId: View) {
    if (!canAccess(role, viewId)) return

    const subItems = getSubItemsForRole(role, viewId)

    if (viewId === currentView) {
      setCollapsedViews((prev) => ({ ...prev, [viewId]: !prev[viewId] }))
      return
    }

    setCollapsedViews({})
    setSidebarOpen(false)
    const path = viewId === 'overview' ? '/' : `/${viewId}`
    if (subItems.length > 0) {
      navigate(`${path}?tab=${subItems[0].id}`)
      return
    }
    navigate(path)
  }

  return (
    <>
      <button
        className="sidebar-toggle"
        onClick={() => setSidebarOpen(!sidebarOpen)}
        aria-label={sidebarOpen ? 'Close navigation menu' : 'Open navigation menu'}
        aria-expanded={sidebarOpen}
        type="button"
      >
        {sidebarOpen ? <X size={20} /> : <Menu size={20} />}
      </button>

      <div
        className={`sidebar-backdrop ${sidebarOpen ? 'visible' : ''}`}
        onClick={() => setSidebarOpen(false)}
        aria-hidden="true"
      />

      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`} aria-label="TrustNIL portal navigation">
        <button
          className="brand-block brand-button"
          type="button"
          aria-label="Open TrustNIL University Academic Portal dashboard"
          onClick={() => {
            setSidebarOpen(false)
            navigate('/')
          }}
        >
          <div className="brand-mark">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
              {/* Shield with graduation cap design */}
              <path d="M12 2L4 5.5V11C4 16.5 12 21 12 21S20 16.5 20 11V5.5L12 2Z" fill="currentColor" opacity="0.2" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"/>
              {/* Graduation cap inside shield */}
              <g transform="translate(6, 7)">
                <path d="M6 8V4M2 4L6 1L10 4" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/>
                <path d="M1 4H11" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round"/>
                <circle cx="6" cy="4" r="0.5" fill="currentColor"/>
              </g>
            </svg>
          </div>
          <div className="brand-text">
            <strong><span className="brand-name-main">TrustNIL</span> <span className="brand-name-accent">University</span></strong>
            <span>Academic Portal</span>
          </div>
        </button>

        <button
          className="profile-card profile-card-button"
          type="button"
          onClick={() => {
            setSidebarOpen(false)
            navigate('/account?tab=profile')
          }}
        >
          <div className="avatar">
            <UserRound size={20} />
          </div>
          <div className="profile-info">
            <span className="eyebrow">
              {isSignedIn
                ? t(getRoleLabelKey(role) ?? '', role)
                : t('common.guestUser', 'Guest User')}
            </span>
            <strong>{currentUser?.fullName ?? role}</strong>
          </div>
        </button>

        <nav className="nav-list" aria-label="Main navigation">
          {navItems.filter((item) => canAccess(role, item.id)).map((item) => {
            const Icon = item.icon
            const isActive = currentView === item.id
            const isOpen = isViewExpanded(item.id)
            const subItems = getSubItemsForRole(role, item.id)
            const hasSubItems = subItems.length > 0
            return (
              <div className={isActive ? 'nav-group active' : 'nav-group'} key={item.id}>
                <button
                  className={isActive ? 'nav-button active' : 'nav-button'}
                  onClick={() => handleNav(item.id)}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  aria-expanded={hasSubItems ? isOpen : undefined}
                >
                  <Icon size={18} />
                  <span>{t(getNavLabelKey(item.id) ?? '', item.label)}</span>
                  {hasSubItems && <ChevronDown className="nav-chevron" size={15} />}
                </button>
                {isOpen && subItems.length > 0 && (
                  <div className="sidebar-subnav" aria-label={`${item.label} sections`}>
                    {subItems.map((sub) => (
                      <button
                        key={sub.id}
                        className={activeSubId === sub.id ? 'sidebar-subnav-button active' : 'sidebar-subnav-button'}
                        onClick={() => {
                          setSearchParams({ tab: sub.id })
                          setSidebarOpen(false)
                        }}
                        type="button"
                        aria-current={activeSubId === sub.id ? 'page' : undefined}
                      >
                        {t(getNavLabelKey(item.id, sub.id, sub.label) ?? '', sub.label)}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </nav>

        <button className="btn btn-secondary logout-button" onClick={signOut} type="button">
          <LogOut size={18} />
          {t('common.logout', 'Sign out')}
        </button>
      </aside>
    </>
  )
}
