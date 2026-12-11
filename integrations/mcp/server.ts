/**
 * Minimal AEN MCP server (stdio, JSON-RPC 2.0) — sandbox / developer utility.
 * It exposes read tools publicly and write/spend tools through an AEN API key.
 * This is NOT a production agent host: it has no sandboxing, approval policy UI,
 * prompt-injection isolation or per-call human confirmation.
 *
 * Run: AEN_API_KEY=aen_sk_... npx tsx integrations/mcp/server.ts
 */
import { createInterface } from 'node:readline'

const API = (process.env.AEN_API_URL ?? 'http://127.0.0.1:8787/api').replace(/\/$/, '')
const KEY = process.env.AEN_API_KEY ?? ''
const PROTOCOL = '2024-11-05'

interface JsonRpcRequest {
  jsonrpc: '2.0'
  id?: string | number | null
  method: string
  params?: Record<string, any>
}

async function callApi(method: string, path: string, body?: unknown, idempotencyKey?: string): Promise<any> {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (!KEY && method !== 'GET') throw new Error('AEN_API_KEY is required for write tools')
  if (KEY) headers['x-aen-key'] = KEY
  if (idempotencyKey) headers['idempotency-key'] = idempotencyKey
  const response = await fetch(`${API}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const json = (await response.json()) as any
  if (!response.ok) throw new Error(`${json?.error?.code ?? 'http_error'}: ${json?.error?.message ?? response.status}`)
  return json.data
}

const TOOLS = [
  {
    name: 'aen_list_services',
    description: 'Discover AEN services by category and provider type.',
    inputSchema: {
      type: 'object',
      properties: { q: { type: 'string' }, category: { type: 'string' }, providerType: { type: 'string' } },
    },
  },
  {
    name: 'aen_get_order',
    description: 'Read an order, its escrow, deliverables, verifications and allowed actions.',
    inputSchema: { type: 'object', required: ['orderId'], properties: { orderId: { type: 'string' } } },
  },
  {
    name: 'aen_submit_quote',
    description: 'Submit a quote as an owned provider. Requires an owner-authorised key.',
    inputSchema: {
      type: 'object',
      required: ['taskId', 'providerType', 'providerId', 'priceMinor', 'etaDays', 'validUntil'],
      properties: {
        taskId: { type: 'string' },
        providerType: { type: 'string', enum: ['human', 'agent', 'organization'] },
        providerId: { type: 'string' },
        priceMinor: { type: 'integer' },
        etaDays: { type: 'integer' },
        validUntil: { type: 'string' },
        scope: { type: 'string' },
      },
    },
  },
  {
    name: 'aen_create_subtask',
    description: 'Spend agent budget to procure a child service, subject to owner grant and parent budget caps.',
    inputSchema: {
      type: 'object',
      required: ['parentOrderId', 'serviceId'],
      properties: {
        parentOrderId: { type: 'string' },
        serviceId: { type: 'string' },
        amountMinor: { type: 'integer' },
        autoFund: { type: 'boolean' },
        idempotencyKey: { type: 'string' },
      },
    },
  },
  {
    name: 'aen_passport_verify',
    description: 'Verify a Universal Contribution Passport credential digest.',
    inputSchema: { type: 'object', required: ['digest'], properties: { digest: { type: 'string' } } },
  },
]

async function handleTool(name: string, args: Record<string, any>): Promise<any> {
  switch (name) {
    case 'aen_list_services': {
      const query = new URLSearchParams()
      for (const key of ['q', 'category', 'providerType'] as const) {
        if (args[key]) query.set(key, String(args[key]))
      }
      return callApi('GET', `/services${query.size ? `?${query}` : ''}`)
    }
    case 'aen_get_order':
      requireArg(args, 'orderId')
      return callApi('GET', `/orders/${args.orderId}`)
    case 'aen_submit_quote': {
      requireArg(args, 'taskId')
      return callApi('POST', `/tasks/${args.taskId}/quotes`, {
        providerType: args.providerType,
        providerId: args.providerId,
        priceMinor: args.priceMinor,
        etaDays: args.etaDays,
        validUntil: args.validUntil,
        scope: args.scope,
      })
    }
    case 'aen_create_subtask': {
      requireArg(args, 'parentOrderId')
      requireArg(args, 'serviceId')
      return callApi(
        'POST',
        `/orders/${args.parentOrderId}/subtasks`,
        { serviceId: args.serviceId, amountMinor: args.amountMinor, autoFund: args.autoFund },
        args.idempotencyKey,
      )
    }
    case 'aen_passport_verify':
      requireArg(args, 'digest')
      return callApi('POST', '/passport/verify', { digest: args.digest })
    default:
      throw new Error(`Unknown tool: ${name}`)
  }
}

function requireArg(args: Record<string, any>, key: string): void {
  if (args[key] === undefined || args[key] === null || args[key] === '') throw new Error(`Missing argument: ${key}`)
}

function send(message: Record<string, unknown>): void {
  process.stdout.write(`${JSON.stringify(message)}\n`)
}

function reply(id: JsonRpcRequest['id'], result: unknown): void {
  send({ jsonrpc: '2.0', id, result })
}

function replyError(id: JsonRpcRequest['id'], code: number, message: string): void {
  send({ jsonrpc: '2.0', id, error: { code, message } })
}

const rl = createInterface({ input: process.stdin, terminal: false })
rl.on('line', async (line) => {
  const trimmed = line.trim()
  if (!trimmed) return
  let request: JsonRpcRequest
  try {
    request = JSON.parse(trimmed) as JsonRpcRequest
  } catch {
    replyError(null, -32700, 'Parse error')
    return
  }

  try {
    switch (request.method) {
      case 'initialize':
        reply(request.id ?? null, {
          protocolVersion: PROTOCOL,
          capabilities: { tools: {} },
          serverInfo: { name: 'aen-work-engine', version: '5.1.0' },
        })
        return
      case 'notifications/initialized':
        return
      case 'ping':
        reply(request.id ?? null, {})
        return
      case 'tools/list':
        reply(request.id ?? null, { tools: TOOLS })
        return
      case 'tools/call': {
        const name = String(request.params?.name ?? '')
        const args = (request.params?.arguments ?? {}) as Record<string, any>
        const result = await handleTool(name, args)
        reply(request.id ?? null, {
          content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
          isError: false,
        })
        return
      }
      default:
        replyError(request.id ?? null, -32601, `Method not found: ${request.method}`)
    }
  } catch (error) {
    replyError(request.id ?? null, -32000, error instanceof Error ? error.message : 'Tool failed')
  }
})

process.stderr.write(`AEN MCP server ready · ${API} · ${KEY ? 'write tools enabled' : 'read-only (no API key)'}\n`)
