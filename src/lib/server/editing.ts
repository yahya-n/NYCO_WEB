import { brandPath } from '../../data/content-metadata.ts';
import { getPageLinks, parsePageComposition } from '../../data/page-compositions.ts';
import { workCase } from '../../data/work-fixture.ts';
import { mediaReferences, metadataBlockers, validatedMetadata } from './content-metadata';
import { sha256, type Database, type Statement, type StoreLocals } from './database';
import { recordInquiryDisposition } from './dispositions';
import { canonicalPathSql, revisionEligibilitySql, revisionStatus, type StoredEligibility } from './eligibility';
import { legalBlockers, parseLegalMetadata, validPublicEmail } from './legal-policy';
import { addRetentionDays, canCaptureWithRetention, getRetentionPolicy, maxExtensionDays, validApprovalRef } from './retention-policy';
import { expectKeys, object, RequestError } from './http';
import { fieldNames, serviceCatalog, type FormConfigInput, type RevisionApproval, type RevisionInput, type Section } from './models';
import { getContent, getInquiry, getLiveGeneration, getPublicForm, getRevision, ownerDatabase } from './store';

function clean(value: unknown, minimum: number, maximum: number, error: string, multiline = false) {
  const text = typeof value === 'string' ? value.trim() : '';
  const length = [...text].length;
  const controls = multiline ? /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\p{Cs}\p{Bidi_Control}]/u : /[\p{Cc}\p{Cs}\p{Bidi_Control}]/u;
  if (typeof value !== 'string' || length < minimum || length > maximum || controls.test(value)) {
    throw new RequestError(422, error);
  }
  return text;
}

function boolean(value: unknown, code: string) {
  if (typeof value !== 'boolean') throw new RequestError(422, code);
  return value;
}

function configFrom(input: unknown): FormConfigInput {
  const config = object(input);
  expectKeys(config, ['enabled', 'showCompany', 'confirmation', 'labels', 'help', 'serviceCodes',
    'fallbackEmail', 'submitLabel', 'formNote', 'privacyNote']);
  const rawLabels = object(config.labels);
  const rawHelp = object(config.help);
  expectKeys(rawLabels, [...fieldNames]);
  expectKeys(rawHelp, [...fieldNames]);
  const choices = config.serviceCodes;
  if (!Array.isArray(choices) || new Set(choices).size !== choices.length
    || choices.length > serviceCatalog.length || choices.some(code => !serviceCatalog.some(service => service.code === code))) {
    throw new RequestError(422, 'invalid_service_choices');
  }
  const newFallback = config.fallbackEmail === undefined ? undefined : clean(config.fallbackEmail, 0, 254, 'invalid_fallback_email');
  if (newFallback && !validPublicEmail(newFallback)) throw new RequestError(422, 'invalid_fallback_email', { fallbackEmail: 'Enter a valid fallback email address.' });
  return {
    enabled: boolean(config.enabled, 'invalid_form_status'),
    showCompany: boolean(config.showCompany, 'invalid_company_status'),
    labels: Object.fromEntries(fieldNames.map(field => [field, clean(rawLabels[field], 1, 80, 'invalid_label')])) as FormConfigInput['labels'],
    help: Object.fromEntries(fieldNames.map(field => [field, clean(rawHelp[field], 0, 240, 'invalid_help')])) as FormConfigInput['help'],
    confirmation: clean(config.confirmation, 1, 500, 'invalid_confirmation', true),
    serviceCodes: [...choices.filter(code => code !== 'not-sure'), 'not-sure'],
    ...(newFallback === undefined ? {} : { fallbackEmail: newFallback }),
    ...(config.submitLabel === undefined ? {} : { submitLabel: clean(config.submitLabel, 0, 80, 'invalid_submit_label') }),
    ...(config.formNote === undefined ? {} : { formNote: clean(config.formNote, 0, 500, 'invalid_form_note', true) }),
    ...(config.privacyNote === undefined ? {} : { privacyNote: clean(config.privacyNote, 0, 500, 'invalid_privacy_note', true) }),
  };
}

