import { useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Bell, CheckCircle2 } from 'lucide-react'
import { getNavLabelKey, getSubItemsForRole, navItems } from '../../app/navigation'
import { usePortal } from '../../context/usePortal'
import { useTranslation } from '../../lib/i18n'
import { LanguageSelector } from '../ui/LanguageSelector'
import type { Role, View } from '../../types'

function getNotificationAction(title: string, role: Role): { label: string; path: string } | null {
  const t = title.toLowerCase()
  if (t.includes('transcript')) return { label: 'Review Queue', path: '/transcripts' }
  if (t.includes('grade') || t.includes('result')) {
    if (role === 'Department Head') return { label: 'Endorse Grades', path: '/results?tab=approval' }
    if (['Registrar Manager', 'Records Officer'].includes(role)) return { label: 'Post Grades', path: '/results?tab=posting' }
    return { label: 'View Results', path: '/results' }
  }
  if (t.includes('finance') || t.includes('clearance')) return { label: 'Conferral Status', path: '/graduation?tab=eligibility' }
  if (t.includes('applicant') || t.includes('enrolled')) {
    if (role === 'Registration Officer') return { label: 'Course Sections', path: '/results?tab=assignments' }
    return { label: 'Admissions Queue', path: '/admission?tab=queue' }
  }
  if (t.includes('account request') || t.includes('instructor account')) return { label: 'User Directory', path: '/admin?tab=users' }
  return null
}

export function Topbar() {
  const { role, notificationsData, markNotificationRead, markAllNotificationsRead } = usePortal()
  const { t } = useTranslation()
  const location = useLocation()
  const navigate = useNavigate()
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
                <div className="notification-panel-head flex items-center justify-between">
                  <div>
                    <strong>{t('notifications.title', 'Notifications')}</strong>
                    <span className="ml-2 text-xs text-muted">{unreadCount} {t('notifications.unread', 'unread')}</span>
                  </div>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      className="text-xs text-primary hover:underline cursor-pointer bg-transparent border-0 p-0"
                      onClick={() => void markAllNotificationsRead()}
                    >
                      Mark all read
                    </button>
                  )}
                </div>
                <div className="notification-list">
                  {notificationsData.length === 0 && <p>{t('notifications.empty', 'No notifications.')}</p>}
                  {notificationsData.slice(0, 8).map((notification) => {
                    const action = getNotificationAction(notification.title, role)
                    return (
                      <article className={`notification-item ${notification.readAt ? 'read' : 'unread'}`} key={notification.id}>
                        <div className="flex-1">
                          <strong>{notification.title}</strong>
                          <p>{notification.body}</p>
                          <div className="flex items-center gap-2 mt-1">
                            <span className="text-[11px] text-muted">{notification.createdAt}</span>
                            {action && (
                              <button
                                type="button"
                                className="button text-[11px] py-0 px-2 secondary h-6"
                                onClick={() => {
                                  if (!notification.readAt) void markNotificationRead(notification.id)
                                  setNotificationsOpen(false)
                                  navigate(action.path)
                                }}
                              >
                                {action.label}
                              </button>
                            )}
                          </div>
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
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  )
}
