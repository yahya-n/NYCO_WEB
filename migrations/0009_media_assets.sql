CREATE TABLE media_assets (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  alt TEXT NOT NULL,
  caption TEXT NOT NULL,
  rights_ref TEXT NOT NULL,
  width INTEGER NOT NULL CHECK (width BETWEEN 1 AND 1920),
  height INTEGER NOT NULL CHECK (height BETWEEN 1 AND 1920),
  thumbnail_width INTEGER NOT NULL CHECK (thumbnail_width BETWEEN 1 AND 480),
  thumbnail_height INTEGER NOT NULL CHECK (thumbnail_height BETWEEN 1 AND 480),
  created_at TEXT NOT NULL,
  archived_at TEXT
);

CREATE INDEX media_assets_recent ON media_assets (archived_at, created_at DESC);

CREATE TABLE media_uploads (
  id TEXT PRIMARY KEY,
  fingerprint TEXT NOT NULL
);
