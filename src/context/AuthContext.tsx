import { useState, useCallback, useRef, useEffect, type ReactNode } from 'react'
import type { Role } from '../types'
import { ApiError, createApiClient, setDefaultUnauthorizedHandler, type ApiUser, type LoginResponse } from '../lib/api/client'
import {
  ACTIVITY_HEARTBEAT_MS,
  IDLE_TIMEOUT_MS,
  SESSION_ACTIVE_STORAGE_KEY,
  clearSessionLifecycleStorage,
  hasStoredActiveSession,
  isIdleExpired,
  markSessionActivity,
  readLastActivityTimestamp,
  shouldSlidingRefresh,
} from './sessionLifecycle'
import { AuthContext, type LoginMFAInput, type SignInResult } from './authContext'

const legacyTokenStorageKey = 'mudayhub.accessToken'

interface AuthProviderProps {
  children: ReactNode
  onMessage: (message: string, type: 'info' | 'success' | 'warning' | 'error') => void
  onNotice?: (message: string) => void
  onLoading: (loading: boolean) => void
  onApiConnected?: (connected: boolean) => void
  onSessionRestored: (user: ApiUser, token: string) => Promise<void>
  onSessionEnded: () => void
}

export function AuthProvider({
  children,
  onMessage,
  onNotice,
  onLoading,
  onApiConnected,
  onSessionRestored,
  onSessionEnded,
}: AuthProviderProps) {
  const [isSignedIn, setIsSignedIn] = useState(false)
  const [sessionRestoring, setSessionRestoring] = useState<boolean>(() => {
    try {
      return hasStoredActiveSession() || Boolean(window.localStorage.getItem(legacyTokenStorageKey))
    } catch {
      return false
    }
  })
  const [currentUser, setCurrentUser] = useState<ApiUser | null>(null)
  const [role, setRole] = useState<Role>('Student')
  const [accessToken, setAccessToken] = useState<string | null>(null)
  const [requiresPasswordChange, setRequiresPasswordChange] = useState(false)
  const [mfaChallengeRequired, setMfaChallengeRequired] = useState(false)

  const accessTokenRef = useRef<string | null>(null)
  const refreshPromiseRef = useRef<Promise<string | null> | null>(null)
  const didInitLifecycleRef = useRef(false)
  const lastSlidingRefreshRef = useRef<number>(0)
  const lastActivityWriteRef = useRef<number>(0)

  useEffect(() => {
    accessTokenRef.current = accessToken
  }, [accessToken])

  const restoreSession = useCallback(
    async (legacyToken?: string) => {
      onLoading(true)
      try {
        const anonymousClient = createApiClient(() => null)
        const session = legacyToken
          ? {
              accessToken: legacyToken,
              user: await createApiClient(() => legacyToken).me(),
            }
          : await anonymousClient.refreshSession()

        setAccessToken(session.accessToken)
        setCurrentUser(session.user)
        setRole(session.user.role)
        setRequiresPasswordChange(session.user.mustChangePassword)

        if (session.user.mustChangePassword) {
          onMessage('Please change your temporary password to continue.', 'warning')
        }

        await onSessionRestored(session.user, session.accessToken)

        lastSlidingRefreshRef.current = Date.now()
        markSessionActivity(Date.now())
        onApiConnected?.(true)
        setIsSignedIn(true)
        onNotice?.('Connected to live university records.')
      } catch {
        clearSessionLifecycleStorage()
        window.localStorage.removeItem(legacyTokenStorageKey)
        onApiConnected?.(false)
        setAccessToken(null)
        setCurrentUser(null)
        setIsSignedIn(false)
        setRequiresPasswordChange(false)
        onNotice?.('Sign in required.')
      } finally {
        setSessionRestoring(false)
        onLoading(false)
      }
    },
    [onApiConnected, onLoading, onMessage, onNotice, onSessionRestored],
  )

  const endAuthenticatedSession = useCallback(
    (message: string, navigateToLogin: boolean, showToast = true) => {
      const token = accessTokenRef.current
      clearSessionLifecycleStorage()
      window.localStorage.removeItem(legacyTokenStorageKey)
      void createApiClient(() => token)
        .logout()
        .catch(() => undefined)

      setIsSignedIn(false)
      setSessionRestoring(false)
      setAccessToken(null)
      setCurrentUser(null)
      onApiConnected?.(false)
      setRequiresPasswordChange(false)
      setMfaChallengeRequired(false)

      onSessionEnded()

      if (navigateToLogin && window.location.pathname !== '/login') {
        window.history.replaceState(null, '', '/login')
        window.dispatchEvent(new PopStateEvent('popstate'))
      }

      onNotice?.(message)
      if (showToast) {
        onMessage(message, 'warning')
      }
    },
    [onApiConnected, onMessage, onNotice, onSessionEnded],
  )

  const clearMfaChallenge = useCallback(() => {
    setMfaChallengeRequired(false)
  }, [])

  const establishSession = useCallback(
    async (session: LoginResponse) => {
      window.localStorage.removeItem(legacyTokenStorageKey)
      setMfaChallengeRequired(false)
      setAccessToken(session.accessToken)
      setCurrentUser(session.user)
      setRole(session.user.role)

      if (session.user.mustChangePassword) {
        setRequiresPasswordChange(true)
        onMessage('Please change your temporary password to continue.', 'warning')
      } else {
        setRequiresPasswordChange(false)
      }

      await onSessionRestored(session.user, session.accessToken)

      lastSlidingRefreshRef.current = Date.now()
      markSessionActivity(Date.now())
      onApiConnected?.(true)
      setIsSignedIn(true)
      setSessionRestoring(false)
    },
    [onApiConnected, onMessage, onSessionRestored],
  )

  const signIn = useCallback(
    async (username: string, password: string, mfa?: LoginMFAInput): Promise<SignInResult> => {
      onLoading(true)
      try {
        const loginClient = createApiClient(() => null)
        const session = await loginClient.login(username.trim(), password, mfa)
        await establishSession(session)
        onMessage('Signed in successfully.', 'success')
        return 'signed_in'
      } catch (err) {
        clearSessionLifecycleStorage()
        window.localStorage.removeItem(legacyTokenStorageKey)
        onApiConnected?.(false)
        setAccessToken(null)
        setCurrentUser(null)
        setIsSignedIn(false)
        setRequiresPasswordChange(false)
        if (err instanceof ApiError && err.code === 'MFA_REQUIRED') {
          setMfaChallengeRequired(true)
          onMessage('Enter your 6-digit authenticator code to complete sign-in.', 'info')
          return 'mfa_required'
        }
        if (err instanceof ApiError && err.message) {
          onMessage(err.message, 'error')
        } else {
          onMessage('Invalid credentials or API unavailable.', 'error')
        }
        return 'failed'
      } finally {
        setSessionRestoring(false)
        onLoading(false)
      }
    },
    [establishSession, onApiConnected, onLoading, onMessage],
  )

  const signOut = useCallback(() => {
    endAuthenticatedSession('Session ended.', true, true)
  }, [endAuthenticatedSession])

  const refreshAccessToken = useCallback(async (): Promise<string | null> => {
    if (refreshPromiseRef.current) {
      return refreshPromiseRef.current
    }
    const promise = (async () => {
      try {
        const session = await createApiClient(() => null).refreshSession()
        accessTokenRef.current = session.accessToken
        setAccessToken(session.accessToken)
        setCurrentUser(session.user)
        setRole(session.user.role)
        lastSlidingRefreshRef.current = Date.now()
        return session.accessToken
      } catch {
        endAuthenticatedSession('Your session has expired. Sign in again.', true, true)
        return null
      } finally {
        refreshPromiseRef.current = null
      }
    })()
    refreshPromiseRef.current = promise
    return promise
  }, [endAuthenticatedSession])

  useEffect(() => {
    setDefaultUnauthorizedHandler(refreshAccessToken)
    return () => {
      setDefaultUnauthorizedHandler(undefined)
    }
  }, [refreshAccessToken])

  useEffect(() => {
    if (didInitLifecycleRef.current) return

    const token = window.localStorage.getItem(legacyTokenStorageKey) ?? undefined
    const hadSession = hasStoredActiveSession() || Boolean(token)
    if (!hadSession) {
      const timer = window.setTimeout(() => {
        didInitLifecycleRef.current = true
        setSessionRestoring(false)
        onLoading(false)
        onNotice?.('Sign in required.')
      }, 0)
      return () => window.clearTimeout(timer)
    }
    const lastActivity = readLastActivityTimestamp()
    if (hadSession && isIdleExpired(lastActivity, Date.now(), IDLE_TIMEOUT_MS)) {
      const timer = window.setTimeout(() => {
        didInitLifecycleRef.current = true
        endAuthenticatedSession('Session timed out due to inactivity. Sign in again.', true, true)
      }, 0)
      return () => window.clearTimeout(timer)
    }

    const timer = window.setTimeout(() => {
      didInitLifecycleRef.current = true
      void restoreSession(token)
    }, 0)

    return () => window.clearTimeout(timer)
  }, [endAuthenticatedSession, onLoading, onNotice, restoreSession])

  useEffect(() => {
    if (!isSignedIn) return

    let timer = 0
    let slidingRefreshInFlight = false

    const timeoutSession = () => {
      endAuthenticatedSession('Session timed out due to inactivity. Sign in again.', true, true)
    }

    const scheduleIdleTimer = (nowMs: number) => {
      const last = readLastActivityTimestamp() ?? nowMs
      const remaining = Math.max(0, IDLE_TIMEOUT_MS - (nowMs - last))
      window.clearTimeout(timer)
      timer = window.setTimeout(timeoutSession, remaining)
    }

    const handleUserActivity = () => {
      const nowMs = Date.now()
      const storedLast = readLastActivityTimestamp()
      if (isIdleExpired(storedLast, nowMs, IDLE_TIMEOUT_MS)) {
        timeoutSession()
        return
      }
      if (nowMs - lastActivityWriteRef.current >= 2000) {
        lastActivityWriteRef.current = nowMs
        markSessionActivity(nowMs)
      }
      scheduleIdleTimer(nowMs)

      if (lastSlidingRefreshRef.current === 0) {
        lastSlidingRefreshRef.current = nowMs
      }
      if (!slidingRefreshInFlight && shouldSlidingRefresh(lastSlidingRefreshRef.current, nowMs)) {
        slidingRefreshInFlight = true
        lastSlidingRefreshRef.current = nowMs
        void createApiClient(() => null)
          .refreshSession()
          .then((session) => {
            setAccessToken(session.accessToken)
          })
          .catch(() => {
            timeoutSession()
          })
          .finally(() => {
            slidingRefreshInFlight = false
          })
      }
    }

    const checkInactivity = () => {
      const nowMs = Date.now()
      if (!hasStoredActiveSession() || isIdleExpired(readLastActivityTimestamp(), nowMs, IDLE_TIMEOUT_MS)) {
        timeoutSession()
        return
      }
      scheduleIdleTimer(nowMs)
    }

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        checkInactivity()
      }
    }

    const handleStorageSync = (event: StorageEvent) => {
      if (event.key === SESSION_ACTIVE_STORAGE_KEY && event.newValue !== '1') {
        endAuthenticatedSession('Signed out in another tab.', true, false)
      }
    }

    const events = ['click', 'keydown', 'mousemove', 'touchstart', 'scroll']
    events.forEach((eventName) => window.addEventListener(eventName, handleUserActivity, { passive: true }))
    document.addEventListener('visibilitychange', handleVisibilityOrFocus)
    window.addEventListener('focus', handleVisibilityOrFocus)
    window.addEventListener('storage', handleStorageSync)

    const heartbeat = window.setInterval(checkInactivity, ACTIVITY_HEARTBEAT_MS)
    scheduleIdleTimer(Date.now())

    return () => {
      window.clearTimeout(timer)
      window.clearInterval(heartbeat)
      events.forEach((eventName) => window.removeEventListener(eventName, handleUserActivity))
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus)
      window.removeEventListener('focus', handleVisibilityOrFocus)
      window.removeEventListener('storage', handleStorageSync)
    }
  }, [endAuthenticatedSession, isSignedIn])

  const value = {
    isSignedIn,
    sessionRestoring,
    currentUser,
    role,
    setRole,
    accessToken,
    requiresPasswordChange,
    mfaChallengeRequired,
    setCurrentUser,
    setRequiresPasswordChange,
    clearMfaChallenge,
    signIn,
    establishSession,
    signOut,
    restoreSession,
    refreshAccessToken,
    endAuthenticatedSession,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
