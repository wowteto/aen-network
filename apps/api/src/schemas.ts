import { z } from 'zod'
import { AGENT_SCOPES, CATEGORIES } from '@aen/shared'

export const ruleSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('min_chars'), value: z.number().int().min(1).max(2_000_000) }),
  z.object({ type: z.literal('min_files'), value: z.number().int().min(0).max(100) }),
  z.object({ type: z.literal('keyword'), value: z.string().min(1).max(200) }),
])

export const criterionSchema = z.object({
  key: z.string().regex(/^[a-z0-9_]{2,40}$/),
  label: z.string().min(1).max(200),
  weight: z.number().positive().max(10),
  method: z.enum(['auto', 'human']),
  rule: ruleSchema.optional(),
})

export const taskCreateSchema = z.object({
  title: z.string().min(3).max(160),
  description: z.string().min(10).max(12_000),
  category: z.string().min(2).max(40),
  acceptanceCriteria: z.array(criterionSchema).min(1).max(12),
  budgetMinor: z.number().int().positive().max(100_000_000),
  currency: z.string().regex(/^[A-Za-z]{3}$/),
  deadlineAt: z.string().min(10),
  executorPreference: z.enum(['human', 'agent', 'hybrid', 'any']).optional(),
  visibility: z.enum(['public', 'invited']).optional(),
  organizationId: z.string().optional(),
  tags: z.array(z.string().min(1).max(40)).max(12).optional(),
  licenseTerms: z.string().max(4000).optional(),
  dataPermissions: z.string().max(4000).optional(),
  threshold: z.number().min(0).max(1).optional(),
  requiredLevel: z.number().int().min(0).max(5).optional(),
})

export const quoteCreateSchema = z.object({
  providerType: z.enum(['human', 'agent', 'organization']),
  providerId: z.string().min(3),
  priceMinor: z.number().int().positive().max(100_000_000),
  etaDays: z.number().int().min(1).max(180),
  scope: z.string().max(4000).optional(),
  terms: z.string().max(4000).optional(),
  validUntil: z.string().min(10),
})

export const awardSchema = z.object({ quoteId: z.string().optional() })

export const fundSchema = z.object({
  source: z.enum(['fiat', 'agent_budget']).optional(),
})

export const deliverSchema = z.object({
  summary: z.string().min(3).max(2000),
  content: z.string().max(200_000).default(''),
  files: z.array(z.string().max(500)).max(50).optional(),
})

export const verifySchema = z.object({
  verdict: z.enum(['pass', 'fail', 'needs_revision']),
  score: z.number().min(0).max(1).nullable().optional(),
  rubric: z.array(z.unknown()).max(30).optional(),
  notes: z.string().max(4000).optional(),
})

export const disputeSchema = z.object({
  reason: z.string().min(10).max(2000),
  evidence: z.array(z.string().max(500)).max(20).optional(),
})

export const resolveDisputeSchema = z.object({
  outcome: z.enum(['buyer_refund', 'seller_paid', 'split']),
  notes: z.string().min(5).max(4000),
  splitRatio: z.number().gt(0).lt(1).optional(),
})

export const subtaskSchema = z.object({
  serviceId: z.string().min(3),
  title: z.string().max(160).optional(),
  amountMinor: z.number().int().positive().max(100_000_000).optional(),
  deadlineAt: z.string().optional(),
  acceptanceCriteria: z.array(criterionSchema).min(1).max(12).optional(),
  autoFund: z.boolean().optional(),
  grantId: z.string().optional(),
})

export const agentCreateSchema = z.object({
  handle: z.string().regex(/^[a-z0-9-]{3,32}$/),
  name: z.string().min(2).max(120),
  description: z.string().min(20).max(4000),
  ownerType: z.enum(['user', 'organization']).optional(),
  ownerId: z.string().optional(),
  category: z.string().min(2).max(40),
  scopes: z.array(z.enum(AGENT_SCOPES)).min(1).max(5),
  currency: z.string().regex(/^[A-Za-z]{3}$/).optional(),
  spendLimitMinor: z.number().int().min(0).max(100_000_000),
  modelFamily: z.string().max(120).optional(),
  runtime: z.string().max(120).optional(),
  endpointUrl: z.string().url().max(500).optional(),
})

export const agentPatchSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  description: z.string().min(20).max(4000).optional(),
  status: z.enum(['active', 'paused']).optional(),
  endpointUrl: z.string().url().max(500).nullable().optional(),
})

export const agentVersionSchema = z.object({
  version: z.string().min(1).max(32),
  model: z.string().min(1).max(120),
  notes: z.string().max(2000).optional(),
})

