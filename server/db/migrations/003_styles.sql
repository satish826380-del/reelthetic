-- Style presets (one row per preset version) and tags on sounds.
CREATE TABLE style_presets (
  preset_id          TEXT NOT NULL,
  version            INTEGER NOT NULL,
  name               TEXT NOT NULL,
  description        TEXT NOT NULL DEFAULT '',
  preview_image_url  TEXT,
  preview_video_url  TEXT,
  preset             TEXT NOT NULL,              -- JSON, sound file names replaced by sfx ids
  unmatched_sfx      TEXT NOT NULL DEFAULT '[]', -- sound names the import could not match
  created_at         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (preset_id, version)
);
CREATE INDEX sfx_name ON sfx (name);
