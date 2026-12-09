CREATE TABLE content_items (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL CHECK (type IN ('page', 'service', 'article', 'legal', 'form_settings')),
  path TEXT NOT NULL UNIQUE,
  version INTEGER NOT NULL DEFAULT 0,
  draft_revision_id TEXT REFERENCES content_revisions(id)
);

CREATE TABLE content_revisions (
  id TEXT PRIMARY KEY,
  item_id TEXT NOT NULL REFERENCES content_items(id),
  version INTEGER NOT NULL CHECK (version > 0),
  data TEXT NOT NULL CHECK (json_valid(data)),
  eligibility TEXT NOT NULL CHECK (eligibility IN ('unreviewed', 'synthetic', 'approved')),
  created_at TEXT NOT NULL,
  UNIQUE (item_id, version)
);

CREATE TABLE release_sets (
  generation INTEGER PRIMARY KEY CHECK (generation >= 0),
  checksum TEXT NOT NULL,
  created_at TEXT NOT NULL,
  operation_id TEXT UNIQUE
);

CREATE TABLE release_routes (
  generation INTEGER NOT NULL REFERENCES release_sets(generation),
  item_id TEXT NOT NULL REFERENCES content_items(id),
  revision_id TEXT NOT NULL REFERENCES content_revisions(id),
  PRIMARY KEY (generation, item_id)
);

CREATE TABLE live_release (
  singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
  generation INTEGER NOT NULL REFERENCES release_sets(generation)
);
INSERT INTO release_sets (generation, checksum, created_at) VALUES (0, 'unconfigured', '1970-01-01T00:00:00.000Z');
INSERT INTO live_release VALUES (1, 0);

CREATE TABLE capture_control (
  singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
  emergency_closed INTEGER NOT NULL CHECK (emergency_closed IN (0, 1)),
  version INTEGER NOT NULL DEFAULT 0
);
INSERT INTO capture_control (singleton, emergency_closed) VALUES (1, 1);

CREATE TABLE inquiries (
  id TEXT PRIMARY KEY,
  attempt_hash TEXT NOT NULL UNIQUE,
  request_hash TEXT NOT NULL,
  config_revision TEXT NOT NULL REFERENCES content_revisions(id),
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  intent TEXT NOT NULL CHECK (intent IN ('project', 'consultation')),
  service TEXT NOT NULL,
  service_label TEXT NOT NULL,
  description TEXT NOT NULL,
  company TEXT,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'in_progress', 'closed')),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at TEXT NOT NULL,
  delete_due_at TEXT
);
CREATE INDEX inquiries_by_status ON inquiries (status, created_at DESC, id);
CREATE INDEX inquiries_by_date ON inquiries (created_at DESC, id);
CREATE INDEX inquiries_due ON inquiries (delete_due_at, id);

CREATE TABLE notification_outbox (
  inquiry_id TEXT PRIMARY KEY REFERENCES inquiries(id) ON DELETE CASCADE,
  state TEXT NOT NULL DEFAULT 'queued'
    CHECK (state IN ('queued', 'leased', 'provider_accepted', 'retry_wait', 'failed', 'unknown')),
  attempts INTEGER NOT NULL DEFAULT 0,
  next_run_at TEXT NOT NULL,
  lease_until TEXT,
  provider_event_id TEXT,
  failure_category TEXT
);
CREATE INDEX notification_due ON notification_outbox (state, next_run_at);

CREATE TRIGGER queue_notification AFTER INSERT ON inquiries BEGIN
  INSERT INTO notification_outbox (inquiry_id, next_run_at) VALUES (NEW.id, NEW.created_at);
END;

CREATE TABLE inquiry_dispositions (
  id TEXT PRIMARY KEY,
  attempt_hash TEXT NOT NULL UNIQUE,
  disposed_at TEXT NOT NULL,
  operation_id TEXT NOT NULL UNIQUE
);

CREATE TABLE mutation_ops (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  target TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  result TEXT NOT NULL CHECK (json_valid(result)),
  created_at TEXT NOT NULL
);

CREATE TABLE rate_windows (
  bucket TEXT NOT NULL,
  window INTEGER NOT NULL,
  hits INTEGER NOT NULL DEFAULT 1 CHECK (hits > 0),
  PRIMARY KEY (bucket, window)
);
CREATE INDEX rate_windows_expiry ON rate_windows (window);
