-- +goose Up
CREATE TABLE auth_sessions (
  session_id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  refresh_token_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  last_used_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX auth_sessions_user_active_idx
  ON auth_sessions (user_id, expires_at)
  WHERE revoked_at IS NULL;

CREATE TABLE api_rate_limits (
  key_hash TEXT PRIMARY KEY,
  hits INTEGER NOT NULL CHECK (hits > 0),
  reset_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX api_rate_limits_reset_at_idx ON api_rate_limits (reset_at);

-- +goose Down
DROP TABLE IF EXISTS api_rate_limits;
DROP TABLE IF EXISTS auth_sessions;
