# AEN 5.1 — Database Schema Reference

**Deliverable:** D3
**Canonical source (dev):** `packages/database/migrations/001_init.sql` (SQLite, 32 tables)
**Runtime migration runner:** `packages/database/src/migrate.ts` → creates `schema_migrations`
**Production target:** PostgreSQL. Canonical production DDL now exists at `packages/database/postgres/schema.sql` (added 2026-12-11); the dev/test runtime is still SQLite-only, with no Postgres driver or Drizzle mapping yet. See §7 for the parity plan.
**Date:** 2026-12-11

> **中文摘要**
> 本文件逐表记录 `001_init.sql` 中真实存在的 32 张表：主键、外键、唯一约束、索引与保留策略。
> 金额一律为整数最小货币单位，JSON 以 TEXT 存储，枚举以 CHECK 约束表达，时间以 ISO-8601 文本存储。
> 子任务**不建独立表**：用 `orders.parent_order_id` 表达包含关系、用 `task_dependencies` 表达 DAG 依赖，从而复用同一套验收、结算与手续费归属。
> 链上只存哈希与生命周期事件；敏感数据、交付内容与身份信息不进入 `chain_events` 的公开面。
> PostgreSQL 生产 DDL 尚未落地，本文给出类型映射、`rowid` 兼容性等具体差异清单。
> 保留期是**策略建议**，数据库当前没有 TTL/清理作业，不能声称已自动执行。

---

## 1. Sources of truth

| Concern | Location | Status |
|---|---|---|
| Schema (dev/test) | `packages/database/migrations/001_init.sql` | Present, authoritative |
| Migration tracking | `schema_migrations(version, applied_at)` created by `migrate()` | Present |
| SQLite access layer | `packages/database/src/db.ts` (`Db` over `node:sqlite`) | Present |
| Production DDL | `packages/database/postgres/schema.sql` | Present (canonical Postgres DDL; not yet parity-tested) |
| Drizzle schema | — | Not present; runtime uses explicit parameterised SQL |
| Seed/reset | `apps/api/scripts/seed.ts`, `scripts/reset.ts` | Present |

**Rule:** SQLite remains the runtime schema contract until the Postgres DDL is parity-tested. Do not describe the system as "running on PostgreSQL".

---

## 2. Conventions

| Convention | Rule | Consequence |
|---|---|---|
| IDs | `TEXT` primary keys with prefixes from `ID_PREFIX` (`usr`, `org`, `agt`, `tsk`, `ord`, `txn`, `cred`, `evt`, …) | Debuggable, collision-resistant; not sortable by time |
| Money | `INTEGER` minor units + separate `currency` column | No floats anywhere; must sum per currency only |
| Enums | `TEXT` + `CHECK (... IN (...))` | Portable to Postgres CHECK; **not** DB enum types |
| JSON | `TEXT` columns named `*_json`, parsed in `mappers.ts` | No JSON queries/indexes; invalid JSON can be stored by raw SQL |
| Time | ISO-8601 UTC `TEXT`, written by the app (`now()`) | No DB default/trigger; clock is the app's |
| Booleans | `INTEGER` 0/1 (`revocable`) | `bool()` helper maps 1/true/'1' |
| Polymorphic refs | `*_type` + `*_id` with **no FK** (`creator`, `buyer`, `seller`, `provider`, `subject`, `owner`) | Referential integrity is code-enforced only |
| Soft references | Some columns intentionally omit FK to avoid cycles (`orders.task_id` is nullable; `tasks.awarded_order_id`; `transactions.dispute_id`; `agents.owner_id`) | Orphans possible under raw SQL |
| Currency | Uppercase 3-letter codes (`SETTLEMENT_CURRENCIES`: USD, EUR, CNY, JPY, SGD, GBP) | No FX table; mixing currencies in one sum is invalid |
| Deletion | Mostly `ON DELETE CASCADE` from parent business objects; financial rows should be archived, not deleted | Deleting an order cascades deliverables/verifications/licenses/settlements |

### 2.1 Entity-relationship overview (grouped)

```mermaid
erDiagram
  users ||--o{ sessions : "has"
  users ||--o{ api_keys : "owns"
  users ||--o{ organizations : "owns"
  users ||--o{ org_members : "joins"
  organizations ||--o{ org_members : "has"
  users ||--o{ agents : "owns (owner_type=user)"
  organizations ||--o{ agents : "owns (owner_type=organization)"
  agents ||--o{ agent_versions : "has"
  agents ||--o{ agent_grants : "granted"
  agents ||--o{ services : "lists"
  tasks ||--o{ task_quotes : "receives"
  tasks ||--o{ orders : "awarded as"
  task_quotes ||--o| orders : "accepted into"
  orders ||--o{ orders : "parent_order_id"
  orders ||--o{ deliverables : "has"
  orders ||--o{ verification_records : "verified by"
  orders ||--o{ licenses : "grants"
  orders ||--o| settlements : "settles once"
  orders ||--o{ disputes : "may open"
  orders ||--o{ payment_intents : "funded by"
  orders ||--o{ transactions : "posts"
  transactions ||--o{ ledger_entries : "balanced by"
  accounts ||--o{ ledger_entries : "affected"
  chain_blocks ||--o{ chain_events : "seals"
  chain_events ||--o| passport_credentials : "anchors"
  passport_credentials }o--|| reputation_events : "subject evidence"
  webhook_endpoints ||--o{ webhook_deliveries : "delivers"
```

