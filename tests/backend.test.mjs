import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { after, before, test } from 'node:test';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';

// Resolve the same extensionless TypeScript imports Astro compiles for the Worker.
const serverRoot = new URL('../src/lib/server/', import.meta.url).href;
const hook = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (context.parentURL?.startsWith(serverRoot) && /^\.\/[a-z-]+$/.test(specifier)) {
      return nextResolve(`${specifier}.ts`, context);
    }
    return nextResolve(specifier, context);
  },
});
const [{ getPublicForm, getPublicPage, getFormerProjectRoute, getContent, getRevision, getInquiry, listInquiries, listRevisions }, capture, editing, { defaultForm }, { readBody }, { processNotificationBatch }, { getInquiryRetention, getRetentionPolicy }, { addMedia }] = await Promise.all([
  import('../src/lib/server/store.ts'),
  import('../src/lib/server/capture.ts'),
  import('../src/lib/server/editing.ts'),
  import('../src/lib/server/models.ts'),
  import('../src/lib/server/http.ts'),
  import('../src/lib/server/notifications.ts'),
  import('../src/lib/server/retention.ts'),
  import('../src/lib/server/media.ts'),
]);
hook.deregister();

const local = new Miniflare(convertV4MiniflareOptions({
  modules: true,
  script: 'export default {}',
  d1Databases: { DB: 'nyco-contract-test', DISPOSITION_DB: 'nyco-disposition-contract-test' },
  r2Buckets: { MEDIA: 'nyco-media-contract-test' },
}));
const when = '2026-12-06T00:00:00.000Z';
let owner;
let visitor;
let db;
let dispositionDb;

async function applyMigrations(binding, source) {
  const directory = new URL(source, import.meta.url);
  for (const migration of (await readdir(directory)).filter(name => name.endsWith('.sql')).sort()) {
    const sql = await readFile(new URL(migration, directory), 'utf8');
    await binding.exec(sql.replaceAll('\n', ' '));
  }
}

before(async () => {
  db = await local.getD1Database('DB');
  dispositionDb = await local.getD1Database('DISPOSITION_DB');
  await applyMigrations(db, '../migrations/');
  await applyMigrations(dispositionDb, '../journal-migrations/');
  await db.batch([
    db.prepare("INSERT INTO content_items (id, type, path) VALUES ('contact-form', 'form_settings', '/settings/contact/')"),
    db.prepare("INSERT INTO content_revisions VALUES ('fixture-form', 'contact-form', 1, ?, 'synthetic', ?)")
      .bind(JSON.stringify({ title: 'Contact form', description: '', body: '', sections: [], config: { ...defaultForm, enabled: true } }), when),
    db.prepare("UPDATE content_items SET draft_revision_id = 'fixture-form', version = 1 WHERE id = 'contact-form'"),
    db.prepare("INSERT INTO release_sets (generation, checksum, created_at) VALUES (1, 'synthetic-test', ?)").bind(when),
    db.prepare("INSERT INTO release_routes VALUES (1, 'contact-form', 'fixture-form')"),
    db.prepare('UPDATE live_release SET generation = 1'),
    db.prepare('UPDATE capture_control SET emergency_closed = 0'),
  ]);
  visitor = { db, dispositionDb, localPreview: true, attemptSecret: 'contract-test-signing-key', fallbackEmail: 'owner@example.test' };
  owner = { ...visitor, isOwner: true };
});

after(() => local.dispose());

function hasCode(code) {
  return error => error.code === code;
}

const inquiry = {
  name: 'Synthetic visitor', email: 'test@example.test', intent: 'project', service: 'websites',
  description: 'A synthetic inquiry about a website for a small business.',
};

const article = {
  type: 'article', slug: 'synthetic-article', title: 'Planning a new site', description: 'A practical guide.',
  body: 'Begin by defining the goal for the site.', sections: [{ heading: 'Audience', paragraphs: ['List the needs of your visitors.'] }],
};

async function publish(revisionId, extra = {}) {
  const input = { revisionIds: [revisionId], ...extra };
  const review = await editing.reviewRelease(owner, input);
  assert.deepEqual(review.blockers, []);
  const candidate = { ...input, checksum: review.checksum, generation: review.generation };
  const key = crypto.randomUUID();
  const result = await editing.publishRelease(owner, key, candidate);
  assert.deepEqual(await editing.publishRelease(owner, key, candidate), result);
  return result;
}

