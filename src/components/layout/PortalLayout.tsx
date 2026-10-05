import { useEffect, useMemo, type ReactNode } from 'react'
import { Sidebar } from './Sidebar'
import { Topbar } from './Topbar'
import { NoticeBar } from './NoticeBar'
import { ToastContainer } from '../ui/Toast'
import { usePortal } from '../../context/usePortal'
import { getSubItemsForRole, type SubItem } from '../../app/navigation'
import { useLocation, useSearchParams } from 'react-router-dom'
import type { View } from '../../types'

interface PortalLayoutProps {
  children: ReactNode
}

export function PortalLayout({ children }: PortalLayoutProps) {
  const { role, toasts, removeToast } = usePortal()
  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()

  const currentViewId = (location.pathname.replace('/', '') || 'overview') as View
  const subItems: SubItem[] = useMemo(
    () => getSubItemsForRole(role, currentViewId),
    [role, currentViewId],
  )

  useEffect(() => {
    const activeTab = searchParams.get('tab')
    const activeTabAllowed = subItems.some((subItem) => subItem.id === activeTab)

    if (subItems.length > 0 && (!activeTab || !activeTabAllowed)) {
      setSearchParams({ tab: subItems[0].id }, { replace: true })
    }
  }, [currentViewId, role, subItems, searchParams, setSearchParams])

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
            {children}
          </div>
        </section>
      </div>
      <ToastContainer toasts={toasts} onClose={removeToast} />
    </div>
  )
}
