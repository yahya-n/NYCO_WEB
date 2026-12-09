import type { Database } from './database';
import { RequestError } from './http';

export interface InquiryDisposition {
  id: string;
  attempt_hash: string;
  disposed_at: string;
  operation_id: string;
}

export interface RevisionRevocation {
  revision_id: string;
  disposition_ref: string;
  revoked_at: string;
}

interface JournalEvent {
  sequence: number;
  kind: 'inquiry' | 'revision';
  target_id: string;
  attempt_hash: string | null;
  operation_id: string | null;
  disposition_ref: string | null;
  occurred_at: string;
}

const opaqueId = /^[a-zA-Z0-9_-]{1,100}$/;
const ref = /^[a-zA-Z0-9_:-]{1,120}$/;
const attemptHash = /^[0-9a-f]{64}$/;
const pageSize = 100;

export function getDispositionDatabase(locals: { db?: unknown; dispositionDb?: unknown }) {
  if (!locals.dispositionDb || locals.db === locals.dispositionDb) {
    throw new Error('Independent disposition storage is unavailable');
  }
  return locals.dispositionDb as Database;
}

async function requireIndependentJournal(journal: Database) {
  const mixed = await journal.prepare("SELECT 1 FROM sqlite_schema WHERE name IN ('inquiries', 'live_release') LIMIT 1").first();
  if (mixed) throw new Error('Disposition storage must use an independent database');
}

export async function verifyDispositionJournal(journal: Database) {
  await requireIndependentJournal(journal);
  await latestSequence(journal);
}

function isTimestamp(value: string) {
  const date = new Date(value);
  return Number.isFinite(date.valueOf()) && date.toISOString() === value;
}

async function append(journal: Database, event: Omit<JournalEvent, 'sequence'>) {
  await requireIndependentJournal(journal);
  const { kind, target_id, attempt_hash, operation_id, disposition_ref, occurred_at } = event;
  await journal.prepare(`INSERT INTO disposition_events (kind, target_id, attempt_hash, operation_id, disposition_ref, occurred_at)
    VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`).bind(
    kind, target_id, attempt_hash, operation_id, disposition_ref, occurred_at,
  ).run();
  const stored = await journal.prepare('SELECT * FROM disposition_events WHERE kind = ? AND target_id = ?')
    .bind(kind, target_id).first<JournalEvent>();
  if (!stored || stored.attempt_hash !== attempt_hash || stored.operation_id !== operation_id
    || stored.disposition_ref !== disposition_ref || stored.occurred_at !== occurred_at) {
    throw new Error('Disposition journal disagreement');
  }
}

export async function recordInquiryDisposition(journal: Database, item: InquiryDisposition) {
  if (!opaqueId.test(item.id) || !opaqueId.test(item.operation_id) || !attemptHash.test(item.attempt_hash)
    || !isTimestamp(item.disposed_at)) throw new Error('Invalid inquiry disposition');
  await append(journal, {
    kind: 'inquiry', target_id: item.id, attempt_hash: item.attempt_hash, operation_id: item.operation_id,
    disposition_ref: null, occurred_at: item.disposed_at,
  });
}

export async function recordContentRevocation(journal: Database, item: RevisionRevocation) {
  if (!opaqueId.test(item.revision_id) || !ref.test(item.disposition_ref) || !isTimestamp(item.revoked_at)) {
    throw new Error('Invalid revision disposition');
  }
  await append(journal, {
    kind: 'revision', target_id: item.revision_id, attempt_hash: null, operation_id: null,
    disposition_ref: item.disposition_ref, occurred_at: item.revoked_at,
  });
}

async function latestSequence(journal: Database) {
  const row = await journal.prepare('SELECT COALESCE(max(sequence), 0) AS head FROM disposition_events').first<{ head: number }>();
  if (!row || !Number.isSafeInteger(row.head) || row.head < 0) throw new Error('Disposition journal is unavailable');
  return row.head;
}