function revisionFrom(input: Record<string, unknown>, path: string, isForm = false, previous?: RevisionInput): RevisionInput {
  const isLegal = path === '/privacy/' || path === '/terms/';
  expectKeys(input, ['title', 'description', 'body', 'sections', 'composition', 'seo', 'project', 'brand',
    ...(isForm ? ['config'] : []), ...(isLegal ? ['legal'] : [])]);
  if (!Array.isArray(input.sections) || input.sections.length > 25) throw new RequestError(422, 'invalid_sections');
  const sections = input.sections.map(raw => {
    const section = object(raw);
    expectKeys(section, ['heading', 'paragraphs']);
    if (!Array.isArray(section.paragraphs) || section.paragraphs.length > 12) throw new RequestError(422, 'invalid_section');
    return {
      heading: clean(section.heading, 1, 150, 'invalid_heading'),
      paragraphs: section.paragraphs.map(value => clean(value, 1, 3000, 'invalid_paragraph', true)),
    } satisfies Section;
  });
  let composition = previous?.composition;
  if (input.composition !== undefined) {
    try {
      composition = parsePageComposition(path, input.composition);
    } catch (error) {
      throw new RequestError(422, 'invalid_composition', {
        composition: error instanceof Error ? `${error.message} needs attention.` : 'Review the page sections.',
      });
    }
  }
  const legal = input.legal !== undefined ? parseLegalMetadata(input.legal, path) : previous?.legal;
  return {
    title: clean(input.title, 1, 150, 'invalid_title'),
    description: clean(input.description, 0, 320, 'invalid_description'),
    body: clean(input.body, 0, 8000, 'invalid_body', true),
    sections,
    ...(isForm ? { config: configFrom({ ...previous?.config, ...object(input.config) }) } : {}),
    ...(composition ? { composition } : {}), ...(legal ? { legal } : {}),
    ...validatedMetadata({ ...previous, ...input }, path),
  };
}

interface OperationRow {
  id: string;
  kind: string;
  target: string;
  fingerprint: string;
  result: string;
  created_at: string;
}

async function operation(db: Database, id: string) {
  return db.prepare('SELECT id, kind, target, fingerprint, result, created_at FROM mutation_ops WHERE id = ?')
    .bind(id).first<OperationRow>();
}

function checkedResult<T>(row: OperationRow | null, fingerprint: string) {
  if (!row) return null;
  if (row.fingerprint !== fingerprint) throw new RequestError(409, 'operation_conflict');
  return JSON.parse(row.result) as T;
}

async function executeOperation<T>(db: Database, id: string, fingerprint: string, statements: Statement[]) {
  try {
    await db.batch(statements);
  } catch {
    const result = checkedResult<T>(await operation(db, id), fingerprint);
    if (result) return result;
    throw new RequestError(503, 'operation_unknown');
  }
  return checkedResult<T>(await operation(db, id), fingerprint);
}

export async function getOperation(locals: StoreLocals, id: string) {
  const row = await operation(ownerDatabase(locals), id);
  if (!row) return null;
  const result = JSON.parse(row.result) as { pending?: boolean };
  return {
    id: row.id, kind: row.kind, target: row.target, status: result.pending ? 'pending' : 'committed',
    createdAt: row.created_at, result,
  };
}

interface DraftResult { id: string; revisionId: string; version: number }

export async function saveDraft(locals: StoreLocals, id: string, version: number, key: string, body: Record<string, unknown>) {
  const db = ownerDatabase(locals);
  const content = await getContent(locals, id);
  if (!content) throw new RequestError(404, 'content_missing');
  const input = revisionFrom(body, content.path, content.type === 'form_settings', content.draft);
  const fingerprint = await sha256(JSON.stringify(['save', id, version, input]));
  const prior = checkedResult<DraftResult>(await operation(db, key), fingerprint);
  if (prior) return prior;
  if (content.version !== version) throw new RequestError(412, 'version_conflict');

  const revisionId = crypto.randomUUID();
  const next = version + 1;
  const savedAt = new Date().toISOString();
  const result = { id, revisionId, version: next };
  const output = await executeOperation<DraftResult>(db, key, fingerprint, [
    db.prepare(`INSERT INTO content_revisions (id,item_id,version,data,eligibility,created_at)
      SELECT ?, id, ?, ?, ?, ? FROM content_items WHERE id = ? AND version = ?`)
      .bind(revisionId, next, JSON.stringify(input), locals.localPreview ? 'synthetic' : 'unreviewed', savedAt, id, version),
    db.prepare('UPDATE content_items SET version = ?, draft_revision_id = ? WHERE id = ? AND EXISTS (SELECT 1 FROM content_revisions WHERE id = ?)')
      .bind(next, revisionId, id, revisionId),
    db.prepare(`INSERT INTO mutation_ops SELECT ?, 'save_draft', ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM content_items WHERE draft_revision_id = ?)`)
      .bind(key, id, fingerprint, JSON.stringify(result), savedAt, revisionId),
  ]);
  if (!output) throw new RequestError(412, 'version_conflict');
  return output;
}

export async function createArticle(locals: StoreLocals, key: string, body: Record<string, unknown>) {
  const { type, slug, ...draft } = body;
  if (type !== 'article' || typeof slug !== 'string' || slug.length > 75 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    throw new RequestError(422, 'invalid_article_slug');
  }
  return createContent(locals, key, 'article', `/insights/${slug}/`, draft);
}

