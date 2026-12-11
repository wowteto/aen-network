/**
 * Business state is modelled as three independent machines:
 *   task status | order status | payment status
 * plus an orthogonal dispute status. They must never be collapsed into one enum.
 */

export const TASK_STATUSES = ['draft', 'open', 'quoting', 'awarded', 'closed', 'cancelled', 'expired'] as const
export type TaskStatus = (typeof TASK_STATUSES)[number]

export const ORDER_STATUSES = [
  'created',
  'funded',
  'in_progress',
  'delivered',
  'verified',
  'completed',
  'cancelled',
  'refunded',
] as const
export type OrderStatus = (typeof ORDER_STATUSES)[number]

export const PAYMENT_STATUSES = ['unpaid', 'funded', 'released', 'refunded', 'partially_refunded'] as const
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number]

export const DISPUTE_STATUSES = ['none', 'open', 'reviewing', 'resolved'] as const
export type DisputeStatus = (typeof DISPUTE_STATUSES)[number]

export const TRANSITIONS: Record<TaskStatus, readonly TaskStatus[]> = {
  draft: ['open', 'cancelled'],
  open: ['quoting', 'cancelled', 'expired'],
  quoting: ['awarded', 'open', 'cancelled', 'expired'],
  awarded: ['closed', 'open', 'cancelled'],
  closed: [],
  cancelled: [],
  expired: [],
}

export const ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  created: ['funded', 'cancelled'],
  funded: ['in_progress', 'cancelled', 'refunded'],
  in_progress: ['delivered', 'refunded'],
  delivered: ['verified', 'in_progress', 'refunded'],
  verified: ['completed', 'in_progress', 'refunded'],
  completed: [],
  cancelled: ['refunded'],
  refunded: [],
}

export const PAYMENT_TRANSITIONS: Record<PaymentStatus, readonly PaymentStatus[]> = {
  unpaid: ['funded'],
  funded: ['released', 'refunded', 'partially_refunded'],
  released: [],
  refunded: [],
  partially_refunded: [],
}

export const DISPUTE_TRANSITIONS: Record<DisputeStatus, readonly DisputeStatus[]> = {
  none: ['open'],
  open: ['reviewing', 'resolved'],
  reviewing: ['resolved'],
  resolved: [],
}

export class TransitionError extends Error {
  code = 'invalid_transition'
  from: string
  to: string
  machine: string
  constructor(machine: string, from: string, to: string) {
    super(`Invalid ${machine} transition: ${from} -> ${to}`)
    this.name = 'TransitionError'
    this.machine = machine
    this.from = from
    this.to = to
  }
}

function assertIn<T extends string>(machine: string, table: Record<T, readonly T[]>, from: T, to: T): void {
  const allowed = table[from]
  if (!allowed || !allowed.includes(to)) throw new TransitionError(machine, from, to)
}

export function assertTaskTransition(from: TaskStatus, to: TaskStatus): void {
  assertIn('task', TRANSITIONS, from, to)
}

export function assertOrderTransition(from: OrderStatus, to: OrderStatus): void {
  assertIn('order', ORDER_TRANSITIONS, from, to)
}

export function assertPaymentTransition(from: PaymentStatus, to: PaymentStatus): void {
  assertIn('payment', PAYMENT_TRANSITIONS, from, to)
}

export function assertDisputeTransition(from: DisputeStatus, to: DisputeStatus): void {
  assertIn('dispute', DISPUTE_TRANSITIONS, from, to)
}

export type ExecutorType = 'human' | 'agent' | 'organization' | 'hybrid'
export type PartyType = 'user' | 'agent' | 'organization'

export function executorTypeFor(party: PartyType): ExecutorType {
  if (party === 'agent') return 'agent'
  if (party === 'organization') return 'organization'
  return 'human'
}

export const PROVIDER_TYPES = ['human', 'agent', 'organization'] as const
export type ProviderType = (typeof PROVIDER_TYPES)[number]
