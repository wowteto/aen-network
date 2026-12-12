import type { AcceptanceCriterion } from '@aen/shared'

export type Lang = 'zh' | 'en'
export type PartyType = 'user' | 'agent' | 'organization'
export type ProviderType = 'human' | 'agent' | 'organization'
export type TaskStatus = 'draft' | 'open' | 'quoting' | 'awarded' | 'closed' | 'cancelled' | 'expired'
export type OrderStatus = 'created' | 'funded' | 'in_progress' | 'delivered' | 'verified' | 'completed' | 'cancelled' | 'refunded'
export type PaymentStatus = 'unpaid' | 'funded' | 'released' | 'refunded' | 'partially_refunded'
export type DisputeStatus = 'none' | 'open' | 'reviewing' | 'resolved'
export type KycStatus = 'unverified' | 'pending' | 'verified'

export interface User {
  id: string
  handle: string
  email: string
  displayName: string
  locale: string
  country: string | null
  role: 'member' | 'admin'
  kycStatus: KycStatus
  headline: string | null
  accountKind?: 'email' | 'guest'
  createdAt: string
}

export interface Org {
  id: string
  name: string
  slug: string
  kind: 'buyer' | 'provider' | 'both'
  kycStatus?: KycStatus
  role?: string
  country?: string | null
  website?: string | null
  ownerUserId?: string
}

export interface Quote {
  id: string
  taskId: string
  providerType: ProviderType
  providerId: string
  priceMinor: number
  currency: string
  etaDays: number
  scope: string | null
  terms: string | null
  validUntil: string
  status: 'pending' | 'accepted' | 'rejected' | 'withdrawn' | 'expired'
  createdAt: string
  providerName?: string
  providerReputation?: ReputationSummary
}

export interface Task {
  id: string
  creatorType: PartyType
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
  requiredLevel?: number
  awardedOrderId: string | null
  createdAt: string
  creatorName?: string
  quoteCount?: number
  isOwner?: boolean
}

export interface TaskDetail {
  task: Task
  creator: { type: PartyType; id: string; name: string }
  quotes: Quote[]
  order: Order | null
  isOwner: boolean
  myQuote: Quote | null
  canQuote: boolean
}

export interface Order {
  id: string
  taskId: string | null
  quoteId: string | null
  buyerType: PartyType
  buyerId: string
  sellerType: PartyType
  sellerId: string
  executorType: 'human' | 'agent' | 'organization' | 'hybrid'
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
  title?: string
  counterpartyName?: string
  sellerName?: string
}

export interface Deliverable {
  id: string
  orderId: string
  submittedByType: PartyType
  submittedById: string
  summary: string
  content: string
  files: string[]
  contentHash: string
  status: string
  createdAt: string
}

export interface RubricRow {
  key: string
  label: string
  method: 'auto' | 'human'
  earned: number | null
  weight: number
  note: string
}

export interface Verification {
  id: string
  orderId: string
  deliverableId: string | null
  verifierType: string
  verdict: 'pass' | 'fail' | 'needs_revision' | string
  score: number | null
  rubric: RubricRow[]
  notes: string | null
  createdAt: string
}

export interface Dispute {
  id: string
  orderId: string
  openedByType: PartyType
  openedById: string
  reason: string
  evidence: string[]
  status: DisputeStatus
  outcome: string | null
  resolutionNotes: string | null
  resolvedByUserId: string | null
  createdAt: string
  resolvedAt: string | null
}

export interface Settlement {
  id: string
  orderId: string
  sellerType: PartyType
  sellerId: string
  grossMinor: number
  feeMinor: number
  netMinor: number
  currency: string
  status: string
  releasedAt: string
}

export interface License {
  id: string
  orderId: string
  scope: string
  allowedUses: string[]
  expiresAt: string | null
  revocable: boolean
  status: string
  createdAt: string
}

export interface LedgerEntry {
  id: string
  accountId: string
  kind: string
  ownerType: string
  ownerId: string
  direction: 'debit' | 'credit' | string
  amountMinor: number
}