const events = `SELECT json_extract(value, '$.target_id') AS target_id,
  json_extract(value, '$.kind') AS kind, json_extract(value, '$.attempt_hash') AS attempt_hash,
  json_extract(value, '$.operation_id') AS operation_id, json_extract(value, '$.disposition_ref') AS disposition_ref,
  json_extract(value, '$.occurred_at') AS occurred_at FROM json_each(?)`;

async function requireRecordedDispositions(live: Database, journal: Database) {
  const verificationPageSize = 50;
  let kind = 'inquiry';
  let targetId = '';
  for (;;) {
    const { results } = await live.prepare(`
      SELECT 'inquiry' AS kind, id AS target_id, attempt_hash, operation_id, NULL AS disposition_ref, disposed_at AS occurred_at
      FROM inquiry_dispositions WHERE ('inquiry', id) > (?, ?)
      UNION ALL
      SELECT 'revision', revision_id, NULL, NULL, disposition_ref, revoked_at
      FROM content_revocations WHERE ('revision', revision_id) > (?, ?)
      ORDER BY kind, target_id LIMIT ?
    `).bind(kind, targetId, kind, targetId, verificationPageSize).all<Omit<JournalEvent, 'sequence'>>();
    if (results.length === 0) return;
    const keys = results.map(() => '(?, ?)').join(', ');
    const { results: recorded } = await journal.prepare(`SELECT kind, target_id, attempt_hash, operation_id, disposition_ref, occurred_at
      FROM disposition_events WHERE (kind, target_id) IN (VALUES ${keys})`)
      .bind(...results.flatMap(event => [event.kind, event.target_id])).all<Omit<JournalEvent, 'sequence'>>();
    const byTarget = new Map(recorded.map(event => [`${event.kind}:${event.target_id}`, event]));
    for (const event of results) {
      const match = byTarget.get(`${event.kind}:${event.target_id}`);
      if (!match || match.attempt_hash !== event.attempt_hash || match.operation_id !== event.operation_id
        || match.disposition_ref !== event.disposition_ref || match.occurred_at !== event.occurred_at) {
        throw new RequestError(409, 'recovery_dispositions_pending');
      }
    }
    if (results.length < verificationPageSize) return;
    ({ kind, target_id: targetId } = results[results.length - 1]);
  }
}