export async function createProject(locals: StoreLocals, key: string, body: Record<string, unknown>) {
  const { type, slug, ...draft } = body;
  if (type !== 'project' || typeof slug !== 'string' || slug.length > 64 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    throw new RequestError(422, 'invalid_project_slug');
  }
  if (object(draft.project).slug !== slug) throw new RequestError(422, 'invalid_project_slug');
  return createContent(locals, key, 'project', `/work/${slug}/`, draft);
}

async function createContent(locals: StoreLocals, key: string, kind: 'article' | 'project', path: string, draft: Record<string, unknown>) {
  const input = revisionFrom(draft, path);
  const db = ownerDatabase(locals);
  const fingerprint = await sha256(JSON.stringify(['create', path, input]));
  const prior = checkedResult<DraftResult>(await operation(db, key), fingerprint);
  if (prior) return prior;
  const id = crypto.randomUUID();
  const revisionId = crypto.randomUUID();
  const savedAt = new Date().toISOString();
  const result = { id, revisionId, version: 1 };
  const output = await executeOperation<DraftResult>(db, key, fingerprint, [
    db.prepare('INSERT INTO content_items (id,type,path) VALUES (?, ?, ?) ON CONFLICT (path) DO NOTHING')
      .bind(id, kind === 'project' ? 'page' : 'article', path),
    db.prepare(`INSERT INTO content_revisions SELECT ?, id, 1, ?, ?, ? FROM content_items WHERE id = ?`)
      .bind(revisionId, JSON.stringify(input), locals.localPreview ? 'synthetic' : 'unreviewed', savedAt, id),
    db.prepare('UPDATE content_items SET version = 1, draft_revision_id = ? WHERE id = ?').bind(revisionId, id),
    db.prepare(`INSERT INTO mutation_ops SELECT ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM content_items WHERE draft_revision_id = ?)`)
      .bind(key, kind === 'project' ? 'create_project' : 'create_article', id, fingerprint, JSON.stringify(result), savedAt, revisionId),
  ]);
  if (!output) throw new RequestError(409, 'slug_in_use');
  return output;
}

async function contentValidation(locals: StoreLocals, type: string, path: string, draft: RevisionInput, activating: boolean, synthetic = false) {
  const blockers = await metadataBlockers(locals, path, draft);
  if (type === 'article' && (!draft.description || !draft.body || !draft.sections.length)) {
    blockers.push(`${draft.title} needs a summary, introduction and at least one section.`);
  }
  if (type === 'legal') {
    if (!synthetic || draft.legal) blockers.push(...legalBlockers(locals, path, draft, activating));
    else if (!draft.body || !draft.sections.length) blockers.push(`${draft.title} needs policy text for its local preview.`);
  }
  if (type === 'form_settings' && !draft.config) blockers.push('Contact form settings are incomplete.');
  return blockers;
}

interface ApprovalResult { revisionId: string; approval: RevisionApproval }

export async function approveRevision(locals: StoreLocals, id: string, version: number, key: string, body: Record<string, unknown>) {
  expectKeys(body, ['approvalRef', 'confirm']);
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(id) || body.confirm !== true || typeof body.approvalRef !== 'string'
    || !validApprovalRef.test(body.approvalRef.trim())) {
    throw new RequestError(422, 'invalid_revision_approval', { approvalRef: 'Confirm the saved revision and enter an approval reference.' });
  }
  const reference = body.approvalRef.trim();
  const db = ownerDatabase(locals);
  const fingerprint = await sha256(JSON.stringify(['approve_revision', id, version, reference]));
  const prior = checkedResult<ApprovalResult>(await operation(db, key), fingerprint);
  if (prior) return prior;
  const revision = await getRevision(locals, id);
  if (!revision) throw new RequestError(404, 'revision_missing');
  if (revision.version !== version) throw new RequestError(412, 'version_conflict');
  if (revision.approvalStatus === 'withdrawn' || (!locals.localPreview && (revision.approvalStatus === 'synthetic' || revision.approval?.previewOnly))) {
    throw new RequestError(409, 'approval_ineligible');
  }
  if (revision.approval) {
    if (revision.approval.reference === reference) return { revisionId: id, approval: revision.approval };
    throw new RequestError(409, 'revision_already_approved');
  }
  const blockers = await contentValidation(locals, revision.type, revision.path, revision, false);
  if (blockers.length) throw new RequestError(409, 'approval_blocked', Object.fromEntries(blockers.map((reason, index) => [`blocker${index}`, reason])));
  const approvedAt = new Date().toISOString();
  const result: ApprovalResult = { revisionId: id, approval: { reference, approvedAt,
    ...(revision.approvalStatus === 'synthetic' ? { previewOnly: true } : {}),
  } };
  const output = await executeOperation<ApprovalResult>(db, key, fingerprint, [
    db.prepare(`INSERT INTO revision_approvals (revision_id, reference, approved_at, operation_id)
      SELECT id, ?, ?, ? FROM content_revisions r WHERE r.id = ? AND r.version = ?
        AND (r.eligibility <> 'synthetic' OR ? = 1)
        AND NOT EXISTS (SELECT 1 FROM content_revocations WHERE revision_id = r.id)
      ON CONFLICT (revision_id) DO NOTHING`)
      .bind(reference, approvedAt, key, id, version, Number(Boolean(locals.localPreview))),
    db.prepare(`INSERT INTO mutation_ops SELECT ?, 'approve_revision', ?, ?, ?, ?
      WHERE EXISTS (SELECT 1 FROM revision_approvals WHERE operation_id = ?)`)
      .bind(key, id, fingerprint, JSON.stringify(result), approvedAt, key),
  ]);
  if (!output) throw new RequestError(409, 'approval_ineligible');
  return output;
}

