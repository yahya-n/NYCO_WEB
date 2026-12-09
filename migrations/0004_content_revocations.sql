CREATE TABLE content_revocations (
  revision_id TEXT PRIMARY KEY REFERENCES content_revisions(id),
  disposition_ref TEXT NOT NULL,
  revoked_at TEXT NOT NULL
);