export async function reconcileRestoredDatabase(primary: Database, journal: Database, live?: Database) {
  if (primary === journal || primary === live) throw new Error('The restore database must be isolated');
  await primary.prepare('UPDATE recovery_checkpoint SET journal_sequence = NULL, reconciled_at = NULL WHERE singleton = 1').run();
  await requireIndependentJournal(journal);
  const journalSequence = await latestSequence(journal);
  if (live) await requireRecordedDispositions(live, journal);

  // The operator keeps the restore target isolated while these idempotent statements run.
  const [, suppressed] = await primary.batch([
    primary.prepare('UPDATE capture_control SET emergency_closed = 1, version = version + 1 WHERE singleton = 1 AND emergency_closed = 0'),
    primary.prepare(`UPDATE notification_outbox SET state = 'unknown', failure_category = 'restore_suppressed',
     lease_token = NULL, lease_until = NULL WHERE state IN ('queued', 'leased', 'retry_wait')`),
  ]);
  const closed = await primary.prepare('SELECT emergency_closed FROM capture_control WHERE singleton = 1')
    .first<{ emergency_closed: number }>();
  if (closed?.emergency_closed !== 1) throw new Error('Restore target capture could not be closed');

  let cursor = 0;
  let inquiryDispositions = 0;
  let revisionRevocations = 0;
  let deletedInquiries = 0;
  while (cursor < journalSequence) {
    const { results: page } = await journal.prepare(`SELECT * FROM disposition_events
      WHERE sequence > ? AND sequence <= ? ORDER BY sequence LIMIT ?`)
      .bind(cursor, journalSequence, pageSize).all<JournalEvent>();
    if (page.length === 0) throw new Error('Disposition journal changed during recovery');
    const input = JSON.stringify(page);
    const [, removed, , verified] = await primary.batch<{ conflicts: number }>([
      primary.prepare(`WITH applied AS (${events})
        INSERT INTO inquiry_dispositions (id, attempt_hash, disposed_at, operation_id)
        SELECT target_id, attempt_hash, occurred_at, operation_id FROM applied WHERE kind = 'inquiry'
        ON CONFLICT (id) DO NOTHING`).bind(input),
      primary.prepare(`WITH applied AS (${events})
        DELETE FROM inquiries WHERE EXISTS (SELECT 1 FROM applied a JOIN inquiry_dispositions d
          ON d.id = a.target_id AND d.attempt_hash = a.attempt_hash AND d.operation_id = a.operation_id
          WHERE a.kind = 'inquiry' AND a.target_id = inquiries.id AND a.attempt_hash = inquiries.attempt_hash)`).bind(input),
      primary.prepare(`WITH applied AS (${events})
        INSERT INTO content_revocations (revision_id, disposition_ref, revoked_at)
        SELECT a.target_id, a.disposition_ref, a.occurred_at FROM applied a
        JOIN content_revisions r ON r.id = a.target_id WHERE a.kind = 'revision'
        ON CONFLICT (revision_id) DO NOTHING`).bind(input),
      primary.prepare(`WITH applied AS (${events})
        SELECT count(*) AS conflicts FROM applied a WHERE
          (a.kind = 'inquiry' AND (EXISTS (SELECT 1 FROM inquiries i WHERE i.id = a.target_id)
            OR NOT EXISTS (SELECT 1 FROM inquiry_dispositions d WHERE d.id = a.target_id
              AND d.attempt_hash = a.attempt_hash AND d.operation_id = a.operation_id AND d.disposed_at = a.occurred_at)))
          OR (a.kind = 'revision' AND EXISTS (SELECT 1 FROM content_revisions r WHERE r.id = a.target_id)
            AND NOT EXISTS (SELECT 1 FROM content_revocations v WHERE v.revision_id = a.target_id
              AND v.disposition_ref = a.disposition_ref AND v.revoked_at = a.occurred_at))`).bind(input),
      primary.prepare(`WITH applied AS (${events})
        UPDATE mutation_ops SET result = '{"deleted":true}' WHERE kind = 'delete_inquiry'
          AND CAST(json_extract(result, '$.pending') AS INTEGER) = 1 AND EXISTS (SELECT 1 FROM applied a
            JOIN inquiry_dispositions d ON d.id = a.target_id AND d.attempt_hash = a.attempt_hash
              AND d.operation_id = a.operation_id AND d.disposed_at = a.occurred_at
            WHERE a.kind = 'inquiry' AND a.operation_id = mutation_ops.id AND a.target_id = mutation_ops.target
              AND NOT EXISTS (SELECT 1 FROM inquiries i WHERE i.id = a.target_id))`).bind(input),
    ]);
    if (verified.results[0]?.conflicts !== 0) throw new Error('Restore contains a conflicting disposition');
    const inquiries = page.filter(item => item.kind === 'inquiry').length;
    inquiryDispositions += inquiries;
    revisionRevocations += page.length - inquiries;
    deletedInquiries += removed.meta.changes;
    cursor = page.at(-1)!.sequence;
  }

  if (live) await requireRecordedDispositions(live, journal);
  if (await latestSequence(journal) !== journalSequence) throw new Error('Disposition journal advanced during recovery');
  const checkpoint = await primary.prepare('UPDATE recovery_checkpoint SET journal_sequence = ?, reconciled_at = ? WHERE singleton = 1')
    .bind(journalSequence, new Date().toISOString()).run();
  if (checkpoint.meta.changes !== 1) throw new Error('Restore checkpoint could not be recorded');
  return { journalSequence, inquiryDispositions, revisionRevocations, deletedInquiries, suppressedNotifications: suppressed.meta.changes };
}
