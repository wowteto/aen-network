import type { Context } from 'hono'
import type { ZodType } from 'zod'

export class ApiError extends Error {
  status: number
  code: string
  details?: unknown

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
  }
}

export function fail(status: number, code: string, message: string, details?: unknown): ApiError {
  return new ApiError(status, code, message, details)
}

export async function readJson<T>(c: Context<any>, schema: ZodType<T>): Promise<T> {
  let body: unknown
  try {
    body = await c.req.json()
  } catch {
    throw fail(400, 'invalid_json', 'Request body must be valid JSON')
  }
  const parsed = schema.safeParse(body)
  if (!parsed.success) {
    throw fail(
      422,
      'validation_failed',
      'Request validation failed',
      parsed.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
        code: issue.code,
      })),
    )
  }
  return parsed.data
}

export function ok<T>(c: Context<any>, data: T, status = 200) {
  return c.json({ data }, status as any)
}

export function envelope<T>(data: T) {
  return { data }
}

export function readPage(c: Context<any>, defaultLimit = 20): { limit: number; cursor: string | null } {
  const limitRaw = Number.parseInt(c.req.query('limit') ?? '', 10)
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(limitRaw, 1), 100) : defaultLimit
  const cursor = c.req.query('cursor') || null
  return { limit, cursor }
}

export function clientIp(c: Context<any>): string | null {
  return c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ?? c.req.header('x-real-ip') ?? null
}