test('duplicate JSON members are rejected before business validation', async () => {
  const request = new Request('http://127.0.0.1/api/v1/inquiries', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: '{"inquiry":{"name":"A","\\u006eame":"B"}}',
  });
  await assert.rejects(() => readBody(request), hasCode('invalid_request'));
});

test('a full inquiry rate window keeps its stored counter at the limit', async () => {
  const limitedVisitor = { ...visitor, cfClientIp: '192.0.2.80' };
  const count = () => db.prepare('SELECT sum(hits) AS hits FROM rate_windows').first();
  await capture.checkRateLimit(limitedVisitor, 'limit-fixture', 1);
  const used = await count();
  await assert.rejects(() => capture.checkRateLimit(limitedVisitor, 'limit-fixture', 1), hasCode('rate_limited'));
  assert.deepEqual(await count(), used);
});

test('media upload accepts prepared still images and declines embedded photo metadata', async () => {
  const bucket = await local.getR2Bucket('MEDIA');
  // The fixtures are 3 × 2 browser-compatible WebP images, with transparency and a synthetic EXIF description.
  const opaque = 'UklGRjYAAABXRUJQVlA4ICoAAACwAQCdASoDAAIAAUAmJZgCdLoABGaAAP7xTa/G83mta3/cHLlxBPsAAAA=';
  const transparent = 'UklGRlgAAABXRUJQVlA4WAoAAAAQAAAAAgAAAQAAQUxQSAcAAAAAf39/f39/AFZQOCAqAAAAsAEAnQEqAwACAAFAJiWYAnS6AARmgAD+8U2vxvN5rWt/3By5cQT7AAAA';
  const withMetadata = 'UklGRoYAAABXRUJQVlA4WAoAAAAIAAAAAgAAAQAAVlA4ICoAAACwAQCdASoDAAIAAUAmJZgCdLoABGaAAP7xTa/G83mta3/cHLlxBPsAAABFWElGNgAAAE1NACoAAAAIAAEBDgACAAAAHAAAABoAAAAAU3ludGhldGljIHBob3RvIGRlc2NyaXB0aW9uAA==';
  function upload(id, full) {
    const body = new FormData();
    body.set('name', 'Test image');
    body.set('alt', 'A small solid rectangle');
    body.set('caption', '');
    body.set('rights', 'media-fixture');
    body.set('confirmed', 'yes');
    body.set('full', new Blob([Buffer.from(full, 'base64')], { type: 'image/webp' }), 'full.webp');
    body.set('thumb', new Blob([Buffer.from(transparent, 'base64')], { type: 'image/webp' }), 'thumb.webp');
    return addMedia(owner, { MEDIA: bucket }, new Request('http://127.0.0.1/api/v1/admin/media/', {
      method: 'POST', headers: { 'Idempotency-Key': id }, body,
    }));
  }
  const id = crypto.randomUUID();
  await assert.rejects(() => upload(id, withMetadata), hasCode('invalid_media'));
  assert.equal(await bucket.head(`${id}/full`), null);
  const asset = await upload(id, opaque);
  assert.deepEqual([asset.width, asset.height, asset.thumbnailWidth, asset.thumbnailHeight], [3, 2, 3, 2]);
  assert.ok(await bucket.head(`${id}/full`));
  assert.ok(await bucket.head(`${id}/thumb`));
});

test('draft revisions remain private until an explicit atomic release', async () => {
  const requestKey = crypto.randomUUID();
  const created = await editing.createArticle(owner, requestKey, article);
  assert.deepEqual(await editing.createArticle(owner, requestKey, article), created);
  assert.equal(await getPublicPage(visitor, '/insights/synthetic-article/'), null);
  await assert.rejects(() => getRevision(visitor, created.revisionId), /Owner access required/);
  assert.equal((await getRevision(owner, created.revisionId)).title, article.title);

  const firstRelease = await publish(created.revisionId);
  assert.equal(firstRelease.generation, 2);
  assert.equal((await getPublicPage(visitor, '/insights/synthetic-article/')).title, article.title);
  assert.equal(await getPublicPage({ ...visitor, localPreview: false }, '/insights/synthetic-article/'), null);

  const { type, slug, ...draft } = article;
  const contenders = await Promise.allSettled(['Revised draft A', 'Revised draft B'].map(title =>
    editing.saveDraft(owner, created.id, 1, crypto.randomUUID(), { ...draft, title })));
  assert.equal(contenders.filter(result => result.status === 'fulfilled').length, 1);
  const stale = contenders.find(result => result.status === 'rejected');
  assert.equal(stale.reason.code, 'version_conflict');
  assert.equal((await getContent(owner, created.id)).version, 2);
  assert.equal((await getPublicPage(visitor, '/insights/synthetic-article/')).title, article.title);
  assert.deepEqual((await listRevisions(owner, created.id)).map(item => [item.version, item.isDraft, item.isPublished]), [
    [2, true, false], [1, false, true],
  ]);
  await db.prepare("INSERT INTO content_revocations VALUES (?, 'fixture-withdrawal', ?)").bind(created.revisionId, when).run();
  assert.equal(await getPublicPage(visitor, '/insights/synthetic-article/'), null);
  const withdrawn = await editing.reviewRelease(owner, { revisionIds: [created.revisionId] });
  assert.match(withdrawn.blockers[0], /withdrawn/);
});