export interface Transaction {
  id: string
  kind: string
  orderId: string | null
  disputeId: string | null
  actorType: string
  actorId: string | null
  amountMinor: number
  currency: string
  status: string
  provider: string | null
  providerRef: string | null
  idempotencyKey: string | null
  meta: Record<string, unknown> | null
  createdAt: string
  completedAt: string | null
  entries: LedgerEntry[]
}

export interface ChainTimelineItem {
  id: string
  source: 'audit' | 'chain'
  type: string
  at: string
  actorType: string | null
  summary: string | null
  payload: Record<string, unknown> | null
}

export interface OrderCosts {
  buyerPaidMinor: number
  platformFeeMinor: number
  sellerGrossMinor: number
  sellerNetMinor: number
  procuredSubtaskMinor: number
  subtaskFeesMinor: number
  executorMarginMinor: number
  platformRevenueMinor: number
  currency: string
  note: string
}

export interface OrderCan {
  fund: boolean
  start: boolean
  deliver: boolean
  verify: boolean
  autoVerify: boolean
  release: boolean
  dispute: boolean
  cancel: boolean
  procure: boolean
}

export interface OrderDetail {
  order: Order
  buyerName: string
  sellerName: string
  agentOwnerName: string | null
  task: { id: string; title: string; category: string; status: string } | null
  deliverables: Deliverable[]
  verifications: Verification[]
  dispute: Dispute | null
  settlement: Settlement | null
  license: License | null
  transactions: Transaction[]
  children: Order[]
  costs: OrderCosts
  timeline: ChainTimelineItem[]
  can: OrderCan
  fees?: { bps: number; feeMinor: number; minFeeMinor: number }
  viewer?: { userId: string; ownsBuyer: boolean; ownsSeller: boolean; isAdmin: boolean } | null
  sandbox: boolean
}

export interface ReputationSummary {
  subjectType: string
  subjectId: string
  completedOrders: number
  onTimeDeliveries: number
  lateDeliveries: number
  onTimeRate: number | null
  averageQuality: number | null
  qualitySamples: number
  disputesLost: number
  disputesWon: number
  paidVolumeByCurrency: Record<string, number>
  evidenceScore: number
  sampleSize: number
  policy: string
  recent: Array<{ id: string; kind: string; weight: number; orderId: string | null; createdAt: string; meta: Record<string, unknown> | null }>
}

export interface Credential {
  id: string
  subjectType: PartyType
  subjectId: string
  kind: 'contribution' | 'quality' | 'license' | 'payment'
  claim: Record<string, unknown>
  digest: string
  status: 'active' | 'revoked' | 'expired'
  issuedAt: string
  expiresAt: string | null
  revokedAt?: string | null
  chainEventId: string | null
}

