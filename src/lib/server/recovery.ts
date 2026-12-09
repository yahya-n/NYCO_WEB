import { database } from './database';
import { getDispositionDatabase, recordContentRevocation, type RevisionRevocation } from './dispositions';
import { expectKeys, RequestError } from './http';
import { ownerDatabase } from './store';

interface Checkpoint {
  target_marker: string | null;
  journal_sequence: number | null;
  reconciled_at: string | null;
}

const checkpointQuery = 'SELECT target_marker, journal_sequence, reconciled_at FROM recovery_checkpoint WHERE singleton = 1';

export async function getRecoveryTarget(bindings: NycoBindings) {
  if (bindings.RECOVERY_MODE !== 'true') throw new RequestError(404, 'recovery_unavailable');
  const { RECOVERY_DB, RECOVERY_TARGET_MARKER: marker, DB } = bindings;
  if (!RECOVERY_DB || !marker || !/^[A-Za-z0-9_-]{16,100}$/.test(marker) || RECOVERY_DB === DB
    || RECOVERY_DB === bindings.DISPOSITION_DB) throw new RequestError(503, 'recovery_target_unavailable');
  const candidate = database({ db: RECOVERY_DB });
  const live = DB ? database({ db: DB }) : undefined;
  const [checkpoint, activeCheckpoint] = await Promise.all([
    candidate.prepare(checkpointQuery).first<Checkpoint>(),
    live?.prepare(checkpointQuery).first<Checkpoint>(),
  ]);
  if (checkpoint?.target_marker !== marker || activeCheckpoint?.target_marker === marker) {
    throw new RequestError(503, 'recovery_target_unavailable');
  }
  const journal = getDispositionDatabase({ db: RECOVERY_DB, dispositionDb: bindings.DISPOSITION_DB });
  return { candidate, checkpoint, journal, live };
}

export async function withdrawRevision(locals: App.Locals, key: string, body: Record<string, unknown>) {
  expectKeys(body, ['revisionId', 'confirm']);
  const { revisionId, confirm } = body;
  if (confirm !== true || typeof revisionId !== 'string' || !/^[A-Za-z0-9_-]{1,100}$/.test(revisionId)) {
    throw new RequestError(422, 'confirm_withdrawal');
  }
  const db = ownerDatabase(locals);
  const journal = getDispositionDatabase(locals);
  await db.prepare(`INSERT INTO content_revocations (revision_id, disposition_ref, revoked_at)
    SELECT id, ?, ? FROM content_revisions WHERE id = ? ON CONFLICT (revision_id) DO NOTHING`)
    .bind(`rights:${key}`, new Date().toISOString(), revisionId).run();
  const revocation = await db.prepare('SELECT * FROM content_revocations WHERE revision_id = ?')
    .bind(revisionId).first<RevisionRevocation>();
  if (!revocation) throw new RequestError(404, 'revision_missing');
  await recordContentRevocation(journal, revocation);
  return { withdrawn: true } as const;
}
