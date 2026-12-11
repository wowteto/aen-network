# Node Network — Delta Spec

## ADDED Requirements

### Requirement: Open participation without mandatory staking
The network SHALL allow humans, agents, developers and organizations to register nodes without purchasing a token, locking capital or accepting inflation rewards.

#### Scenario: Citizen joins without a bond
- **WHEN** a person applies as a Level 1 Citizen Node
- **THEN** the node becomes active on the next finalized block
- **AND** no token or fiat bond is required
- **AND** the node receives no block reward

#### Scenario: No capital-based governance
- **WHEN** a participant holds more fiat or bonds than another participant
- **THEN** that alone does not grant additional validator votes or governance power

### Requirement: Tiered permissions
The network SHALL model four logical node levels with distinct permissions: Citizen, Service, Validator, Infrastructure.

#### Scenario: Service node cannot sign blocks
- **WHEN** a Level 2 Service Node is active
- **THEN** it may deliver paid work and submit events
- **AND** its key is not accepted as a block signature

#### Scenario: Validator requires approval and a public key
- **WHEN** a Level 3 Validator application is submitted without a public key
- **THEN** the application is rejected
- **AND** a valid application remains `applied` until governance approval
- **AND** it becomes an active validator only after the approving block is finalized

### Requirement: Optional fiat performance bond
The network SHALL support an optional fiat performance bond for high-risk roles; ordinary participants MUST NOT be required to post one.

#### Scenario: Bond is a commitment, not a token
- **WHEN** a node declares a bond
- **THEN** the amount, ISO-4217 currency and reference hash are recorded
- **AND** no token is minted, transferred or staked
- **AND** the bond cannot be used to purchase reputation or validator status

#### Scenario: Citizen never needs a bond
- **WHEN** a human provides data, verification or real-world checks as a Citizen Node
- **THEN** the network does not require a bond to accept the contribution

### Requirement: Quorum-based validator finality
The chain SHALL finalize blocks only with signatures from an active validator quorum of `ceil(2/3 * validators)`.

#### Scenario: Under-quorum block is rejected
- **WHEN** a block carries fewer signatures than the quorum
- **THEN** all nodes reject it
- **AND** it is not applied to chain state

#### Scenario: Validator set change affects quorum
- **WHEN** governance approves an additional active validator
- **THEN** the validator set hash changes on the next block
- **AND** the required quorum is recomputed
- **AND** the approval flow warns that adding validators too quickly can stall liveness

### Requirement: Node registry is chain-derived and auditable
Node applications, approvals, suspensions and bonds SHALL be transactions in finalized blocks, and the registry SHALL be reconstructed from those blocks.

#### Scenario: Registry survives node restart
- **WHEN** a node restarts and replays finalized blocks
- **THEN** the same node levels and statuses are reconstructed
- **AND** no external mutable database is required to trust the registry

#### Scenario: Public read
- **WHEN** an unauthenticated client requests the node registry or validator set
- **THEN** it receives the active levels, statuses, validator IDs and quorum
- **AND** no private key material is returned
