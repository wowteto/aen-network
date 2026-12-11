import { randomBytes } from 'node:crypto'

const ALPHABET = '0123456789abcdefghjkmnpqrstvwxyz'

/** Prefixed, collision-resistant identifiers for every protocol entity. */
export function newId(prefix: string, size = 16): string {
  const bytes = randomBytes(size)
  let out = ''
  for (let i = 0; i < size; i += 1) {
    out += ALPHABET[(bytes[i] ?? 0) % 32]
  }
  return `${prefix}_${out}`
}

export const ID_PREFIX = {
  user: 'usr',
  org: 'org',
  agent: 'agt',
  agentVersion: 'ver',
  grant: 'grn',
  service: 'svc',
  skill: 'skl',
  task: 'tsk',
  quote: 'qte',
  order: 'ord',
  deliverable: 'dlv',
  verification: 'vrf',
  license: 'lic',
  txn: 'txn',
  paymentIntent: 'pi',
  settlement: 'stl',
  dispute: 'dsp',
  reputation: 'rep',
  credential: 'cred',
  block: 'blk',
  chainEvent: 'evt',
  audit: 'aud',
  account: 'acc',
  session: 'ses',
  loginCode: 'otp',
  apiKey: 'key',
  webhook: 'whk',
  delivery: 'whd',
  payout: 'po',
  idempotency: 'idm',
} as const

export function isId(value: string, prefix: string): boolean {
  return new RegExp(`^${prefix}_[0-9a-z]{8,}$`).test(value)
}
