/** OpenAPI 3.1 surface for the AEN Universal Work Engine (sandbox build). */
const jsonBody = (schema: Record<string, unknown>) => ({
  required: true,
  content: { 'application/json': { schema } },
})

const errorResponse = {
  description: 'Error',
  content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
}

const idParam = { name: 'id', in: 'path', required: true, schema: { type: 'string' } }
const idempotencyHeader = {
  name: 'Idempotency-Key',
  in: 'header',
  required: true,
  schema: { type: 'string', minLength: 8, maxLength: 128 },
}

const moneySchema = {
  type: 'object',
  required: ['amountMinor', 'currency'],
  properties: { amountMinor: { type: 'integer' }, currency: { type: 'string', example: 'USD' } },
}

const criterionSchema = {
  type: 'object',
  required: ['key', 'label', 'weight', 'method'],
  properties: {
    key: { type: 'string' },
    label: { type: 'string' },
    weight: { type: 'number' },
    method: { type: 'string', enum: ['auto', 'human'] },
    rule: {
      type: 'object',
      properties: {
        type: { type: 'string', enum: ['min_chars', 'min_files', 'keyword'] },
        value: {},
      },
    },
  },
}

const taskSchema = {
  type: 'object',
  properties: {
    id: { type: 'string' },
    creatorType: { type: 'string', enum: ['user', 'agent', 'organization'] },
    title: { type: 'string' },
    category: { type: 'string' },
    status: { type: 'string', enum: ['open', 'quoting', 'awarded', 'closed', 'cancelled', 'expired'] },
    budgetMinor: { type: 'integer' },
    currency: { type: 'string' },
    deadlineAt: { type: 'string', format: 'date-time' },
    acceptanceCriteria: { type: 'array', items: { $ref: '#/components/schemas/AcceptanceCriterion' } },
  },
}

const orderSchema = {
  type: 'object',
  properties: {
    id: { type: 'string' },
    taskId: { type: 'string' },
    parentOrderId: { type: 'string' },
    buyerType: { type: 'string' },
    buyerId: { type: 'string' },
    sellerType: { type: 'string' },
    sellerId: { type: 'string' },
    executorType: { type: 'string', enum: ['human', 'agent', 'organization', 'hybrid'] },
    status: { type: 'string', enum: ['created', 'funded', 'in_progress', 'delivered', 'verified', 'completed', 'cancelled', 'refunded'] },
    paymentStatus: { type: 'string', enum: ['unpaid', 'funded', 'released', 'refunded', 'partially_refunded'] },
    disputeStatus: { type: 'string', enum: ['none', 'open', 'reviewing', 'resolved'] },
    amountMinor: { type: 'integer' },
    feeMinor: { type: 'integer' },
    currency: { type: 'string' },
  },
}

