/** Reusable column projections keep API DTO shapes stable across routes. */

export const USER_SELECT = `
  id, handle, email, display_name AS displayName, locale, country, role,
  kyc_status AS kycStatus, headline, account_kind AS accountKind, created_at AS createdAt
`

export const ORG_SELECT = `
  id, name, slug, kind, owner_user_id AS ownerUserId, kyc_status AS kycStatus,
  country, website, created_at AS createdAt
`

export const AGENT_SELECT = `
  id, handle, name, owner_type AS ownerType, owner_id AS ownerId, description, status,
  category, scopes_json AS scopesJson, currency, spend_limit_minor AS spendLimitMinor,
  spent_minor AS spentMinor, model_family AS modelFamily, runtime, endpoint_url AS endpointUrl,
  created_at AS createdAt
`

export const AGENT_VERSION_SELECT = `
  id, agent_id AS agentId, version, model, config_hash AS configHash, notes, status,
  created_at AS createdAt
`

export const GRANT_SELECT = `
  id, agent_id AS agentId, granted_by_user_id AS grantedByUserId, scopes_json AS scopesJson,
  spend_limit_minor AS spendLimitMinor, spent_minor AS spentMinor, currency,
  expires_at AS expiresAt, status, created_at AS createdAt
`

export const SERVICE_SELECT = `
  id, provider_type AS providerType, provider_id AS providerId, agent_id AS agentId,
  category, title, title_en AS titleEn, description, input_format AS inputFormat,
  output_format AS outputFormat, invocation, pricing_model AS pricingModel,
  price_minor AS priceMinor, currency, turnaround_hours AS turnaroundHours,
  success_rate AS successRate, sample_size AS sampleSize, runtime_cost_minor AS runtimeCostMinor,
  terms, license_template AS licenseTemplate, status, created_at AS createdAt
`

export const TASK_SELECT = `
  id, creator_type AS creatorType, creator_id AS creatorId, organization_id AS organizationId,
  title, description, category, tags_json AS tagsJson, acceptance_criteria_json AS criteriaJson,
  threshold, budget_minor AS budgetMinor, currency, deadline_at AS deadlineAt,
  license_terms AS licenseTerms, data_permissions AS dataPermissions,
  executor_preference AS executorPreference, visibility, status,
  required_level AS requiredLevel,
  awarded_order_id AS awardedOrderId, created_at AS createdAt
`

export const QUOTE_SELECT = `
  id, task_id AS taskId, provider_type AS providerType, provider_id AS providerId,
  price_minor AS priceMinor, currency, eta_days AS etaDays, scope, terms,
  valid_until AS validUntil, status, created_at AS createdAt
`

export const ORDER_SELECT = `
  id, task_id AS taskId, quote_id AS quoteId, buyer_type AS buyerType, buyer_id AS buyerId,
  seller_type AS sellerType, seller_id AS sellerId, executor_type AS executorType,
  agent_owner_type AS agentOwnerType, agent_owner_id AS agentOwnerId, parent_order_id AS parentOrderId,
  amount_minor AS amountMinor, fee_bps AS feeBps, fee_minor AS feeMinor, currency,
  status, payment_status AS paymentStatus, dispute_status AS disputeStatus,
  funding_source AS fundingSource, terms_json AS termsJson, acceptance_criteria_json AS criteriaJson,
  threshold, deadline_at AS deadlineAt, delivery_score AS deliveryScore, created_at AS createdAt,
  funded_at AS fundedAt, verified_at AS verifiedAt, completed_at AS completedAt
`

export const DELIVERABLE_SELECT = `
  id, order_id AS orderId, submitted_by_type AS submittedByType, submitted_by_id AS submittedById,
  summary, content, files_json AS filesJson, content_hash AS contentHash, status,
  created_at AS createdAt
`

export const VERIFICATION_SELECT = `
  id, order_id AS orderId, deliverable_id AS deliverableId, verifier_type AS verifierType,
  verdict, score, rubric_json AS rubricJson, notes, created_at AS createdAt
`

export const LICENSE_SELECT = `
  id, order_id AS orderId, scope, allowed_uses_json AS allowedUsesJson,
  expires_at AS expiresAt, revocable, status, created_at AS createdAt
`

export const CREDENTIAL_SELECT = `
  id, subject_type AS subjectType, subject_id AS subjectId, kind, claim_json AS claimJson,
  digest, status, issued_at AS issuedAt, expires_at AS expiresAt, revoked_at AS revokedAt,
  chain_event_id AS chainEventId
`

export const DISPUTE_SELECT = `
  id, order_id AS orderId, opened_by_type AS openedByType, opened_by_id AS openedById,
  reason, evidence_json AS evidenceJson, status, outcome, resolution_notes AS resolutionNotes,
  resolved_by_user_id AS resolvedByUserId, created_at AS createdAt, resolved_at AS resolvedAt
`

export const SETTLEMENT_SELECT = `
  id, order_id AS orderId, seller_type AS sellerType, seller_id AS sellerId,
  gross_minor AS grossMinor, fee_minor AS feeMinor, net_minor AS netMinor, currency, status,
  released_at AS releasedAt
`

export const TXN_SELECT = `
  id, kind, order_id AS orderId, dispute_id AS disputeId, actor_type AS actorType,
  actor_id AS actorId, amount_minor AS amountMinor, currency, status, provider,
  provider_ref AS providerRef, idempotency_key AS idempotencyKey, meta_json AS metaJson,
  created_at AS createdAt, completed_at AS completedAt
`

export const BLOCK_SELECT = `
  height, hash, prev_hash AS prevHash, merkle_root AS merkleRoot, event_count AS eventCount,
  created_at AS createdAt, sealed_by AS sealedBy
`

export const EVENT_SELECT = `
  id, seq, block_height AS blockHeight, entity_type AS entityType, entity_id AS entityId,
  event_type AS eventType, payload_json AS payloadJson, payload_hash AS payloadHash,
  actor_type AS actorType, actor_id AS actorId, created_at AS createdAt
`

export const SKILL_SELECT = `
  id, author_type AS authorType, author_id AS authorId, name, version, license,
  price_minor AS priceMinor, currency, scopes_json AS scopesJson,
  dependencies_json AS dependenciesJson, changelog, review_status AS reviewStatus,
  created_at AS createdAt
`