interface ReleaseInput {
  revisionIds: string[];
  confirmFallback: boolean;
  reopen: boolean;
}

interface Candidate {
  id: string;
  item_id: string;
  path: string;
  type: string;
  eligibility: StoredEligibility;
  revoked: number;
  approval_ref: string | null;
  data: string;
}

function releaseInput(body: Record<string, unknown>): ReleaseInput {
  const { revisionIds, confirmFallback = false, reopen = false } = body;
  if (!Array.isArray(revisionIds) || !revisionIds.length || revisionIds.length > 20
    || revisionIds.some(id => typeof id !== 'string' || !/^[A-Za-z0-9_-]{1,100}$/.test(id))
    || new Set(revisionIds).size !== revisionIds.length || typeof confirmFallback !== 'boolean' || typeof reopen !== 'boolean') {
    throw new RequestError(422, 'invalid_release');
  }
  return { revisionIds: [...revisionIds].sort(), confirmFallback, reopen };
}

async function buildReview(locals: StoreLocals, input: ReleaseInput) {
  const db = ownerDatabase(locals);
  const state = await db.prepare(`SELECT l.generation, c.version AS captureVersion, c.emergency_closed AS emergencyClosed
    FROM live_release l JOIN capture_control c ON c.singleton = 1 WHERE l.singleton = 1`)
    .first<{ generation: number; captureVersion: number; emergencyClosed: number }>();
  if (!state) throw new RequestError(503, 'release_state_unavailable');
  const { generation, captureVersion, emergencyClosed } = state;
  const revisions = `SELECT r.id,r.item_id,c.path,c.type,r.eligibility,r.data,a.reference AS approval_ref,
      (v.revision_id IS NOT NULL) AS revoked
    FROM content_revisions r JOIN content_items c ON c.id = r.item_id
    LEFT JOIN content_revocations v ON v.revision_id = r.id LEFT JOIN revision_approvals a ON a.revision_id = r.id`;
  const [selected, active] = await db.batch<Candidate>([
    db.prepare(`${revisions} WHERE r.id IN (SELECT value FROM json_each(?)) ORDER BY c.path`).bind(JSON.stringify(input.revisionIds)),
    db.prepare(`${revisions} JOIN release_routes rr ON rr.revision_id = r.id AND rr.item_id = c.id
      WHERE rr.generation = ? ORDER BY c.path`).bind(generation),
  ]);
  const parse = (row: Candidate) => ({ ...row, draft: JSON.parse(row.data) as RevisionInput });
  const proposed = selected.results.map(parse);
  const previous = active.results.map(parse);
  const proposedIds = new Set(proposed.map(row => row.item_id));
  const candidate = [...previous.filter(item => !proposedIds.has(item.item_id)), ...proposed];
  const synthetic = Boolean(locals.localPreview);
  const eligible = (item: Candidate) => !item.revoked && (item.eligibility === 'synthetic'
    ? synthetic : item.eligibility === 'approved' || Boolean(item.approval_ref));
  const canonical = (item: ReturnType<typeof parse>) => item.draft.project ? `/work/${item.draft.project.slug}/` : item.path;
  const blockers: string[] = [];
  const guardRevisionIds = new Set(input.revisionIds);
  if (proposed.length !== input.revisionIds.length) blockers.push('One or more selected revisions are unavailable.');
  if (proposedIds.size !== proposed.length) blockers.push('Choose one revision per item.');

  const visibleRoutes = new Map<string, string>();
  const redirects = new Map<string, string>();
  const visible = (item: Candidate) => eligible(item) || (locals.stagingPreview && !proposedIds.has(item.item_id)
    && !item.revoked && item.eligibility === 'synthetic');
  const publishedItems = candidate.filter(item => visible(item) && item.type !== 'form_settings' && item.path !== brandPath
    && (synthetic || item.type !== 'legal' || legalBlockers(locals, item.path, item.draft, true).length === 0));
  for (const item of publishedItems) {
    const path = canonical(item);
    if (visibleRoutes.has(path)) blockers.push(`${path} is already used by another published page.`);
    visibleRoutes.set(path, item.id);
  }
  const firstArticle = publishedItems.find(item => item.type === 'article');
  if (!firstArticle) visibleRoutes.delete('/insights/');
  else if (!visibleRoutes.has('/insights/')) visibleRoutes.set('/insights/', firstArticle.id);
  const firstProject = publishedItems.find(item => item.draft.project);
  if (firstProject && !visibleRoutes.has('/work/')) visibleRoutes.set('/work/', firstProject.id);
  else if (!firstProject && !visibleRoutes.has(workCase.path)) visibleRoutes.delete('/work/');
  for (const item of publishedItems) {
    const path = canonical(item);
    for (const redirect of item.draft.seo?.redirects ?? []) {
      if (visibleRoutes.has(redirect) || redirects.has(redirect)) blockers.push(`The redirect from ${redirect} conflicts with another live address.`);
      redirects.set(redirect, path);
    }
  }

  const validations = await Promise.all(proposed.map(async item => {
    const issues = await contentValidation(locals, item.type, item.path, item.draft, true, synthetic && item.eligibility === 'synthetic');
    if (item.revoked) issues.unshift(`${item.draft.title} has been withdrawn.`);
    else if (!eligible(item)) issues.unshift(`${item.draft.title} requires an explicit approval of this saved revision.`);
    for (const url of getPageLinks(item.path, item.draft.composition)) {
      if (url === '/preferences/cookies/') continue;
      const target = visibleRoutes.get(url) ?? visibleRoutes.get(redirects.get(url) ?? '');
      if (target) guardRevisionIds.add(target);
      else issues.push(`${item.draft.title} links to ${url}, which is missing from this release.`);
    }
    return issues;
  }));
  blockers.push(...validations.flat());

  const incomingForm = proposed.find(item => item.type === 'form_settings');
  const activeForm = previous.find(item => item.type === 'form_settings');
  const form = incomingForm ?? activeForm;
  const fallback = form?.draft.config?.fallbackEmail || locals.fallbackEmail;
  const previousFallback = activeForm?.draft.config?.fallbackEmail || locals.fallbackEmail;
  if (incomingForm && fallback !== previousFallback && (!fallback || !validPublicEmail(fallback) || !input.confirmFallback)) {
    blockers.push('Confirm the new public fallback email before publishing Contact settings.');
  }
  if (incomingForm?.draft.config?.enabled === false && (!input.confirmFallback || !fallback || !validPublicEmail(fallback))) {
    blockers.push('Confirm the email fallback before turning off the form.');
  }
  if (form?.draft.config?.enabled && eligible(form) && (incomingForm || !emergencyClosed || input.reopen)) {
    if (locals.inquiryCaptureBlocked) blockers.push('Configure the custom public website address before enabling submissions.');
    if (!locals.attemptSecret) blockers.push('Configure the inquiry signing secret before enabling submissions.');
    if (!await canCaptureWithRetention(locals)) {
      blockers.push('Configure inquiry retention and its independent deletion journal before enabling submissions.');
    }
    if (!synthetic && (!fallback || !validPublicEmail(fallback))) blockers.push('Configure a public fallback email before enabling submissions.');
    if (!synthetic) {
      guardRevisionIds.add(form.id);
      for (const policyPath of locals.requirePublishedTerms ? ['/privacy/', '/terms/'] : ['/privacy/']) {
        const policy = candidate.find(item => item.path === policyPath && item.type === 'legal' && eligible(item));
        if (!policy) {
          blockers.push(`This release needs approved ${policyPath === '/privacy/' ? 'Privacy' : 'Terms'} before accepting inquiries.`);
          continue;
        }
        guardRevisionIds.add(policy.id);
        blockers.push(...legalBlockers(locals, policy.path, policy.draft, true));
      }
    }
  }
  if (input.reopen && (!input.confirmFallback || !fallback || !validPublicEmail(fallback)
    || !locals.attemptSecret || !incomingForm?.draft.config?.enabled)) {
    blockers.push('Select an enabled form revision and confirm the fallback before reopening submissions.');
  }
  const changes = proposed.map(item => ({ id: item.item_id, path: item.path === brandPath ? '/' : canonical(item), type: item.type, title: item.draft.title,
    approvalStatus: revisionStatus(item.eligibility, Boolean(item.revoked), Boolean(item.approval_ref)) }));
  const selectedMediaIds = [...new Set(proposed.flatMap(item => mediaReferences(item.draft)))].sort();
  const guardedIds = [...guardRevisionIds].sort();
  const checksum = await sha256(JSON.stringify({ generation, captureVersion, ...input, guardedIds, selectedMediaIds }));
  return { checksum, generation, revisionIds: input.revisionIds, changes, blockers: [...new Set(blockers)], captureVersion, guardedIds, selectedMediaIds };
}

