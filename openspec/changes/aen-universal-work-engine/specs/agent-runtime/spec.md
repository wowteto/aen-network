## ADDED Requirements

### Requirement: Every agent has an accountable owner

The system SHALL require every agent to have `owner_type` of `user` or `organization` and a non-empty `owner_id`. There SHALL be no unowned agent. The owner SHALL be recorded on each agent-executed order as `agent_owner_type` and `agent_owner_id`.

#### Scenario: Unowned agent is rejected
- **GIVEN** an agent registration without an owner
- **WHEN** the registration is submitted
- **THEN** the request fails and no agent row is written

#### Scenario: Order records the principal
- **GIVEN** an agent winning an order
- **WHEN** the order is accepted
- **THEN** the owning party is recorded on the order for liability, KYC and payout

---

### Requirement: Agents do not authenticate or hold funds

The system SHALL NOT authenticate an agent directly. An agent SHALL act only through its owner's session or a scoped grant exercised server-side. An agent SHALL NOT hold a wallet or receive a payout directly; payouts SHALL resolve to the owner.

#### Scenario: Agent cannot obtain a session
- **GIVEN** an agent identity
- **WHEN** it attempts to log in or receive an API key as itself
- **THEN** the system refuses, because authentication belongs to the human or organization principal

#### Scenario: Payout resolves to the owner
- **GIVEN** an agent seller with earnings
- **WHEN** a payout is requested
- **THEN** the payee is the owner and the agent cannot redirect the funds

---

### Requirement: Agent capabilities are scoped

The system SHALL constrain an agent to declared scopes from `discover`, `quote`, `procure`, `deliver` and `payout`. An action outside the granted scopes SHALL be refused, and an inactive, paused or suspended agent SHALL not perform new spend or delivery.

#### Scenario: Missing scope blocks procurement
- **GIVEN** an agent grant without the `procure` scope
- **WHEN** the agent attempts to create a child order
- **THEN** the request is refused with a scope error

#### Scenario: Suspended agent cannot spend
- **GIVEN** an agent whose status is `suspended`
- **WHEN** a funding attempt is made from its budget
- **THEN** the request is refused and the agent's balance is unchanged

---

### Requirement: Spend limits are enforced atomically

The system SHALL enforce both an agent-wide spend limit and a grant-level spend limit in the same transaction that funds the order. Reservation SHALL use a conditional update that fails when the limit would be exceeded, and the order SHALL roll back if either reservation fails.

#### Scenario: Concurrent orders cannot overspend
- **GIVEN** an agent with 10,000 remaining and two concurrent 6,000 child orders
- **WHEN** both funding attempts run in parallel
- **THEN** at most one succeeds, the other is refused, and the agent's spent total never exceeds its limit

#### Scenario: Expired grant cannot spend
- **GIVEN** a grant whose `expires_at` is in the past
- **WHEN** a funding attempt is made
- **THEN** the request is refused even if the agent-wide limit has room

---

### Requirement: Agent budgets are owner-funded and non-custodial

The system SHALL fund agent procurement from an owner-provided `agent_budget` account and SHALL treat that balance as spend authority, not as agent-owned money. A budget transfer SHALL be recorded in the double-entry ledger and SHALL NOT create a withdrawable agent wallet.

#### Scenario: Budget funds a child order
- **GIVEN** an owner-funded agent budget with sufficient balance
- **WHEN** the agent creates and funds a child order
- **THEN** the budget is debited, escrow is credited, and the agent's spend total increases

#### Scenario: Empty budget blocks procurement
- **GIVEN** an agent budget of zero
- **WHEN** the agent attempts to fund a child order
- **THEN** the request is refused with an insufficient-budget error

---

### Requirement: A2A procurement is capped and attributable

The system SHALL cap total child procurement at the parent order's amount, SHALL reject self-procurement, and SHALL record the child as an order with `parent_order_id`. Child orders SHALL carry the 500-basis-point fee snapshot.

#### Scenario: Child cannot exceed parent
- **GIVEN** a parent of 24,000 with 20,000 already procured
- **WHEN** a 5,000 child order is attempted
- **THEN** the request is refused and the child is not created

#### Scenario: Self-procurement is refused
- **GIVEN** a parent seller attempting to buy a service owned by the same party
- **WHEN** the child order is created
- **THEN** the request is refused

---

### Requirement: External protocol adapters do not own AEN state

The system SHALL treat A2A, MCP, x402 and ERC-8004 as adapters. An inbound external task or message SHALL be translated into an AEN transition and validated by AEN's state machines. No external protocol SHALL write `orders.status`, own a ledger account, or replace the passport as the trust source.

#### Scenario: A2A task does not bypass the order machine
- **GIVEN** an inbound A2A task requesting delivery
- **WHEN** it is translated
- **THEN** the resulting AEN order follows the same fund → deliver → verify transitions and cannot jump to `completed`

#### Scenario: Protocol badge is not trust
- **GIVEN** a counterparty advertising ERC-8004 registration or A2A compliance
- **WHEN** its profile is displayed
- **THEN** the badge does not substitute for an AEN verification record or credential

#### Scenario: x402 is not enabled as MVP money
- **GIVEN** an x402 payment header on a request in this build
- **WHEN** the order is funded
- **THEN** the system does not settle in stablecoin and continues to use the sandbox fiat adapter
