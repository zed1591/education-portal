import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, createApiClient, readApiError } from './client'
import { sanitizeCsvCell } from '../utils'

describe('api client resilience and error parsing', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('parses standardized backend error responses with code and requestId', async () => {
    const response = new Response(
      JSON.stringify({
        requestId: 'req-abc123',
        error: 'validation failed',
        code: 'VALIDATION_ERROR',
        details: { email: 'invalid' },
      }),
      { status: 400, statusText: 'Bad Request' },
    )

    const err = await readApiError(response)
    expect(err).toBeInstanceOf(ApiError)
    expect(err.status).toBe(400)
    expect(err.message).toBe('validation failed')
    expect(err.code).toBe('VALIDATION_ERROR')
    expect(err.requestId).toBe('req-abc123')
    expect(err.details).toEqual({ email: 'invalid' })
  })

  it('falls back to statusText when response is not JSON', async () => {
    const response = new Response('Bad Gateway', { status: 502, statusText: 'Bad Gateway' })
    const err = await readApiError(response)
    expect(err.status).toBe(502)
    expect(err.message).toBe('Bad Gateway')
    expect(err.code).toBeUndefined()
  })

  it('retries transient 503 GET requests and succeeds when backend recovers', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'temporarily unavailable' }), { status: 503 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
    vi.stubGlobal('fetch', fetchMock)

    const client = createApiClient(() => 'token-123')
    const result = await client.academicUnits()

    expect(result).toEqual([])
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('does not retry 4xx client errors or POST mutations', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: 'invalid credentials', code: 'UNAUTHORIZED' }), {
        status: 401,
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const client = createApiClient(() => null)
    await expect(client.login('user', 'bad-pass')).rejects.toMatchObject({
      status: 401,
      message: 'invalid credentials',
      code: 'UNAUTHORIZED',
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('refreshes expired access token once on 401 and retries authenticated POST request', async () => {
    let token = 'expired-token'
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'invalid or expired token', code: 'UNAUTHORIZED' }), { status: 401 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: 'NOT-1', title: 'Alert', body: 'Done', readAt: 'now', createdAt: 'now' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
    vi.stubGlobal('fetch', fetchMock)

    const onUnauthorized = vi.fn(async () => {
      token = 'fresh-token'
      return token
    })

    const client = createApiClient(() => token, { onUnauthorized })
    const res = await client.markNotificationRead('NOT-1')

    expect(res.id).toBe('NOT-1')
    expect(onUnauthorized).toHaveBeenCalledTimes(1)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    const secondHeaders = fetchMock.mock.calls[1]?.[1]?.headers as Headers
    expect(secondHeaders.get('Authorization')).toBe('Bearer fresh-token')
  })

  it('sanitizes formula-prefixed CSV cells in client export helper', () => {
    expect(sanitizeCsvCell('=CMD|calc')).toBe("'=CMD|calc")
    expect(sanitizeCsvCell('+123')).toBe("'+123")
    expect(sanitizeCsvCell('-SUM(A1)')).toBe("'-SUM(A1)")
    expect(sanitizeCsvCell('@alert')).toBe("'@alert")
    expect(sanitizeCsvCell('Abebe Bikila')).toBe('Abebe Bikila')
  })

  it('fetches CSRF cookie before public applicant registration when not cached', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ready: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': 'csrf-pub-1' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            accessToken: 'tok-applicant',
            tokenType: 'Bearer',
            expiresIn: 900,
            user: {
              id: 'u-app-1',
              username: 'sara.online',
              fullName: 'Sara Online',
              email: 'sara@gmail.com',
              role: 'Student',
              status: 'active',
              mustChangePassword: false,
            },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        ),
      )
    vi.stubGlobal('fetch', fetchMock)

    const client = createApiClient(() => null)
    const session = await client.publicRegisterApplicant({
      username: 'sara.online',
      password: 'Password@2026!',
      fullName: 'Sara Online',
      email: 'sara@gmail.com',
      phone: '+251911223344',
      nationalId: 'ETH-556677',
      grade12Result: '540',
      preferredProgram: 'BSc Software Engineering',
      admissionType: 'Regular undergraduate',
    })

    expect(session.accessToken).toBe('tok-applicant')
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('/auth/csrf')
    expect(String(fetchMock.mock.calls[1]?.[0])).toContain('/public/admission/register')
  })

  it('recovers CSRF session token once on 403 CSRF validation failure and retries mutation', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: 'CSRF validation failed: missing session token',
            code: 'FORBIDDEN',
          }),
          { status: 403, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ready: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': 'csrf-fresh-2' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: 'u-1',
            username: 'staff.one',
            fullName: 'Updated Staff',
            email: 'staff.one@mudayhub.et',
            role: 'Finance Officer',
            status: 'active',
            mustChangePassword: false,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
    vi.stubGlobal('fetch', fetchMock)

    const client = createApiClient(() => 'tok-admin')
    const updated = await client.updateUser('u-1', {
      fullName: 'Updated Staff',
      email: 'staff.one@mudayhub.et',
      role: 'Finance Officer',
      status: 'active',
    })

    expect(updated.fullName).toBe('Updated Staff')
    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(String(fetchMock.mock.calls[1]?.[0])).toContain('/auth/csrf')
    const retryHeaders = fetchMock.mock.calls[2]?.[1]?.headers as Headers
    expect(retryHeaders.get('X-CSRF-Token')).toBe('csrf-fresh-2')
  })
})
