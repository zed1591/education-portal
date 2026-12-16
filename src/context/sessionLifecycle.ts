export const IDLE_TIMEOUT_MS = 15 * 60 * 1000
export const SLIDING_REFRESH_INTERVAL_MS = 5 * 60 * 1000
export const ACTIVITY_HEARTBEAT_MS = 15 * 1000
export const SESSION_ACTIVE_STORAGE_KEY = 'mudayhub.sessionActive'
export const LAST_ACTIVITY_STORAGE_KEY = 'mudayhub.lastActivityAt'

const PUBLIC_EXACT_PATHS = new Set([
  '/',
  '/public',
  '/login',
  '/apply',
  '/programs',
  '/admissions-guide',
  '/tuition-fees',
  '/calendar',
  '/news',
  '/contact',
  '/verify',
])

const PUBLIC_PREFIX_PATHS = ['/programs/', '/news/', '/verify/']

/** Returns true when the page was loaded via browser refresh or hard refresh. */
export function isBrowserReload(
  entries: ReadonlyArray<{ type?: string }> | undefined = typeof performance !== 'undefined' &&
  typeof performance.getEntriesByType === 'function'
    ? (performance.getEntriesByType('navigation') as Array<{ type?: string }>)
    : undefined,
): boolean {
  if (!entries || entries.length === 0) return false
  return entries[0]?.type === 'reload'
}

/** Returns true when elapsed inactivity exceeds the configured idle timeout. */
export function isIdleExpired(
  lastActivityAtMs: number | null,
  nowMs: number = Date.now(),
  timeoutMs: number = IDLE_TIMEOUT_MS,
): boolean {
  if (lastActivityAtMs === null || !Number.isFinite(lastActivityAtMs) || lastActivityAtMs <= 0) {
    return false
  }
  return nowMs - lastActivityAtMs >= timeoutMs
}

/** Returns true when an active user session is due for a sliding refresh heartbeat. */
export function shouldSlidingRefresh(
  lastRefreshAtMs: number,
  nowMs: number = Date.now(),
  intervalMs: number = SLIDING_REFRESH_INTERVAL_MS,
): boolean {
  return nowMs - lastRefreshAtMs >= intervalMs
}

/** Identifies unauthenticated public and sign-in routes. */
export function isPublicRoutePath(pathname: string): boolean {
  if (PUBLIC_EXACT_PATHS.has(pathname)) return true
  return PUBLIC_PREFIX_PATHS.some((prefix) => pathname.startsWith(prefix))
}

/** Reads the persisted timestamp of the user's last activity, if present. */
export function readLastActivityTimestamp(): number | null {
  try {
    const raw = window.localStorage.getItem(LAST_ACTIVITY_STORAGE_KEY)
    if (!raw) return null
    const parsed = Number(raw)
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null
  } catch {
    return null
  }
}

/** Returns true if an active authenticated session marker was stored. */
export function hasStoredActiveSession(): boolean {
  try {
    return window.localStorage.getItem(SESSION_ACTIVE_STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

/** Records current active session presence and last interaction timestamp. */
export function markSessionActivity(nowMs: number = Date.now()): void {
  try {
    window.localStorage.setItem(SESSION_ACTIVE_STORAGE_KEY, '1')
    window.localStorage.setItem(LAST_ACTIVITY_STORAGE_KEY, String(nowMs))
  } catch {
    // Ignore storage unavailability in constrained browser modes.
  }
}

/** Clears persisted session activity markers on sign-out, reload, or timeout. */
export function clearSessionLifecycleStorage(): void {
  try {
    window.localStorage.removeItem(SESSION_ACTIVE_STORAGE_KEY)
    window.localStorage.removeItem(LAST_ACTIVITY_STORAGE_KEY)
  } catch {
    // Ignore storage unavailability.
  }
}