test('capture commits one outbox record and supports same-attempt retry after closure', async () => {
  const config = await getPublicForm(visitor);
  assert.equal(config.enabled, true);
  const token = await capture.issueAttempt(visitor, config);
  const pendingToken = await capture.issueAttempt(visitor, config);
  const payload = { configRevision: config.configRevision, inquiry };
  await assert.rejects(() => capture.submitInquiry(visitor, { ...payload, inquiry: { ...inquiry, email: 'not-an-email' } }, token), hasCode('invalid_fields'));
  const receipts = await Promise.all([
    capture.submitInquiry(visitor, payload, token), capture.submitInquiry(visitor, payload, token),
  ]);
  assert.deepEqual(receipts.map(receipt => receipt.status).sort(), ['accepted', 'accepted_replay']);
  const items = await listInquiries(owner);
  assert.equal(items.length, 1);
  assert.ok(receipts.every(receipt => receipt.inquiryId === items[0].id));
  assert.equal(items[0].notificationStatus, 'queued');
  assert.equal((await db.prepare('SELECT count(*) AS count FROM notification_outbox').first()).count, 1);
  await assert.rejects(() => capture.submitInquiry(visitor, { ...payload, inquiry: { ...inquiry, name: 'Another' } }, token), hasCode('attempt_conflict'));

  await editing.closeForm(owner, 2, crypto.randomUUID(), { confirm: true });
  assert.equal((await getPublicForm(visitor)).enabled, false);
  assert.equal((await capture.submitInquiry(visitor, payload, token)).status, 'accepted_replay');
  await assert.rejects(() => capture.submitInquiry(visitor, payload, pendingToken), hasCode('form_closed'));

  const { id, version } = items[0];
  assert.equal(Date.parse(items[0].deleteDueAt) - Date.parse(items[0].createdAt), 90 * 86_400_000);
  assert.equal(items[0].retentionPolicyRef, 'local-synthetic-90d');
  const updated = await editing.triageInquiry(owner, id, version, crypto.randomUUID(), { status: 'in_progress' });
  assert.equal(updated.version, version + 1);
  assert.equal((await listInquiries(owner, 'in_progress'))[0].notificationStatus, 'queued');
  await assert.rejects(() => editing.deleteInquiry(owner, id, version, crypto.randomUUID(), { confirm: true }), hasCode('version_conflict'));

  const deleteKey = crypto.randomUUID();
  assert.deepEqual(await editing.deleteInquiry(owner, id, updated.version, deleteKey, { confirm: true }), { deleted: true });
  assert.deepEqual(await editing.deleteInquiry(owner, id, updated.version, deleteKey, { confirm: true }), { deleted: true });
  assert.equal((await listInquiries(owner)).length, 0);
  assert.equal((await db.prepare('SELECT count(*) AS count FROM notification_outbox').first()).count, 0);
  const journaled = await dispositionDb.prepare('SELECT target_id, operation_id FROM disposition_events WHERE target_id = ?').bind(id).first();
  assert.deepEqual(journaled, { target_id: id, operation_id: deleteKey });
  await assert.rejects(() => capture.submitInquiry(visitor, payload, token), hasCode('attempt_conflict'));
});