export async function reviewRelease(locals: StoreLocals, body: Record<string, unknown>) {
  expectKeys(body, ['revisionIds', 'confirmFallback', 'reopen']);
  return buildReview(locals, releaseInput(body));
}

interface PublishedResult { generation: number; checksum: string; status: 'activated' }

export async function publishRelease(locals: StoreLocals, key: string, body: Record<string, unknown>) {
  expectKeys(body, ['revisionIds', 'generation', 'checksum', 'confirmFallback', 'reopen']);
  const input = releaseInput(body);
  const { checksum, generation } = body;
  if (typeof checksum !== 'string' || typeof generation !== 'number' || !Number.isSafeInteger(generation)) {
    throw new RequestError(422, 'invalid_release');
  }
  const fingerprint = await sha256(JSON.stringify(['publish', generation, checksum, input]));
  const db = ownerDatabase(locals);
  const prior = checkedResult<PublishedResult>(await operation(db, key), fingerprint);
  if (prior) return prior;
  const reviewed = await buildReview(locals, input);
  if (reviewed.generation !== generation || reviewed.checksum !== checksum) throw new RequestError(412, 'release_conflict');
  if (reviewed.blockers.length) throw new RequestError(409, 'release_blocked',
    Object.fromEntries(reviewed.blockers.map((reason, index) => [`blocker${index}`, reason])));

  const next = generation + 1;
  const effectiveAt = new Date().toISOString();
  const revisionIds = JSON.stringify(input.revisionIds);
  const result: PublishedResult = { generation: next, checksum, status: 'activated' };
  const output = await executeOperation<PublishedResult>(db, key, fingerprint, [
    db.prepare(`INSERT INTO release_sets (generation, checksum, created_at, operation_id)
      SELECT ?, ?, ?, ? FROM live_release WHERE singleton = 1 AND generation = ?
        AND EXISTS (SELECT 1 FROM capture_control WHERE singleton = 1 AND version = ?)
        AND NOT EXISTS (SELECT 1 FROM content_revocations WHERE revision_id IN (SELECT value FROM json_each(?)))
        AND NOT EXISTS (SELECT 1 FROM json_each(?) selected LEFT JOIN media_assets asset ON asset.id = selected.value
          WHERE asset.id IS NULL OR asset.archived_at IS NOT NULL)
        AND NOT EXISTS (
          SELECT destination FROM (
            SELECT (${canonicalPathSql('c', 'r')}) AS destination FROM content_revisions r
              JOIN content_items c ON c.id = r.item_id WHERE r.id IN (SELECT value FROM json_each(?9))
            UNION ALL
            SELECT (${canonicalPathSql('c', 'r')}) FROM release_routes rr
              JOIN content_items c ON c.id = rr.item_id JOIN content_revisions r ON r.id = rr.revision_id
              WHERE rr.generation = ?5 AND c.id NOT IN (
                SELECT item_id FROM content_revisions WHERE id IN (SELECT value FROM json_each(?9)))
                AND ${revisionEligibilitySql('r', '?10')}
                AND NOT EXISTS (SELECT 1 FROM content_revocations WHERE revision_id = r.id)
          ) GROUP BY destination HAVING COUNT(*) > 1
        )`)
      .bind(next, checksum, effectiveAt, key, generation, reviewed.captureVersion,
        JSON.stringify(reviewed.guardedIds), JSON.stringify(reviewed.selectedMediaIds), revisionIds, Number(Boolean(locals.localPreview || locals.stagingPreview))),
    db.prepare(`INSERT INTO release_routes
      SELECT ?, item_id, revision_id FROM release_routes
      WHERE generation = ? AND EXISTS (SELECT 1 FROM release_sets WHERE operation_id = ?)
        AND item_id NOT IN (SELECT item_id FROM content_revisions WHERE id IN (SELECT value FROM json_each(?)))`)
      .bind(next, generation, key, revisionIds),
    db.prepare(`INSERT INTO release_routes
      SELECT ?, item_id, id FROM content_revisions WHERE id IN (SELECT value FROM json_each(?))
        AND EXISTS (SELECT 1 FROM release_sets WHERE operation_id = ?)`)
      .bind(next, revisionIds, key),
    db.prepare('UPDATE live_release SET generation = ? WHERE singleton = 1 AND generation = ? AND EXISTS (SELECT 1 FROM release_sets WHERE operation_id = ?)')
      .bind(next, generation, key),
    db.prepare(`UPDATE capture_control SET emergency_closed = 0, version = version + 1 WHERE singleton = 1 AND ? = 1
      AND EXISTS (SELECT 1 FROM release_sets WHERE operation_id = ?)`)
      .bind(Number(input.reopen), key),
    db.prepare(`INSERT INTO mutation_ops SELECT ?, 'publish', ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM release_sets WHERE operation_id = ?)`)
      .bind(key, String(next), fingerprint, JSON.stringify(result), effectiveAt, key),
  ]);
  if (!output) throw new RequestError(412, 'release_conflict');
  return output;
}