> Note: `passport_credentials → chain_events` is a real FK; the `reputation_events` relationship is logical (shared subject, not a FK).

### 2.2 Dependency DAG (subtasks)

```mermaid
flowchart LR
  P["ord_parent<br/>buyer=org<br/>fee 10%"] -->|"parent_order_id"| C1["ord_child A<br/>executor=agent B<br/>fee 5%"]
  P -->|"parent_order_id"| C2["ord_qa<br/>executor=human<br/>fee 10%"]
  C1 -->|"task_dependencies kind=blocks<br/>(dependent → prerequisite)"| C2
  C2 -->|"must pass before parent acceptance"| P
```

The graph is a DAG by intent. **SQL does not enforce acyclicity**; code must reject cycles on insert (see §5.4).

---

## 3. Table reference

Legend: **PK** primary key · **FK** foreign key · **UQ** unique · **IX** index · **Ret.** retention class (§6).

### 3.1 Identity and access

#### `users`
| Item | Detail |
|---|---|
| Purpose | Human account; the only authenticating principal. |
| Columns | `id, handle, email, display_name, locale(zh default), country, role(member|admin), kyc_status(unverified|pending|verified), headline, created_at, updated_at` |
| PK | `id` |
| UQ | `handle`, `email` (email is stored lowercased by `auth.ts`) |
| FK | none |
| IX | implicit UQ only |
| Check | `role`, `kyc_status` |
| Ret. | PII-ACCOUNT |

#### `sessions`
| Item | Detail |
|---|---|
| Purpose | DB-backed login session; token stored hashed. |
| Columns | `id, user_id, token_hash, expires_at, created_at, user_agent` |
| PK | `id` |
| FK | `user_id → users(id) ON DELETE CASCADE` |
| UQ | `token_hash` |
| IX | lookup by `token_hash` (unique index) |
| Ret. | AUTH-SHORT (expire 7d; purge after expiry + 30d) |

#### `login_codes`
| Item | Detail |
|---|---|
| Purpose | Email OTP challenge. |
| Columns | `id, email, code_hash, expires_at, used_at, attempts(default 0), created_at` |
| PK | `id` |
| FK | none |
| UQ | none (an email can have many codes; previous unused codes are invalidated on request) |
| IX | none |
| Ret. | AUTH-SHORT (TTL 10 min + purge) |
| Note | `code_hash = sha256(id + ":" + code)` over a 6-digit space. Offline brute-forceable if the DB leaks — see threat model T14. |

#### `organizations`
| Item | Detail |
|---|---|
| Purpose | Legal/economic entity; owner is a user. |
| Columns | `id, name, slug, kind(buyer|provider|both), owner_user_id, kyc_status, country, website, created_at` |
| PK | `id` |
| FK | `owner_user_id → users(id)` (no cascade) |
| UQ | `slug` |
| IX | implicit UQ |
| Ret. | PII-ACCOUNT |

#### `org_members`
| Item | Detail |
|---|---|
| Purpose | Membership and role in an org. |
| Columns | `org_id, user_id, role(owner|admin|member), created_at` |
| PK | `(org_id, user_id)` |
| FK | `org_id → organizations ON DELETE CASCADE`; `user_id → users ON DELETE CASCADE` |
| UQ | composite PK |
| Ret. | PII-ACCOUNT |

#### `agents`
| Item | Detail |
|---|---|
| Purpose | A registered agent (operator) owned by a user or org. |
| Columns | `id, handle, name, owner_type(user|organization), owner_id, description, status(active|paused|suspended), category, scopes_json, currency, spend_limit_minor, spent_minor, model_family, runtime, endpoint_url, created_at, updated_at` |
| PK | `id` |
| FK | **none** for `owner_id` (polymorphic); enforced in `actorOwnsParty` |
| UQ | `handle` |
| IX | `idx_agents_owner(owner_type, owner_id)`, `idx_agents_status(status)` |
| Ret. | ACCOUNT |

#### `agent_versions`
| Item | Detail |
|---|---|
| Purpose | Immutable-ish version record for an agent config (`config_hash`). |
| Columns | `id, agent_id, version, model, config_hash, notes, status(draft|live|retired), created_at` |
| PK | `id` |
| FK | `agent_id → agents ON DELETE CASCADE` |
| UQ | `(agent_id, version)` |
| Ret. | ACCOUNT |