test('published form settings change the server-accepted fields and reject stale attempts', async () => {
  const before = await getPublicForm(visitor);
  const formDraft = (await getContent(owner, 'contact-form')).draft;
  await publish(formDraft.id, { confirmFallback: true, reopen: true });
  const reopen = await getPublicForm(visitor);
  const oldAttempt = await capture.issueAttempt(visitor, reopen);
  assert.equal(reopen.configRevision, before.configRevision);
  const { title, description, body, sections, config } = formDraft;
  const update = await editing.saveDraft(owner, 'contact-form', 1, crypto.randomUUID(), {
    title, description, body, sections, config: { ...config, showCompany: false, serviceCodes: ['automation-ai'] },
  });
  assert.equal((await getPublicForm(visitor)).showCompany, true);
  await publish(update.revisionId);
  const current = await getPublicForm(visitor);
  assert.equal(current.showCompany, false);
  assert.deepEqual(current.services.map(choice => choice.code), ['automation-ai', 'not-sure']);
  await assert.rejects(() => capture.submitInquiry(visitor, { configRevision: reopen.configRevision, inquiry }, oldAttempt), hasCode('config_changed'));
  const token = await capture.issueAttempt(visitor, current);
  const newPayload = { configRevision: current.configRevision, inquiry: { ...inquiry, service: 'not-sure' } };
  await assert.rejects(() => capture.submitInquiry(visitor, { ...newPayload, inquiry: { ...newPayload.inquiry, company: '' } }, token), hasCode('invalid_fields'));
  assert.equal((await capture.submitInquiry(visitor, newPayload, token)).status, 'accepted');
});


test('the notification runner leases once, reuses the provider key, and stops on an unknown outcome', async () => {
  const calls = [];
  const provider = {
    async send(message) {
      calls.push(message);
      if (calls.length === 1) return { status: 'retryable', category: 'throttled' };
      throw new Error('synthetic transport loss');
    },
  };
  const start = Date.now();
  const concurrent = await Promise.all([
    processNotificationBatch(db, provider, start), processNotificationBatch(db, provider, start),
  ]);
  assert.deepEqual(concurrent.flatMap(result => result.states), ['retry_wait']);
  assert.equal(calls.length, 1);
  assert.doesNotMatch(calls[0].body, /Synthetic visitor|test@example\.test|small business/);
  assert.equal((await listInquiries(owner))[0].notificationStatus, 'retry_wait');

  const retry = await processNotificationBatch(db, provider, start + 120_000);
  assert.deepEqual(retry.states, ['unknown']);
  assert.equal(calls[0].idempotencyKey, calls[1].idempotencyKey);
  assert.equal((await listInquiries(owner))[0].notificationStatus, 'unknown');
  assert.equal((await processNotificationBatch(db, provider, start + 240_000)).leased, 0);
  assert.equal(calls.length, 2);
});

test('a submission dispatch only processes its own queued notification', async () => {
  const config = await getPublicForm(visitor);
  const payload = { configRevision: config.configRevision, inquiry: { ...inquiry, service: 'not-sure' } };
  const queued = await capture.submitInquiry(visitor, payload, await capture.issueAttempt(visitor, config));
  const latest = await capture.submitInquiry(visitor, payload, await capture.issueAttempt(visitor, config));
  const keys = [];
  const provider = {
    async send({ idempotencyKey }) {
      keys.push(idempotencyKey);
      return { status: 'accepted', providerId: 'synthetic-acceptance' };
    },
  };
  const result = await processNotificationBatch(db, provider, Date.now(), latest.inquiryId);
  assert.deepEqual(result.states, ['provider_accepted']);
  assert.deepEqual(keys, [`nyco-inquiry:${latest.inquiryId}`]);
  assert.equal((await listInquiries(owner)).find(item => item.id === queued.inquiryId).notificationStatus, 'queued');
});


