CREATE TABLE revision_approvals (
  revision_id TEXT PRIMARY KEY REFERENCES content_revisions(id),
  reference TEXT NOT NULL,
  approved_at TEXT NOT NULL,
  operation_id TEXT NOT NULL UNIQUE
);
