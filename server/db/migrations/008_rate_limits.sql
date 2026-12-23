-- Rate limit counters shared by every running copy of the site (Postgres, schema reelthetic; server/ratelimit.ts).
-- One row per limited thing; `key` is a keyed hash, never an email or a network address. The rows are only
-- worth something for minutes, so the table is UNLOGGED: faster, and simply empty after a database crash.
-- Only the server (the database owner) may read or write it.

SET search_path = reelthetic;

CREATE UNLOGGED TABLE IF NOT EXISTS rate_limits (
  key        text PRIMARY KEY,
  n          integer NOT NULL,
  resets_at  timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS rate_limits_resets_at ON rate_limits (resets_at);

ALTER TABLE rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON rate_limits FROM PUBLIC, anon, authenticated;
