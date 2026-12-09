ALTER TABLE notification_outbox ADD COLUMN last_attempt_at TEXT;
ALTER TABLE notification_outbox ADD COLUMN reconciled_at TEXT;
ALTER TABLE notification_outbox ADD COLUMN reconciliation TEXT CHECK (reconciliation IN ('receipt_confirmed', 'reviewed_no_receipt'));

CREATE TABLE notification_test_runs (
  id TEXT PRIMARY KEY,
  state TEXT NOT NULL CHECK (state IN ('sending', 'provider_accepted', 'failed', 'unknown')),
  created_at TEXT NOT NULL,
  completed_at TEXT,
  failure_category TEXT
);
CREATE INDEX notification_tests_created ON notification_test_runs (created_at DESC);
