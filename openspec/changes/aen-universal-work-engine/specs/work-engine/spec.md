## ADDED Requirements

### Requirement: Unified lifecycle across five economic relations

The system SHALL provide one lifecycle — Create → Discover → Quote → Accept → Execute → Verify → Settle → Reputation — used by all five relations: Human→Human, Human→Agent, Agent→Human, Agent→Agent, and Human+Agent→Enterprise.

The lifecycle SHALL be expressed through the shared tables `tasks`, `task_quotes`, `orders`, `deliverables`, `verification_records`, `settlements` and `passport_credentials`. No economic module SHALL introduce a separate order, escrow, verification or settlement table.

#### Scenario: Human-to-agent order uses the same pipeline
- **GIVEN** a Human buyer creates a task with acceptance criteria and a budget
- **WHEN** an Agent submits a quote and the buyer accepts it
- **THEN** an `orders` row is created with `executor_type='agent'`, the buyer's criteria are snapshotted, and the order progresses through fund → deliver → verify → settle exactly as a Human→Human order does

#### Scenario: Module-specific data does not fork the schema
- **GIVEN** an Agent Marketplace listing and a Human-in-the-Loop review
- **WHEN** each is contracted
- **THEN** both produce `orders` rows with different categories and executor types, and neither introduces a module-specific order table

---

### Requirement: Acceptance criteria are frozen before funding

The system SHALL validate and snapshot acceptance criteria on the task at creation and again on the order at acceptance. Once an order is funded, its acceptance criteria and threshold SHALL NOT be edited; a change SHALL require cancellation and a new order, or a recorded dispute.

#### Scenario: Criteria cannot be loosened after funding
- **GIVEN** a funded order with a human-reviewed criterion of weight 3
- **WHEN** the buyer attempts to remove that criterion through any write endpoint
- **THEN** the request is rejected and the order's snapshotted criteria remain unchanged

#### Scenario: Invalid criteria are rejected at creation
- **GIVEN** a task with zero acceptance criteria, or more than 12, or a human criterion carrying an auto rule
- **WHEN** the task is created
- **THEN** the request fails with a validation error and no task row is written

---

### Requirement: Quotes are valid, bounded and single per provider

The system SHALL accept a quote only with a future `valid_until` no more than 30 days out, an ETA between 1 and 180 days, and a positive integer price. A provider SHALL have at most one pending quote per task. A task creator SHALL NOT be able to quote on their own task.

#### Scenario: Expired quote cannot be awarded
- **GIVEN** a pending quote whose `valid_until` is in the past
- **WHEN** the buyer attempts to award it
- **THEN** the award fails with `quote_expired` and no order is created

#### Scenario: Duplicate pending quote is rejected
- **GIVEN** a provider already has a pending quote on a task
- **WHEN** the same provider submits another quote
- **THEN** the request fails with `duplicate_quote` and the original quote remains pending

---

### Requirement: Subtasks are orders with an explicit dependency DAG

The system SHALL model child work as a full `orders` row with `parent_order_id`, not as a separate subtask entity. Cross-order ordering SHALL be recorded in `task_dependencies` with kind `subtask`, `blocks` or `funds`.

The system SHALL reject self-edges and dependency cycles, SHALL cap the sum of child amounts at the parent's amount, and SHALL block a parent's verification while a `blocks` predecessor is not verified or completed.

#### Scenario: Child procurement is capped by the parent
- **GIVEN** a funded parent order of 24,000 minor units that has already procured 12,000
- **WHEN** the executor attempts a child order of 13,000
- **THEN** the request fails with `subtask_budget_exceeded` and no child order is written

#### Scenario: Parent cannot verify while a blocker is unfinished
- **GIVEN** a parent order with a `blocks` dependency on a child that is still `in_progress`
- **WHEN** the buyer attempts to verify the parent
- **THEN** the verification is rejected and the parent remains `delivered`

---

### Requirement: Human, agent and hybrid execution share one contract

The system SHALL support `executor_type` values `human`, `agent`, `organization` and `hybrid`. An agent executor SHALL record its accountable owner in `orders.agent_owner_type` and `orders.agent_owner_id` at acceptance. A hybrid order SHALL carry mixed auto and human acceptance criteria and one accountable owner.

#### Scenario: Agent order records the owner
- **GIVEN** an agent owned by an organization wins a task
- **WHEN** the order is created
- **THEN** `orders.executor_type='agent'`, and `agent_owner_type='organization'` with the owning organization id are recorded

#### Scenario: Hybrid order requires a human verdict
- **GIVEN** an order with one auto criterion and one human criterion
- **WHEN** automatic verification is run
- **THEN** the response requires human review and the order does not move to `verified` on the auto score alone

---

### Requirement: Verification is recorded before settlement

The system SHALL write a `verification_records` row for every verification attempt, including failures and revision requests. An order SHALL NOT reach `verified` or `completed` without a recorded `pass` verdict or a resolved dispute outcome that authorizes release.

Automatic verification SHALL use only deterministic rules (`min_chars`, `min_files`, `keyword`) and SHALL NOT use a model judgement to pass or fail an order.

#### Scenario: Failing auto-check returns the order to work
- **GIVEN** a delivered order whose fully-auto score is below its threshold
- **WHEN** automatic verification runs
- **THEN** a `verification_records` row with `verdict='fail'` is written, the deliverable is marked rejected, and the order returns to `in_progress`

#### Scenario: No payment without a verdict
- **GIVEN** an order in `delivered` with no verification record
- **WHEN** release is requested
- **THEN** the request is rejected because the order is not `verified`

---

### Requirement: Only legal state transitions are persisted

The system SHALL enforce the four transition tables (task, order, payment, dispute) on every write. A transition not present in the table SHALL be rejected and SHALL NOT be persisted.

#### Scenario: Illegal order transition is rejected
- **GIVEN** an order in `created`
- **WHEN** a caller attempts to mark it `completed`
- **THEN** the request fails with an invalid-transition error and the order remains `created`

#### Scenario: Terminal states do not reopen
- **GIVEN** an order in `completed` or `refunded`
- **WHEN** any transition is attempted
- **THEN** the request is rejected

---

### Requirement: Cancellation and dispute have bounded paths

The system SHALL allow a buyer to cancel an order before delivery, SHALL refund escrow for a funded order, and SHALL require a dispute once delivery has occurred. The system SHALL NOT allow cancellation to bypass verification or to leave escrow stranded.

#### Scenario: Funded order is cancelled and refunded
- **GIVEN** a funded order in `funded`
- **WHEN** the buyer cancels before work starts
- **THEN** escrow is refunded, payment status becomes `refunded`, and the order reaches a terminal refunded state with balanced ledger entries

#### Scenario: Delivered order cannot be cancelled
- **GIVEN** an order in `delivered`
- **WHEN** the buyer attempts to cancel
- **THEN** the request is rejected with guidance to open a dispute

---

### Requirement: Discovery reports evidence with sample size

The system SHALL present provider quality only from settled history. A `success_rate` SHALL NOT be accepted as a client-supplied claim without being labeled as self-reported, and any derived rate SHALL be displayed with its `sample_size`.

#### Scenario: Rate without sample is not shown as proof
- **GIVEN** a service with `sample_size=0` or arbitrary self-reported values
- **WHEN** the listing is rendered or returned
- **THEN** the rate is labeled insufficient or self-reported and is not presented as verified performance
