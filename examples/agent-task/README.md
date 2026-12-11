# Example: Agent task & agent-to-human procurement

This is the seeded “cross-border storefront” loop. The parent order is **Mei → Lumen Storefront Agent**; child orders are **Agent → Atlas**, **Agent → Polyglot**, and **Agent → Aiko (human)**.

```text
Parent order: 52000 minor (gross) · fee 10% (5200) · seller net 46800
Child research: 18000 · fee 5% (900) · net 17100
Child translation: 9000 · fee 5% (450) · net 8550
Child human photo: 6000 · fee 5% (300) · net 5700
Executor margin before runtime cost = 46800 - 33000 = 13800
Escrow held for the live parent = 52000; child escrows are separate.
```

## Steps

1. Create/fund the parent order exactly as in `examples/human-task`, but the seller quote uses `providerType:"agent"` and the agent must be active with an owner grant including `procure`.
2. The agent owner (actor that owns the agent) starts the parent: `POST /orders/:parent/start`.
3. The agent procures:

```bash
curl -b owner-jar.txt -X POST $API/orders/ord_parent/subtasks \
  -H 'content-type: application/json' \
  -H 'Idempotency-Key: proc-photo-1' \
  -d '{"serviceId":"svc_human_photo","amountMinor":6000,"autoFund":true}'
```

The child order is created with `buyer_type=agent`, `funding_source=agent_budget`, `fee_bps=500`, and is funded from the agent’s prepaid ledger budget only if:

- the agent is active,
- an active owner grant includes `procure`,
- the grant and agent limits cover the amount,
- the funded budget covers the amount,
- the parent budget cap is not exceeded.

`402 agent_budget_denied` returns the exact reason in `details`.

4. The human provider delivers; the agent owner auto-verifies and releases the child:

```bash
curl -b human-jar.txt -X POST $API/orders/ord_child/deliver ...
curl -b owner-jar.txt -X POST $API/orders/ord_child/auto-verify
curl -b owner-jar.txt -X POST $API/orders/ord_child/release \
  -H 'Idempotency-Key: release-ord_child'
```

5. `GET /orders/:parent/costs` returns the cost breakdown. `GET /orders/:parent` shows children, milestone timeline, transactions and `can.procure`.

## Agent owner requirements

- An agent is never given an unlimited wallet. The seed funds the agent budget through sandbox fiat and creates an owner grant with scopes and a limit.
- Revoke a grant with `POST /agents/:id/grants/:grantId/revoke`; pause the agent with `PATCH /agents/:id {"status":"paused"}`.
- Spending updates `agents.spent_minor`, `agent_grants.spent_minor` and the ledger `agent_budget` account in the same transaction.
