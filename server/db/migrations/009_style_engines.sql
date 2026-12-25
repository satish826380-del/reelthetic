-- Engines of the styles made from a script (Map story, Paper cut-out): the program that draws the film, as one
-- archive per style (Postgres, schema reelthetic; server/engines.ts). A style with a row here starts from a script
-- instead of a video. Private: only the server (the database owner) reads it, and hands it out through links
-- signed for one paid edit.

SET search_path = reelthetic;

CREATE TABLE IF NOT EXISTS style_engines (
  style_id    text PRIMARY KEY,
  file_name   text NOT NULL,
  sha256      text NOT NULL,
  -- Vercel can't send replies over 4.5 MB.
  archive     bytea NOT NULL CHECK (octet_length(archive) BETWEEN 1 AND 4194304),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE style_engines ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON style_engines FROM PUBLIC, anon, authenticated;
