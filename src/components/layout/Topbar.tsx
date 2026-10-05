import { useMemo, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Bell, CheckCircle2 } from 'lucide-react'
import { getNavLabelKey, getSubItemsForRole, navItems } from '../../app/navigation'
import { usePortal } from '../../context/usePortal'
import { useTranslation } from '../../lib/i18n'
import { LanguageSelector } from '../ui/LanguageSelector'
import type { View } from '../../types'

export function Topbar() {
  const { role, notificationsData, markNotificationRead } = usePortal()
  const { t } = useTranslation()
  const location = useLocation()
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const currentView = (location.pathname.replace('/', '') || 'overview') as View
  const activeTab = new URLSearchParams(location.search).get('tab')
  const currentNav = navItems.find((item) => item.id === currentView)
  const subItems = useMemo(() => getSubItemsForRole(role, currentView), [currentView, role])
  const activeSubItem = subItems.find((item) => item.id === activeTab)
  const activeSubLabel = activeSubItem
    ? t(getNavLabelKey(currentView, activeSubItem.id, activeSubItem.label) ?? '', activeSubItem.label)
    : undefined
  const currentNavLabel = currentNav ? t(getNavLabelKey(currentNav.id) ?? '', currentNav.label) : undefined
  const headerTitle = activeSubLabel ?? currentNavLabel ?? t('navigation.dashboard', 'Dashboard')
  const unreadCount = notificationsData.filter((notification) => !notification.readAt).length

  return (
    <header className="topbar">
      <div className="topbar-title" aria-live="polite">
        <h1>{headerTitle}</h1>
      </div>

      <div className="topbar-right-section">
        <div className="topbar-control-group" aria-label="Portal utilities">
          <LanguageSelector variant="dropdown" showLabel={false} className="topbar-language" />

          <div className="notification-center">
            <button
              className="notification-button"
              type="button"
              aria-label={`${t('notifications.title', 'Notifications')}${unreadCount ? `, ${unreadCount} ${t('notifications.unread', 'unread')}` : ''}`}
              aria-expanded={notificationsOpen}
              onClick={() => setNotificationsOpen((open) => !open)}
            >
              <Bell size={18} />
              {unreadCount > 0 && <span>{unreadCount}</span>}
            </button>
            {notificationsOpen && (
              <div className="notification-panel" role="region" aria-label={t('notifications.title', 'Notifications')}>
                <div className="notification-panel-head">
                  <strong>{t('notifications.title', 'Notifications')}</strong>
                  <span>{unreadCount} {t('notifications.unread', 'unread')}</span>
                </div>
                <div className="notification-list">
                  {notificationsData.length === 0 && <p>{t('notifications.empty', 'No notifications.')}</p>}
                  {notificationsData.slice(0, 6).map((notification) => (
                    <article className={`notification-item ${notification.readAt ? 'read' : 'unread'}`} key={notification.id}>
                      <div>
                        <strong>{notification.title}</strong>
                        <p>{notification.body}</p>
                        <span>{notification.createdAt}</span>
                      </div>
                      {!notification.readAt && (
                        <button
                          type="button"
                          className="notification-read-button"
                          aria-label={`${t('notifications.markAsRead', 'Mark as read')}: ${notification.title}`}
                          onClick={() => void markNotificationRead(notification.id)}
                        >
                          <CheckCircle2 size={16} />
                        </button>
                      )}
                    </article>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  )
}