test('approved policy and independent journal gate a production retention configuration', async () => {
  assert.equal(getRetentionPolicy({ ...visitor, localPreview: false }), null);
  const policy = { retentionDays: 90, retentionPolicyRef: 'approved-policy-v1' };
  assert.equal(getRetentionPolicy({ ...visitor, ...policy, localPreview: false }).canDelete, true);
  assert.equal(getRetentionPolicy({ ...visitor, ...policy, localPreview: false, dispositionDb: db }).canDelete, false);
  assert.equal((await getPublicForm({ ...visitor, dispositionDb: undefined })).enabled, false);
  const { configRevision } = await getPublicForm(visitor);
  await db.prepare("UPDATE content_revisions SET eligibility = 'approved' WHERE id = ?").bind(configRevision).run();
  try {
    const productionVisitor = { ...visitor, ...policy, localPreview: false };
    const policyOwner = { ...productionVisitor, isOwner: true };
    assert.equal((await getPublicForm({ ...visitor, localPreview: false })).enabled, false);
    assert.equal((await getPublicForm(productionVisitor)).enabled, false);
    const privacy = {
      title: 'Synthetic privacy policy', description: 'Safe test policy.', body: 'Policy for synthetic inquiries.',
      sections: [{ heading: 'Records', paragraphs: ['This policy covers test inquiries.'] }],
      legal: { effectiveDate: '2026-01-01', contactEmail: 'privacy@example.test', ...policy,
        processors: [{ name: 'Synthetic store', purpose: 'Stores synthetic data.' }] },
    };
    await db.batch([
      db.prepare("INSERT INTO content_items (id,type,path) VALUES ('test-privacy','legal','/privacy/')"),
      db.prepare("INSERT INTO content_revisions VALUES ('test-privacy-v1','test-privacy',1,?,'unreviewed',?)")
        .bind(JSON.stringify(privacy), new Date().toISOString()),
      db.prepare("UPDATE content_items SET version = 1, draft_revision_id = 'test-privacy-v1' WHERE id = 'test-privacy'"),
    ]);
    const approval = await editing.approveRevision(policyOwner, 'test-privacy-v1', 1, crypto.randomUUID(),
      { approvalRef: 'PRIVACY-TEST', confirm: true });
    assert.equal(approval.approval.reference, 'PRIVACY-TEST');
    const review = await editing.reviewRelease(policyOwner, { revisionIds: ['test-privacy-v1'] });
    assert.deepEqual(review.blockers, []);
    await editing.publishRelease(policyOwner, crypto.randomUUID(), {
      revisionIds: review.revisionIds, checksum: review.checksum, generation: review.generation,
    });
    assert.equal((await getPublicForm(productionVisitor)).enabled, true);
    assert.equal((await getPublicForm({ ...productionVisitor, stagingPreview: true, inquiryCaptureBlocked: false })).enabled, true);
    assert.equal((await getPublicForm({ ...productionVisitor, stagingPreview: true, inquiryCaptureBlocked: true })).enabled, false);
    await assert.rejects(() => capture.submitInquiry({ ...productionVisitor, inquiryCaptureBlocked: true }, {}, ''), hasCode('form_closed'));
    assert.equal((await getPublicForm({ ...productionVisitor, retentionDays: 91 })).enabled, false);
    assert.equal((await getPublicForm({ ...productionVisitor, requirePublishedTerms: true })).enabled, false);
    assert.equal((await getPublicPage(productionVisitor, '/privacy/')).legal.retentionPolicyRef, undefined);
    const mixedBinding = { prepare: sql => db.prepare(sql) };
    assert.equal((await getPublicForm({ ...productionVisitor, dispositionDb: mixedBinding })).enabled, false);
    const unavailableJournal = { prepare() { throw new Error('synthetic journal outage'); } };
    const unavailable = await getPublicForm({ ...productionVisitor, dispositionDb: unavailableJournal });
    assert.equal(unavailable.enabled, false);
    assert.equal(unavailable.fallbackEmail, productionVisitor.fallbackEmail);
    await editing.closeForm({ ...policyOwner, dispositionDb: unavailableJournal }, unavailable.releaseGeneration, crypto.randomUUID(), { confirm: true });
    assert.equal((await getPublicForm(productionVisitor)).enabled, false);
  } finally {
    await db.prepare("UPDATE content_revisions SET eligibility = 'synthetic' WHERE id = ?").bind(configRevision).run();
    await db.prepare('UPDATE capture_control SET emergency_closed = 0 WHERE singleton = 1').run();
  }
  await assert.rejects(() => getInquiryRetention(visitor), /Owner access required/);
});

