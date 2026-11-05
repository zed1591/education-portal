import { useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  Bell,
  BookOpenCheck,
  CheckCircle2,
  ClipboardCheck,
  CreditCard,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import { getNavLabelKey, getSubItemsForRole, navItems } from '../../app/navigation'
import { usePortal } from '../../context/usePortal'
import { useTranslation } from '../../lib/i18n'
import { LanguageSelector } from '../ui/LanguageSelector'
import type { Role, View } from '../../types'

function getNotificationAction(title: string, role: Role): { label: string; path: string } | null {
  const t = title.toLowerCase()
  if (t.includes('registration') || t.includes('section')) return { label: 'Register Courses', path: '/results?tab=registration' }
  if (t.includes('timetable') || t.includes('schedule')) return { label: 'View Timetable', path: '/results?tab=timetable' }
  if (t.includes('transcript')) return { label: 'Review Queue', path: '/transcript?tab=request' }
  if (t.includes('grade') || t.includes('result')) {
    if (role === 'Department Head') return { label: 'Endorse Grades', path: '/results?tab=approval' }
    if (['Registrar Manager', 'Records Officer'].includes(role)) return { label: 'Post Grades', path: '/results?tab=posting' }
    return { label: 'View Results', path: '/results?tab=mine' }
  }
  if (t.includes('finance') || t.includes('tuition') || t.includes('clearance')) return { label: 'Finance & Clearance', path: '/graduation?tab=clearance' }
  if (t.includes('applicant') || t.includes('enrolled')) {
    if (role === 'Registration Officer') return { label: 'Course Sections', path: '/results?tab=assignments' }
    return { label: 'Admissions Queue', path: '/admission?tab=queue' }
  }
  if (t.includes('account request') || t.includes('instructor account')) return { label: 'User Directory', path: '/admin?tab=users' }
  return null
}

function getNotificationCategory(title: string, body: string): 'academic' | 'finance' | 'admission' | 'general' {
  const text = (title + ' ' + body).toLowerCase()
  if (text.includes('tuition') || text.includes('fee') || text.includes('finance') || text.includes('clearance') || text.includes('payment')) return 'finance'
  if (text.includes('admission') || text.includes('applicant') || text.includes('enrolled') || text.includes('placement')) return 'admission'
  if (text.includes('course') || text.includes('grade') || text.includes('result') || text.includes('registration') || text.includes('transcript') || text.includes('timetable') || text.includes('schedule')) return 'academic'
  return 'general'
}

export function Topbar() {
  const { role, notificationsData, markNotificationRead, markAllNotificationsRead } = usePortal()
  const { t } = useTranslation()
  const location = useLocation()
  const navigate = useNavigate()
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [activeCategoryTab, setActiveCategoryTab] = useState<'all' | 'unread' | 'academic' | 'finance' | 'admission'>('all')
  const [searchFilter, setSearchFilter] = useState('')
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(new Set())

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

  const visibleNotifications = useMemo(() => {
    return notificationsData.filter((n) => !dismissedIds.has(n.id))
  }, [notificationsData, dismissedIds])

  const unreadCount = visibleNotifications.filter((notification) => !notification.readAt).length

  const filteredNotifications = useMemo(() => {
    return visibleNotifications.filter((n) => {
      if (activeCategoryTab === 'unread' && n.readAt) return false
      const cat = getNotificationCategory(n.title, n.body)
      if (activeCategoryTab === 'academic' && cat !== 'academic') return false
      if (activeCategoryTab === 'finance' && cat !== 'finance') return false
      if (activeCategoryTab === 'admission' && cat !== 'admission') return false

      if (searchFilter.trim()) {
        const q = searchFilter.toLowerCase()
        return n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q)
      }
      return true
    })
  }, [visibleNotifications, activeCategoryTab, searchFilter])

  function dismissNotification(id: string) {
    setDismissedIds((prev) => new Set([...prev, id]))
  }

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
              {unreadCount > 0 && <span className="notification-badge-pulse">{unreadCount}</span>}
            </button>

            {notificationsOpen && (
              <div className="notification-panel notification-panel-enhanced" role="region" aria-label={t('notifications.title', 'Notifications')}>
                {/* Header with Title and Mark All Read */}
                <div className="notification-panel-head flex items-center justify-between pb-2">
                  <div className="flex items-center gap-2">
                    <strong className="text-sm font-bold text-ink">{t('notifications.title', 'Notifications')}</strong>
                    {unreadCount > 0 && (
                      <span className="text-xs px-2 py-0.5 rounded-full bg-teal-100 text-teal-800 font-semibold">
                        {unreadCount} new
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        className="text-xs text-primary hover:underline cursor-pointer bg-transparent border-0 p-0 font-medium"
                        onClick={() => void markAllNotificationsRead()}
                      >
                        Mark all read
                      </button>
                    )}
                    <button
                      type="button"
                      className="p-1 text-muted hover:text-ink rounded hover:bg-muted/10"
                      onClick={() => setNotificationsOpen(false)}
                      title="Close"
                    >
                      <X size={15} />
                    </button>
                  </div>
                </div>

                {/* Category Filter Pills */}
                <div className="notification-category-pills flex items-center gap-1.5 px-3 py-2 border-b bg-muted/10 overflow-x-auto">
                  <button
                    type="button"
                    className={`cat-pill text-[11px] px-2.5 py-1 rounded-full font-medium transition-all ${
                      activeCategoryTab === 'all' ? 'bg-primary text-white' : 'bg-card text-muted hover:text-ink'
                    }`}
                    onClick={() => setActiveCategoryTab('all')}
                  >
                    All ({visibleNotifications.length})
                  </button>
                  <button
                    type="button"
                    className={`cat-pill text-[11px] px-2.5 py-1 rounded-full font-medium transition-all ${
                      activeCategoryTab === 'unread' ? 'bg-primary text-white' : 'bg-card text-muted hover:text-ink'
                    }`}
                    onClick={() => setActiveCategoryTab('unread')}
                  >
                    Unread ({unreadCount})
                  </button>
                  <button
                    type="button"
                    className={`cat-pill text-[11px] px-2.5 py-1 rounded-full font-medium transition-all ${
                      activeCategoryTab === 'academic' ? 'bg-primary text-white' : 'bg-card text-muted hover:text-ink'
                    }`}
                    onClick={() => setActiveCategoryTab('academic')}
                  >
                    Academic
                  </button>
                  <button
                    type="button"
                    className={`cat-pill text-[11px] px-2.5 py-1 rounded-full font-medium transition-all ${
                      activeCategoryTab === 'finance' ? 'bg-primary text-white' : 'bg-card text-muted hover:text-ink'
                    }`}
                    onClick={() => setActiveCategoryTab('finance')}
                  >
                    Finance
                  </button>
                </div>

                {/* Search Box */}
                {visibleNotifications.length > 3 && (
                  <div className="p-2 border-b">
                    <div className="relative">
                      <Search size={13} className="absolute left-2.5 top-2.5 text-muted pointer-events-none" />
                      <input
                        type="text"
                        placeholder="Search updates..."
                        value={searchFilter}
                        onChange={(e) => setSearchFilter(e.target.value)}
                        className="w-full text-xs pl-7 pr-3 py-1.5 rounded border border-border bg-card text-ink focus:outline-none focus:border-primary"
                      />
                    </div>
                  </div>
                )}

                {/* Notification List */}
                <div className="notification-list max-h-80 overflow-y-auto">
                  {filteredNotifications.length === 0 ? (
                    <div className="p-6 text-center text-muted">
                      <Sparkles size={24} className="mx-auto text-primary/60 mb-2" />
                      <p className="text-xs font-medium">All caught up!</p>
                      <p className="text-[11px] text-muted mt-0.5">No notifications in this view.</p>
                    </div>
                  ) : (
                    filteredNotifications.map((notification) => {
                      const action = getNotificationAction(notification.title, role)
                      const category = getNotificationCategory(notification.title, notification.body)

                      return (
                        <article
                          className={`notification-item ${notification.readAt ? 'read' : 'unread'}`}
                          key={notification.id}
                        >
                          <div className="notification-cat-icon mt-0.5 shrink-0">
                            {category === 'academic' ? (
                              <BookOpenCheck size={16} className="text-teal-600" />
                            ) : category === 'finance' ? (
                              <CreditCard size={16} className="text-sky-600" />
                            ) : category === 'admission' ? (
                              <ClipboardCheck size={16} className="text-amber-600" />
                            ) : (
                              <Bell size={16} className="text-primary" />
                            )}
                          </div>

                          <div className="flex-1 min-w-0">
                            <strong className="block text-xs font-semibold text-ink">{notification.title}</strong>
                            <p className="text-xs text-muted mt-0.5 leading-snug">{notification.body}</p>
                            <div className="flex flex-wrap items-center gap-2 mt-1.5">
                              <span className="text-[10px] text-muted">{notification.createdAt || 'Just now'}</span>
                              {action && (
                                <button
                                  type="button"
                                  className="button text-[10px] py-0 px-2 secondary h-5 rounded font-medium"
                                  onClick={() => {
                                    if (!notification.readAt) void markNotificationRead(notification.id)
                                    setNotificationsOpen(false)
                                    navigate(action.path)
                                  }}
                                >
                                  {action.label} &rarr;
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="notification-item-actions flex items-center gap-1 shrink-0">
                            {!notification.readAt && (
                              <button
                                type="button"
                                className="notification-read-button p-1 text-muted hover:text-primary rounded hover:bg-muted/10"
                                aria-label={`${t('notifications.markAsRead', 'Mark as read')}: ${notification.title}`}
                                onClick={() => void markNotificationRead(notification.id)}
                                title="Mark as read"
                              >
                                <CheckCircle2 size={15} />
                              </button>
                            )}
                            <button
                              type="button"
                              className="notification-dismiss-button p-1 text-muted hover:text-red-500 rounded hover:bg-muted/10"
                              onClick={() => dismissNotification(notification.id)}
                              title="Dismiss"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </article>
                      )
                    })
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  )
}
