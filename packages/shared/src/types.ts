import type { AcceptanceCriterion } from './acceptance.ts'
import type { DisputeStatus, ExecutorType, OrderStatus, PartyType, PaymentStatus, ProviderType, TaskStatus } from './state.ts'

export interface User {
  id: string
  handle: string
  email: string
  displayName: string
  locale: string
  country: string | null
  role: 'member' | 'admin'
  kycStatus: 'unverified' | 'pending' | 'verified'
  headline: string | null
  createdAt: string
}

export interface Organization {
  id: string
  name: string
  slug: string
  kind: 'buyer' | 'provider' | 'both'
  ownerUserId: string
  kycStatus: 'unverified' | 'pending' | 'verified'
  country: string | null
  website: string | null
  createdAt: string
}

export interface Agent {
  id: string
  handle: string
  name: string
  ownerType: 'user' | 'organization'
  ownerId: string
  description: string
  status: 'active' | 'paused' | 'suspended'
  category: string
  scopes: string[]
  currency: string
  spendLimitMinor: number
  spentMinor: number
  modelFamily: string | null
  runtime: string | null
  endpointUrl: string | null
  createdAt: string
}

export interface AgentVersion {
  id: string
  agentId: string
  version: string
  model: string
  configHash: string
  notes: string | null
  status: 'draft' | 'live' | 'retired'
  createdAt: string
}

export interface Service {
  id: string
  providerType: ProviderType
  providerId: string
  agentId: string | null
  category: string
  title: string
  titleEn: string | null
  description: string
  inputFormat: string | null
  outputFormat: string | null
  invocation: string | null
  pricingModel: 'fixed' | 'hourly' | 'per_unit' | 'quote'
  priceMinor: number
  currency: string
  turnaroundHours: number | null
  successRate: number | null
  sampleSize: number
  runtimeCostMinor: number
  terms: string | null
  licenseTemplate: string | null
  status: 'draft' | 'active' | 'paused'
  createdAt: string
}

export interface Task {
  id: string
  creatorType: 'user' | 'agent' | 'organization'
  creatorId: string
  organizationId: string | null
  title: string
  description: string
  category: string
  tags: string[]
  acceptanceCriteria: AcceptanceCriterion[]
  threshold: number
  budgetMinor: number
  currency: string
  deadlineAt: string
  licenseTerms: string | null
  dataPermissions: string | null
  executorPreference: 'human' | 'agent' | 'hybrid' | 'any'
  visibility: 'public' | 'invited'
  status: TaskStatus
  awardedOrderId: string | null
  createdAt: string
}

export interface Quote {
  id: string
  taskId: string
  providerType: 'human' | 'agent' | 'organization'
  providerId: string
  priceMinor: number
  currency: string
  etaDays: number
  scope: string | null
  terms: string | null
  validUntil: string
  status: 'pending' | 'accepted' | 'rejected' | 'withdrawn' | 'expired'
  createdAt: string
}

export interface Order {
  id: string
  taskId: string | null
  quoteId: string | null
  buyerType: PartyType
  buyerId: string
  sellerType: PartyType
  sellerId: string
  executorType: ExecutorType
  agentOwnerType: PartyType | null
  agentOwnerId: string | null
  parentOrderId: string | null
  amountMinor: number
  feeBps: number
  feeMinor: number
  currency: string
  status: OrderStatus
  paymentStatus: PaymentStatus
  disputeStatus: DisputeStatus
  fundingSource: 'fiat' | 'agent_budget' | 'org_credit'
  terms: Record<string, unknown> | null
  acceptanceCriteria: AcceptanceCriterion[]
  threshold: number
  deadlineAt: string
  deliveryScore: number | null
  createdAt: string
  fundedAt: string | null
  verifiedAt: string | null
  completedAt: string | null
}

export interface PassportCredential {
  id: string
  subjectType: 'user' | 'agent' | 'organization'
  subjectId: string
  kind: 'contribution' | 'quality' | 'license' | 'payment'
  claim: Record<string, unknown>
  digest: string
  status: 'active' | 'revoked' | 'expired'
  issuedAt: string
  expiresAt: string | null
  chainEventId: string | null
}

export interface ReputationEvent {
  id: string
  subjectType: 'user' | 'agent' | 'organization'
  subjectId: string
  orderId: string | null
  kind: string
  weight: number
  meta: Record<string, unknown> | null
  createdAt: string
}

export interface ChainBlock {
  height: number
  hash: string
  prevHash: string
  merkleRoot: string
  eventCount: number
  createdAt: string
  sealedBy: string
}

export interface ChainEvent {
  id: string
  seq: number
  blockHeight: number | null
  entityType: string
  entityId: string
  eventType: string
  payloadHash: string
  actorType: string | null
  actorId: string | null
  createdAt: string
}

export interface ApiError {
  error: {
    code: string
    message: string
    details?: unknown
  }
}

export interface Envelope<T> {
  data: T
}