test('production publishing requires an owner approval on the exact immutable revision', async () => {
  const productionOwner = { ...owner, localPreview: false };
  const productionVisitor = { ...visitor, localPreview: false };
  const draft = { type: 'article', slug: 'approval-test', title: 'Approval test', description: 'Synthetic example',
    body: 'Review only until explicitly activated.', sections: [{ heading: 'Test', paragraphs: ['Complete.'] }] };
  const { id, revisionId } = await editing.createArticle(productionOwner, crypto.randomUUID(), draft);
  const before = await editing.reviewRelease(productionOwner, { revisionIds: [revisionId] });
  assert.equal((await getContent(productionOwner, id)).draft.approvalStatus, 'unreviewed');
  assert.match(before.blockers.join(' '), /explicit approval/);
  const request = { approvalRef: 'EDITORIAL-TEST', confirm: true };
  await assert.rejects(() => editing.approveRevision(productionVisitor, revisionId, 1, crypto.randomUUID(), request), /Owner access required/);
  await assert.rejects(() => editing.approveRevision(productionOwner, revisionId, 2, crypto.randomUUID(), request), hasCode('version_conflict'));
  const key = crypto.randomUUID();
  const approval = await editing.approveRevision(productionOwner, revisionId, 1, key, request);
  assert.deepEqual(await editing.approveRevision(productionOwner, revisionId, 1, key, request), approval);
  assert.equal((await getContent(productionOwner, id)).draft.approvalStatus, 'approved');
  assert.equal(await getPublicPage(productionVisitor, '/insights/approval-test/'), null);
  const after = await editing.reviewRelease(productionOwner, { revisionIds: [revisionId] });
  assert.deepEqual(after.blockers, []);
  await editing.publishRelease(productionOwner, crypto.randomUUID(), {
    revisionIds: after.revisionIds, checksum: after.checksum, generation: after.generation,
  });
  assert.equal((await getPublicPage(productionVisitor, '/insights/approval-test/')).title, draft.title);
  const { type, slug, ...input } = draft;
  const next = await editing.saveDraft(productionOwner, id, 1, crypto.randomUUID(), { ...input, title: 'New draft requires review' });
  const previewRevision = await getRevision(productionOwner, next.revisionId);
  assert.equal(previewRevision.approvalStatus, 'unreviewed');
  assert.equal((await getPublicPage({ ...productionOwner, previewRevision }, '/insights/approval-test/')).title, 'New draft requires review');
  assert.equal((await getPublicPage({ ...productionVisitor, previewRevision }, '/insights/approval-test/')).title, draft.title);
  assert.equal((await getPublicPage(productionVisitor, '/insights/approval-test/')).title, draft.title);
  await db.prepare('INSERT INTO content_revocations VALUES (?, ?, ?)').bind(revisionId, 'test-withdrawal', new Date().toISOString()).run();
  assert.equal(await getPublicPage(productionVisitor, '/insights/approval-test/'), null);
  const withdrawn = await editing.reviewRelease(productionOwner, { revisionIds: [revisionId] });
  assert.match(withdrawn.blockers.join(' '), /withdrawn/);
});

