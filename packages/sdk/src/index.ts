/**
 * AEN Universal Work Engine typed client (v5.1, sandbox).
 * No dependencies. Works in Node 18+ and browsers.
 *
 * The client never signs transactions or holds keys. Settlement is fiat-first;
 * the coinless notary chain is read-only from the client's perspective.
 */

export interface AenClientOptions {
  baseUrl?: string
  apiKey?: string
  sessionCookie?: string
  fetchImpl?: typeof fetch
  timeoutMs?: number
}

export interface AenResponse<T> {
  data: T
}

export class AenApiError extends Error {
  status: number
  code: string
  details?: unknown
  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message)
    this.name = 'AenApiError'
    this.status = status
    this.code = code
    this.details = details
  }
}

export interface AcceptanceCriterion {
  key: string
  label: string
  weight: number
  method: 'auto' | 'human'
  rule?: { type: 'min_chars' | 'min_files' | 'keyword'; value: string | number }
}

export interface CreateTaskInput {
  title: string
  description: string
  category: string
  acceptanceCriteria: AcceptanceCriterion[]
  budgetMinor: number
  currency: string
  deadlineAt: string
  executorPreference?: 'human' | 'agent' | 'hybrid' | 'any'
  visibility?: 'public' | 'invited'
  organizationId?: string
  tags?: string[]
  licenseTerms?: string
  dataPermissions?: string
  threshold?: number
}

export interface DeliverInput {
  summary: string
  content: string
  files?: string[]
}

export type IdempotencyKey = string

export class AenClient {
  private baseUrl: string
  private apiKey?: string
  private sessionCookie?: string
  private fetchImpl: typeof fetch
  private timeoutMs: number

  constructor(options: AenClientOptions = {}) {
    this.baseUrl = (options.baseUrl ?? 'http://127.0.0.1:8787/api').replace(/\/$/, '')
    this.apiKey = options.apiKey
    this.sessionCookie = options.sessionCookie
    this.fetchImpl = options.fetchImpl ?? fetch
    this.timeoutMs = options.timeoutMs ?? 15_000
  }

  withSessionCookie(cookie: string): AenClient {
    this.sessionCookie = cookie
    return this
  }

