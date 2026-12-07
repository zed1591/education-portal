import { useEffect, useMemo, type ReactNode } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { Sidebar } from './Sidebar'
import { Topbar } from './Topbar'
import { NoticeBar } from './NoticeBar'
import { ToastContainer } from '../ui/Toast'
import { usePortal } from '../../context/usePortal'
import { getNavLabelKey, getSubItemsForRole, type SubItem } from '../../app/navigation'
import { useTranslation } from '../../lib/i18n'
import type { View } from '../../types'
import '../../features/dashboard/dashboard.css'

interface PortalLayoutProps {
  children: ReactNode
}

export function PortalLayout({ children }: PortalLayoutProps) {
  const { role, apiConnected, toasts, removeToast } = usePortal()
  const { t } = useTranslation()
  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()

  const currentViewId = (location.pathname.replace('/', '') || 'overview') as View
  const subItems: SubItem[] = useMemo(
    () => getSubItemsForRole(role, currentViewId),
    [role, currentViewId],
  )
  const activeTab = searchParams.get('tab') || subItems[0]?.id || ''

  useEffect(() => {
    const paramTab = searchParams.get('tab')
    const activeTabAllowed = subItems.some((subItem) => subItem.id === paramTab)

    if (subItems.length > 0 && (!paramTab || !activeTabAllowed)) {
      setSearchParams({ tab: subItems[0].id }, { replace: true })
    }
  }, [currentViewId, role, subItems, searchParams, setSearchParams])

  const showWorkspaceBar = currentViewId !== 'overview' && subItems.length > 0

  return (
    <div className="portal-shell">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <Sidebar />

      <div className="workspace-shell">
        <section className="content-area" id="main-content" tabIndex={-1} role="main">
          <Topbar />
          <NoticeBar />
          <div className="view-content">
            {showWorkspaceBar && (
              <div className="telemetry-workspace-bar" aria-label="Workspace section switcher">
                <div className="telemetry-tabs" role="tablist" aria-label="Module sub-views">
                  {subItems.map((sub) => {
                    const isActive = activeTab === sub.id
                    const label = t(getNavLabelKey(currentViewId, sub.id, sub.label) ?? '', sub.label)
                    return (
                      <button
                        key={`${sub.id}-${sub.label}`}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        className={`telemetry-tab-btn ${isActive ? 'is-active' : ''}`}
                        onClick={() => setSearchParams({ tab: sub.id })}
                      >
                        {label}
                      </button>
                    )
                  })}
                </div>
                <div className="telemetry-workspace-pills">
                  <span className="telemetry-pill">{role}</span>
                  <span className={`telemetry-pill ${apiConnected ? 'pill-ok' : 'pill-warn'}`}>
                    {apiConnected && <span className="telemetry-pill-dot" aria-hidden="true" />}
                    {apiConnected ? 'Live Sync' : 'Local State'}
                  </span>
                </div>
              </div>
            )}
            {children}
          </div>
        </section>
      </div>
      <ToastContainer toasts={toasts} onClose={removeToast} />
    </div>
  )
}
