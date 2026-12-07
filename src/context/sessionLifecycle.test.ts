import { describe, expect, it } from 'vitest'
import {
  IDLE_TIMEOUT_MS,
  SLIDING_REFRESH_INTERVAL_MS,
  isBrowserReload,
  isIdleExpired,
  isPublicRoutePath,
  shouldSlidingRefresh,
} from './sessionLifecycle'

describe('sessionLifecycle', () => {
  it('detects reload navigation entries accurately', () => {
    expect(isBrowserReload([{ type: 'reload' }])).toBe(true)
    expect(isBrowserReload([{ type: 'navigate' }])).toBe(false)
    expect(isBrowserReload([])).toBe(false)
    expect(isBrowserReload(undefined)).toBe(false)
  })

  it('flags sessions as expired once inactivity meets or exceeds the idle window', () => {
    const now = 1_700_000_000_000
    expect(isIdleExpired(null, now)).toBe(false)
    expect(isIdleExpired(now - (IDLE_TIMEOUT_MS - 1), now)).toBe(false)
    expect(isIdleExpired(now - IDLE_TIMEOUT_MS, now)).toBe(true)
    expect(isIdleExpired(now - IDLE_TIMEOUT_MS - 60_000, now)).toBe(true)
  })

  it('throttles sliding refresh calls until interval has elapsed', () => {
    const now = 1_700_000_000_000
    expect(shouldSlidingRefresh(now - SLIDING_REFRESH_INTERVAL_MS + 1000, now)).toBe(false)
    expect(shouldSlidingRefresh(now - SLIDING_REFRESH_INTERVAL_MS, now)).toBe(true)
  })

  it('distinguishes public routes from authenticated workspace routes', () => {
    expect(isPublicRoutePath('/')).toBe(true)
    expect(isPublicRoutePath('/programs/bsc-software-engineering')).toBe(true)
    expect(isPublicRoutePath('/news/ANN-2026-01')).toBe(true)
    expect(isPublicRoutePath('/verify/TNU-123')).toBe(true)
    expect(isPublicRoutePath('/admin')).toBe(false)
    expect(isPublicRoutePath('/admission')).toBe(false)
    expect(isPublicRoutePath('/records')).toBe(false)
  })
})
