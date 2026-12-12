-- Testnet guest access: one-tap account without email, keyed by a device cookie.
ALTER TABLE users ADD COLUMN account_kind TEXT NOT NULL DEFAULT 'email' CHECK (account_kind IN ('email','guest'));

CREATE TABLE guest_devices (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL
);
CREATE INDEX idx_guest_devices_user ON guest_devices(user_id);
