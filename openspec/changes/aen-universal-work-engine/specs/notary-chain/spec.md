## ADDED Requirements

### Requirement: The notary chain is coinless

The system SHALL operate a notary chain with no native token, no gas token, no mining, no staking and no validator rewards. Relayer writes SHALL be sponsored, and infrastructure fees SHALL settle in fiat off-chain.

#### Scenario: No token is required to anchor
- **GIVEN** a lifecycle event to anchor
- **WHEN** the event is emitted
- **THEN** no token, gas balance or fee payment is required from the business actor

#### Scenario: Chain metadata declares coinless mode
- **GIVEN** a client requesting chain statistics
- **WHEN** the statistics are returned
- **THEN** the response states no native token, no gas token, sponsored writes, and coinless mode

---

### Requirement: Only hashes and lifecycle metadata are anchored

The system SHALL anchor `payload_hash` plus coarse lifecycle metadata (event type, entity type, timestamp, actor class). The system SHALL NOT anchor personal data, deliverable content, claim bodies, bank details or exact monetary amounts.

#### Scenario: Payload body stays off-chain
- **GIVEN** a settlement event with a detailed payload
- **WHEN** the event is sealed into a block
- **THEN** the block contains the payload hash and metadata, and the payload body remains in the restricted business store

#### Scenario: Public surface never returns payloads
- **GIVEN** an unauthenticated request to the public explorer
- **WHEN** it reads an event
- **THEN** the response contains the hash, type, timestamp, block height and Merkle path, and does not contain `payload_json`, party ids or exact amounts

---

### Requirement: Blocks are hash-linked and commit to a Merkle root

The system SHALL seal pending events into blocks ordered by sequence, SHALL compute a Merkle root over the event payload hashes, and SHALL link each block to its predecessor by `prev_hash`. A genesis block SHALL use an all-zero predecessor.

#### Scenario: Tampering breaks the chain
- **GIVEN** a sealed block with a recorded `prev_hash`
- **WHEN** a client recomputes the chain and finds a block whose `prev_hash` does not match its predecessor's hash
- **THEN** the client reports the chain as broken

#### Scenario: Inclusion proof verifies against the root
- **GIVEN** a sealed event and its block Merkle root
- **WHEN** a client verifies the event's inclusion path
- **THEN** the recomputed root equals the stored root

---

### Requirement: Event emission is idempotent

The system SHALL deduplicate events by `(event_type, entity_id, payload_hash)` and SHALL return the existing event on a duplicate emit rather than appending a second row.

#### Scenario: Re-emitting the same fact is a no-op
- **GIVEN** an event already recorded for an order and payload
- **WHEN** the same event is emitted again
- **THEN** the existing event id is returned and the event count does not increase

#### Scenario: A changed payload creates a new event
- **GIVEN** the same entity and event type with a different payload
- **WHEN** it is emitted
- **THEN** a new event is appended because the payload hash differs

---

### Requirement: Sequencing and sealing are serialized and bounded

The system SHALL allocate a unique, gap-free sequence to each event, SHALL seal pending events when a configured threshold is reached, and SHALL permit an explicit seal. Concurrent writes SHALL NOT produce duplicate sequence numbers.

#### Scenario: Concurrent emits get distinct sequences
- **GIVEN** multiple concurrent emits
- **WHEN** they are recorded
- **THEN** each has a distinct sequence number and no unique-constraint failure is surfaced to a caller as a success

#### Scenario: Pending events remain unanchored until sealed
- **GIVEN** events below the seal threshold
- **WHEN** the threshold is not reached
- **THEN** events remain pending with no block height and are reported as pending, not anchored

---

### Requirement: Public verification requires no account and no payload

The system SHALL expose public, unauthenticated read endpoints for chain statistics, blocks, events and proofs. A verifier SHALL be able to check an event's inclusion without credentials and without receiving the payload body.

#### Scenario: Anonymous proof verification
- **GIVEN** a public verifier with an event id
- **WHEN** it requests the event proof
- **THEN** it receives the leaf hash, Merkle path, root and validity, and no payload body

#### Scenario: Client-supplied proof is checked
- **GIVEN** a client supplying a leaf, path and root
- **WHEN** it calls the public verify endpoint
- **THEN** the system returns whether the path is valid without persisting anything

---

### Requirement: Trust assumptions are disclosed and not overstated

The system SHALL describe the notary as a technical, tamper-evident log operated by a single relayer in this build. It SHALL NOT be described as an L1, L2, consensus network, validator set, or legal notarization. Production chain selection SHALL be marked pending.

#### Scenario: Product copy does not claim consensus
- **GIVEN** user-facing text about the chain
- **WHEN** it is reviewed
- **THEN** it states the coinless local notary devnet, single relayer, hash-only anchoring, and pending production chain selection

#### Scenario: Anchoring is not truth
- **GIVEN** an anchored event
- **WHEN** a user interprets "notarized"
- **THEN** the product states that anchoring proves existence and integrity at a time, not the truth or legality of the underlying claim

---

### Requirement: Production anchoring requires an external witness

Before any production trust claim, the system SHALL publish block roots to an external witness or transparency mechanism, SHALL protect the relayer key outside the application repository, and SHALL document the resulting trust model.

#### Scenario: Roots are externally observable
- **GIVEN** a production deployment
- **WHEN** a block is sealed
- **THEN** its root is published outside the operator's control so history rewrite is detectable

#### Scenario: No committed relayer key
- **GIVEN** the repository and configuration
- **WHEN** secrets are inspected
- **THEN** no relayer private key is committed and key management is external