export async function closeForm(locals: StoreLocals, version: number, key: string, body: Record<string, unknown>) {
  expectKeys(body, ['confirm']);
  if (body.confirm !== true || !(await getPublicForm(locals)).fallbackEmail) throw new RequestError(422, 'confirm_fallback');
  const db = ownerDatabase(locals);
  const fingerprint = await sha256(JSON.stringify(['close', version]));
  const previous = checkedResult<{ enabled: false }>(await operation(db, key), fingerprint);
  if (previous) return previous;
  if (await getLiveGeneration(locals) !== version) throw new RequestError(412, 'release_conflict');
  const timestamp = new Date().toISOString();
  const result = { enabled: false as const };
  const output = await executeOperation<{ enabled: false }>(db, key, fingerprint, [
    db.prepare(`INSERT INTO mutation_ops SELECT ?, 'emergency_close', 'contact-form', ?, ?, ?
      WHERE EXISTS (SELECT 1 FROM live_release WHERE singleton = 1 AND generation = ?)
      AND EXISTS (SELECT 1 FROM capture_control WHERE singleton = 1)`)
      .bind(key, fingerprint, JSON.stringify(result), timestamp, version),
    db.prepare('UPDATE capture_control SET emergency_closed = 1, version = version + 1 WHERE singleton = 1 AND changes() = 1'),
  ]);
  if (!output) throw new RequestError(412, 'release_conflict');
  return output;
}

