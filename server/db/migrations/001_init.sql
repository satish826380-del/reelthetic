-- Accounts, projects, uploaded media, versioned timelines, the SFX library and render jobs.
-- Times are ISO-8601 UTC strings; JSON columns hold text validated by the app.

CREATE TABLE users (
  id          TEXT PRIMARY KEY,
  email       TEXT NOT NULL UNIQUE,
  name        TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE projects (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title       TEXT NOT NULL DEFAULT 'Untitled',
  style_id    TEXT,
  status      TEXT NOT NULL DEFAULT 'draft',
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX projects_user ON projects(user_id, updated_at DESC);

CREATE TABLE media (
  id           TEXT PRIMARY KEY,
  project_id   TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  kind         TEXT NOT NULL,              -- video | audio
  name         TEXT NOT NULL,
  storage_key  TEXT NOT NULL,              -- the original, used for final renders
  proxy_key    TEXT,                       -- 540p preview copy
  info         TEXT NOT NULL DEFAULT '{}', -- ffprobe summary
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX media_project ON media(project_id);

CREATE TABLE timeline_versions (
  project_id  TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  version     INTEGER NOT NULL,
  timeline    TEXT NOT NULL,
  note        TEXT NOT NULL DEFAULT '',
  author      TEXT NOT NULL DEFAULT 'user', -- user | claude
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (project_id, version)
);

CREATE TABLE sfx (
  id           TEXT PRIMARY KEY,           -- short slug, e.g. whoosh-01
  name         TEXT NOT NULL,              -- the original file name
  tags         TEXT NOT NULL DEFAULT '[]',
  duration_s   REAL NOT NULL,
  peak_s       REAL NOT NULL,
  loudness_db  REAL NOT NULL,
  storage_key  TEXT NOT NULL,
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE render_jobs (
  id                TEXT PRIMARY KEY,
  project_id        TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  type              TEXT NOT NULL CHECK (type IN ('preview', 'final')),
  status            TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'running', 'done', 'failed')),
  progress          INTEGER NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
  timeline_version  INTEGER NOT NULL,
  output_url        TEXT,                  -- storage key of the MP4; served through signed URLs
  report            TEXT,                  -- JSON
  error             TEXT,
  stage             TEXT NOT NULL DEFAULT '',
  worker_id         TEXT,
  attempts          INTEGER NOT NULL DEFAULT 0,
  created_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  started_at        TEXT,
  heartbeat_at      TEXT,
  finished_at       TEXT
);
CREATE INDEX render_jobs_queue ON render_jobs(status, created_at);
CREATE INDEX render_jobs_project ON render_jobs(project_id, created_at DESC);