test('a project needs separate approval and retains its prior released addresses when renamed', async () => {
  const productionOwner = { ...owner, localPreview: false };
  const productionVisitor = { ...visitor, localPreview: false };
  const project = { slug: 'launch-demo', kind: 'demo', service: 'websites', clientName: 'PRIVATE-CLIENT', challenge: 'Outline a test challenge.',
    solution: 'Deliver a synthetic workflow.', role: 'Design the demonstration.', results: 'PRIVATE-RESULTS', evidenceRef: 'PRIVATE-REF',
    permissionRef: 'PRIVATE-PERMISSION', showClient: true, showMedia: false, showResults: false, coverId: '', galleryIds: [],
    liveUrl: '', relatedServices: [], featured: false, sortOrder: 10 };
  const input = { title: 'Synthetic work', description: 'A demonstration project.', body: '', sections: [], project };
  const initial = await editing.createProject(productionOwner, crypto.randomUUID(), { type: 'project', slug: project.slug, ...input });
  async function approveAndActivate(revision) {
    await editing.approveRevision(productionOwner, revision.revisionId, revision.version, crypto.randomUUID(), {
      approvalRef: 'WORK-TEST', confirm: true,
    });
    const review = await editing.reviewRelease(productionOwner, { revisionIds: [revision.revisionId] });
    assert.deepEqual(review.blockers, []);
    await editing.publishRelease(productionOwner, crypto.randomUUID(), {
      revisionIds: review.revisionIds, checksum: review.checksum, generation: review.generation,
    });
  }
  assert.equal(await getPublicPage(productionVisitor, '/work/launch-demo/'), null);
  assert.equal((await getContent(productionOwner, initial.id)).draft.project.showClient, false);
  await approveAndActivate(initial);
  const projected = await getPublicPage(productionVisitor, '/work/launch-demo/');
  assert.doesNotMatch(JSON.stringify(projected), /PRIVATE-/);
  const second = await editing.saveDraft(productionOwner, initial.id, 1, crypto.randomUUID(), { ...input, project: { ...project, slug: 'second-demo' } });
  await approveAndActivate(second);
  const third = await editing.saveDraft(productionOwner, initial.id, 2, crypto.randomUUID(), { ...input, project: { ...project, slug: 'third-demo' } });
  await approveAndActivate(third);
  assert.equal((await getPublicPage(productionVisitor, '/work/third-demo/')).sourcePath, '/work/launch-demo/');
  assert.equal(await getFormerProjectRoute(productionVisitor, '/work/launch-demo/'), '/work/third-demo/');
  assert.equal(await getFormerProjectRoute(productionVisitor, '/work/second-demo/'), '/work/third-demo/');
  const internal = await editing.createProject(productionOwner, crypto.randomUUID(), { ...input, type: 'project', slug: 'internal-test',
    project: { ...project, slug: 'internal-test', kind: 'internal', clientName: '', permissionRef: '' } });
  const internalDraft = (await getContent(productionOwner, internal.id)).draft.project;
  assert.equal(internalDraft.clientName, '');
  assert.equal(internalDraft.showClient, false);
  const competing = await editing.createProject(productionOwner, crypto.randomUUID(), { type: 'project', slug: 'third-demo', ...input,
    project: { ...project, slug: 'third-demo' } });
  await editing.approveRevision(productionOwner, competing.revisionId, competing.version, crypto.randomUUID(), {
    approvalRef: 'COMPETING-TEST', confirm: true,
  });
  const conflict = await editing.reviewRelease(productionOwner, { revisionIds: [competing.revisionId] });
  assert.match(conflict.blockers.join(' '), /already used by another published page/);
  await assert.rejects(() => editing.publishRelease(productionOwner, crypto.randomUUID(), {
    revisionIds: conflict.revisionIds, checksum: conflict.checksum, generation: conflict.generation,
  }), hasCode('release_blocked'));
  await db.prepare('INSERT INTO content_revocations VALUES (?, ?, ?)').bind(initial.revisionId, 'test-withdrawal', when).run();
  assert.equal(await getFormerProjectRoute(productionVisitor, '/work/launch-demo/'), null);
  assert.equal(await getFormerProjectRoute(productionVisitor, '/work/second-demo/'), '/work/third-demo/');
});

test('the public fallback changes only after the reviewed release confirms it', async () => {
  const contact = await getContent(owner, 'contact-form');
  const current = await getPublicForm(visitor);
  const { title, description, body, sections, config } = contact.draft;
  const next = await editing.saveDraft(owner, contact.id, contact.version, crypto.randomUUID(), {
    title, description, body, sections, config: { ...config, fallbackEmail: 'alternate@example.test', submitLabel: 'Contact our desk' },
  });
  assert.equal((await getPublicForm(visitor)).fallbackEmail, current.fallbackEmail);
  const blocked = await editing.reviewRelease(owner, { revisionIds: [next.revisionId] });
  assert.match(blocked.blockers.join(' '), /Confirm the new public fallback email/);
  await publish(next.revisionId, { confirmFallback: true });
  assert.equal((await getPublicForm(visitor)).fallbackEmail, 'alternate@example.test');
  assert.equal((await getPublicForm(visitor)).submitLabel, 'Contact our desk');
});

test('an inquiry can receive one bounded extension under a recorded approval', async () => {
  const [item] = await listInquiries(owner);
  const key = crypto.randomUUID();
  const approval = { days: 7, reason: 'active_inquiry', approvalRef: 'fixture-approval-1' };
  await assert.rejects(() => editing.extendInquiryRetention(owner, item.id, item.version, key, { ...approval, days: 31 }), hasCode('invalid_retention_extension'));
  const extended = await editing.extendInquiryRetention(owner, item.id, item.version, key, approval);
  assert.equal(Date.parse(extended.deleteDueAt) - Date.parse(item.deleteDueAt), 7 * 86_400_000);
  assert.equal(extended.version, item.version + 1);
  assert.deepEqual(await editing.extendInquiryRetention(owner, item.id, item.version, key, approval), extended);
  assert.equal((await getInquiry(owner, item.id)).retentionExtensionDays, 7);
  await assert.rejects(() => editing.extendInquiryRetention(owner, item.id, extended.version, crypto.randomUUID(), approval), hasCode('extension_unavailable'));
  assert.ok((await getInquiryRetention(owner)).upcoming.some(row => row.id === item.id));
});

