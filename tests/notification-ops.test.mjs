import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { after, before, test } from 'node:test';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';

const serverRoot = new URL('../src/lib/server/', import.meta.url).href;
const hook = registerHooks({
  resolve(specifier, context, next) {
    return next(context.parentURL?.startsWith(serverRoot) && /^\.\/[a-z-]+$/.test(specifier) ? `${specifier}.ts` : specifier, context);
  },
});
const { latestMailTest, listNotificationOperations, reconcileNotification, runMailTest } = await import('../src/lib/server/notification-ops.ts');
const { processNotificationBatch } = await import('../src/lib/server/notifications.ts');
hook.deregister();

const runtime = new Miniflare(convertV4MiniflareOptions({
  modules: true, script: 'export default {}', d1Databases: { DB: 'notification-ops-test' },
}));
let db;
let owner;
let capturedAt;

before(async () => {
  db = await runtime.getD1Database('DB');
  owner = { db, isOwner: true };
  const directory = new URL('../migrations/', import.meta.url);
  for (const migration of (await readdir(directory)).filter(name => name.endsWith('.sql')).sort()) {
    await db.exec((await readFile(new URL(migration, directory), 'utf8')).replaceAll('\n', ' '));
  }
  capturedAt = new Date().toISOString();
  const fixture = id => db.prepare(`INSERT INTO inquiries
    (id, attempt_hash, request_hash, config_revision, name, email, intent, service, service_label, description, created_at)
    VALUES (?, ?, 'synthetic', 'revision', 'Synthetic Visitor', 'lead@example.test', 'project', 'websites', 'Websites', 'Synthetic inquiry description', ?)`)
    .bind(id, `attempt-${id}`, capturedAt);
  await db.batch([
    db.prepare("INSERT INTO content_items (id, type, path) VALUES ('test-item', 'form_settings', '/test/')"),
    db.prepare("INSERT INTO content_revisions VALUES ('revision', 'test-item', 1, '{}', 'synthetic', ?)").bind(capturedAt),
    fixture('unknown-fixture'), fixture('failed-fixture'), fixture('queued-fixture'),
  ]);
});
after(() => runtime.dispose());

test('owner mail operations expose safe metadata, not visitor data, while reconciliation never starts another send', async () => {
  let transportCalls = 0;
  const at = Date.parse(capturedAt) + 1000;
  const fake = {
    async send() {
      transportCalls++;
      return transportCalls === 1 ? { status: 'unknown' } : { status: 'failed', category: 'unauthorized' };
    },
  };
  await processNotificationBatch(db, fake, at, 'unknown-fixture');
  await processNotificationBatch(db, fake, at, 'failed-fixture');

  const [unknown] = await listNotificationOperations(owner, 'unknown');
  assert.equal(unknown.state, 'unknown');
  assert.equal(unknown.attempts, 1);
  assert.equal(unknown.lastAttemptAt, new Date(at).toISOString());
  assert.match(unknown.reason, /could not be confirmed/);
  assert.equal((await listNotificationOperations(owner, 'failed'))[0].state, 'failed');
  assert.equal((await listNotificationOperations(owner, 'queued'))[0].lastAttemptAt, null);
  assert.doesNotMatch(JSON.stringify(await listNotificationOperations(owner, 'all')), /lead@example\.test|Synthetic Visitor/);

  const key = crypto.randomUUID();
  const reviewed = { action: 'reviewed_no_receipt' };
  assert.deepEqual(await reconcileNotification(owner, unknown.id, key, reviewed), reviewed);
  assert.deepEqual(await reconcileNotification(owner, unknown.id, key, reviewed), reviewed);
  const [latest] = await listNotificationOperations(owner, 'unknown');
  assert.equal(latest.state, 'unknown');
  assert.equal(latest.reconciliation, 'reviewed_no_receipt');
  assert.equal((await listNotificationOperations(owner, 'attention')).some(row => row.id === unknown.id), false);
  assert.equal((await processNotificationBatch(db, fake, at + 5000, unknown.id)).leased, 0);
  assert.equal(transportCalls, 2);
});

test('confirmed test mail reserves one transport attempt and requires an explicit new request after cooldown', async () => {
  const messages = [];
  const fake = { async send(message) { messages.push(message); return { status: 'accepted', providerId: 'synthetic' }; } };
  const key = crypto.randomUUID();
  await assert.rejects(() => runMailTest(owner, key, { confirm: false }, fake), { code: 'confirm_mail_test' });
  await assert.rejects(() => runMailTest({ db, isOwner: false }, key, { confirm: true }, fake), /Owner access required/);
  const outcomes = await Promise.all([
    runMailTest(owner, key, { confirm: true }, fake), runMailTest(owner, key, { confirm: true }, fake),
  ]);
  assert.ok(outcomes.some(result => result.state === 'provider_accepted'));
  assert.equal(messages.length, 1);
  assert.equal(messages[0].subject, 'NYCO notification test');
  assert.doesNotMatch(JSON.stringify(messages[0]), /lead@example\.test|Synthetic inquiry/);
  assert.equal((await runMailTest(owner, key, { confirm: true }, fake)).state, 'provider_accepted');
  assert.equal((await latestMailTest(owner)).state, 'provider_accepted');
  await assert.rejects(() => runMailTest(owner, crypto.randomUUID(), { confirm: true }, fake), { code: 'mail_test_cooldown' });
  assert.equal(messages.length, 1);
});
