import { API_BASE_URL } from './api/client'

export interface RealtimeNotificationEvent {
  id?: string
  type: string
  title?: string
  body?: string
  data?: unknown
  timestamp?: string
}

interface SubscribeOptions {
  token: string
  onEvent: (event: RealtimeNotificationEvent) => void
  onUnauthorized?: () => Promise<string | null>
  onError?: (error: unknown) => void
}

/**
 * Subscribes to the authenticated Server-Sent Events (SSE) notification stream.
 * Uses fetch streaming so Bearer tokens stay in headers instead of URL query strings.
 */
export function subscribeNotificationStream({ token, onEvent, onUnauthorized, onError }: SubscribeOptions): () => void {
  const controller = new AbortController()
  let stopped = false

  const connect = async () => {
    let attempt = 0
    let activeToken = token
    let refreshedAfter401 = false
    while (!stopped && !controller.signal.aborted) {
      try {
        const response = await fetch(`${API_BASE_URL}/notifications/stream`, {
          headers: {
            Accept: 'text/event-stream',
            Authorization: `Bearer ${activeToken}`,
          },
          credentials: 'include',
          signal: controller.signal,
        })

        if (response.status === 401) {
          if (!refreshedAfter401 && onUnauthorized) {
            refreshedAfter401 = true
            const nextToken = await onUnauthorized()
            if (nextToken && !stopped && !controller.signal.aborted) {
              activeToken = nextToken
              attempt = 0
              continue
            }
          }
          return
        }

        if (response.status === 403) {
          return
        }

        if (!response.ok || !response.body) {
          throw new Error(`SSE connection failed with status ${response.status}`)
        }

        attempt = 0
        refreshedAfter401 = false
        const reader = response.body.getReader()
        const decoder = new TextDecoder()
        let buffer = ''

        while (!stopped && !controller.signal.aborted) {
          const { done, value } = await reader.read()
          if (done) break

          buffer += decoder.decode(value, { stream: true })
          const frames = buffer.split('\n\n')
          buffer = frames.pop() ?? ''

          for (const frame of frames) {
            const lines = frame.split('\n')
            let eventName = 'message'
            const dataLines: string[] = []
            for (const line of lines) {
              if (line.startsWith('event:')) {
                eventName = line.slice(6).trim()
              } else if (line.startsWith('data:')) {
                dataLines.push(line.slice(5).trim())
              }
            }
            if ((eventName === 'notification' || eventName === 'audit_log' || eventName === 'security_event') && dataLines.length > 0) {
              try {
                const parsed = JSON.parse(dataLines.join('\n')) as RealtimeNotificationEvent
                onEvent(parsed)
              } catch {
                // Ignore malformed event frames.
              }
            }
          }
        }
      } catch (error) {
        if (stopped || controller.signal.aborted) return
        onError?.(error)
      }

      if (!stopped && !controller.signal.aborted) {
        const waitMs = Math.min(30_000, 1000 * 2 ** attempt)
        attempt += 1
        await new Promise((resolve) => globalThis.setTimeout(resolve, waitMs))
      }
    }
  }

  void connect()

  return () => {
    stopped = true
    controller.abort()
  }
}
