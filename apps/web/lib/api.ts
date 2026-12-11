'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

export interface ApiErrorInfo {
  code: string
  message: string
  details?: unknown
  status: number
  offline: boolean
}

export interface ApiResult<T> {
  data: T | null
  error: ApiErrorInfo | null
  status: number
}

export interface ApiRequestInit {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'
  body?: unknown
  headers?: Record<string, string>
  idempotencyKey?: string
  signal?: AbortSignal
}

function pathFor(path: string): string {
  if (path.startsWith('/api/')) return path
  if (path.startsWith('api/')) return `/${path}`
  return `/api${path.startsWith('/') ? path : `/${path}`}`
}

function fallbackMessage(status: number): { code: string; message: string; offline: boolean } {
  if (status === 401) return { code: 'authentication_required', message: 'Sign in required', offline: false }
  if (status === 403) return { code: 'permission_denied', message: 'Forbidden', offline: false }
  if (status === 404) return { code: 'not_found', message: 'Not found', offline: false }
  if (status >= 500) {
    return {
      code: 'network_offline',
      message: 'API did not respond with JSON; it may not be running.',
      offline: true,
    }
  }
  return { code: 'unexpected', message: `Request failed with ${status}`, offline: false }
}

export async function api<T>(path: string, init: ApiRequestInit = {}): Promise<ApiResult<T>> {
  const headers: Record<string, string> = { Accept: 'application/json', ...init.headers }
  const hasBody = init.body !== undefined && init.method !== 'GET'
  if (hasBody) headers['Content-Type'] = 'application/json'
  if (init.idempotencyKey) headers['Idempotency-Key'] = init.idempotencyKey

  try {
    const response = await fetch(pathFor(path), {
      method: init.method ?? 'GET',
      headers,
      body: hasBody ? JSON.stringify(init.body) : undefined,
      credentials: 'include',
      cache: 'no-store',
      signal: init.signal,
    })

    const text = await response.text()
    let parsed: unknown = null
    try {
      parsed = text ? JSON.parse(text) : null
    } catch {
      parsed = null
    }

    if (!response.ok) {
      const body = parsed as { error?: { code?: string; message?: string; details?: unknown } } | null
      const err = body?.error
      const fallback = fallbackMessage(response.status)
      return {
        data: null,
        status: response.status,
        error: {
          code: err?.code ?? fallback.code,
          message: err?.message ?? fallback.message,
          details: err?.details,
          status: response.status,
          offline: fallback.offline || (response.status >= 500 && !err),
        },
      }
    }

    if (!parsed || typeof parsed !== 'object' || !('data' in parsed)) {
      // The OpenAPI document is returned raw (not enveloped) by the API on purpose.
      return { data: (parsed as T) ?? null, status: response.status, error: null }
    }
    return { data: (parsed as { data: T }).data, status: response.status, error: null }
  } catch (cause) {
    const aborted = cause instanceof DOMException && cause.name === 'AbortError'
    return {
      data: null,
      status: 0,
      error: {
        code: aborted ? 'request_aborted' : 'network_offline',
        message: aborted ? 'Request aborted' : 'Could not reach the API',
        status: 0,
        offline: true,
      },
    }
  }
}

export interface QueryState<T> {
  data: T | null
  error: ApiErrorInfo | null
  loading: boolean
  status: number
  refetch: () => Promise<void>
}

/** Client query hook with explicit loading/error/empty states. */
export function useApi<T>(path: string | null, options: { enabled?: boolean; keepPrevious?: boolean } = {}): QueryState<T> {
  const enabled = options.enabled ?? true
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<ApiErrorInfo | null>(null)
  const [loading, setLoading] = useState(Boolean(path) && enabled)
  const [status, setStatus] = useState(0)
  const [tick, setTick] = useState(0)
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const refetch = useCallback(async () => {
    setTick((n) => n + 1)
  }, [])

  useEffect(() => {
    if (!path || !enabled) {
      setLoading(false)
      return
    }
    const controller = new AbortController()
    if (!options.keepPrevious) setLoading(true)
    setError(null)
    void api<T>(path, { signal: controller.signal }).then((result) => {
      if (!mounted.current || controller.signal.aborted) return
      setStatus(result.status)
      if (result.error) {
        setError(result.error)
      } else {
        setData(result.data)
      }
      setLoading(false)
    })
    return () => controller.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, enabled, tick, options.keepPrevious])

  return { data, error, loading, status, refetch }
}

export function newIdempotencyKey(prefix: string): string {
  const random =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Math.random().toString(16).slice(2)}${Math.random().toString(16).slice(2)}`
  return `${prefix}-${random}`.slice(0, 120)
}

export async function downloadFromApi(path: string, filename: string): Promise<boolean> {
  try {
    const response = await fetch(pathFor(path), { credentials: 'include' })
    if (!response.ok) return false
    const text = await response.text()
    let content = text
    try {
      const parsed = JSON.parse(text) as { data?: unknown }
      if (parsed && typeof parsed === 'object' && 'data' in parsed) {
        content = JSON.stringify(parsed.data, null, 2)
      }
    } catch {
      content = text
    }
    const blob = new Blob([content], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = filename
    anchor.click()
    URL.revokeObjectURL(url)
    return true
  } catch {
    return false
  }
}
