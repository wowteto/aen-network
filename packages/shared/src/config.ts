export const PROTOCOL_VERSION = '5.1.0'

export const MONEY_DECIMALS = 2

/**
 * Fee policy is explicit, published and snapshotted per order.
 * These values are a starting commercial hypothesis, not a promise of take rate.
 */
export const PLATFORM_FEE_BPS_DEFAULT = 1000 // 10%
export const PLATFORM_FEE_BPS_A2A = 500 // 5% for agent-to-agent child procurement
export const MIN_FEE_MINOR = 50

export const CATEGORIES = [
  'human_service',
  'agent_service',
  'hybrid_service',
  'data_feedback',
  'agent_skill',
  'model',
  'compute',
  'research',
  'creative',
] as const

export type Category = (typeof CATEGORIES)[number]

export const SETTLEMENT_CURRENCIES = ['USD', 'EUR', 'CNY', 'JPY', 'SGD', 'GBP'] as const

export const CHAIN = {
  name: 'AEN Notary Chain',
  mode: 'local-notary-devnet',
  gasToken: 'none',
  nativeToken: null,
  consensusNote:
    'A coinless public notary: no token, no mining, no gas token. Relay transactions are gas-sponsored; fiat fees are settled off-chain with the PSP.',
  anchorEvents: [
    'task.created',
    'task.awarded',
    'order.funded',
    'order.delivered',
    'verification.recorded',
    'settlement.released',
    'dispute.opened',
    'dispute.resolved',
    'credential.issued',
  ],
} as const

export const AGENT_SCOPES = ['discover', 'quote', 'procure', 'deliver', 'payout'] as const
export type AgentScope = (typeof AGENT_SCOPES)[number]

export function platformFeeBpsFor(input: {
  executorType: string
  parentOrderId?: string | null
  override?: number | null
}): number {
  if (input.override !== undefined && input.override !== null) return input.override
  if (input.parentOrderId) return PLATFORM_FEE_BPS_A2A
  return PLATFORM_FEE_BPS_DEFAULT
}

export const DATA_RETENTION = {
  auditDays: 730,
  deliverablesDays: 365,
  chain: 'hashes and event metadata only; raw payloads remain in the business database',
  sensitiveData: 'never written on-chain; encrypted at rest or stored in object storage by reference',
} as const