#### `agent_grants`
| Item | Detail |
|---|---|
| Purpose | Owner-issued spend/scope authority for an agent (the operator's mandate). |
| Columns | `id, agent_id, granted_by_user_id, scopes_json, spend_limit_minor, spent_minor, currency, expires_at, status(active|revoked|expired), created_at` |
| PK | `id` |
| FK | `agent_id → agents ON DELETE CASCADE`; `granted_by_user_id → users` (nullable) |
| UQ | none |
| IX | `idx_grants_agent(agent_id, status)` |
| Ret. | AUDIT-730 |
| Note | No FK guarantee that `granted_by_user_id` owns the agent; enforced in code. |

#### `api_keys`
| Item | Detail |
|---|---|
| Purpose | Developer key, hashed, scoped, revocable. |
| Columns | `id, user_id, org_id, label, key_hash, scopes_json, created_at, last_used_at, revoked_at` |
| PK | `id` |
| FK | `user_id → users ON DELETE CASCADE`; `org_id → organizations` (nullable) |
| UQ | `key_hash` |
| Ret. | AUTH-SHORT (revoked keys retained 90d for audit) |

### 3.2 Catalog: services and skills

#### `services`
| Item | Detail |
|---|---|
| Purpose | A sellable listing by a human/agent/org; the discovery unit. |
| Columns | `id, provider_type(human|agent|organization), provider_id, agent_id, category, title, title_en, description, input_format, output_format, invocation, pricing_model(fixed|hourly|per_unit|quote), price_minor, currency, turnaround_hours, success_rate, sample_size, runtime_cost_minor, terms, license_template, status(draft|active|paused), created_at, updated_at` |
| PK | `id` |
| FK | `agent_id → agents` (nullable) |
| UQ | none |
| IX | `idx_services_provider(provider_type, provider_id)`, `idx_services_category(category, status)` |
| Ret. | CATALOG (soft-delete/pause preferred over hard delete) |
| Note | `success_rate`/`sample_size` are denormalized; must be recomputed from settled orders and always shown with sample size. |

#### `skills`
| Item | Detail |
|---|---|
| Purpose | Versioned, licensed skill package (data + terms; not executed by AEN in MVP). |
| Columns | `id, author_type(human|agent|organization), author_id, name, version, license, price_minor, currency, scopes_json, dependencies_json, changelog, review_status(draft|reviewed|blocked), created_at, updated_at` |
| PK | `id` |
| FK | none (polymorphic author) |
| UQ | `(author_type, author_id, name, version)` |
| Ret. | CATALOG |

### 3.3 Work engine

#### `tasks`
| Item | Detail |
|---|---|
| Purpose | The demand side: a described outcome with acceptance and budget. |
| Columns | `id, creator_type(user|agent|organization), creator_id, organization_id, title, description, category, tags_json, acceptance_criteria_json(NOT NULL), threshold(default 0.8), budget_minor, currency, deadline_at, license_terms, data_permissions, executor_preference(human|agent|hybrid|any), visibility(public|invited), status(draft|open|quoting|awarded|closed|cancelled|expired), awarded_order_id, created_at, updated_at` |
| PK | `id` |
| FK | `organization_id → organizations` (nullable) |
| UQ | none |
| IX | `idx_tasks_status(status, created_at DESC)`, `idx_tasks_category(category, status)`, `idx_tasks_creator(creator_type, creator_id)` |
| Ret. | WORK-365 (anonymize after retention; keep aggregate) |
| Note | `awarded_order_id` has no FK (cycle avoidance with `orders.task_id`). |

#### `task_quotes`
| Item | Detail |
|---|---|
| Purpose | A provider's offer; validity-bounded. |
| Columns | `id, task_id, provider_type(human|agent|organization), provider_id, price_minor, currency, eta_days, scope, terms, valid_until, status(pending|accepted|rejected|withdrawn|expired), created_at` |
| PK | `id` |
| FK | `task_id → tasks ON DELETE CASCADE` |
| UQ | none (a provider may submit multiple quotes; a partial unique on `(task_id, provider_type, provider_id)` where pending is **recommended**, not present) |
| IX | `idx_quotes_task(task_id, status)` |
| Ret. | WORK-365 |

#### `orders`
| Item | Detail |
|---|---|
| Purpose | **The contract.** The single most important table. |
| Columns | see full list below |
| PK | `id` |
| FK | `task_id → tasks` (nullable); `quote_id → task_quotes` (nullable); `parent_order_id → orders` (self, nullable) |
| UQ | none on the row; `settlements.order_id` is the one-settlement guard |
| IX | `idx_orders_buyer(buyer_type, buyer_id, created_at DESC)`, `idx_orders_seller(seller_type, seller_id, created_at DESC)`, `idx_orders_parent(parent_order_id)`, `idx_orders_status(status, created_at DESC)`, `idx_orders_task(task_id)` |
| Ret. | FIN-730+ (financial record; do not hard-delete settled orders) |

Columns: `buyer_type, buyer_id, seller_type, seller_id, executor_type(human|agent|organization|hybrid), agent_owner_type, agent_owner_id, amount_minor, fee_bps, fee_minor, currency, status(created|funded|in_progress|delivered|verified|completed|cancelled|refunded), payment_status(unpaid|funded|released|refunded|partially_refunded), dispute_status(none|open|reviewing|resolved), funding_source(fiat|agent_budget|org_credit), terms_json, acceptance_criteria_json(NOT NULL), threshold(default 0.8), deadline_at, delivery_score, created_at, updated_at, funded_at, verified_at, completed_at`.

Invariants to enforce (not all present as DB checks):
- `fee_minor <= amount_minor` (no DB check)
- `fee_minor = round(amount_minor * fee_bps / 10000)` with the min-fee/cap rule (code only)
- `status='completed'` ⇒ `completed_at NOT NULL` (code only)
- `agent_owner_type` populated when `executor_type='agent'` (code only)

#### `task_dependencies`
| Item | Detail |
|---|---|
| Purpose | DAG edges between orders (subtask/blocks/funds). |
| Columns | `id, from_order_id, to_order_id, kind(subtask|blocks|funds), created_at` |
| PK | `id` |
| FK | both → `orders ON DELETE CASCADE` |
| UQ | `(from_order_id, to_order_id, kind)` |
| IX | implicit UQ |
| Ret. | FIN-730 |
| Note | **No self-loop check, no cycle check.** Direction semantics are documented in §5.3 and must be enforced by code. |

#### `deliverables`
| Item | Detail |
|---|---|
| Purpose | Submission (possibly multiple per order, including revisions). |
| Columns | `id, order_id, submitted_by_type, submitted_by_id, summary, content(default ''), files_json, content_hash(NOT NULL), status(submitted|revision_requested|accepted|rejected), created_at` |
| PK | `id` |
| FK | `order_id → orders ON DELETE CASCADE` |
| UQ | none (multiple submissions allowed) |
| IX | `idx_deliverables_order(order_id, created_at DESC)` |
| Ret. | CONTENT-365 (raw content/files purged; hash + metadata retained) |

#### `verification_records`
| Item | Detail |
|---|---|
| Purpose | The verdict that gates money. |
| Columns | `id, order_id, deliverable_id, verifier_type(auto|human|agent_admin), verdict(pass|fail|needs_revision), score, rubric_json(default '[]'), notes, created_at` |
| PK | `id` |
| FK | `order_id → orders ON DELETE CASCADE`; `deliverable_id → deliverables` (nullable) |
| UQ | none (multiple verdicts allowed; latest by `created_at` is authoritative) |
| IX | `idx_verifications_order(order_id)` |
| Ret. | AUDIT-730 |
| Note | No unique constraint means "latest verdict wins" must be a code rule, and two contradictory verdicts could both exist. Add an explicit `is_current` or enforce in query. |

#### `licenses`
| Item | Detail |
|---|---|
| Purpose | Rights granted with a settled delivery. |
| Columns | `id, order_id, scope, allowed_uses_json, expires_at, revocable(default 1), status(active|revoked|expired), created_at` |
| PK | `id` |
| FK | `order_id → orders ON DELETE CASCADE` |
| UQ | none (intentional: multiple scopes per order) |
| Ret. | AUDIT-730 (keep license metadata after content purge) |

### 3.4 Money

#### `accounts`
| Item | Detail |
|---|---|
| Purpose | Chart of accounts for double-entry. |
| Columns | `id, kind(psp_clearing|escrow|provider_payable|platform_revenue|agent_budget|user_cash), owner_type(platform|user|agent|organization|order), owner_id, currency, created_at` |
| PK | `id` |
| FK | none (polymorphic owner) |
| UQ | `(kind, owner_type, owner_id, currency)` — idempotent account creation |
| Ret. | FIN-730+ |

#### `payment_intents`
| Item | Detail |
|---|---|
| Purpose | One PSP intent per funding attempt. |
| Columns | `id, order_id, payer_type, payer_id, amount_minor, currency, provider, provider_ref, status(requires_confirmation|processing|succeeded|failed|refunded), idempotency_key, created_at, confirmed_at, failure_reason` |
| PK | `id` |
| FK | `order_id → orders ON DELETE CASCADE` |
| UQ | `idempotency_key` |
| IX | `idx_pi_order(order_id, status)` |
| Ret. | FIN-730+ |

#### `transactions`
| Item | Detail |
|---|---|
| Purpose | Money event anchor (fund/release/refund/fee/payout/adjustment/agent_spend). |
| Columns | `id, kind, order_id, dispute_id, actor_type, actor_id, amount_minor, currency, status(pending|succeeded|failed|reversed), provider(default 'ledger'), provider_ref, idempotency_key, meta_json, created_at, completed_at` |
| PK | `id` |
| FK | `order_id → orders` (nullable) |
| UQ | `idempotency_key` |
| IX | `idx_txn_order(order_id)` |
| Ret. | FIN-730+ |
| Note | `dispute_id` has **no FK** (avoids circular dependency); `status='reversed'` exists but reversal posting is not modelled yet. |

#### `ledger_entries`
| Item | Detail |
|---|---|
| Purpose | Immutable double-entry lines. |
| Columns | `id, txn_id, account_id, direction(debit|credit), amount_minor, memo, created_at` |
| PK | `id` |
| FK | `txn_id → transactions ON DELETE CASCADE`; `account_id → accounts` |
| UQ | none |
| IX | `idx_ledger_account(account_id)`, `idx_ledger_txn(txn_id)` |
| Ret. | FIN-730+ (append-only; never update) |
| Note | No DB check `amount_minor > 0`; enforced in `postTransaction`. |

#### `settlements`
| Item | Detail |
|---|---|
| Purpose | One row per settled order: the split. |
| Columns | `id, order_id, seller_type, seller_id, gross_minor, fee_minor, net_minor, currency, status(pending|released|refunded), released_at(NOT NULL)` |
| PK | `id` |
| FK | `order_id → orders`, **`UNIQUE(order_id)`** |
| UQ | `order_id` |
| Ret. | FIN-730+ |
| Note | `released_at NOT NULL` even for `status='refunded'` is awkward; treat it as "effective at". No `fee_bps` stored (recover from the order snapshot). No CHECK `gross = fee + net`. |

### 3.5 Trust and disputes

#### `disputes`
| Item | Detail |
|---|---|
| Purpose | A contested order. |
| Columns | `id, order_id, opened_by_type, opened_by_id, reason, evidence_json, status(open|reviewing|resolved), outcome(buyer_refund|seller_paid|split), resolution_notes, resolved_by_user_id, created_at, resolved_at` |
| PK | `id` |
| FK | `order_id → orders ON DELETE CASCADE` |
| UQ | none (multiple disputes possible over time; a partial unique open-per-order is recommended) |
| IX | `idx_disputes_status(status, created_at)` |
| Ret. | AUDIT-730 |

#### `reputation_events`
| Item | Detail |
|---|---|
| Purpose | Append-only evidence trail feeding a derived score. |
| Columns | `id, subject_type(user|agent|organization), subject_id, order_id, kind, weight(default 1), meta_json, created_at` |
| PK | `id` |
| FK | `order_id → orders` (nullable) |
| UQ | none — duplicates possible; dedupe by `(subject, order, kind)` is **not enforced** |
| IX | `idx_reputation_subject(subject_type, subject_id)` |
| Ret. | AUDIT-730 |

#### `passport_credentials`
| Item | Detail |
|---|---|
| Purpose | One of four portable proofs, digest-addressed. |
| Columns | `id, subject_type(user|agent|organization), subject_id, kind(contribution|quality|license|payment), claim_json, digest, status(active|revoked|expired), issued_at, expires_at, revoked_at, chain_event_id` |
| PK | `id` |
| FK | `chain_event_id → chain_events(id)` (nullable) |
| UQ | `digest` |
| IX | `idx_passport_subject(subject_type, subject_id, kind)` |
| Ret. | CREDENTIAL (active while valid; digest retained after revocation; claim purged per PII policy) |

### 3.6 Notary chain

#### `chain_blocks`
| Item | Detail |
|---|---|
| Purpose | Sealed batch of events. |
| Columns | `height(INTEGER), hash, prev_hash, merkle_root, event_count, created_at, sealed_by(default 'relayer')` |
| PK | `height` |
| UQ | `hash` |
| FK | none (genesis `prev_hash` = 64 zeros; linkage by hash, not FK) |
| Ret. | PUBLIC-PERMANENT (hashes only) |

#### `chain_events`
| Item | Detail |
|---|---|
| Purpose | Append-only notarization record; pending until sealed. |
| Columns | `id, seq, block_height, entity_type, entity_id, event_type, payload_json, payload_hash, actor_type, actor_id, created_at` |
| PK | `id` |
| FK | `block_height → chain_blocks(height)` (nullable = pending) |
| UQ | `seq`; `(event_type, entity_id, payload_hash)` — idempotent emit |
| IX | `idx_chain_events_entity(entity_type, entity_id)`, `idx_chain_events_block(block_height)`, `idx_chain_events_type(event_type, created_at DESC)` |
| Ret. | PUBLIC-PERMANENT for `payload_hash` + metadata; `payload_json` is a **local mirror**, restricted, and must never be exposed publicly |
| Note | `seq` allocation is `MAX(seq)+1` without a lock — concurrent emits can collide on the unique constraint. |

### 3.7 Operations

#### `audit_logs`
| Item | Detail |
|---|---|
| Purpose | Who did what, with before/after. |
| Columns | `id, actor_type, actor_id, action, entity_type, entity_id, summary, before_json, after_json, ip, created_at` |
| PK | `id` |
| IX | `idx_audit_entity(entity_type, entity_id, created_at DESC)`, `idx_audit_actor(actor_id, created_at DESC)` |
| Ret. | AUDIT-730 |

#### `webhook_endpoints`
| Item | Detail |
|---|---|
| Purpose | Developer callback registration. |
| Columns | `id, owner_user_id, url, secret, events_json, status(active|disabled), created_at` |
| PK | `id` |
| FK | `owner_user_id → users ON DELETE CASCADE` |
| UQ | `(owner_user_id, url)` |
| Ret. | AUTH-SHORT |

#### `webhook_deliveries`
| Item | Detail |
|---|---|
| Purpose | Delivery attempts and outcomes. |
| Columns | `id, endpoint_id, event_id, status(pending|delivered|failed), attempts, response_code, last_error, created_at, delivered_at` |
| PK | `id` |
| FK | `endpoint_id → webhook_endpoints ON DELETE CASCADE` |
| UQ | none (`event_id` dedupe is not enforced; needed for at-least-once delivery) |
| IX | `idx_webhook_deliveries_endpoint(endpoint_id, status)` |
| Ret. | OPS-90 |

#### `idempotency_keys`
| Item | Detail |
|---|---|
| Purpose | Replay protection for money writes. |
| Columns | `key, scope, request_hash, response_json, status(in_progress|completed), created_at` |
| PK | `(key, scope)` |
| UQ | composite PK |
| Ret. | OPS-24H/7D (no purge job exists) |
| Note | No TTL column; cleanup must be a scheduled job keyed on `created_at`. |

#### `schema_migrations`
| Item | Detail |
|---|---|
| Purpose | Applied migration versions. |
| Columns | `version(INTEGER PK), applied_at` |
| PK | `version` |
| Note | Created by `migrate()`, not part of `001_init.sql`. |

---

## 4. Index and constraint summary

| Table | Unique constraints | Secondary indexes |
|---|---|---|
| users | handle, email | — |
| sessions | token_hash | — |
| organizations | slug | — |
| org_members | (org_id,user_id) | — |
| agents | handle | (owner_type,owner_id), (status) |
| agent_versions | (agent_id,version) | — |
| agent_grants | — | (agent_id,status) |
| services | — | (provider_type,provider_id), (category,status) |
| skills | (author_type,author_id,name,version) | — |
| tasks | — | (status,created_at DESC), (category,status), (creator_type,creator_id) |
| task_quotes | — | (task_id,status) |
| orders | — | (buyer_type,buyer_id,created DESC), (seller_type,seller_id,created DESC), (parent_order_id), (status,created DESC), (task_id) |
| task_dependencies | (from,to,kind) | — |
| deliverables | — | (order_id,created DESC) |
| verification_records | — | (order_id) |
| licenses | — | — |
| accounts | (kind,owner_type,owner_id,currency) | — |
| payment_intents | idempotency_key | (order_id,status) |
| transactions | idempotency_key | (order_id) |
| ledger_entries | — | (account_id), (txn_id) |
| settlements | order_id | — |
| disputes | — | (status,created_at) |
| reputation_events | — | (subject_type,subject_id) |
| passport_credentials | digest | (subject_type,subject_id,kind) |
| chain_blocks | hash | — |
| chain_events | seq, (event_type,entity_id,payload_hash) | (entity_type,entity_id), (block_height), (event_type,created DESC) |
| audit_logs | — | (entity_type,entity_id,created DESC), (actor_id,created DESC) |
| api_keys | key_hash | — |
| webhook_endpoints | (owner_user_id,url) | — |
| webhook_deliveries | — | (endpoint_id,status) |
| idempotency_keys | (key,scope) | — |

---

## 5. Why subtasks are `orders.parent_order_id` + `task_dependencies`

There is **no `subtasks` table**, by design.

### 5.1 The problem with a duplicate subtasks table

A `subtasks` table would duplicate the order shape: buyer/seller, amount, fee, status, deadline, acceptance criteria, deliverable, verification, settlement, dispute, license, credential. Every one of those would need a parallel column set and a parallel state machine. The predictable outcomes are:

- Two places to enforce "verification before money" and "no double settlement".
- A subtask that is paid outside the platform ledger.
- Two fee policies (parent vs child) with no snapshot discipline.
- Reporting that must join two heterogeneous shapes to compute GMV, refund rate and take rate.

### 5.2 The chosen model

- **Hierarchy:** `orders.parent_order_id` is a self-FK. A child order is a real order: it has its own buyer (`agent` or `agent`'s owner), seller, amount, fee snapshot (5% when parent is present), acceptance snapshot, deliverable, verification and settlement.
- **Dependencies:** `task_dependencies(from_order_id, to_order_id, kind)` expresses the DAG among sibling/child orders. Kinds: `subtask`, `blocks`, `funds`.
- **Why both:** hierarchy answers "whose work is this part of?" (accounting, fee, liability). Dependencies answer "what must finish first?" (scheduling, acceptance gating). Collapsing them into one field loses one of those questions.

### 5.3 Direction semantics (must be documented in code)

| Kind | `from_order_id` | `to_order_id` | Implemented? | Meaning |
|---|---|---|---|---|
| `subtask` | parent | child | **Yes** (`createSubtask`) | `to` is the procured child of `from`. **Note:** this is the inverse of the natural "from is a subtask of to" reading; the code is authoritative but the naming is a hazard. |
| `blocks` | dependent | prerequisite | No | Reserved for acceptance gating; direction must be fixed before use. |
| `funds` | source | destination | No | Reserved for budget flow; direction intentionally opposite to `blocks`. |

Because `subtask` currently stores parent→child while `blocks` would store dependent→prerequisite, the table's direction is **kind-dependent and not self-describing**. Treat raw rows as unsafe: use named helpers (`addSubtask(parent, child)`, `addBlocker(dependent, prerequisite)`, `addFunding(source, destination)`) and never expose raw inserts. Do not describe the table as "from depends on to" without qualifying the kind.

### 5.4 Required code invariants (not enforced by SQL)

1. **No self edge:** `from_order_id != to_order_id`.
2. **No cycle:** reject if adding an edge would reach `from` from `to`.
3. **Same family:** both orders must belong to the same root (follow `parent_order_id` up) unless kind='funds'.
4. **Currency match** for `funds`.
5. **Parent acceptance gate:** a parent cannot move to `verified` while a `blocks` predecessor is not `verified/completed`.
6. **Fee attribution:** child orders carry `fee_bps=500` only when `parent_order_id` is non-null; a subtask linked only by `task_dependencies` does not get the A2A rate (document this).

### 5.5 Reporting consequence

Because children are orders, GMV can double-count (parent amount includes child spend). The metrics spec resolves this with **External GMV** (buyer external to the network) vs **Network Volume** (funded by `agent_budget`), never summed. That distinction is only possible because children are first-class orders with `funding_source`.

---

## 6. Data classification and retention

Retention classes are **policy targets**, not enforced behaviour. No TTL job, archive job, or purge job exists in the repo.

| Class | Applies to | Target retention | On expiry |
|---|---|---|---|
| `PII-ACCOUNT` | users, organizations, org_members | Account life + 30d after deletion request (legal exceptions may override) | Soft-delete/pseudonymize; keep financial joins by id |
| `AUTH-SHORT` | sessions, login_codes, api_keys, webhook_endpoints | 7d sessions, 10min OTP, revoked keys 90d | Hard delete |
| `CONTENT-365` | deliverables (+ object storage files) | 365d after order close (`DATA_RETENTION.deliverablesDays`) | Purge raw content/files; retain `content_hash`, order link, verdict |
| `WORK-365` | tasks, task_quotes, services, skills | 365d after close / listing removal | Anonymize free text; keep ids/timestamps for aggregates |
| `FIN-730+` | orders, settlements, transactions, ledger_entries, payment_intents, accounts, disputes, task_dependencies | ≥730d audit (`DATA_RETENTION.auditDays`); financial-record law may require longer | Archive to cold storage; never delete ledger rows |
| `AUDIT-730` | audit_logs, verification_records, licenses, reputation_events, agent_grants | 730d | Archive; keep hashes/ids |
| `CREDENTIAL` | passport_credentials | Active + 90d after revoke/expiry; digest permanent if anchored | Purge `claim_json`; keep `digest`/status |
| `PUBLIC-PERMANENT` | chain_blocks, chain_events (`payload_hash`, metadata) | Indefinite (append-only) | Cannot delete a hash; `payload_json` is restricted and may be purged |
| `OPS-90` | webhook_deliveries | 90d | Hard delete |
| `OPS-24H/7D` | idempotency_keys | 24h–7d | Purge by `created_at` |

**Sensitive data rules:** KYC documents, payout bank details, ID numbers, deliverable content and free-text evidence are **never** written to `passport_credentials.claim_json` and **never** anchored. `chain_events.payload_json` must be treated as business-DB data, not public chain data, even though it lives next to the hash.

---

## 7. PostgreSQL production target

### 7.1 Status

`packages/database/postgres/schema.sql` now exists with the full 32-table parity DDL (BIGINT money, JSONB, TIMESTAMPTZ, check constraints, indexes, retention note). The repository still has **no Postgres driver and no Drizzle schema**, and the test suite runs only against SQLite (`node:sqlite`). Therefore production is **not** PostgreSQL-ready until a driver, adapter and parity tests are added. Do not describe the system as "running on PostgreSQL" today.

### 7.2 Type mapping checklist

| SQLite | PostgreSQL | Notes |
|---|---|---|
| `TEXT PRIMARY KEY` | `text PRIMARY KEY` | Same |
| `TEXT` timestamps | `timestamptz` | Convert app ISO strings at the boundary; prefer `now()` server-side in PG |
| `INTEGER` money | `bigint` | Avoid int4 overflow on aggregates; `numeric` also acceptable |
| `REAL` (`threshold`, `score`, `success_rate`) | `double precision` or `numeric(6,4)` | Use `numeric` for scores if exactness matters |
| `INTEGER` boolean (`revocable`) | `boolean` | Map in repository layer |
| `*_json TEXT` | `jsonb` | Enables validation and indexing; migrate with `TEXT::jsonb` |
| `CHECK (... IN (...))` | same `CHECK` | Prefer CHECK over PG enum types for migration simplicity |
| `ON DELETE CASCADE` | same | Preserve financial-row protections with `RESTRICT` where appropriate |
| `height INTEGER PRIMARY KEY` | `bigint GENERATED ALWAYS AS IDENTITY` or app-assigned | Block height must be monotonic |
| Partial unique (recommended, absent) | `CREATE UNIQUE INDEX ... WHERE ...` | e.g. one open dispute per order |

### 7.3 SQLite-specific code that will break on Postgres

| Location | Issue | Fix |
|---|---|---|
| `apps/api/src/ledger.ts` `transactionEntries()` | `ORDER BY le.rowid ASC` | Postgres has no `rowid`; order by `created_at, id` or add a sequence |
| `packages/database/src/db.ts` | `node:sqlite` `DatabaseSync`, `PRAGMA foreign_keys`, `BEGIN IMMEDIATE` | Needs a Postgres adapter + transaction API; `BEGIN IMMEDIATE` has no equivalent |
| `migrate.ts` | Reads `.sql` files and `db.exec` | Reusable, but migration dialect differs (SQLite DDL is mostly portable; index syntax is too) |
| `emitEvent` | `SELECT COALESCE(MAX(seq),0)+1` | Use `nextval`/identity or `SELECT ... FOR UPDATE` in PG |
| `idempotency.ts` | Relies on PK violation for dedupe | Same in PG, but must catch `23505` and translate to 409 |
| `ON CONFLICT(kind, owner_type, owner_id, currency) DO NOTHING` | Valid in both | Keep |
| `db.tx()` | `BEGIN IMMEDIATE` | Use `BEGIN` + proper isolation; consider `SERIALIZABLE` for money |

### 7.4 Parity test requirement

Before claiming PostgreSQL support:

1. Apply `schema.sql` to a clean PG instance.
2. Run the same integration tests against both engines (order lifecycle, ledger balance, idempotency, chain seal).
3. Assert identical constraint violation codes/behaviour for: duplicate settlement, duplicate chain event, duplicate idempotency key, duplicate account.
4. Assert money sums identical for a 100-order fixture.
5. Assert no `rowid`, no `PRAGMA`, no SQLite-only function appears in shared code.

### 7.5 Migration policy

- Numbered files `NNN_description.sql`, applied once, tracked in `schema_migrations`.
- **Expand → migrate → contract** for breaking changes; never edit an applied migration.
- Every new money/state column needs: default, backfill, constraint, and a rollback note.
- Destructive changes (dropping financial columns) require an archive step and an explicit sign-off.

---

## 8. Schema gaps and recommended amendments

| # | Gap | Impact | Recommended change |
|---|---|---|---|
| S1 | No `environment` (`sandbox|production`) on orders/transactions/settlements | Sandbox rows can pollute production KPIs | `002_add_environment.sql`: column + default `'sandbox'` + index |
| S2 | No `CHECK (gross = fee + net)` on settlements | Corrupt split possible via raw SQL | Add CHECK; backfill verify |
| S3 | No `CHECK (fee_minor <= amount_minor)` on orders | Fee > order possible | Add CHECK |
| S4 | `verification_records` allows multiple contradictory current verdicts | Ambiguous settlement gate | Add `is_current` boolean + partial unique, or a `latest_verification_id` on orders |
| S5 | `disputes` allows many open disputes per order | Confusing state | Partial unique `WHERE status IN ('open','reviewing')` |
| S6 | `task_dependencies` has no cycle/self check | Invalid DAG | Enforce in service; optional trigger |
| S7 | `reputation_events` allows duplicate `(subject, order, kind)` | Score inflation | Partial unique or upsert semantics |
| S8 | No `min_order_minor` guard | Min fee can consume the whole order | Validation rule in service (policy), documented in fee model |
| S9 | `chain_events.seq` race | 500s / seq gaps | Lock or counter table |
| S10 | `agents.owner_id`, `orders.agent_owner_id`, `services.provider_id`, `skills.author_id`, `passport.subject_id` have no FK | Orphans | Code-level ownership checks + periodic integrity job |
| S11 | `idempotency_keys` no TTL | Table growth | `expires_at` + purge job |
| S12 | `webhook_deliveries` no unique `(endpoint_id,event_id)` | Duplicate notifications | Add unique or dedupe in dispatcher |
| S13 | `licenses` no unique per (order, scope) | Duplicate license rows | Optional unique |
| S14 | `payment_intents` lacks `partially_refunded` state | Refund modelling mismatch with `orders.payment_status` | Align enums |
| S15 | `transactions.status='reversed'` without reversal link | Ambiguous audit | Add `reverses_txn_id` self-FK |
| S16 | Ad-hoc ID prefixes not in `ID_PREFIX`: `dep` (task_dependencies), `evd` (dispute evidence), and `acc` reused for `ledger_entries` ids | Inconsistent identifiers; `acc` collides conceptually with `accounts` | Add prefixes to `ids.ts`; use `led` for ledger entries |
| S17 | `createSubtask` hardcodes `threshold=0.8` instead of inheriting/accepting a threshold | Child acceptance may not match the procurement intent | Pass threshold from input or inherit parent's; validate 0–1 |
| S18 | `settlements` has no index on `(seller_type, seller_id)` | `reputationSummary` paid-volume query scans | Add index in migration `002` |
| S19 | `passport_credentials` has no `order_id`; order id exists only inside `claim_json` | Credential coverage per order is not computable in SQL | Add nullable `order_id` FK in migration `002` |
| S20 | `agent_grants.granted_by_user_id` not constrained to the agent's owner | A member could grant spend to an agent they do not own if a route forgets to check | Enforce in service (currently `assertPartyOwner` covers routes) |

---

## 9. Query and access patterns (for index validation)

| Query | Table(s) | Index used |
|---|---|---|
| Marketplace browse by category | services | `idx_services_category` |
| My tasks by status | tasks | `idx_tasks_status` + client filter on creator |
| Quotes for a task | task_quotes | `idx_quotes_task` |
| Buyer order history | orders | `idx_orders_buyer` |
| Seller earnings | settlements | no index on `(seller_type,seller_id)` — **add** |
| Order's ledger | transactions | `idx_txn_order` |
| Account balance | ledger_entries | `idx_ledger_account` |
| Pending events to seal | chain_events | `idx_chain_events_block` is on `block_height`; a partial index `WHERE block_height IS NULL` is better |
| Event by entity | chain_events | `idx_chain_events_entity` |
| Credentials for subject | passport_credentials | `idx_passport_subject` |
| Audit for entity | audit_logs | `idx_audit_entity` |

**Missing index:** `settlements(seller_type, seller_id)` is used by `reputation.ts` for paid-volume aggregates and would table-scan at scale. Recommend adding it in migration `002`.

---

*End of schema reference. Every table listed exists in `001_init.sql`; nothing here is aspirational except the explicitly marked "recommended" amendments.*