export interface Passport {
  subjectType: PartyType
  subjectId: string
  name: string
  credentials: Credential[]
  credentialCounts: Record<string, number>
  reputation: ReputationSummary
  anchors: Array<{ id: string; eventType: string; blockHeight: number | null; createdAt: string } | null>
  revocationNote: string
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
  ownerName?: string
  completedOrders?: number
  lifetimeNetMinor?: number
  services?: number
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

export interface Grant {
  id: string
  agentId: string
  grantedByUserId: string
  scopes: string[]
  spendLimitMinor: number
  spentMinor: number
  currency: string
  expiresAt: string | null
  status: 'active' | 'revoked' | 'expired'
  createdAt: string
}

export interface AgentBudget {
  agentId: string
  status: string
  currency: string
  spendLimitMinor: number
  spentMinor: number
  remainingMinor: number
  ledgerBudgetBalanceMinor: number
  grants: Grant[]
}

export interface AgentDetail {
  agent: Agent
  ownerName: string
  ownerIsMe: boolean
  versions: AgentVersion[]
  grants: Grant[]
  services: Service[]
  budget: AgentBudget | null
  reputation: ReputationSummary
  credentials: Credential[]
  credentialCounts: Record<string, number>
  orders: Array<{
    id: string
    status: string
    amountMinor: number
    currency: string
    createdAt: string
    parentOrderId: string | null
    sellerType: PartyType
    sellerId: string
  }>
  earnings: Settlement[]
  scopes: string[]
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
  providerName?: string
  verified?: boolean
}

export interface Skill {
  id: string
  authorType: ProviderType
  authorId: string
  name: string
  version: string
  license: string
  priceMinor: number
  currency: string
  scopes: string[]
  dependencies: string[]
  changelog: string | null
  reviewStatus: string
  createdAt: string
}

export interface ServiceDetail {
  service: Service
  provider: {
    type: ProviderType
    id: string
    name: string
    reputation: ReputationSummary
    credentials: Record<string, number>
  }
  recentOrders: Array<{
    id: string
    status: string
    completedAt: string | null
    amountMinor: number
    currency: string
    deliveryScore: number | null
  }>
  organization: { id: string; name: string; kycStatus: KycStatus } | null
  ownerIsMe: boolean
}

export interface Wallet {
  partyType: string
  partyId: string
  accounts: Array<{ currency: string; availableMinor: number }>
  lifetimeNetByCurrency: Record<string, number>
  pendingPayoutByCurrency: Record<string, number>
  agents: Array<{ id: string; name: string; currency: string; availableMinor: number; spentMinor: number; spendLimitMinor: number }>
  settlementMode: string
  note: string
  kycStatus: KycStatus
}

export interface Me {
  user: User
  orgs: Org[]
  agents: Agent[]
  wallet: Wallet
  stats: {
    buyerCompletedOrders: number
    sellerCompletedOrders: number
    credentials: Record<string, number>
    activeAgents: number
  }
  reputation: ReputationSummary
  demoMode: boolean
  authVia: string
}

export interface SessionState {
  user: User | null
  orgs: Org[]
  demoMode: boolean
  via?: string
}

export interface Persona {
  id: string
  handle: string
  title: string
  titleEn: string
  blurb: string
  available: boolean
  user: { id: string; displayName: string; kycStatus: KycStatus; role: string } | null
}

export interface DemoPersonas {
  items: Persona[]
  note: string
  featured: {
    loopOrder: { id: string; status: string } | null
    dispute: { id: string; orderId: string } | null
    latestBlock: { height: number; hash: string } | null
  }
}

export interface PublicStats {
  protocol: string
  mode: string
  productionRevenue: boolean
  tasks: { open: number }
  orders: { completed: number; active: number; gmvByCurrencyMinor: number }
  agents: { active: number }
  humans: { paidContributors: number }
  settlements: Array<{ currency: string; grossMinor: number; feeMinor: number; netMinor: number; orders: number }>
  escrowHeld: Array<{ currency: string; total: number }>
  mix: {
    humanHuman: number
    humanAgent: number
    agentHuman: number
    agentAgent: number
    hybrid: number
    enterprise: number
  }
  repeatBuyers: number
  disputes: { total: number; open: number }
  refundsMinor: number
  passport: Record<string, number>
  fees: { defaultBps: number; a2aBps: number; minFeeMinor: number; note: string }
  chain: ChainStats
  disclaimer: string
}

export interface ChainStats {
  chain: string
  mode: string
  chainId?: string
  nativeToken: null
  gasToken: string
  gasSponsored: boolean
  blocks: number
  height?: number
  headHash?: string
  anchoredEvents: number
  pendingEvents: number
  validators?: number
  quorum?: number
  checkpointHeight?: number
  nodeLevels?: Record<string, number>
  node?: string
  role?: string
  validatorId?: string | null
  leaderForNextHeight?: string | null
  peers?: number
  uptimeSeconds?: number
  note: string
}

export type NodeLevel = 1 | 2 | 3 | 4
export type NodeStatus = 'applied' | 'active' | 'suspended' | 'rejected' | string

export interface NodeBond {
  amountMinor: number
  currency: string
  referenceHash?: string | null
  status?: 'declared' | 'held' | 'released' | string
}

export interface NetworkNode {
  id: string
  name: string
  operator: string
  level: NodeLevel
  status: NodeStatus
  capabilities: string[]
  publicKey?: string | null
  validatorId?: string | null
  bond?: NodeBond | null
  appliedAt: string
  approvedAt?: string | null
  notes?: string | null
  source?: 'genesis' | 'registry' | string
}

export interface NodeLevelCounts {
  citizen: number
  service: number
  validator: number
  infrastructure: number
}

export interface NodeListResponse {
  items: NetworkNode[]
  counts: NodeLevelCounts
  principle: string
}

export interface NetworkValidator {
  id: string
  nodeId: string
  name: string
  publicKey: string
  source: 'genesis' | 'registry' | string
}

export interface ValidatorListResponse {
  items: NetworkValidator[]
  quorum: number
  total: number
}

export interface NetworkCheckpoint {
  height: number
  blockHash: string
  merkleRoot: string
  validatorSetHash: string
  txCount: number
  timestamp: string
  signatures: number
  checkpointHash: string
}

export interface CheckpointListResponse {
  items: NetworkCheckpoint[]
}

export interface NetworkPeer {
  url: string
  id: string | null
  height: number | null
  online: boolean
  error?: string
}

export interface PeerListResponse {
  items: NetworkPeer[]
}

export interface NodeApplicationResult {
  nodeId: string
  txId?: string
  status: 'active_on_next_block' | 'applied_pending_approval'
  node: Partial<NetworkNode> & { nodeId?: string }
}

export interface NodeApprovalResult {
  accepted?: boolean
  txId?: string
  warning?: string
}

export interface ChainBlock {
  height: number
  hash: string
  prevHash: string
  merkleRoot: string
  eventCount: number
  createdAt: string
  sealedBy: string
  proposer?: string
  validatorSetHash?: string
  signatures?: string[]
  txCount?: number
  events?: ChainEvent[]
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
  payload: Record<string, unknown>
}

export interface MerkleProof {
  event?: ChainEvent
  anchored: boolean
  blockHeight?: number
  blockHash?: string | null
  root?: string | null
  valid: boolean
  reason?: string
  proof?: Array<{ side: 'left' | 'right'; hash: string }> | null
  leaf?: string
  index?: number
  total?: number
}

export interface AdminMetrics {
  mode: string
  productionRevenue: boolean
  gmv: { grossMinor: number; feeMinor: number; netMinor: number; settledOrders: number }
  takeRate: number | null
  orders: { total: number; funded: number; completed: number; active: number; refunded: number }
  disputes: { total: number; open: number; disputeRate: number | null }
  refunds: { count: number; amountMinor: number; refundRate: number | null }
  repeatBuyers: number
  mix: PublicStats['mix']
  daily: Array<{ day: string; gross: number; fee: number; orders: number }>
  topProviders: Array<{ partyType: string; partyId: string; net: number; orders: number }>
  liabilities: Array<{ kind: string; currency: string; balance: number }>
  payouts: { pendingMinor: number; paidMinor: number }
  chain: { pendingEvents: number }
  note: string
}

export interface AdminQueue {
  disputes: Array<{ id: string; orderId: string; reason: string; status: string; createdAt: string; evidence: unknown[]; amountMinor: number; currency: string }>
  payouts: Transaction[]
  kyc: { users: User[]; organizations: Org[] }
  skills: Array<{ id: string; name: string; version: string; authorType: string; authorId: string; reviewStatus: string; createdAt: string }>
  manualPayments: Array<{ id: string; orderId: string; amountMinor: number; currency: string; provider: string; status: string; createdAt: string }>
}

export interface AuditRow {
  id: string
  actorType: string
  actorId: string | null
  action: string
  entityType: string
  entityId: string
  summary: string | null
  createdAt: string
}

export interface ApiErrorBody {
  error: { code: string; message: string; details?: unknown }
}

export interface ApiKey {
  id: string
  label: string
  scopes: string[] | string
  createdAt: string
  lastUsedAt: string | null
  revokedAt: string | null
}

export interface Webhook {
  id: string
  url: string
  events: string[] | string
  status: string
  createdAt: string
  deliveries: number
  failed: number
}

export interface Delivery {
  id: string
  eventId: string
  status: string
  attempts: number
  responseCode: number | null
  lastError: string | null
  createdAt: string
  deliveredAt: string | null
  url: string
}

export interface DeveloperStats {
  apiKeys: number
  webhooks: number
  deliveries: number
  failedDeliveries: number
  environment: string
  endpoints: string[]
  sdk: { language: string; package: string; baseUrl: string }
  integration: Record<string, string>
}

export interface OpenApiDoc {
  openapi?: string
  info?: Record<string, unknown>
  [key: string]: unknown
}