test('deletion waits for an active mail lease and an independent durable receipt', async () => {
  const config = await getPublicForm(visitor);
  const payload = { configRevision: config.configRevision, inquiry: { ...inquiry, service: 'not-sure' } };
  const attempt = await capture.issueAttempt(visitor, config);
  const { inquiryId } = await capture.submitInquiry(visitor, payload, attempt);
  const item = await getInquiry(owner, inquiryId);
  const key = crypto.randomUUID();

  await db.prepare("UPDATE notification_outbox SET state = 'leased', lease_until = ? WHERE inquiry_id = ?")
    .bind(new Date(Date.now() + 60_000).toISOString(), item.id).run();
  await assert.rejects(() => editing.deleteInquiry(owner, item.id, item.version, key, { confirm: true }), hasCode('notification_active'));
  assert.ok(await getInquiry(owner, item.id));
  await db.prepare("UPDATE notification_outbox SET state = 'queued', lease_until = NULL WHERE inquiry_id = ?").bind(item.id).run();

  const failedJournal = { prepare() { throw new Error('synthetic journal outage'); } };
  await assert.rejects(() => editing.deleteInquiry({ ...owner, dispositionDb: failedJournal }, item.id, item.version, key, { confirm: true }), hasCode('deletion_pending'));
  assert.equal(await getInquiry(owner, item.id), null);
  assert.equal((await editing.getOperation(owner, key)).status, 'pending');
  assert.ok(await db.prepare('SELECT 1 FROM inquiries WHERE id = ?').bind(item.id).first());
  assert.equal(await dispositionDb.prepare('SELECT 1 FROM disposition_events WHERE target_id = ?').bind(item.id).first(), null);
  const pending = (await getInquiryRetention(owner)).pending.find(row => row.id === item.id);
  assert.equal(pending.operationId, key);
  assert.equal(pending.version, item.version);
  assert.doesNotMatch(JSON.stringify(pending), /Synthetic visitor|test@example\.test/);
  await assert.rejects(() => capture.submitInquiry(visitor, payload, attempt), hasCode('attempt_conflict'));
  await assert.rejects(() => editing.deleteInquiry(owner, item.id, item.version + 1, key, { confirm: true }), hasCode('operation_conflict'));
  await assert.rejects(() => editing.deleteInquiry(owner, item.id, item.version, crypto.randomUUID(), { confirm: true }), hasCode('deletion_pending'));
  const shouldNeverDeliver = { send() { throw new Error('hidden inquiry was leased'); } };
  assert.equal((await processNotificationBatch(db, shouldNeverDeliver, Date.now(), item.id)).leased, 0);

  const unverifiedJournal = {
    prepare(sql) {
      if (sql.includes('SELECT * FROM disposition_events')) throw new Error('synthetic journal readback failure');
      return dispositionDb.prepare(sql);
    },
  };
  await assert.rejects(() => editing.deleteInquiry({ ...owner, dispositionDb: unverifiedJournal }, item.id, item.version, key, { confirm: true }), hasCode('deletion_pending'));
  assert.ok(await dispositionDb.prepare('SELECT 1 FROM disposition_events WHERE target_id = ?').bind(item.id).first());
  assert.ok(await db.prepare('SELECT 1 FROM inquiries WHERE id = ?').bind(item.id).first());

  const productionOwner = { ...owner, localPreview: false, retentionDays: 90, retentionPolicyRef: 'approved-test-policy-v1' };
  assert.deepEqual(await editing.deleteInquiry(productionOwner, item.id, item.version, key, { confirm: true }), { deleted: true });
  assert.equal((await editing.getOperation(owner, key)).status, 'committed');
  assert.equal(await db.prepare('SELECT 1 FROM inquiries WHERE id = ?').bind(item.id).first(), null);
  assert.equal(await db.prepare('SELECT 1 FROM notification_outbox WHERE inquiry_id = ?').bind(item.id).first(), null);
  assert.ok(await dispositionDb.prepare('SELECT 1 FROM disposition_events WHERE target_id = ? AND operation_id = ?').bind(item.id, key).first());
  assert.equal((await getInquiryRetention(owner)).pending.some(row => row.id === item.id), false);
});
