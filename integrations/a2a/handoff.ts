/**
 * AEN A2A → Work Engine handoff (sandbox developer utility).
 * Reads an A2A-style task proposal from stdin and turns it into a real child order
 * through the AEN API. A message alone is not economic activity; this adapter creates
 * the order, escrow and cost tracking.
 *
 * Run: AEN_API_KEY=aen_sk_... npx tsx integrations/a2a/handoff.ts < proposal.json
 *
 * This is not an A2A transport server, has no message signing/replay protection,
 * and must not be exposed publicly without authentication and policy review.
 */
import { createInterface } from 'node:readline'

const API = (process.env.AEN_API_URL ?? 'http://127.0.0.1:8787/api').replace(/\/$/, '')
const KEY = process.env.AEN_API_KEY ?? ''

interface Proposal {
  parentOrderId: string
  serviceId: string
  amountMinor?: number
  acceptanceCriteria?: unknown[]
  messageId?: string
}

async function main(): Promise<void> {
  if (!KEY) throw new Error('AEN_API_KEY is required (owner-authorised write key)')
  const rl = createInterface({ input: process.stdin, terminal: false })
  const lines: string[] = []
  for await (const line of rl) lines.push(line)
  const raw = lines.join('\n').trim()
  if (!raw) throw new Error('No A2A proposal on stdin')
  const proposal = JSON.parse(raw) as Proposal
  if (!proposal.parentOrderId || !proposal.serviceId) throw new Error('Proposal needs parentOrderId and serviceId')

  const response = await fetch(`${API}/orders/${proposal.parentOrderId}/subtasks`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-aen-key': KEY,
      'idempotency-key': `a2a:${proposal.messageId ?? proposal.parentOrderId + ':' + proposal.serviceId}`,
    },
    body: JSON.stringify({
      serviceId: proposal.serviceId,
      amountMinor: proposal.amountMinor,
      acceptanceCriteria: proposal.acceptanceCriteria,
    }),
  })
  const json = (await response.json()) as any
  if (!response.ok) throw new Error(`${json?.error?.code ?? 'http_error'}: ${json?.error?.message ?? response.status}`)
  process.stdout.write(
    `${JSON.stringify(
      {
        type: 'aen.task.accepted',
        parentOrderId: proposal.parentOrderId,
        order: json.data.order,
        funding: json.data.funding,
      },
      null,
      2,
    )}\n`,
  )
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
  process.exit(1)
})