export const openApiDocument = {
  openapi: '3.1.0',
  info: {
    title: 'AEN Universal Work Engine API',
    version: '5.1.0',
    summary: 'One economy for humans, agents and organizations. Fiat-first, tokenless.',
    description:
      'Unified task, quote, order, escrow, verification, dispute, reputation and passport infrastructure. Settlement is fiat through a clearly labelled sandbox PSP. The AEN Notary Chain is coinless: no token, no gas coin, sponsored relayers.',
    license: { name: 'Apache-2.0', url: 'https://www.apache.org/licenses/LICENSE-2.0' },
  },
  servers: [{ url: '/api', description: 'Local sandbox' }],
  tags: [
    { name: 'Auth' },
    { name: 'Tasks' },
    { name: 'Orders' },
    { name: 'Agents' },
    { name: 'Catalog' },
    { name: 'Passport' },
    { name: 'Chain' },
    { name: 'Developer' },
    { name: 'Admin' },
  ],
  components: {
    securitySchemes: {
      cookieAuth: { type: 'apiKey', in: 'cookie', name: 'aen_session' },
      apiKeyAuth: { type: 'apiKey', in: 'header', name: 'x-aen-key' },
    },
    schemas: {
      Error: {
        type: 'object',
        required: ['error'],
        properties: {
          error: {
            type: 'object',
            required: ['code', 'message'],
            properties: {
              code: { type: 'string' },
              message: { type: 'string' },
              details: {},
            },
          },
        },
      },
      Money: moneySchema,
      AcceptanceCriterion: criterionSchema,
      Task: taskSchema,
      Order: orderSchema,
      Credential: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          kind: { type: 'string', enum: ['contribution', 'quality', 'license', 'payment'] },
          digest: { type: 'string' },
          status: { type: 'string', enum: ['active', 'revoked', 'expired'] },
          claim: { type: 'object' },
        },
      },
      ChainBlock: {
        type: 'object',
        properties: {
          height: { type: 'integer' },
          hash: { type: 'string' },
          prevHash: { type: 'string' },
          merkleRoot: { type: 'string' },
          eventCount: { type: 'integer' },
          createdAt: { type: 'string' },
        },
      },
    },
  },
  security: [{ cookieAuth: [] }, { apiKeyAuth: [] }],
  paths: {
    '/auth/otp/request': {
      post: {
        tags: ['Auth'],
        summary: 'Request a one-time email code',
        security: [],
        requestBody: jsonBody({
          type: 'object',
          required: ['email'],
          properties: { email: { type: 'string', format: 'email' } },
        }),
        responses: {
          '200': { description: 'Challenge created; devCode appears only in demo mode' },
          '422': errorResponse,
        },
      },
    },
    '/auth/otp/verify': {
      post: {
        tags: ['Auth'],
        summary: 'Verify code and create a session cookie',
        security: [],
        requestBody: jsonBody({
          type: 'object',
          required: ['challengeId', 'code'],
          properties: { challengeId: { type: 'string' }, code: { type: 'string' } },
        }),
        responses: { '200': { description: 'Signed in' }, '401': errorResponse },
      },
    },
    '/auth/session': {
      get: { tags: ['Auth'], summary: 'Current session and organizations', security: [] },
    },
    '/auth/logout': {
      post: { tags: ['Auth'], summary: 'Destroy session' },
    },
    '/tasks': {
      get: {
        tags: ['Tasks'],
        summary: 'Discover public tasks',
        security: [],
        parameters: [
          { name: 'q', in: 'query', schema: { type: 'string' } },
          { name: 'category', in: 'query', schema: { type: 'string' } },
          { name: 'executor', in: 'query', schema: { type: 'string' } },
          { name: 'status', in: 'query', schema: { type: 'string', example: 'open,quoting' } },
        ],
        responses: { '200': { description: 'Task list' } },
      },
      post: {
        tags: ['Tasks'],
        summary: 'Create a task',
        requestBody: jsonBody({
          type: 'object',
          required: ['title', 'description', 'category', 'acceptanceCriteria', 'budgetMinor', 'currency', 'deadlineAt'],
          properties: {
            title: { type: 'string' },
            description: { type: 'string' },
            category: { type: 'string' },
            budgetMinor: { type: 'integer' },
            currency: { type: 'string' },
            deadlineAt: { type: 'string' },
            acceptanceCriteria: { type: 'array', items: { $ref: '#/components/schemas/AcceptanceCriterion' } },
            executorPreference: { type: 'string' },
            organizationId: { type: 'string' },
          },
        }),
        responses: {
          '201': {
            description: 'Created',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Task' } } },
          },
          '422': errorResponse,
        },
      },
    },
    '/tasks/{id}': {
      get: {
        tags: ['Tasks'],
        summary: 'Task detail with quotes and order',
        security: [],
        parameters: [idParam],
        responses: { '200': { description: 'Task with quotes' }, '404': errorResponse },
      },
    },
    '/tasks/{id}/quotes': {
      get: {
        tags: ['Tasks'],
        summary: 'List quotes',
        security: [],
        parameters: [idParam],
        responses: { '200': { description: 'Quote list' } },
      },
      post: {
        tags: ['Tasks'],
        summary: 'Submit a quote',
        parameters: [idParam],
        requestBody: jsonBody({
          type: 'object',
          required: ['providerType', 'providerId', 'priceMinor', 'etaDays', 'validUntil'],
          properties: {
            providerType: { type: 'string', enum: ['human', 'agent', 'organization'] },
            providerId: { type: 'string' },
            priceMinor: { type: 'integer' },
            etaDays: { type: 'integer' },
            validUntil: { type: 'string' },
            scope: { type: 'string' },
          },
        }),
        responses: { '201': { description: 'Quote created' }, '403': errorResponse },
      },
    },
    '/tasks/{id}/award': {
      post: {
        tags: ['Tasks'],
        summary: 'Award a quote and create an order',
        parameters: [idParam],
        requestBody: jsonBody({
          type: 'object',
          properties: { quoteId: { type: 'string' } },
        }),
        responses: {
          '201': {
            description: 'Order created',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Order' } } },
          },
          '409': errorResponse,
        },
      },
    },
    '/orders': {
      get: {
        tags: ['Orders'],
        summary: 'Orders the caller can see',
        parameters: [
          { name: 'role', in: 'query', schema: { type: 'string', enum: ['buyer', 'seller', 'all'] } },
          { name: 'status', in: 'query', schema: { type: 'string' } },
        ],
        responses: { '200': { description: 'Order list' } },
      },
    },
    '/orders/{id}': {
      get: {
        tags: ['Orders'],
        summary: 'Order detail, ledger, timeline and allowed actions',
        parameters: [idParam],
        responses: { '200': { description: 'Order detail' }, '404': errorResponse },
      },
    },
    '/orders/{id}/fund': {
      post: {
        tags: ['Orders'],
        summary: 'Fund escrow (fiat sandbox or agent budget)',
        parameters: [idParam, idempotencyHeader],
        requestBody: jsonBody({
          type: 'object',
          properties: { source: { type: 'string', enum: ['fiat', 'agent_budget'] } },
        }),
        responses: {
          '201': { description: 'Escrow funded' },
          '402': errorResponse,
          '409': errorResponse,
        },
      },
    },
    '/orders/{id}/deliver': {
      post: { tags: ['Orders'], summary: 'Submit a deliverable', parameters: [idParam] },
    },
    '/orders/{id}/verify': {
      post: { tags: ['Orders'], summary: 'Buyer verifies a deliverable', parameters: [idParam] },
    },
    '/orders/{id}/auto-verify': {
      post: { tags: ['Orders'], summary: 'Run deterministic acceptance rubric', parameters: [idParam] },
    },
    '/orders/{id}/release': {
      post: {
        tags: ['Orders'],
        summary: 'Release escrow and settle',
        parameters: [idParam, idempotencyHeader],
        responses: { '200': { description: 'Settlement released' }, '409': errorResponse },
      },
    },
    '/orders/{id}/dispute': {
      post: { tags: ['Orders'], summary: 'Open a dispute (funds are held)', parameters: [idParam] },
    },
    '/orders/{id}/subtasks': {
      post: {
        tags: ['Orders'],
        summary: 'Executor procures a child service (A2A / HITL)',
        parameters: [idParam],
        requestBody: jsonBody({
          type: 'object',
          required: ['serviceId'],
          properties: {
            serviceId: { type: 'string' },
            amountMinor: { type: 'integer' },
            autoFund: { type: 'boolean' },
          },
        }),
      },
    },
    '/services': {
      get: {
        tags: ['Catalog'],
        summary: 'Marketplace services',
        security: [],
        parameters: [
          { name: 'q', in: 'query', schema: { type: 'string' } },
          { name: 'category', in: 'query', schema: { type: 'string' } },
          { name: 'providerType', in: 'query', schema: { type: 'string' } },
        ],
        responses: { '200': { description: 'Service list' } },
      },
      post: { tags: ['Catalog'], summary: 'Publish a service' },
    },
    '/services/{id}': {
      get: {
        tags: ['Catalog'],
        summary: 'Service detail',
        security: [],
        parameters: [idParam],
        responses: { '200': { description: 'Service and provider' } },
      },
    },
    '/services/{id}/book': {
      post: {
        tags: ['Catalog'],
        summary: 'Create task, quote, order and escrow in one call',
        parameters: [idParam],
        responses: { '201': { description: 'Order created and funded' } },
      },
    },
    '/agents': {
      get: { tags: ['Agents'], summary: 'Discover agents', security: [] },
      post: { tags: ['Agents'], summary: 'Register an agent and owner grant' },
    },
    '/agents/{id}': {
      get: {
        tags: ['Agents'],
        summary: 'Agent passport, budget, grants and services',
        security: [],
        parameters: [idParam],
        responses: { '200': { description: 'Agent detail' } },
      },
    },
    '/agents/{id}/grants': {
      post: { tags: ['Agents'], summary: 'Owner grants scoped budget to an agent', parameters: [idParam] },
    },
    '/agents/{id}/budget': {
      get: { tags: ['Agents'], summary: 'Budget snapshot', parameters: [idParam] },
    },
    '/passport/{subjectType}/{subjectId}': {
      get: {
        tags: ['Passport'],
        summary: 'Four proof types, reputation and anchors',
        security: [],
        parameters: [
          { name: 'subjectType', in: 'path', required: true, schema: { type: 'string', enum: ['user', 'agent', 'organization'] } },
          { name: 'subjectId', in: 'path', required: true, schema: { type: 'string' } },
        ],
        responses: { '200': { description: 'Passport' } },
      },
    },
    '/passport/verify': {
      post: {
        tags: ['Passport'],
        summary: 'Verify a credential digest',
        security: [],
        requestBody: jsonBody({
          type: 'object',
          required: ['digest'],
          properties: { digest: { type: 'string' } },
        }),
        responses: { '200': { description: 'Verification result' } },
      },
    },
    '/reputation/{subjectType}/{subjectId}': {
      get: {
        tags: ['Passport'],
        summary: 'Evidence-based reputation summary',
        security: [],
        parameters: [
          { name: 'subjectType', in: 'path', required: true, schema: { type: 'string' } },
          { name: 'subjectId', in: 'path', required: true, schema: { type: 'string' } },
        ],
        responses: { '200': { description: 'Reputation summary' } },
      },
    },
    '/network/nodes': { get: { tags: ['Chain'], summary: 'Universal Node Registry', security: [] } },
    '/network/validators': { get: { tags: ['Chain'], summary: 'Active validators and quorum', security: [] } },
    '/network/checkpoints': { get: { tags: ['Chain'], summary: 'Checkpoint commitments', security: [] } },
    '/network/nodes/apply': {
      post: {
        tags: ['Chain'],
        summary: 'Apply as Level 1–4 node (no mandatory staking)',
        security: [],
        responses: { '202': { description: 'Application sealed into the next block' }, '503': errorResponse },
      },
    },
    '/network/nodes/{id}/approve': {
      post: {
        tags: ['Chain'],
        summary: 'Governance approval for Level 3/4',
        parameters: [idParam],
        responses: { '202': { description: 'Approval queued' }, '403': errorResponse },
      },
    },
    '/chain/stats': { get: { tags: ['Chain'], summary: 'Coinless notary statistics', security: [] } },
    '/chain/blocks': { get: { tags: ['Chain'], summary: 'Blocks', security: [] } },
    '/chain/events': { get: { tags: ['Chain'], summary: 'Anchored lifecycle events', security: [] } },
    '/chain/proof/{eventId}': {
      get: {
        tags: ['Chain'],
        summary: 'Merkle proof for an anchored event',
        security: [],
        parameters: [{ name: 'eventId', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Merkle proof' } },
      },
    },
    '/chain/verify': { post: { tags: ['Chain'], summary: 'Verify an event proof', security: [] } },
    '/public/stats': { get: { tags: ['Chain'], summary: 'Public network metrics (sandbox)', security: [] } },
    '/developer/keys': {
      get: { tags: ['Developer'], summary: 'List API keys' },
      post: { tags: ['Developer'], summary: 'Create an API key (shown once)' },
    },
    '/developer/webhooks': {
      get: { tags: ['Developer'], summary: 'List webhooks' },
      post: { tags: ['Developer'], summary: 'Register a webhook with HMAC secret' },
    },
    '/developer/openapi.json': {
      get: { tags: ['Developer'], summary: 'This document', security: [] },
    },
    '/admin/metrics': {
      get: { tags: ['Admin'], summary: 'Economic metrics with explicit sandbox labelling' },
    },
    '/admin/queue': {
      get: { tags: ['Admin'], summary: 'Disputes, payouts, KYC, skills, manual payments' },
    },
    '/admin/disputes/{id}/resolve': {
      post: { tags: ['Admin'], summary: 'Arbitrate: refund, pay seller or split', parameters: [idParam] },
    },
  },
} as const