export async function triageInquiry(locals: StoreLocals, id: string, version: number, key: string, body: Record<string, unknown>) {
  expectKeys(body, ['status']);
  const status = body.status;
  if (status !== 'new' && status !== 'in_progress' && status !== 'closed') throw new RequestError(422, 'invalid_status');
  const db = ownerDatabase(locals);
  const fingerprint = await sha256(JSON.stringify(['triage', id, version, status]));
  const previous = checkedResult<{ id: string; version: number; status: string }>(await operation(db, key), fingerprint);
  if (previous) return previous;
  const inquiry = await getInquiry(locals, id);
  if (!inquiry) throw new RequestError(404, 'inquiry_missing');
  if (inquiry.version !== version) throw new RequestError(412, 'version_conflict');
  const result = { id, version: version + 1, status };
  const output = await executeOperation<typeof result>(db, key, fingerprint, [
    db.prepare(`UPDATE inquiries SET status = ?, version = version + 1 WHERE id = ? AND version = ?
      AND NOT EXISTS (SELECT 1 FROM inquiry_dispositions WHERE id = inquiries.id)`).bind(status, id, version),
    db.prepare(`INSERT INTO mutation_ops SELECT ?, 'triage_inquiry', ?, ?, ?, ? WHERE changes() = 1`)
      .bind(key, id, fingerprint, JSON.stringify(result), new Date().toISOString()),
  ]);
  if (!output) throw new RequestError(412, 'version_conflict');
  return output;
}

export async function extendInquiryRetention(locals: StoreLocals, id: string, version: number, key: string, body: Record<string, unknown>) {
  expectKeys(body, ['days', 'reason', 'approvalRef']);
  const { days, reason, approvalRef } = body;
  if (typeof days !== 'number' || !Number.isInteger(days) || days < 1 || days > maxExtensionDays
    || (reason !== 'active_inquiry' && reason !== 'approved_hold') || typeof approvalRef !== 'string'
    || !validApprovalRef.test(approvalRef)) throw new RequestError(422, 'invalid_retention_extension');

  const db = ownerDatabase(locals);
  const fingerprint = await sha256(JSON.stringify(['extend_retention', id, version, days, reason, approvalRef]));
  type Extension = { id: string; version: number; deleteDueAt: string; days: number; reason: string; approvalRef: string };
  const prior = checkedResult<Extension>(await operation(db, key), fingerprint);
  if (prior) return prior;
  if (!getRetentionPolicy(locals)) throw new RequestError(403, 'retention_policy_required');

  const inquiry = await getInquiry(locals, id);
  if (!inquiry) throw new RequestError(404, 'inquiry_missing');
  if (inquiry.version !== version) throw new RequestError(412, 'version_conflict');
  const timestamp = new Date().toISOString();
  if (!inquiry.deleteDueAt || !inquiry.retentionPolicyRef || inquiry.deleteDueAt <= timestamp || inquiry.retentionExtensionDays !== null) {
    throw new RequestError(409, 'extension_unavailable');
  }
  const deleteDueAt = addRetentionDays(inquiry.deleteDueAt, days);
  const result = { id, version: version + 1, deleteDueAt, days, reason, approvalRef };
  const output = await executeOperation<Extension>(db, key, fingerprint, [
    db.prepare(`UPDATE inquiries SET delete_due_at = ?, retention_extension_days = ?, version = version + 1
      WHERE id = ? AND version = ? AND retention_extension_days IS NULL AND delete_due_at = ?
        AND delete_due_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
        AND NOT EXISTS (SELECT 1 FROM inquiry_dispositions WHERE id = inquiries.id)`)
      .bind(deleteDueAt, days, id, version, inquiry.deleteDueAt),
    db.prepare(`INSERT INTO mutation_ops SELECT ?, 'extend_retention', ?, ?, ?, ? WHERE changes() = 1`)
      .bind(key, id, fingerprint, JSON.stringify(result), timestamp),
  ]);
  if (!output) throw new RequestError(412, 'version_conflict');
  return output;
}

