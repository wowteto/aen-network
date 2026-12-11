import type { Db } from '@aen/database'
import { config } from './config.ts'
import { parseJson } from './db.ts'
import type { ChainEventInput } from './chain.ts'

export interface ExternalChainResult<T> {
  data: T | null
  nodesTried: number
}

function chainUrls(): string[] {
  return config.chainRpcUrls.map((url) => url.replace(/\/$/, ''))
}

async function chainRequest<T>(
  path: string,
  init: RequestInit = {},
  timeoutMs = 2500,
): Promise<ExternalChainResult<T>> {
  let nodesTried = 0
  for (const url of chainUrls()) {
    nodesTried += 1
    try {
      const response = await fetch(`${url}${path}`, {
        ...init,
        headers: {
          'content-type': 'application/json',
          ...(init.headers ?? {}),
        },
        signal: AbortSignal.timeout(timeoutMs),
      })
      const json = (await response.json()) as T
      if (!response.ok) continue
      return { data: json, nodesTried }
    } catch {
      // try the next operator
    }
  }
  return { data: null, nodesTried }
}

export function externalChainEnabled(): boolean {
  return config.chainPublish || config.chainProxy
}

export async function chainGet<T>(path: string): Promise<T | null> {
  const result = await chainRequest<T>(path)
  return result.data
}

export async function chainPost<T>(path: string, body: unknown, key = config.chainRpcKey): Promise<T | null> {
  const result = await chainRequest<T>(path, {
    method: 'POST',
    headers: key ? { 'x-aen-rpc-key': key } : {},
    body: JSON.stringify(body),
  })
  return result.data
}

export async function chainGovernorPost<T>(path: string, body: unknown): Promise<T | null> {
  return chainRequest<T>(path, {
    method: 'POST',
    headers: config.chainGovernorKey ? { 'x-aen-governor-key': config.chainGovernorKey } : {},
    body: JSON.stringify(body),
  }).then((result) => result.data)
}

export function publishChainEvent(input: ChainEventInput, eventId: string): void {
  if (!config.chainPublish || process.env.NODE_TEST_CONTEXT || process.env.AEN_CHAIN_PUBLISH === 'false') return
  const payload = {
    id: eventId,
    entityType: input.entityType,
    entityId: input.entityId,
    eventType: input.eventType,
    payload: input.payload,
    actorType: input.actorType ?? null,
    actorId: input.actorId ?? null,
  }
  void chainPost('/rpc/tx', payload).catch(() => undefined)
}

export async function publishAllEventsFromDb(db: Db): Promise<{ published: number; failed: number }> {
  const events = db.all<{
    id: string
    entity_type: string
    entity_id: string
    event_type: string
    payload_json: string
    actor_type: string | null
    actor_id: string | null
    created_at: string
  }>(
    `SELECT id, entity_type, entity_id, event_type, payload_json, actor_type, actor_id, created_at
     FROM chain_events ORDER BY seq ASC`,
  )
  let published = 0
  let failed = 0
  for (const event of events) {
    const result = await chainPost<{ accepted: boolean }>('/rpc/tx', {
      id: event.id,
      entityType: event.entity_type,
      entityId: event.entity_id,
      eventType: event.event_type,
      payload: parseJson(event.payload_json, {}),
      actorType: event.actor_type,
      actorId: event.actor_id,
      createdAt: event.created_at,
    })
    if (result) published += 1
    else failed += 1
  }
  return { published, failed }
}

export async function chainStatsExternal(): Promise<Record<string, unknown> | null> {
  return chainGet<Record<string, unknown>>('/rpc/stats')
}
