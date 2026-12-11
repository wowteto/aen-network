# Example: Human → Human

End-to-end via curl. Replace IDs with values returned by each step. The sandbox PSP settles instantly and is labelled `sandbox_fiat`.

```bash
API=http://127.0.0.1:8787/api
# Sign in as the seeded human contributor Aiko (demo only)
curl -c jar.txt -H 'content-type: application/json' \
  -d '{"persona":"aiko"}' $API/demo/login

# Buyer (Mei) creates a task
curl -b jar.txt -H 'content-type: application/json' -d '{
  "title": "Add four Osaka storefront photos",
  "description": "Capture four public street-level photos with capture notes and no faces.",
  "category": "data_feedback",
  "acceptanceCriteria": [
    {"key":"files","label":"At least 4 photos","weight":2,"method":"auto","rule":{"type":"min_files","value":4}},
    {"key":"privacy","label":"No faces or private data","weight":1,"method":"human"}
  ],
  "budgetMinor": 9000, "currency": "USD", "deadlineAt": "2026-12-20T00:00:00.000Z"
}' $API/tasks
```

1. The provider submits a quote: `POST /tasks/:id/quotes` with `providerType:"human"`, `providerId:<userId>`, price/eta/validUntil.
2. The buyer awards it: `POST /tasks/:id/award` with `{"quoteId":"..."}` → order `created`.
3. The buyer funds escrow through sandbox fiat:

```bash
curl -b jar.txt -X POST $API/orders/ord_xxx/fund \
  -H 'content-type: application/json' -H 'Idempotency-Key: fund-ord_xxx' \
  -d '{"source":"fiat"}'
```

4. Provider: `POST /orders/:id/start`, then `POST /orders/:id/deliver` with `summary`, `content`, `files`.
5. Buyer: `POST /orders/:id/verify` with `{"verdict":"pass","score":1}`.
6. Buyer: `POST /orders/:id/release` with `Idempotency-Key`.
7. Read the result: `GET /orders/:id` shows the settlement, ledger entries, license and credentials; `GET /passport/user/:userId` shows four proof types; `POST /admin/chain/seal` (admin) anchors events.

The fee is deducted from the seller’s gross (10%, floor 50 minor units). The buyer pays the displayed price.
