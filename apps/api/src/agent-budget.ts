import type { Db } from '@aen/database'
import { now } from './db.ts'
import { accountBalance, ensureAccount } from './ledger.ts'

export interface SpendCheck {
  ok: boolean
  reason: string
  agentId: string
  grantId: string | null
  grantRemainingMinor: number
  agentRemainingMinor: number
}

/**
 * An agent never gets unlimited fund access. Spending requires:
 *  an active agent, an active owner grant with the 'procure' scope, unexpired,
 *  grant remaining, agent-wide remaining and currency match.
 */
export function evaluateAgentSpend(
  db: Db,
  agentId: string,
  amountMinor: number,
  currency: string,
  scope = 'procure',
): SpendCheck {
  const agent = db.get<{
    status: string
    currency: string
    spend_limit_minor: number
    spent_minor: number
    owner_type: string
    owner_id: string
  }>('SELECT status, currency, spend_limit_minor, spent_minor, owner_type, owner_id FROM agents WHERE id = ?', agentId)

  if (!agent) {
    return { ok: false, reason: 'Agent not found', agentId, grantId: null, grantRemainingMinor: 0, agentRemainingMinor: 0 }
  }
  if (agent.status !== 'active') {
    return { ok: false, reason: `Agent is ${agent.status}`, agentId, grantId: null, grantRemainingMinor: 0, agentRemainingMinor: 0 }
  }
  if (agent.currency !== currency) {
    return { ok: false, reason: 'Currency mismatch with agent budget', agentId, grantId: null, grantRemainingMinor: 0, agentRemainingMinor: 0 }
  }
  const agentRemaining = agent.spend_limit_minor - agent.spent_minor
  if (amountMinor > agentRemaining) {
    return {
      ok: false,
      reason: 'Exceeds agent spend limit',
      agentId,
      grantId: null,
      grantRemainingMinor: 0,
      agentRemainingMinor: agentRemaining,
    }
  }
  const budgetAccountId = db.get<{ id: string }>(
    `SELECT id FROM accounts WHERE kind = 'agent_budget' AND owner_type = 'agent' AND owner_id = ? AND currency = ?`,
    agentId,
    currency,
  )?.id
  const fundedBalance = budgetAccountId
    ? (db.get<{ balance: number }>(
        `SELECT COALESCE(SUM(CASE WHEN direction = 'credit' THEN amount_minor ELSE -amount_minor END), 0) AS balance
         FROM ledger_entries WHERE account_id = ?`,
        budgetAccountId,
      )?.balance ?? 0)
    : 0
  if (fundedBalance < amountMinor) {
    return {
      ok: false,
      reason: 'Agent budget is not funded to cover this purchase',
      agentId,
      grantId: null,
      grantRemainingMinor: 0,
      agentRemainingMinor: agentRemaining,
    }
  }

  const grants = db.all<{
    id: string
    scopes_json: string
    spend_limit_minor: number
    spent_minor: number
    currency: string
    expires_at: string | null
    status: string
  }>(
    `SELECT id, scopes_json, spend_limit_minor, spent_minor, currency, expires_at, status
     FROM agent_grants WHERE agent_id = ? AND status = 'active' ORDER BY created_at ASC`,
    agentId,
  )

  const candidates = grants.filter((grant) => {
    if (grant.currency !== currency) return false
    if (grant.expires_at && new Date(grant.expires_at).getTime() < Date.now()) return false
    let scopes: string[] = []
    try {
      scopes = JSON.parse(grant.scopes_json) as string[]
    } catch {
      scopes = []
    }
    return scopes.includes(scope) && grant.spend_limit_minor - grant.spent_minor >= amountMinor
  })

  if (candidates.length === 0) {
    return {
      ok: false,
      reason: `No active owner grant allows '${scope}' for this amount`,
      agentId,
      grantId: null,
      grantRemainingMinor: 0,
      agentRemainingMinor: agentRemaining,
    }
  }

  const chosen = candidates[0]!
  return {
    ok: true,
    reason: 'Within agent and owner grant limits',
    agentId,
    grantId: chosen.id,
    grantRemainingMinor: chosen.spend_limit_minor - chosen.spent_minor,
    agentRemainingMinor: agentRemaining,
  }
}

export function agentBudgetSnapshot(db: Db, agentId: string) {
  const agent = db.get<{
    currency: string
    spendLimitMinor: number
    spentMinor: number
    status: string
  }>(
    `SELECT currency, spend_limit_minor AS spendLimitMinor, spent_minor AS spentMinor, status FROM agents WHERE id = ?`,
    agentId,
  )
  if (!agent) return null
  const accountId = ensureAccount(db, 'agent_budget', 'agent', agentId, agent.currency)
  const ledgerRemaining = accountBalance(db, accountId)
  const grants = db.all<{
    id: string
    scopes: string
    spendLimitMinor: number
    spentMinor: number
    currency: string
    expiresAt: string | null
    status: string
  }>(
    `SELECT id, scopes_json AS scopes, spend_limit_minor AS spendLimitMinor, spent_minor AS spentMinor,
            currency, expires_at AS expiresAt, status FROM agent_grants WHERE agent_id = ? ORDER BY created_at DESC`,
    agentId,
  )
  return {
    agentId,
    status: agent.status,
    currency: agent.currency,
    spendLimitMinor: agent.spendLimitMinor,
    spentMinor: agent.spentMinor,
    remainingMinor: agent.spendLimitMinor - agent.spentMinor,
    ledgerBudgetBalanceMinor: ledgerRemaining,
    grants,
  }
}

export function expireGrants(db: Db): number {
  return db.run(
    `UPDATE agent_grants SET status = 'expired' WHERE status = 'active' AND expires_at IS NOT NULL AND expires_at < ?`,
    now(),
  ).changes
}