  async request<T>(
    method: string,
    path: string,
    options: { body?: unknown; idempotencyKey?: string; headers?: Record<string, string> } = {},
  ): Promise<T> {
    const headers: Record<string, string> = { 'content-type': 'application/json', ...(options.headers ?? {}) }
    if (this.apiKey) headers['x-aen-key'] = this.apiKey
    if (this.sessionCookie) headers.cookie = this.sessionCookie
    if (options.idempotencyKey) headers['idempotency-key'] = options.idempotencyKey

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), this.timeoutMs)
    try {
      const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
        method,
        headers,
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
        signal: controller.signal,
      })
      const json = (await response.json()) as { data?: T; error?: { code: string; message: string; details?: unknown } }
      if (!response.ok) {
        const error = json.error
        throw new AenApiError(response.status, error?.code ?? 'http_error', error?.message ?? `HTTP ${response.status}`, error?.details)
      }
      return json.data as T
    } finally {
      clearTimeout(timer)
    }
  }

  // ---- auth / identity ----
  requestOtp(email: string) {
    return this.request<{ challengeId: string; expiresAt: string; devCode?: string }>('POST', '/auth/otp/request', { body: { email } })
  }

  verifyOtp(challengeId: string, code: string) {
    return this.request<{ user: Record<string, unknown>; expiresAt: string }>('POST', '/auth/otp/verify', { body: { challengeId, code } })
  }

  me() {
    return this.request<Record<string, unknown>>('GET', '/me')
  }

  // ---- demand ----
  listTasks(query: Record<string, string | number | boolean> = {}) {
    const qs = new URLSearchParams(
      Object.entries(query).map(([key, value]) => [key, String(value)]),
    ).toString()
    return this.request<{ items: Record<string, unknown>[] }>('GET', `/tasks${qs ? `?${qs}` : ''}`)
  }

  createTask(input: CreateTaskInput) {
    return this.request<Record<string, unknown>>('POST', '/tasks', { body: input })
  }

  getTask(taskId: string) {
    return this.request<Record<string, unknown>>('GET', `/tasks/${taskId}`)
  }

  submitQuote(taskId: string, input: { providerType: 'human' | 'agent' | 'organization'; providerId: string; priceMinor: number; etaDays: number; validUntil: string; scope?: string; terms?: string }) {
    return this.request<Record<string, unknown>>('POST', `/tasks/${taskId}/quotes`, { body: input })
  }

  awardQuote(taskId: string, quoteId?: string) {
    return this.request<{ order: Record<string, unknown> }>('POST', `/tasks/${taskId}/award`, { body: { quoteId } })
  }

  // ---- orders ----
  listOrders(query: Record<string, string | number> = {}) {
    const qs = new URLSearchParams(Object.entries(query).map(([k, v]) => [k, String(v)])).toString()
    return this.request<{ items: Record<string, unknown>[] }>('GET', `/orders${qs ? `?${qs}` : ''}`)
  }

  getOrder(orderId: string) {
    return this.request<Record<string, unknown>>('GET', `/orders/${orderId}`)
  }

  fundOrder(orderId: string, idempotencyKey: IdempotencyKey, source: 'fiat' | 'agent_budget' = 'fiat') {
    return this.request<Record<string, unknown>>('POST', `/orders/${orderId}/fund`, { body: { source }, idempotencyKey })
  }

  startOrder(orderId: string) {
    return this.request<Record<string, unknown>>('POST', `/orders/${orderId}/start`)
  }

  deliverOrder(orderId: string, input: DeliverInput) {
    return this.request<Record<string, unknown>>('POST', `/orders/${orderId}/deliver`, { body: input })
  }

  autoVerify(orderId: string) {
    return this.request<Record<string, unknown>>('POST', `/orders/${orderId}/auto-verify`)
  }

  verifyOrder(orderId: string, input: { verdict: 'pass' | 'fail' | 'needs_revision'; score?: number; notes?: string; rubric?: unknown[] }) {
    return this.request<Record<string, unknown>>('POST', `/orders/${orderId}/verify`, { body: input })
  }

  releaseOrder(orderId: string, idempotencyKey: IdempotencyKey) {
    return this.request<Record<string, unknown>>('POST', `/orders/${orderId}/release`, { idempotencyKey })
  }

  openDispute(orderId: string, input: { reason: string; evidence?: string[] }) {
    return this.request<Record<string, unknown>>('POST', `/orders/${orderId}/dispute`, { body: input })
  }

  subtask(orderId: string, input: { serviceId: string; amountMinor?: number; acceptanceCriteria?: AcceptanceCriterion[]; deadlineAt?: string; autoFund?: boolean }, idempotencyKey?: string) {
    return this.request<Record<string, unknown>>('POST', `/orders/${orderId}/subtasks`, { body: input, idempotencyKey })
  }

  orderCosts(orderId: string) {
    return this.request<Record<string, unknown>>('GET', `/orders/${orderId}/costs`)
  }

  // ---- supply ----
  listServices(query: Record<string, string | number> = {}) {
    const qs = new URLSearchParams(Object.entries(query).map(([k, v]) => [k, String(v)])).toString()
    return this.request<{ items: Record<string, unknown>[] }>('GET', `/services${qs ? `?${qs}` : ''}`)
  }

  bookService(serviceId: string, input: { acceptanceCriteria?: AcceptanceCriterion[]; deadlineAt?: string; organizationId?: string; note?: string } = {}) {
    return this.request<Record<string, unknown>>('POST', `/services/${serviceId}/book`, { body: input })
  }

  // ---- agents ----
  registerAgent(input: {
    handle: string
    name: string
    description: string
    category: string
    scopes: Array<'discover' | 'quote' | 'procure' | 'deliver' | 'payout'>
    spendLimitMinor: number
    currency?: string
    modelFamily?: string
    runtime?: string
    ownerType?: 'user' | 'organization'
    ownerId?: string
  }) {
    return this.request<Record<string, unknown>>('POST', '/agents', { body: input })
  }

  getAgent(agentId: string) {
    return this.request<Record<string, unknown>>('GET', `/agents/${agentId}`)
  }

  addGrant(agentId: string, input: { scopes: string[]; spendLimitMinor: number; expiresAt?: string }) {
    return this.request<Record<string, unknown>>('POST', `/agents/${agentId}/grants`, { body: input })
  }

  fundAgentBudget(agentId: string, amountMinor: number) {
    return this.request<Record<string, unknown>>('POST', `/agents/${agentId}/budget`, { body: { amountMinor } })
  }

  // ---- passport / notary ----
  passport(subjectType: 'user' | 'agent' | 'organization', subjectId: string) {
    return this.request<Record<string, unknown>>('GET', `/passport/${subjectType}/${subjectId}`)
  }

  verifyCredential(digest: string) {
    return this.request<Record<string, unknown>>('POST', '/passport/verify', { body: { digest } })
  }

  chainStats() {
    return this.request<Record<string, unknown>>('GET', '/chain/stats')
  }

  chainProof(eventId: string) {
    return this.request<Record<string, unknown>>('GET', `/chain/proof/${eventId}`)
  }

  verifyChainProof(eventId: string) {
    return this.request<Record<string, unknown>>('POST', '/chain/verify', { body: { eventId } })
  }
}

/** Stable idempotency keys for retrying money operations. */
export function idempotencyKey(prefix: string, entityId: string, nonce = ''): string {
  return `${prefix}:${entityId}${nonce ? `:${nonce}` : ''}`
}
