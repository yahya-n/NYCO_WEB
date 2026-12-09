CREATE TABLE recovery_checkpoint (
  singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
  target_marker TEXT,
  journal_sequence INTEGER CHECK (journal_sequence >= 0),
  reconciled_at TEXT
);

INSERT INTO recovery_checkpoint (singleton) VALUES (1);
