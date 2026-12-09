import { createHash, randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { chmod, copyFile, mkdtemp, readdir, readFile, rm, stat } from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { backup, DatabaseSync } from 'node:sqlite';

const repository = new URL('../', import.meta.url);
const serverRoot = new URL('src/lib/server/', repository).href;
const protectedMode = 0o600;
const syntheticFallback = 'restore@example.test';
const withdrawnPath = '/insights/restore-drill/';
const withdrawnRevision = 'drill-article-v1';
const countable = ['content_items', 'content_revisions', 'release_sets', 'release_routes',
  'inquiries', 'notification_outbox', 'inquiry_dispositions', 'content_revocations'];
const criticalStates = ['queued', 'leased', 'retry_wait'];

class DrillError extends Error {}

function requireCheck(condition, message) {
  if (!condition) throw new DrillError(message);
}

function checksum(input) {
  return createHash('sha256').update(input).digest('hex');
}

function inTransaction(db, action) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = action();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

function sqliteBinding(db) {
  return {
    prepare(sql) {
      const statement = db.prepare(sql);
      const returnsRows = statement.columns().length > 0;
      const returnsMutation = /^\s*(INSERT|UPDATE|DELETE|REPLACE)\b/i.test(sql);
      function binding(values) {
        function execute() {
          if (returnsRows) {
            const results = statement.all(...values);
            return { results, meta: { changes: returnsMutation ? results.length : 0 } };
          }
          return { results: [], meta: { changes: Number(statement.run(...values).changes) } };
        }
        return {
          bind: (...parameters) => binding(parameters),
          first: async () => statement.get(...values) ?? null,
          all: async () => ({ results: statement.all(...values) }),
          run: async () => execute(),
          execute,
        };
      }
      return binding([]);
    },
    async batch(statements) {
      return inTransaction(db, () => statements.map(statement => statement.execute()));
    },
  };
}

async function application() {
  const hook = registerHooks({
    resolve(specifier, context, nextResolve) {
      if (context.parentURL?.startsWith(serverRoot) && /^\.\/[a-z-]+$/.test(specifier)) {
        return nextResolve(`${specifier}.ts`, context);
      }
      return nextResolve(specifier, context);
    },
  });
  try {
    const parts = await Promise.all([
      import('../src/lib/server/capture.ts'),
      import('../src/lib/server/dispositions.ts'),
      import('../src/lib/server/editing.ts'),
      import('../src/lib/server/notifications.ts'),
      import('../src/lib/server/store.ts'),
    ]);
    return Object.assign({}, ...parts);
  } finally {
    hook.deregister();
  }
}

async function migrate(db, directory) {
  const location = new URL(directory, repository);
  const files = (await readdir(location)).filter(name => /^\d+_.+\.sql$/.test(name)).sort();
  requireCheck(files.length > 0, 'Migration set was empty.');
  const sources = await Promise.all(files.map(async name => {
    const source = await readFile(new URL(name, location), 'utf8');
    return { name, source };
  }));
  for (const { source } of sources) inTransaction(db, () => db.exec(source));
  return sources.map(({ name, source }) => ({ name, sha256: checksum(source) }));
}

function schemaChecksum(db) {
  return checksum(JSON.stringify(db.prepare(
    'SELECT type, name, tbl_name, sql FROM sqlite_schema ORDER BY type, name',
  ).all()));
}

function integrity(db) {
  requireCheck(db.prepare('PRAGMA integrity_check').get().integrity_check === 'ok', 'SQLite integrity check failed.');
  requireCheck(db.prepare('PRAGMA foreign_key_check').all().length === 0, 'SQLite foreign key check failed.');
}

function recordCounts(db) {
  return Object.fromEntries(countable.map(table => [table, db.prepare(`SELECT count(*) AS value FROM ${table}`).get().value]));
}

function liveRelease(db) {
  return db.prepare(`SELECT l.generation, r.checksum FROM live_release l
    JOIN release_sets r ON r.generation = l.generation WHERE l.singleton = 1`).get();
}

function insertRelease(db, defaultForm, timestamp) {
  const rows = [
    ['drill-home', 'page', '/', 'drill-home-v1', { title: 'Synthetic homepage' }],
    ['drill-article', 'article', withdrawnPath, withdrawnRevision, { title: 'Synthetic article' }],
    ['drill-privacy', 'legal', '/privacy/', 'drill-privacy-v1', {
      title: 'Synthetic privacy policy', body: 'Policy for the isolated restore rehearsal.',
      sections: [{ heading: 'Using test inquiries', paragraphs: ['The rehearsal stores only synthetic data.'] }],
      legal: { effectiveDate: timestamp.slice(0, 10), contactEmail: syntheticFallback,
        retentionDays: 7, retentionPolicyRef: 'synthetic-drill-seven-days',
        processors: [{ name: 'Isolated drill runtime', purpose: 'Stores only synthetic test inquiries.' }] },
    }],
    ['contact-form', 'form_settings', '/settings/contact/', 'drill-form-v1',
      { title: 'Contact form', config: { ...defaultForm, enabled: true } }],
  ];
  const releaseHash = checksum(JSON.stringify(rows));
  inTransaction(db, () => {
    db.prepare('INSERT INTO release_sets (generation, checksum, created_at) VALUES (1, ?, ?)').run(releaseHash, timestamp);
    const addItem = db.prepare('INSERT INTO content_items (id, type, path) VALUES (?, ?, ?)');
    const addRevision = db.prepare(`INSERT INTO content_revisions
      (id, item_id, version, data, eligibility, created_at) VALUES (?, ?, 1, ?, 'approved', ?)`);
    const pointDraft = db.prepare('UPDATE content_items SET version = 1, draft_revision_id = ? WHERE id = ?');
    const addRoute = db.prepare('INSERT INTO release_routes VALUES (1, ?, ?)');
    for (const [id, type, path, revision, fields] of rows) {
      addItem.run(id, type, path);
      addRevision.run(revision, id, JSON.stringify({ description: '', body: '', sections: [], ...fields }), timestamp);
      pointDraft.run(revision, id);
      addRoute.run(id, revision);
    }
    db.exec('UPDATE live_release SET generation = 1');
    db.exec('UPDATE capture_control SET emergency_closed = 0');
  });
}

function fixtureLocals(db, dispositionDb) {
  return {
    db: sqliteBinding(db),
    dispositionDb,
    retentionDays: 7,
    retentionPolicyRef: 'synthetic-drill-seven-days',
    cfClientIp: '127.0.0.1',
    attemptSecret: 'restore-drill-synthetic-test-key',
    fallbackEmail: syntheticFallback,
  };
}

async function captureFixture(app, locals, config, index) {
  const body = {
    configRevision: config.configRevision,
    inquiry: {
      name: 'Synthetic restore visitor',
      email: `fixture-${index}@example.test`,
      intent: 'project',
      service: 'websites',
      description: 'Synthetic inquiry for the isolated restore drill.',
    },
  };
  const token = await app.issueAttempt(locals, config);
  const result = await app.submitInquiry(locals, body, token);
  requireCheck(result.status === 'accepted', 'Could not seed a durable synthetic inquiry.');
  return { ...result, token, body };
}

async function isRejected(operation, expectedCode) {
  try {
    await operation();
    return false;
  } catch (error) {
    return error.code === expectedCode;
  }
}

async function drill(workspace, databases) {
  const app = await application();
  function openDb(path) {
    const connection = new DatabaseSync(path, { enableForeignKeyConstraints: true });
    databases.push(connection);
    return connection;
  }

  const primaryPath = join(workspace, 'primary.sqlite');
  const journalPath = join(workspace, 'journal.sqlite');
  const archivePath = join(workspace, 'archive.sqlite');
  const restorePath = join(workspace, 'restore.sqlite');
  const primary = openDb(primaryPath);
  const journal = openDb(journalPath);
  const migrations = await migrate(primary, 'migrations/');
  const journalMigrations = await migrate(journal, 'journal-migrations/');
  const journalBinding = sqliteBinding(journal);
  const source = fixtureLocals(primary, journalBinding);

  const fixtureStarted = new Date().toISOString();
  insertRelease(primary, app.defaultForm, fixtureStarted);
  const config = await app.getPublicForm(source);
  requireCheck(config.enabled && await app.getPublicPage(source, withdrawnPath), 'The archived release was not initially available.');

  const initialStates = ['provider_accepted', ...criticalStates, 'provider_accepted', 'failed', 'unknown'];
  const inbox = [];
  for (const [index, state] of initialStates.entries()) {
    const captured = await captureFixture(app, source, config, index + 1);
    inbox.push(captured);
    primary.prepare(`UPDATE notification_outbox SET state = ?, lease_until = ?, lease_token = ?, provider_event_id = ?
      WHERE inquiry_id = ?`).run(state, state === 'leased' ? fixtureStarted : null,
      state === 'leased' ? 'drill-expired-lease' : null,
      state === 'provider_accepted' ? 'drill-receipt' : null, captured.inquiryId);
  }
  const pendingToken = await app.issueAttempt(source, config);
  const deleted = inbox[0];
  const retained = inbox[1];

  integrity(primary);
  await backup(primary, archivePath);
  const archiveChecksum = checksum(await readFile(archivePath));
  const archivedGeneration = liveRelease(primary);
  const archivedSchema = schemaChecksum(primary);
  const archivedCounts = recordCounts(primary);
  const archivedAt = Date.now();

  const discarded = await captureFixture(app, source, config, initialStates.length + 1);
  const postArchiveAt = new Date(archivedAt + 30_000).toISOString();
  primary.prepare('UPDATE inquiries SET created_at = ? WHERE id = ?').run(postArchiveAt, discarded.inquiryId);
  primary.prepare('UPDATE notification_outbox SET next_run_at = ? WHERE inquiry_id = ?').run(postArchiveAt, discarded.inquiryId);
  primary.prepare(`UPDATE notification_outbox SET state = 'provider_accepted', provider_event_id = 'drill-post-archive-receipt'
    WHERE inquiry_id = ?`).run(retained.inquiryId);

  const withdrawal = {
    revision_id: withdrawnRevision,
    disposition_ref: 'synthetic-withdrawal',
    revoked_at: new Date(archivedAt + 60_000).toISOString(),
  };
  const deletion = await app.deleteInquiry({ ...source, isOwner: true }, deleted.inquiryId, 1, randomUUID(), { confirm: true });
  requireCheck(deletion.deleted && !primary.prepare('SELECT 1 FROM inquiries WHERE id = ?').get(deleted.inquiryId),
    'The source fixture inquiry was not physically deleted.');
  primary.prepare('INSERT INTO content_revocations VALUES (?, ?, ?)').run(
    withdrawal.revision_id, withdrawal.disposition_ref, withdrawal.revoked_at,
  );
  requireCheck(await app.getPublicPage(source, withdrawnPath) === null, 'The live fixture withdrawal was ineffective.');

  const startedRecovery = performance.now();
  await copyFile(archivePath, restorePath, constants.COPYFILE_EXCL);
  requireCheck(checksum(await readFile(restorePath)) === archiveChecksum, 'Archive checksum did not match its restored copy.');
  const restored = openDb(restorePath);
  integrity(restored);
  requireCheck(schemaChecksum(restored) === archivedSchema, 'Restored schema diverged from the archived schema.');
  requireCheck(JSON.stringify(recordCounts(restored)) === JSON.stringify(archivedCounts), 'Archived record counts did not restore.');
  requireCheck(JSON.stringify(liveRelease(restored)) === JSON.stringify(archivedGeneration), 'The archived release did not restore exactly.');
  const recovered = fixtureLocals(restored, journalBinding);
  requireCheck((await app.getPublicForm(recovered)).enabled && await app.getPublicPage(recovered, withdrawnPath),
    'The restored fixture did not contain the archived release before reconciliation.');

  requireCheck(await isRejected(() => app.reconcileRestoredDatabase(recovered.db, journalBinding, source.db), 'recovery_dispositions_pending'),
    'The recovery checkpoint accepted a withdrawal awaiting journal confirmation.');
  await app.recordContentRevocation(journalBinding, withdrawal);
  integrity(journal);
  const journalBytes = await readFile(journalPath);
  const { name, email, description } = deleted.body.inquiry;
  requireCheck([name, email, description, syntheticFallback].every(value => !journalBytes.includes(value)),
    'The independent journal contained a private fixture field.');

  const reconciliation = await app.reconcileRestoredDatabase(recovered.db, journalBinding, source.db);
  integrity(restored);
  const after = recordCounts(restored);
  requireCheck(after.inquiries === archivedCounts.inquiries - 1 && after.inquiries === after.notification_outbox
    && after.inquiry_dispositions === 1 && after.content_revocations === 1, 'Disposition counts were incorrect.');
  requireCheck(JSON.stringify(liveRelease(restored)) === JSON.stringify(archivedGeneration), 'Reconciliation changed the active generation.');
  requireCheck(await app.getPublicPage(recovered, withdrawnPath) === null
    && (await app.listPublicArticles(recovered)).length === 0
    && (await app.getPublicPage(recovered, '/'))?.releaseGeneration === archivedGeneration.generation,
  'Revoked content remained visible or unrelated content became unavailable.');
  requireCheck(!(await app.getPublicForm(recovered)).enabled, 'Capture did not stay closed after recovery.');
  requireCheck(!restored.prepare('SELECT 1 FROM inquiries WHERE id IN (?, ?)').get(deleted.inquiryId, discarded.inquiryId),
    'A deleted or post-archive inquiry was present after recovery.');

  requireCheck(await isRejected(() => app.submitInquiry(recovered, deleted.body, deleted.token), 'attempt_conflict'),
    'The restored tombstone did not refuse a stale replay.');
  requireCheck(await isRejected(() => app.submitInquiry(recovered, deleted.body, pendingToken), 'form_closed'),
    'The restored form did not refuse a new capture.');
  requireCheck((await app.submitInquiry(recovered, retained.body, retained.token)).status === 'accepted_replay',
    'A retained inquiry could not be matched without a duplicate.');
  const suppressed = restored.prepare(`SELECT count(*) AS value FROM notification_outbox
    WHERE state = 'unknown' AND failure_category = 'restore_suppressed' AND lease_token IS NULL AND lease_until IS NULL
    AND inquiry_id IN (?, ?, ?)`).get(...inbox.slice(1, 4).map(row => row.inquiryId)).value;
  const preservedTerminal = restored.prepare(`SELECT count(*) AS value FROM notification_outbox WHERE
    (inquiry_id = ? AND state = 'provider_accepted' AND provider_event_id = 'drill-receipt')
    OR (inquiry_id = ? AND state = 'failed') OR (inquiry_id = ? AND state = 'unknown' AND failure_category IS NULL)
  `).get(...inbox.slice(4).map(row => row.inquiryId)).value;
  requireCheck(suppressed === criticalStates.length && preservedTerminal === 3, 'Historical notification states were not contained.');
  requireCheck(reconciliation.suppressedNotifications === suppressed && reconciliation.deletedInquiries === 1
    && reconciliation.inquiryDispositions === 1 && reconciliation.revisionRevocations === 1,
  'The recovery summary did not match verified effects.');

  let sendCalls = 0;
  const result = await app.processNotificationBatch(recovered.db, {
    async send() {
      sendCalls += 1;
      return { status: 'unknown' };
    },
  }, archivedAt + 90_000);
  requireCheck(sendCalls === 0 && result.leased === 0, 'The notification runner attempted a historical send.');
  const repeated = await app.reconcileRestoredDatabase(recovered.db, journalBinding, source.db);
  const checkpoint = restored.prepare('SELECT journal_sequence FROM recovery_checkpoint WHERE singleton = 1').get();
  requireCheck(repeated.journalSequence === reconciliation.journalSequence
    && checkpoint.journal_sequence === reconciliation.journalSequence
    && repeated.suppressedNotifications === 0 && repeated.deletedInquiries === 0,
    'Repeat recovery changed its checkpoint or suppressed the same notifications again.');
  requireCheck(JSON.stringify(recordCounts(restored)) === JSON.stringify(after), 'Recovery verification changed the restored counts.');
  requireCheck(schemaChecksum(restored) === archivedSchema, 'Reconciliation changed the database schema.');
  const recoveryDurationMs = Number((performance.now() - startedRecovery).toFixed(2));

  for (const path of [primaryPath, journalPath, archivePath, restorePath]) {
    requireCheck(((await stat(path)).mode & 0o777) === protectedMode, 'A drill database file was not mode 0600.');
  }
  const code = await Promise.all(['dispositions.ts', 'capture.ts', 'editing.ts', 'notifications.ts', 'store.ts', 'retention-policy.ts']
    .map(async name => ({ name, sha256: checksum(await readFile(new URL(name, serverRoot))) })));

  return {
    drill: 'HC-10 / HC-T08',
    status: 'passed',
    environment: 'isolated synthetic Node SQLite',
    runStartedAt: fixtureStarted,
    runtime: { node: process.versions.node, sqlite: process.versions.sqlite },
    archive: { sha256: archiveChecksum, schemaSha256: archivedSchema, release: archivedGeneration, counts: archivedCounts },
    migrations,
    journalMigrations,
    code,
    recovery: {
      recoveryDurationMs,
      observedSimulatedArchiveAgeMs: 90_000,
      postArchiveAcceptedInquiriesMissing: 1,
      counts: after,
      journalSequence: reconciliation.journalSequence,
      repeatSuppressedNotifications: repeated.suppressedNotifications,
      captureClosed: true,
      withdrawnArticleUnavailable: true,
      suppressedHistoricalNotifications: suppressed,
      providerSendCalls: sendCalls,
    },
  };
}

try {
  process.umask(0o077);
  const folder = await mkdtemp(join(tmpdir(), 'nyco-hc10-'));
  const databases = [];
  let report;
  try {
    await chmod(folder, 0o700);
    report = await drill(folder, databases);
  } finally {
    try {
      for (const db of databases.reverse()) db.close();
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
  }
  console.log(JSON.stringify(report, null, 2));
} catch (error) {
  console.error(error instanceof DrillError ? error.message : 'HC-10 drill failed before verification completed.');
  process.exitCode = 1;
}
