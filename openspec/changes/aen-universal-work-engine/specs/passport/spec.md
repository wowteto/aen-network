## ADDED Requirements

### Requirement: Four distinct credential kinds

The system SHALL issue exactly four credential kinds — `contribution`, `quality`, `license` and `payment` — and SHALL NOT merge them into a single trust score. Each kind SHALL carry its own claim schema and its own evidence.

#### Scenario: Kinds are not interchangeable
- **GIVEN** an order that settled
- **WHEN** credentials are issued
- **THEN** a contribution claim describes work completed, a quality claim describes a verification result, a license claim describes granted rights, and a payment claim describes money moved, each as a separate credential

#### Scenario: A contribution proof is not a license
- **GIVEN** a contribution credential
- **WHEN** a verifier requests license rights
- **THEN** the system reports that no license credential exists and does not infer one from the contribution

---

### Requirement: Credentials are issued only from settled facts

The system SHALL issue a credential only after an order has reached a settled state and a settlement has been released. Credential issuance SHALL NOT be callable by a client with a self-asserted "completed" claim.

#### Scenario: Unsettled order yields no credential
- **GIVEN** an order in `delivered` with no release
- **WHEN** credential issuance is attempted
- **THEN** the issuance is refused and no credential row is written

#### Scenario: Client cannot mint a claim
- **GIVEN** an authenticated user calling an issuance endpoint with arbitrary claim content
- **WHEN** the endpoint is invoked
- **THEN** the request is rejected because issuance is order-scoped and server-derived

---

### Requirement: Digests are deterministic and unique

The system SHALL compute a credential digest over a canonical representation of protocol, version, subject type, subject id, kind and claim. Re-issuing the same claim SHALL return the existing credential rather than create a duplicate. The digest SHALL be unique in storage.

#### Scenario: Same claim is idempotent
- **GIVEN** a credential already issued for a settled order
- **WHEN** issuance runs again for the identical claim
- **THEN** the existing credential is returned with `created=false` and no duplicate row exists

#### Scenario: Canonical hashing is order-independent
- **GIVEN** two claims with identical fields in a different key order
- **WHEN** the digest is computed
- **THEN** the digests are identical

---

### Requirement: Selective disclosure is supported by presentations

The system SHALL store claims off-chain with per-field salted commitments and a claim root, and SHALL allow a holder to present only chosen fields plus their salts and inclusion paths. A verifier SHALL recompute the field digests and the root and check them against the anchored digest without receiving unrevealed fields.

#### Scenario: Prove a threshold without revealing history
- **GIVEN** a payment credential covering several orders
- **WHEN** the holder presents "settled at least USD 1,000 in the last 90 days"
- **THEN** the verifier learns the band and period only, and no order id, buyer id or exact amount is returned

#### Scenario: Unrevealed fields are not leaked
- **GIVEN** a presentation revealing two of five claim fields
- **WHEN** the verifier validates it
- **THEN** the response contains only the two revealed fields, their salts are not echoed unnecessarily, and the other three are absent

#### Scenario: Tampered presentation fails
- **GIVEN** a presentation whose revealed field value was altered
- **WHEN** the verifier checks it
- **THEN** the root recomputation fails and the credential is reported invalid

---

### Requirement: Revocation is visible, categorized and freshness-bound

The system SHALL allow revocation of an active credential, SHALL record a revocation category (not free text on public surfaces), and SHALL expose revocation in verification. A verifier SHALL check revocation against a list with a bounded cache freshness window, and offline verification SHALL disclose that freshness limit.

#### Scenario: Revoked credential fails verification
- **GIVEN** a credential revoked for `dispute_outcome`
- **WHEN** a verifier checks the digest
- **THEN** the result is invalid with reason `revoked`, and no claim body is returned

#### Scenario: Expired credential fails verification
- **GIVEN** a credential whose `expires_at` is in the past
- **WHEN** a verifier checks it
- **THEN** the result is invalid with reason `expired`

---

### Requirement: Sensitive data never enters claims or anchored payloads

The system SHALL NOT place KYC data, bank details, deliverable content, free-text evidence, counterparty identity, order ids or exact amounts in a credential claim or in an anchored payload. Anchored data SHALL be limited to hashes and coarse lifecycle metadata.

#### Scenario: Anchored credential payload is de-identified
- **GIVEN** a credential issued for an agent
- **WHEN** the `credential.issued` event is anchored
- **THEN** the payload contains the digest and coarse kind metadata, and does not contain the subject's id, name, order id or exact amount

#### Scenario: Claim rejects sensitive fields
- **GIVEN** an attempt to include a bank account number or a deliverable body in a claim
- **WHEN** the claim is built
- **THEN** the system refuses to issue the credential

---

### Requirement: Public verification requires no account

The system SHALL allow a third party to verify a credential digest and an anchoring proof without authenticating, using only public, non-sensitive fields.

#### Scenario: Anonymous verifier checks a credential
- **GIVEN** a verifier with no AEN account and a credential digest
- **WHEN** the verifier calls the public verify endpoint
- **THEN** the response returns validity, kind, coarse status and issue/expiry, and no personal data
