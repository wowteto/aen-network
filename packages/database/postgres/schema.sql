-- AEN Universal Work Engine — production PostgreSQL schema (v5.1)
-- Money is BIGINT minor units. Timestamps are TIMESTAMPTZ (UTC). JSON is JSONB.
-- Sandbox and production must run in separate databases until an `environment` column is added.
-- Raw sensitive data never goes on-chain. Chain tables store hashes and event metadata only.

BEGIN;

CREATE TABLE IF NOT EXISTS schema_migrations (
  version INTEGER PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  handle TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  locale TEXT NOT NULL DEFAULT 'zh',
  country CHAR(2),
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('member','admin')),
  kyc_status TEXT NOT NULL DEFAULT 'unverified' CHECK (kyc_status IN ('unverified','pending','verified')),
  headline TEXT,
  account_kind TEXT NOT NULL DEFAULT 'email' CHECK (account_kind IN ('email','guest')),
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  user_agent TEXT
);
CREATE INDEX sessions_user ON sessions(user_id);

CREATE TABLE login_codes (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  attempts INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX login_codes_email ON login_codes(email, created_at DESC);

CREATE TABLE organizations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL CHECK (kind IN ('buyer','provider','both')),
  owner_user_id TEXT NOT NULL REFERENCES users(id),
  kyc_status TEXT NOT NULL DEFAULT 'unverified' CHECK (kyc_status IN ('unverified','pending','verified')),
  country CHAR(2),
  website TEXT,
  created_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE org_members (
  org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner','admin','member')),
  created_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (org_id, user_id)
);

CREATE TABLE agents (
  id TEXT PRIMARY KEY,
  handle TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  owner_type TEXT NOT NULL CHECK (owner_type IN ('user','organization')),
  owner_id TEXT NOT NULL,
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused','suspended')),
  category TEXT NOT NULL,
  scopes_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  currency CHAR(3) NOT NULL DEFAULT 'USD',
  spend_limit_minor BIGINT NOT NULL DEFAULT 0 CHECK (spend_limit_minor >= 0),
  spent_minor BIGINT NOT NULL DEFAULT 0 CHECK (spent_minor >= 0),
  model_family TEXT,
  runtime TEXT,
  endpoint_url TEXT,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX agents_owner ON agents(owner_type, owner_id);
CREATE INDEX agents_status ON agents(status);

CREATE TABLE agent_versions (
  id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
  version TEXT NOT NULL,
  model TEXT NOT NULL,
  config_hash TEXT NOT NULL,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'live' CHECK (status IN ('draft','live','retired')),
  created_at TIMESTAMPTZ NOT NULL,
  UNIQUE (agent_id, version)
);

CREATE TABLE agent_grants (
  id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
  granted_by_user_id TEXT REFERENCES users(id),
  scopes_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  spend_limit_minor BIGINT NOT NULL DEFAULT 0 CHECK (spend_limit_minor >= 0),
  spent_minor BIGINT NOT NULL DEFAULT 0 CHECK (spent_minor >= 0),
  currency CHAR(3) NOT NULL DEFAULT 'USD',
  expires_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','revoked','expired')),
  created_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX grants_agent ON agent_grants(agent_id, status);

CREATE TABLE services (
  id TEXT PRIMARY KEY,
  provider_type TEXT NOT NULL CHECK (provider_type IN ('human','agent','organization')),
  provider_id TEXT NOT NULL,
  agent_id TEXT REFERENCES agents(id),
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  title_en TEXT,
  description TEXT NOT NULL,
  input_format TEXT,
  output_format TEXT,
  invocation TEXT,
  pricing_model TEXT NOT NULL CHECK (pricing_model IN ('fixed','hourly','per_unit','quote')),
  price_minor BIGINT NOT NULL DEFAULT 0 CHECK (price_minor >= 0),
  currency CHAR(3) NOT NULL,
  turnaround_hours INTEGER,
  success_rate REAL,
  sample_size INTEGER NOT NULL DEFAULT 0,
  runtime_cost_minor BIGINT NOT NULL DEFAULT 0,
  terms TEXT,
  license_template TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('draft','active','paused')),
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX services_provider ON services(provider_type, provider_id);
CREATE INDEX services_category ON services(category, status);

CREATE TABLE skills (
  id TEXT PRIMARY KEY,
  author_type TEXT NOT NULL CHECK (author_type IN ('human','agent','organization')),
  author_id TEXT NOT NULL,
  name TEXT NOT NULL,
  version TEXT NOT NULL,
  license TEXT NOT NULL,
  price_minor BIGINT NOT NULL DEFAULT 0,
  currency CHAR(3) NOT NULL,
  scopes_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  dependencies_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  changelog TEXT,
  review_status TEXT NOT NULL DEFAULT 'draft' CHECK (review_status IN ('draft','reviewed','blocked')),
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  UNIQUE (author_type, author_id, name, version)
);

CREATE TABLE tasks (
  id TEXT PRIMARY KEY,
  creator_type TEXT NOT NULL CHECK (creator_type IN ('user','agent','organization')),
  creator_id TEXT NOT NULL,
  organization_id TEXT REFERENCES organizations(id),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL,
  tags_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  acceptance_criteria_json JSONB NOT NULL,
  threshold REAL NOT NULL DEFAULT 0.8 CHECK (threshold >= 0 AND threshold <= 1),
  budget_minor BIGINT NOT NULL CHECK (budget_minor > 0),
  currency CHAR(3) NOT NULL,
  deadline_at TIMESTAMPTZ NOT NULL,
  license_terms TEXT,
  data_permissions TEXT,
  executor_preference TEXT NOT NULL DEFAULT 'any' CHECK (executor_preference IN ('human','agent','hybrid','any')),
  visibility TEXT NOT NULL DEFAULT 'public' CHECK (visibility IN ('public','invited')),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('draft','open','quoting','awarded','closed','cancelled','expired')),
  required_level INTEGER NOT NULL DEFAULT 0 CHECK (required_level >= 0),
  awarded_order_id TEXT,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX tasks_status ON tasks(status, created_at DESC);
CREATE INDEX tasks_category ON tasks(category, status);
CREATE INDEX tasks_creator ON tasks(creator_type, creator_id);

CREATE TABLE task_quotes (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  provider_type TEXT NOT NULL CHECK (provider_type IN ('human','agent','organization')),
  provider_id TEXT NOT NULL,
  price_minor BIGINT NOT NULL CHECK (price_minor > 0),
  currency CHAR(3) NOT NULL,
  eta_days INTEGER NOT NULL CHECK (eta_days BETWEEN 1 AND 180),
  scope TEXT,
  terms TEXT,
  valid_until TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','rejected','withdrawn','expired')),
  created_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX quotes_task ON task_quotes(task_id, status);

CREATE TABLE orders (
  id TEXT PRIMARY KEY,
  task_id TEXT REFERENCES tasks(id),
  quote_id TEXT REFERENCES task_quotes(id),
  buyer_type TEXT NOT NULL CHECK (buyer_type IN ('user','agent','organization')),
  buyer_id TEXT NOT NULL,
  seller_type TEXT NOT NULL CHECK (seller_type IN ('user','agent','organization')),
  seller_id TEXT NOT NULL,
  executor_type TEXT NOT NULL CHECK (executor_type IN ('human','agent','organization','hybrid')),
  agent_owner_type TEXT CHECK (agent_owner_type IN ('user','organization')),
  agent_owner_id TEXT,
  parent_order_id TEXT REFERENCES orders(id),
  amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
  fee_bps INTEGER NOT NULL CHECK (fee_bps BETWEEN 0 AND 5000),
  fee_minor BIGINT NOT NULL CHECK (fee_minor >= 0 AND fee_minor <= amount_minor),
  currency CHAR(3) NOT NULL,
  status TEXT NOT NULL DEFAULT 'created' CHECK (status IN ('created','funded','in_progress','delivered','verified','completed','cancelled','refunded')),
  payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid','funded','released','refunded','partially_refunded')),
  dispute_status TEXT NOT NULL DEFAULT 'none' CHECK (dispute_status IN ('none','open','reviewing','resolved')),
  funding_source TEXT NOT NULL DEFAULT 'fiat' CHECK (funding_source IN ('fiat','agent_budget','org_credit')),
  terms_json JSONB,
  acceptance_criteria_json JSONB NOT NULL,
  threshold REAL NOT NULL DEFAULT 0.8,
  deadline_at TIMESTAMPTZ NOT NULL,
  delivery_score REAL,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  funded_at TIMESTAMPTZ,
  verified_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  CHECK (fee_minor = LEAST(amount_minor, GREATEST(ROUND(amount_minor * fee_bps / 10000.0)::BIGINT, 0)))
);
CREATE INDEX orders_buyer ON orders(buyer_type, buyer_id, created_at DESC);
CREATE INDEX orders_seller ON orders(seller_type, seller_id, created_at DESC);
CREATE INDEX orders_parent ON orders(parent_order_id);
CREATE INDEX orders_status ON orders(status, created_at DESC);
CREATE INDEX orders_task ON orders(task_id);

CREATE TABLE task_dependencies (
  id TEXT PRIMARY KEY,
  from_order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  to_order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'subtask' CHECK (kind IN ('subtask','blocks','funds')),
  created_at TIMESTAMPTZ NOT NULL,
  UNIQUE (from_order_id, to_order_id, kind),
  CHECK (from_order_id <> to_order_id)
);

CREATE TABLE deliverables (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  submitted_by_type TEXT NOT NULL,
  submitted_by_id TEXT NOT NULL,
  summary TEXT NOT NULL,
  content TEXT NOT NULL DEFAULT '',
  files_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  content_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','revision_requested','accepted','rejected')),
  created_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX deliverables_order ON deliverables(order_id, created_at DESC);

CREATE TABLE verification_records (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  deliverable_id TEXT REFERENCES deliverables(id),
  verifier_type TEXT NOT NULL CHECK (verifier_type IN ('auto','human','agent_admin')),
  verdict TEXT NOT NULL CHECK (verdict IN ('pass','fail','needs_revision')),
  score REAL,
  rubric_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX verifications_order ON verification_records(order_id);

CREATE TABLE licenses (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  scope TEXT NOT NULL,
  allowed_uses_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  expires_at TIMESTAMPTZ,
  revocable BOOLEAN NOT NULL DEFAULT TRUE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','revoked','expired')),
  created_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE chain_blocks (
  height BIGINT PRIMARY KEY,
  hash TEXT NOT NULL UNIQUE,
  prev_hash TEXT NOT NULL,
  merkle_root TEXT NOT NULL,
  event_count INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  sealed_by TEXT NOT NULL DEFAULT 'relayer'
);

CREATE TABLE chain_events (
  id TEXT PRIMARY KEY,
  seq BIGINT GENERATED ALWAYS AS IDENTITY UNIQUE,
  block_height BIGINT REFERENCES chain_blocks(height),
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  payload_json JSONB NOT NULL,
  payload_hash TEXT NOT NULL,
  actor_type TEXT,
  actor_id TEXT,
  created_at TIMESTAMPTZ NOT NULL,
  UNIQUE (event_type, entity_id, payload_hash)
);
CREATE INDEX chain_events_entity ON chain_events(entity_type, entity_id);
CREATE INDEX chain_events_block ON chain_events(block_height);
CREATE INDEX chain_events_type ON chain_events(event_type, created_at DESC);

CREATE TABLE accounts (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('psp_clearing','escrow','provider_payable','platform_revenue','agent_budget','user_cash')),
  owner_type TEXT NOT NULL CHECK (owner_type IN ('platform','user','agent','organization','order')),
  owner_id TEXT NOT NULL,
  currency CHAR(3) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  UNIQUE (kind, owner_type, owner_id, currency)
);

CREATE TABLE payment_intents (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  payer_type TEXT NOT NULL,
  payer_id TEXT NOT NULL,
  amount_minor BIGINT NOT NULL,
  currency CHAR(3) NOT NULL,
  provider TEXT NOT NULL,
  provider_ref TEXT,
  status TEXT NOT NULL DEFAULT 'requires_confirmation' CHECK (status IN ('requires_confirmation','processing','succeeded','failed','refunded')),
  idempotency_key TEXT UNIQUE,
  created_at TIMESTAMPTZ NOT NULL,
  confirmed_at TIMESTAMPTZ,
  failure_reason TEXT
);
CREATE INDEX pi_order ON payment_intents(order_id, status);

CREATE TABLE transactions (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('fund','release','refund','fee','payout','adjustment','agent_spend')),
  order_id TEXT REFERENCES orders(id),
  dispute_id TEXT,
  actor_type TEXT,
  actor_id TEXT,
  amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
  currency CHAR(3) NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','succeeded','failed','reversed')),
  provider TEXT NOT NULL DEFAULT 'ledger',
  provider_ref TEXT,
  idempotency_key TEXT UNIQUE,
  meta_json JSONB,
  created_at TIMESTAMPTZ NOT NULL,
  completed_at TIMESTAMPTZ
);
CREATE INDEX txn_order ON transactions(order_id);

CREATE TABLE ledger_entries (
  id TEXT PRIMARY KEY,
  txn_id TEXT NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
  account_id TEXT NOT NULL REFERENCES accounts(id),
  direction TEXT NOT NULL CHECK (direction IN ('debit','credit')),
  amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
  memo TEXT,
  created_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX ledger_account ON ledger_entries(account_id);
CREATE INDEX ledger_txn ON ledger_entries(txn_id);

CREATE TABLE settlements (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL UNIQUE REFERENCES orders(id),
  seller_type TEXT NOT NULL,
  seller_id TEXT NOT NULL,
  gross_minor BIGINT NOT NULL,
  fee_minor BIGINT NOT NULL,
  net_minor BIGINT NOT NULL,
  currency CHAR(3) NOT NULL,
  status TEXT NOT NULL DEFAULT 'released' CHECK (status IN ('pending','released','refunded','partially_refunded')),
  released_at TIMESTAMPTZ NOT NULL,
  CHECK (gross_minor = fee_minor + net_minor)
);

CREATE TABLE disputes (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  opened_by_type TEXT NOT NULL,
  opened_by_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  evidence_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','reviewing','resolved')),
  outcome TEXT CHECK (outcome IN ('buyer_refund','seller_paid','split')),
  resolution_notes TEXT,
  resolved_by_user_id TEXT,
  created_at TIMESTAMPTZ NOT NULL,
  resolved_at TIMESTAMPTZ
);
CREATE INDEX disputes_status ON disputes(status, created_at);

CREATE TABLE reputation_events (
  id TEXT PRIMARY KEY,
  subject_type TEXT NOT NULL CHECK (subject_type IN ('user','agent','organization')),
  subject_id TEXT NOT NULL,
  order_id TEXT REFERENCES orders(id),
  kind TEXT NOT NULL,
  weight REAL NOT NULL DEFAULT 1,
  meta_json JSONB,
  created_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX reputation_subject ON reputation_events(subject_type, subject_id);

CREATE TABLE passport_credentials (
  id TEXT PRIMARY KEY,
  subject_type TEXT NOT NULL CHECK (subject_type IN ('user','agent','organization')),
  subject_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('contribution','quality','license','payment')),
  claim_json JSONB NOT NULL,
  digest TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','revoked','expired')),
  issued_at TIMESTAMPTZ NOT NULL,
  expires_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  chain_event_id TEXT REFERENCES chain_events(id)
);
CREATE INDEX passport_subject ON passport_credentials(subject_type, subject_id, kind);

CREATE TABLE audit_logs (
  id TEXT PRIMARY KEY,
  actor_type TEXT NOT NULL,
  actor_id TEXT,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  summary TEXT,
  before_json JSONB,
  after_json JSONB,
  ip INET,
  created_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX audit_entity ON audit_logs(entity_type, entity_id, created_at DESC);
CREATE INDEX audit_actor ON audit_logs(actor_id, created_at DESC);

CREATE TABLE api_keys (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  org_id TEXT REFERENCES organizations(id),
  label TEXT NOT NULL,
  key_hash TEXT NOT NULL UNIQUE,
  scopes_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL,
  last_used_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ
);

CREATE TABLE webhook_endpoints (
  id TEXT PRIMARY KEY,
  owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  secret TEXT NOT NULL,
  events_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','disabled')),
  created_at TIMESTAMPTZ NOT NULL,
  UNIQUE (owner_user_id, url)
);

CREATE TABLE webhook_deliveries (
  id TEXT PRIMARY KEY,
  endpoint_id TEXT NOT NULL REFERENCES webhook_endpoints(id) ON DELETE CASCADE,
  event_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','delivered','failed')),
  attempts INTEGER NOT NULL DEFAULT 0,
  response_code INTEGER,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL,
  delivered_at TIMESTAMPTZ
);
CREATE INDEX webhook_deliveries_endpoint ON webhook_deliveries(endpoint_id, status);

CREATE TABLE idempotency_keys (
  key TEXT NOT NULL,
  scope TEXT NOT NULL,
  request_hash TEXT NOT NULL,
  response_json JSONB,
  status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress','completed')),
  created_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (key, scope)
);

-- Daily Economy Loop (XP is not money; earnings stay in the ledger)
CREATE TABLE user_progress (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  xp_total BIGINT NOT NULL DEFAULT 0 CHECK (xp_total >= 0),
  level INTEGER NOT NULL DEFAULT 1 CHECK (level >= 1),
  streak_days INTEGER NOT NULL DEFAULT 0 CHECK (streak_days >= 0),
  last_checkin_on DATE,
  last_active_on DATE,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE xp_events (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source TEXT NOT NULL CHECK (source IN ('checkin','challenge','order_completed','adjustment')),
  ref_id TEXT NOT NULL,
  xp INTEGER NOT NULL CHECK (xp > 0),
  meta_json JSONB,
  created_at TIMESTAMPTZ NOT NULL,
  UNIQUE (user_id, source, ref_id)
);
CREATE INDEX xp_events_user_date ON xp_events(user_id, created_at DESC);
CREATE INDEX xp_events_date ON xp_events(created_at DESC);

CREATE TABLE daily_challenges (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL CHECK (kind IN ('checkin','learning','review')),
  title_zh TEXT NOT NULL,
  title_en TEXT NOT NULL,
  prompt_zh TEXT NOT NULL,
  prompt_en TEXT NOT NULL,
  options_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  answer TEXT,
  xp_reward INTEGER NOT NULL CHECK (xp_reward > 0),
  sort_order INTEGER NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE daily_completions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  challenge_id TEXT NOT NULL REFERENCES daily_challenges(id) ON DELETE CASCADE,
  completed_on DATE NOT NULL,
  xp_awarded INTEGER NOT NULL,
  answer TEXT,
  created_at TIMESTAMPTZ NOT NULL,
  UNIQUE (user_id, challenge_id, completed_on)
);
CREATE INDEX daily_completions_user ON daily_completions(user_id, completed_on);

CREATE TABLE teams (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  invite_code TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE team_members (
  team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner','member')),
  joined_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (team_id, user_id),
  UNIQUE (user_id)
);
CREATE INDEX team_members_team ON team_members(team_id);
CREATE INDEX tasks_required_level ON tasks(required_level, status);

-- Testnet guest access: cookie-keyed account without email
CREATE TABLE guest_devices (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL,
  last_seen_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX guest_devices_user ON guest_devices(user_id);

COMMIT;

-- Retention policy (operational, enforced by jobs; see specs/architecture/database-schema.md):
--   audit_logs            730 days
--   deliverables + files  365 days after order completion (content hash retained)
--   chain_events          permanent metadata + hashes only; no raw personal data
--   login_codes           24 hours
--   sessions              expires_at + 30 days
