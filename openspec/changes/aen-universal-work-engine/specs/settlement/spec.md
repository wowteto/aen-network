## ADDED Requirements

### Requirement: Money is integer minor units with an explicit currency

The system SHALL represent every monetary value as a non-negative integer in the ISO-4217 minor unit plus a three-letter currency code. Floating-point money SHALL be rejected. Amounts SHALL NOT be summed across currencies.

#### Scenario: Float amount is rejected
- **GIVEN** an API request containing a price of `12.5`
- **WHEN** the order is created
- **THEN** the request fails validation and no monetary row is written

#### Scenario: Cross-currency sum is refused
- **GIVEN** settled orders in USD and EUR
- **WHEN** a report requests a single total
- **THEN** the system returns per-currency totals and does not add them without a dated FX rate

---

### Requirement: Published fee policy is snapshotted per order

The system SHALL charge a platform fee of 1000 basis points by default, 500 basis points when the order has a `parent_order_id`, and a minimum of 50 minor units when the gross is positive. The fee SHALL be deducted from the executor's gross, SHALL NOT exceed the gross, and SHALL be snapshotted on the order at acceptance.

#### Scenario: A2A child pays five percent
- **GIVEN** a child order of 12,000 minor units with a parent order
- **WHEN** the fee is computed
- **THEN** `fee_bps=500`, `fee_minor=600`, and the executor net is 11,400

#### Scenario: Minimum fee binds on a small order
- **GIVEN** a 300 minor order at 1000 basis points
- **WHEN** the fee is computed
- **THEN** the raw fee is 30 but the minimum fee of 50 is charged, leaving a net of 250

#### Scenario: Fee cannot exceed the order
- **GIVEN** a 40 minor order
- **WHEN** the fee is computed
- **THEN** the fee is capped at 40 and the net is 0

#### Scenario: In-flight order is not repriced
- **GIVEN** an accepted order with `fee_bps=1000`
- **WHEN** the platform fee policy changes to 1200 before settlement
- **THEN** the settlement uses the stored 1000 basis points

---

### Requirement: Escrow is funded before execution and released only on authorization

The system SHALL place buyer funds into an escrow account on funding, SHALL refuse settlement when the escrow balance is below the order amount, and SHALL release escrow only when the order is `verified`, no dispute is open, and the actor is the buyer or an authorized admin.

#### Scenario: Unfunded order cannot settle
- **GIVEN** an order in `created`
- **WHEN** release is requested
- **THEN** the request is rejected and no settlement row is written

#### Scenario: Dispute blocks release
- **GIVEN** a verified order with `dispute_status='open'`
- **WHEN** release is requested
- **THEN** the request is rejected and escrow remains held

---

### Requirement: The ledger is double-entry and must balance

The system SHALL record every money movement as a `transactions` row plus `ledger_entries` such that the sum of debits equals the sum of credits equals the transaction amount. The ledger SHALL reject unbalanced, zero or negative postings. Account balances SHALL be derived, not stored.

#### Scenario: Unbalanced posting is rejected
- **GIVEN** a release with a debit of 12,000 and credits totaling 11,900
- **WHEN** the posting is attempted
- **THEN** it fails and no transaction or entry is written

#### Scenario: A completed order leaves a balanced ledger
- **GIVEN** a funded order of 12,000 with a 600 fee
- **WHEN** it is released and paid out
- **THEN** escrow and provider payable return to zero, platform revenue equals 600, and the net across all accounts is zero

---

### Requirement: One settlement per order

The system SHALL enforce at most one `settlements` row per order through a unique constraint and a pre-check. A second release attempt SHALL be rejected or return the existing settlement without posting new money.

#### Scenario: Double release is refused
- **GIVEN** an order that already has a released settlement
- **WHEN** release is requested again
- **THEN** the request fails with `already_settled` and the ledger is unchanged

---

### Requirement: Payouts require eligibility, ownership and KYC

The system SHALL pay out only from a positive `provider_payable` balance, only for a completed and released order with no open dispute, only to the resolved payee, and only when that payee's KYC status is `verified`. For an agent seller, the payee SHALL be the agent's owner; an agent SHALL NOT receive funds directly. The payout SHALL be idempotent and SHALL NOT exceed the balance.

#### Scenario: Agent payout goes to the owner
- **GIVEN** a completed order whose seller is an agent owned by a user
- **WHEN** a payout is requested
- **THEN** the funds are payable to the owning user and the agent cannot redirect them

#### Scenario: Unverified payee is held
- **GIVEN** a completed order whose payee has `kyc_status='unverified'`
- **WHEN** a payout is requested in production mode
- **THEN** the payout is refused and the balance remains in `provider_payable`

#### Scenario: Over-balance payout is refused
- **GIVEN** a payable balance of 500 minor units
- **WHEN** a payout of 900 is requested
- **THEN** the request is rejected

---

### Requirement: Refunds and dispute outcomes reach a terminal state

The system SHALL support the dispute outcomes `buyer_refund`, `seller_paid` and `split`. A buyer-refund SHALL be executable from `funded`, `in_progress`, `delivered` and `verified`, SHALL post a balanced refund, and SHALL move the order to a refunded terminal state in the same transaction.

A split SHALL recompute the fee on the released portion only, refund the remainder, and move the order to `completed` with payment status `partially_refunded`.

#### Scenario: Buyer refund from a delivered order succeeds
- **GIVEN** a delivered order with an open dispute and funded escrow
- **WHEN** an admin resolves the dispute to `buyer_refund`
- **THEN** escrow is refunded, the order reaches `refunded`, and the ledger balances

#### Scenario: Split pays only the released portion
- **GIVEN** an order of 12,000 with an agreed 60/40 split
- **WHEN** the dispute is resolved to `split`
- **THEN** the seller's gross is 7,200, the fee is computed on 7,200, 4,800 is refunded, and payment status is `partially_refunded`

---

### Requirement: The payment provider boundary is fail-closed and sandbox-labeled

The system SHALL access payment providers only through the `PspAdapter` interface. The only enabled adapters in this build SHALL be sandbox and manual, both reporting `mode:'sandbox'`. An unknown or unconfigured provider SHALL NOT silently fall back to sandbox in production.

Every money response SHALL include the provider and a sandbox indicator while the build uses simulated funds.

#### Scenario: Unknown provider does not go live
- **GIVEN** a configuration requesting an unimplemented live provider
- **WHEN** the application starts or a payment is attempted
- **THEN** the request fails closed and no simulated success is returned

#### Scenario: Sandbox payment is labeled
- **GIVEN** a funded order using the sandbox adapter
- **WHEN** the order is read through the API
- **THEN** the response identifies the sandbox provider and does not present the amount as production revenue

---

### Requirement: Money writes are idempotent

The system SHALL require an idempotency key for every money-moving operation (fund, release, refund, payout, manual confirmation). A replay with the same key and request SHALL return the original response without repeating the effect. A reused key with a different request SHALL be rejected.

The idempotency record SHALL be written and completed atomically with the effect, and SHALL expire.

#### Scenario: Retried fund does not double-charge
- **GIVEN** a fund request that succeeded
- **WHEN** the client retries with the same idempotency key and body
- **THEN** the original response is returned and no second payment intent or ledger posting is created

#### Scenario: Key reuse with a different body is rejected
- **GIVEN** an idempotency key used for a 12,000 fund
- **WHEN** it is reused for a 9,000 fund
- **THEN** the request fails with `idempotency_key_reused`
