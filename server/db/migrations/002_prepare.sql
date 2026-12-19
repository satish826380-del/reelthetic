-- Phase 3: "prepare" jobs that analyse each uploaded video, and where their results are kept.

-- SQLite can't change a CHECK constraint in place: rebuild render_jobs with the new job type,
-- the media it is about and the job's options.
CREATE TABLE render_jobs_new (
  id                TEXT PRIMARY KEY,
  project_id        TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  type              TEXT NOT NULL CHECK (type IN ('preview', 'final', 'prepare')),
  status            TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'running', 'done', 'failed')),
  progress          INTEGER NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
  timeline_version  INTEGER,                 -- renders only
  media_id          TEXT REFERENCES media(id) ON DELETE CASCADE, -- prepare only
  options           TEXT NOT NULL DEFAULT '{}',
  output_url        TEXT,
  report            TEXT,
  error             TEXT,
  stage             TEXT NOT NULL DEFAULT '',
  worker_id         TEXT,
  attempts          INTEGER NOT NULL DEFAULT 0,
  created_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  started_at        TEXT,
  heartbeat_at      TEXT,
  finished_at       TEXT
);
INSERT INTO render_jobs_new (id, project_id, type, status, progress, timeline_version, output_url, report, error, stage, worker_id, attempts, created_at, started_at, heartbeat_at, finished_at)
  SELECT id, project_id, type, status, progress, timeline_version, output_url, report, error, stage, worker_id, attempts, created_at, started_at, heartbeat_at, finished_at FROM render_jobs;
DROP TABLE render_jobs;
ALTER TABLE render_jobs_new RENAME TO render_jobs;
CREATE INDEX render_jobs_queue ON render_jobs(status, created_at);
CREATE INDEX render_jobs_project ON render_jobs(project_id, created_at DESC);
CREATE INDEX render_jobs_media ON render_jobs(media_id);

-- One row per uploaded video: everything Claude and the renderer need instead of the raw file.
CREATE TABLE media_analysis (
  media_id      TEXT PRIMARY KEY REFERENCES media(id) ON DELETE CASCADE,
  status        TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'running', 'done', 'failed')),
  language      TEXT NOT NULL DEFAULT 'auto',   -- auto | hi | en | hinglish (what was asked for)
  info          TEXT,                           -- ffprobe: size, rotation, fps, duration, audio
  transcript    TEXT,                           -- { language, script, text, words: [{word,start,end}], segments }
  pauses        TEXT,                           -- [{ start, end, duration }]
  face_track    TEXT,                           -- { every, boxes: [[t, x, y, w, h] | [t, null]] } normalised, smoothed
  face_summary  TEXT,
  mask_key      TEXT,                           -- person mask video (white = person)
  mask_info     TEXT,                           -- { fps, width, height }
  thumbs        TEXT,                           -- { every: 1, width: 360, keys: [...] }
  warnings      TEXT NOT NULL DEFAULT '[]',
  error         TEXT,
  updated_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