interface DeletionIntent {
  id: string;
  attempt_hash: string;
  disposed_at: string;
  operation_id: string;
}

type DeletionState = { deleted: true } | { deleted: false; pending: true };

async function beginDeletion(db: Database, id: string, version: number, key: string, fingerprint: string) {
  const timestamp = new Date().toISOString();
  return executeOperation<DeletionState>(db, key, fingerprint, [
    db.prepare(`INSERT INTO inquiry_dispositions (id, attempt_hash, disposed_at, operation_id)
      SELECT id, attempt_hash, ?, ? FROM inquiries WHERE id = ? AND version = ?
        AND NOT EXISTS (SELECT 1 FROM inquiry_dispositions WHERE id = inquiries.id)
        AND NOT EXISTS (SELECT 1 FROM mutation_ops WHERE id = ?)
        AND NOT EXISTS (SELECT 1 FROM notification_outbox WHERE inquiry_id = inquiries.id AND state = 'leased'
          AND (lease_until IS NULL OR lease_until > ?))`).bind(timestamp, key, id, version, key, timestamp),
    db.prepare(`INSERT INTO mutation_ops SELECT ?, 'delete_inquiry', ?, ?, ?, ? WHERE changes() = 1`)
      .bind(key, id, fingerprint, JSON.stringify({ deleted: false, pending: true }), timestamp),
  ]);
}

async function reportDeletionConflict(db: Database, id: string, version: number): Promise<never> {
  const row = await db.prepare(`SELECT version, EXISTS (SELECT 1 FROM inquiry_dispositions WHERE id = i.id) AS pending
    FROM inquiries i WHERE i.id = ?`).bind(id).first<{ version: number; pending: number }>();
  if (!row) throw new RequestError(404, 'inquiry_missing');
  if (row.pending) throw new RequestError(409, 'deletion_pending');
  if (row.version !== version) throw new RequestError(412, 'version_conflict');
  throw new RequestError(409, 'notification_active');
}

export async function deleteInquiry(locals: StoreLocals, id: string, version: number, key: string, body: Record<string, unknown>) {
  expectKeys(body, ['confirm']);
  if (body.confirm !== true) throw new RequestError(422, 'confirm_deletion');
  const db = ownerDatabase(locals);
  const fingerprint = await sha256(JSON.stringify(['delete', id, version]));
  const prior = checkedResult<DeletionState>(await operation(db, key), fingerprint);
  if (prior?.deleted) return prior;
  const policy = getRetentionPolicy(locals);
  if (!policy) throw new RequestError(403, 'retention_policy_required');
  if (!policy.canDelete) throw new RequestError(503, 'disposition_journal_unavailable');
  const dispositionDb = locals.dispositionDb as Database;

  // Reserve the operation key and hide the primary row before writing the independent journal.
  const current = prior ?? await beginDeletion(db, id, version, key, fingerprint);
  if (!current) return reportDeletionConflict(db, id, version);
  if (current.deleted) return current;
  const disposition = await db.prepare(`SELECT id, attempt_hash, disposed_at, operation_id
    FROM inquiry_dispositions WHERE id = ? AND operation_id = ?`).bind(id, key).first<DeletionIntent>();
  if (!disposition) throw new RequestError(503, 'deletion_pending');
  try {
    await recordInquiryDisposition(dispositionDb, disposition);
  } catch {
    throw new RequestError(503, 'deletion_pending');
  }

  const result = { deleted: true as const };
  const output = await executeOperation<DeletionState>(db, key, fingerprint, [
    db.prepare(`DELETE FROM inquiries WHERE id = ? AND version = ? AND EXISTS (
      SELECT 1 FROM inquiry_dispositions WHERE id = ? AND operation_id = ?
    )`).bind(id, version, id, key),
    db.prepare(`UPDATE mutation_ops SET result = ? WHERE id = ? AND fingerprint = ? AND changes() = 1`)
      .bind(JSON.stringify(result), key, fingerprint),
  ]);
  if (!output?.deleted) throw new RequestError(503, 'deletion_pending');
  return output;
}
