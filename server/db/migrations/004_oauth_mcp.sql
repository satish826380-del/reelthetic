-- OAuth 2.1 for the MCP connector (Claude signs in as the user) and the MCP tool-call log.
CREATE TABLE oauth_clients (
  client_id      TEXT PRIMARY KEY,
  client_name    TEXT NOT NULL DEFAULT '',
  redirect_uris  TEXT NOT NULL,                 -- JSON array
  created_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE oauth_codes (
  code_hash       TEXT PRIMARY KEY,             -- sha256 of the code; the code itself is never stored
  client_id       TEXT NOT NULL REFERENCES oauth_clients(client_id) ON DELETE CASCADE,
  user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  redirect_uri    TEXT NOT NULL,
  code_challenge  TEXT NOT NULL,
  scope           TEXT NOT NULL,
  resource        TEXT,
  expires_at      INTEGER NOT NULL,             -- unix seconds
  used            INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE oauth_tokens (
  token_hash  TEXT PRIMARY KEY,                 -- sha256 of the token
  kind        TEXT NOT NULL CHECK (kind IN ('access', 'refresh')),
  client_id   TEXT NOT NULL REFERENCES oauth_clients(client_id) ON DELETE CASCADE,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  scope       TEXT NOT NULL,
  resource    TEXT,
  expires_at  INTEGER NOT NULL,
  revoked     INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX oauth_tokens_user ON oauth_tokens (user_id, kind);

CREATE TABLE mcp_calls (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     TEXT NOT NULL,
  client_id   TEXT NOT NULL,
  tool        TEXT NOT NULL,
  ok          INTEGER NOT NULL,
  error       TEXT,
  ms          INTEGER NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX mcp_calls_user_time ON mcp_calls (user_id, created_at);
