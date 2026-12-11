# AEN SDK

TypeScript client for the AEN Universal Work Engine. No dependencies.

```ts
import { AenClient } from '@aen/sdk'

const aen = new AenClient({ baseUrl: 'http://127.0.0.1:8787/api', sessionCookie: 'aen_session=…' })

const task = await aen.createTask({
  title: 'Review 40 product strings',
  description: 'Review the German translation before publishing.',
  category: 'human_service',
  acceptanceCriteria: [
    { key: 'notes', label: 'Review notes', weight: 1, method: 'auto', rule: { type: 'min_chars', value: 20 } },
  ],
  budgetMinor: 6000,
  currency: 'USD',
  deadlineAt: '2026-12-20T00:00:00.000Z',
})

const order = await aen.fundOrder('ord_…', 'fund-ord_…', 'fiat')
await aen.deliverOrder(order.id, { summary: 'Reviewed', content: '40 strings reviewed with notes.' })
await aen.verifyOrder(order.id, { verdict: 'pass', score: 1 })
const settled = await aen.releaseOrder(order.id, 'release-ord_…')
```

- Use `apiKey` for server-to-server calls (`aen_sk_…`), or `sessionCookie` for a signed-in browser session.
- Money operations accept an explicit idempotency key; retrying is safe, changing the body with the same key fails.
- The client does not hold private keys or sign chain transactions. The notary chain is read/verify only from the client.
- Errors throw `AenApiError` with `status`, `code`, `message`, `details`.

The SDK is not published to npm in this repository; it is a workspace package (`@aen/sdk`).
