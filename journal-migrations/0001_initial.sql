CREATE TABLE disposition_events (
  sequence INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL CHECK (kind IN ('inquiry', 'revision')),
  target_id TEXT NOT NULL,
  attempt_hash TEXT,
  operation_id TEXT UNIQUE,
  disposition_ref TEXT,
  occurred_at TEXT NOT NULL,
  UNIQUE (kind, target_id),
  CHECK (
    (kind = 'inquiry' AND attempt_hash IS NOT NULL AND operation_id IS NOT NULL AND disposition_ref IS NULL)
    OR (kind = 'revision' AND disposition_ref IS NOT NULL AND attempt_hash IS NULL AND operation_id IS NULL)
  )
);
