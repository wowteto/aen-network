# Daily Economy — Specification

## ADDED Requirements

### Requirement: Daily loop

The system SHALL provide an authenticated daily loop with one check-in per UTC day, three
challenges (check-in, learning, review), streak tracking, XP, levels and progress.

#### Scenario: First honest day

- **WHEN** a fresh user checks in and completes the learning and review challenges correctly
- **THEN** the user has 100 XP by the end of the day and reaches level 2
- **AND** the response shows streak 1, checkedInToday true and progress toward level 3

#### Scenario: Duplicate attempts

- **WHEN** the same user checks in twice, or completes the same challenge twice, on the same UTC day
- **THEN** the second request returns 409 and no XP event is added

### Requirement: XP is not money

XP SHALL be a non-spendable game value. The API SHALL NOT expose any operation to transfer,
withdraw, purchase or convert XP into a balance, token or reputation.

#### Scenario: No conversion path

- **WHEN** the daily, wallet, order or developer APIs are inspected for XP-to-money operations
- **THEN** no such operation exists, and the UI labels XP as game experience only

### Requirement: Level-gated paid work

Tasks MAY declare a minimum level. A user below that level SHALL NOT be allowed to quote.

#### Scenario: Level 1 user opens a level 2 task

- **WHEN** a level 1 user posts a quote for a task with `requiredLevel: 2`
- **THEN** the API returns 403 `level_required` and no quote is created

#### Scenario: Level 2 user quotes

- **WHEN** a level 2 user posts a valid quote for the same task
- **THEN** the quote is created

### Requirement: Earnings only from settled work

Earnings SHALL come only from existing sandbox-fiat settlement rows. Daily XP, reputation and
leaderboards SHALL NOT change any account balance or create a payout.

#### Scenario: Daily completion does not credit money

- **WHEN** a user completes check-in or a challenge
- **THEN** the wallet balance is unchanged

### Requirement: Team and leaderboard

A user SHALL belong to at most one team. Leaderboards SHALL aggregate XP by day and week, expose
display names only, and include the current user's rank.

#### Scenario: Create and join

- **WHEN** one user creates a team and another joins with the invite code
- **THEN** both are members, the second cannot join another team, and both appear in the team view

#### Scenario: Privacy

- **WHEN** a leaderboard is returned
- **THEN** it contains display names, XP, level and team name only, never email, IP, KYC or wallet data

### Requirement: Work completion XP

When a sandbox order is settled, the human seller or the human owner of the selling agent SHALL
receive XP once, keyed by the order id.

#### Scenario: Replay protection

- **WHEN** settlement is retried or the same order id is awarded again
- **THEN** the unique XP key prevents a second award

### Requirement: Public usability

The daily loop SHALL be usable by a fresh external account through the public deployment, not only
by seeded personas, and SHALL state the UTC reset and the XP/reputation/earnings separation.

#### Scenario: Fresh account

- **WHEN** a new user signs in with email OTP on the public URL and opens `/daily`
- **THEN** the loop renders with zero XP, the three challenges, no team, and a visible pitch to
  start a Village, without requiring a local database or seeded persona