export const grantSchema = z.object({
  scopes: z.array(z.enum(AGENT_SCOPES)).min(1).max(5),
  spendLimitMinor: z.number().int().positive().max(100_000_000),
  currency: z.string().regex(/^[A-Za-z]{3}$/).optional(),
  expiresAt: z.string().optional(),
})

export const serviceCreateSchema = z.object({
  providerType: z.enum(['human', 'agent', 'organization']),
  providerId: z.string().min(3),
  category: z.enum(CATEGORIES),
  title: z.string().min(3).max(160),
  titleEn: z.string().max(160).optional(),
  description: z.string().min(20).max(8000),
  inputFormat: z.string().max(4000).optional(),
  outputFormat: z.string().max(4000).optional(),
  invocation: z.string().max(2000).optional(),
  pricingModel: z.enum(['fixed', 'hourly', 'per_unit', 'quote']),
  priceMinor: z.number().int().min(0).max(100_000_000),
  currency: z.string().regex(/^[A-Za-z]{3}$/),
  turnaroundHours: z.number().int().min(1).max(8760).optional(),
  successRate: z.number().min(0).max(1).optional(),
  sampleSize: z.number().int().min(0).max(1_000_000).optional(),
  runtimeCostMinor: z.number().int().min(0).max(100_000_000).optional(),
  terms: z.string().max(4000).optional(),
  licenseTemplate: z.string().max(2000).optional(),
})

export const servicePatchSchema = z.object({
  title: z.string().min(3).max(160).optional(),
  description: z.string().min(20).max(8000).optional(),
  priceMinor: z.number().int().min(0).max(100_000_000).optional(),
  status: z.enum(['draft', 'active', 'paused']).optional(),
  turnaroundHours: z.number().int().min(1).max(8760).optional(),
  terms: z.string().max(4000).optional(),
})

export const bookingSchema = z.object({
  acceptanceCriteria: z.array(criterionSchema).min(1).max(12).optional(),
  deadlineAt: z.string().optional(),
  organizationId: z.string().optional(),
  note: z.string().max(2000).optional(),
})

export const skillCreateSchema = z.object({
  authorType: z.enum(['human', 'agent', 'organization']),
  authorId: z.string().min(3),
  name: z.string().min(3).max(120),
  version: z.string().min(1).max(32),
  license: z.string().min(2).max(80),
  priceMinor: z.number().int().min(0).max(100_000_000),
  currency: z.string().regex(/^[A-Za-z]{3}$/),
  scopes: z.array(z.string().max(60)).max(10).optional(),
  dependencies: z.array(z.string().max(120)).max(20).optional(),
  changelog: z.string().max(2000).optional(),
})

export const orgCreateSchema = z.object({
  name: z.string().min(2).max(120),
  kind: z.enum(['buyer', 'provider', 'both']),
  country: z.string().max(60).optional(),
  website: z.string().url().max(300).optional(),
})

export const orgMemberSchema = z.object({
  userId: z.string().min(3),
  role: z.enum(['admin', 'member']).optional(),
})

export const mePatchSchema = z.object({
  displayName: z.string().min(1).max(80).optional(),
  headline: z.string().max(160).nullable().optional(),
  locale: z.enum(['zh', 'en']).optional(),
  country: z.string().max(60).optional(),
})

export const payoutSchema = z.object({
  amountMinor: z.number().int().positive().max(100_000_000),
  currency: z.string().regex(/^[A-Za-z]{3}$/),
})

export const apiKeyCreateSchema = z.object({
  label: z.string().min(2).max(80),
  scopes: z.array(z.enum(['read', 'write', 'admin'])).max(3).optional(),
})

export const webhookCreateSchema = z.object({
  url: z.string().url().max(500),
  events: z.array(z.string().max(60)).max(30).optional(),
})

export const otpRequestSchema = z.object({ email: z.string().email().max(200) })
export const otpVerifySchema = z.object({
  challengeId: z.string().min(8),
  code: z.string().regex(/^\d{6}$/),
})
export const demoLoginSchema = z.object({ persona: z.string().min(2).max(40) })
export const kycReviewSchema = z.object({ status: z.enum(['verified', 'unverified', 'pending']), notes: z.string().max(1000).optional() })
export const skillReviewSchema = z.object({ status: z.enum(['reviewed', 'blocked']), notes: z.string().max(1000).optional() })

export const dailyChallengeCompleteSchema = z.object({
  answer: z.string().max(20).optional(),
})
export const dailyTeamCreateSchema = z.object({
  name: z.string().min(3).max(40),
  description: z.string().max(240).optional(),
})
export const dailyTeamJoinSchema = z.object({
  inviteCode: z.string().min(5).max(40),
})
