-- Cloudflare D1-compatible encrypted profile sync schema.
-- Only ciphertext is stored; API keys are never stored in plaintext.
CREATE TABLE IF NOT EXISTS profile_accounts (
  id TEXT PRIMARY KEY,
  passkey_credential_id TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS connection_profiles (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  server_origin TEXT NOT NULL,
  immich_user_id TEXT NOT NULL,
  display_name TEXT NOT NULL,
  email TEXT NOT NULL,
  avatar_data TEXT,
  ciphertext TEXT NOT NULL,
  iv TEXT NOT NULL,
  encryption_version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (account_id) REFERENCES profile_accounts(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_connection_profiles_account ON connection_profiles(account_id, updated_at DESC);
