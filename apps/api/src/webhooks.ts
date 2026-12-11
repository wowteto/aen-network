import { createHmac } from 'node:crypto'
import type { Db } from '@aen/database'
import { newId } from '@aen/shared'
import { now } from './db.ts'

interface Delivery {
  id: string
  endpointId: string
  url: string
  secret: string
  eventId: string
  payload: string
}

function isAllowedWebhookUrl(raw: string): boolean {
  try {
    const url = new URL(raw)
    if (url.protocol === 'https:') return true
    // localhost HTTP is allowed only for local development
    return url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname)
  } catch {
    return false
  }
}

export function enqueueWebhookDeliveries(
  db: Db,
  event: { id: string; eventType: string; entityType: string; entityId: string; payload: Record<string, unknown> },
): void {
  let endpoints: Array<{ id: string; url: string; secret: string; eventsJson: string }>
  try {
    endpoints = db.all(
      `SELECT id, url, secret, events_json AS eventsJson FROM webhook_endpoints WHERE status = 'active'`,
    )
  } catch {
    return
  }
  for (const endpoint of endpoints) {
    let events: string[] = []
    try {
      events = JSON.parse(endpoint.eventsJson) as string[]
    } catch {
      events = []
    }
    const subscribed = events.length === 0 || events.includes(event.eventType) || events.includes('*')
    if (!subscribed) continue
    db.run(
      `INSERT INTO webhook_deliveries (id, endpoint_id, event_id, status, attempts, response_code, last_error, created_at, delivered_at)
       VALUES (?, ?, ?, 'pending', 0, NULL, NULL, ?, NULL)`,
      newId('whd'),
      endpoint.id,
      event.id,
      now(),
    )
  }
}

function signature(secret: string, timestamp: string, body: string): string {
  return `t=${timestamp},v1=${createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex')}`
}

export function attemptDelivery(db: Db, deliveryId: string): { status: string } {
  const row = db.get<{
    id: string
    endpoint_id: string
    url: string
    secret: string
    event_id: string
    payload: string
    attempts: number
  }>(
    `SELECT d.id, d.endpoint_id, e.url, e.secret, d.event_id, d.created_at AS payload, d.attempts
     FROM webhook_deliveries d JOIN webhook_endpoints e ON e.id = d.endpoint_id WHERE d.id = ?`,
    deliveryId,
  )
  if (!row) return { status: 'missing' }

  // The payload is reconstructed from the chain event, which is the event of record.
  const event = db.get<{ payload_json: string; event_type: string; created_at: string }>(
    'SELECT payload_json, event_type, created_at FROM chain_events WHERE id = ?',
    row.event_id,
  )
  if (!event) {
    db.run(`UPDATE webhook_deliveries SET status = 'failed', last_error = 'event_missing' WHERE id = ?`, deliveryId)
    return { status: 'failed' }
  }

  const body = JSON.stringify({
    id: row.event_id,
    type: event.event_type,
    createdAt: event.created_at,
    payload: JSON.parse(event.payload_json),
  })
  const timestamp = String(Math.floor(Date.now() / 1000))

  if (!isAllowedWebhookUrl(row.url)) {
    db.run(`UPDATE webhook_deliveries SET status = 'failed', last_error = 'webhook_url_not_allowed', attempts = attempts + 1 WHERE id = ?`, deliveryId)
    return { status: 'failed' }
  }

  // Fire-and-forget delivery with a hard timeout. Failures stay queued for operator retry.
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 3000)
  fetch(row.url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-aen-event': event.event_type,
      'x-aen-signature': signature(row.secret, timestamp, body),
    },
    body,
    signal: controller.signal,
  })
    .then((response) => {
      db.run(
        `UPDATE webhook_deliveries SET status = ?, response_code = ?, attempts = attempts + 1, last_error = NULL, delivered_at = ? WHERE id = ?`,
        response.ok ? 'delivered' : 'failed',
        response.status,
        response.ok ? now() : null,
        deliveryId,
      )
    })
    .catch((error: unknown) => {
      db.run(
        `UPDATE webhook_deliveries SET status = 'failed', attempts = attempts + 1, last_error = ? WHERE id = ?`,
        error instanceof Error ? error.message.slice(0, 500) : 'delivery_failed',
        deliveryId,
      )
    })
    .finally(() => clearTimeout(timer))

  return { status: 'pending' }
}

export function deliverPending(db: Db, limit = 20): number {
  const rows = db.all<{ id: string }>(
    `SELECT id FROM webhook_deliveries WHERE status = 'pending' LIMIT ?`,
    limit,
  )
  for (const row of rows) attemptDelivery(db, row.id)
  return rows.length
}
