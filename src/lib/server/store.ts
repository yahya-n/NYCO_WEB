import { database, type StoreLocals } from './database';
import { canonicalPathSql, revisionEligibilitySql, revisionStatus, type StoredEligibility } from './eligibility';
import { captureLegalArgs, captureLegalSql, currentPolicyDate, validPublicEmail } from './legal-policy';
import { canCaptureWithRetention, getRetentionPolicy } from './retention-policy';
import {
  defaultForm, serviceCatalog, type ContentRecord, type ContentType, type InquiryRecord,
  type InquiryStatus, type PublicForm, type PublicPage, type Revision, type RevisionInput,
} from './models';

export { defaultForm, fieldNames, serviceCatalog } from './models';
export type { ContentRecord, FormConfigInput, InquiryRecord, InquiryStatus, PublicForm, Revision } from './models';

interface ItemRow {
  id: string;
  type: ContentType;
  path: string;
  version: number;
  draft_id: string;
  draft_data: string;
  draft_date: string;
  draft_revoked: number;
  draft_eligibility: StoredEligibility;
  draft_approval_ref: string | null;
  draft_approved_at: string | null;
  published_id: string | null;
  published_data: string | null;
  published_date: string | null;
  published_revoked: number;
  published_version: number | null;
  published_eligibility: StoredEligibility | null;
  published_approval_ref: string | null;
  published_approved_at: string | null;
}

interface PublicRow {
  generation: number;
  type: ContentType;
  path: string;
  data: string;
  published_at: string;
}

interface RevisionRow extends Omit<PublicRow, 'published_at' | 'generation'> {
  id: string;
  saved_at: string;
  version: number;
  withdrawn: boolean;
  eligibility: StoredEligibility;
  approval_ref: string | null;
  approved_at: string | null;
}

const contentQuery = `
  SELECT c.id, c.type, c.path, c.version, d.id AS draft_id, d.data AS draft_data, d.created_at AS draft_date,
    EXISTS (SELECT 1 FROM content_revocations WHERE revision_id = d.id) AS draft_revoked,
    d.eligibility AS draft_eligibility, da.reference AS draft_approval_ref, da.approved_at AS draft_approved_at,
    p.id AS published_id, p.data AS published_data, p.created_at AS published_date,
    p.version AS published_version, p.eligibility AS published_eligibility,
    pa.reference AS published_approval_ref, pa.approved_at AS published_approved_at,
    EXISTS (SELECT 1 FROM content_revocations WHERE revision_id = p.id) AS published_revoked
  FROM content_items c
  JOIN content_revisions d ON d.id = c.draft_revision_id
  JOIN live_release l ON l.singleton = 1
  LEFT JOIN release_routes r ON r.generation = l.generation AND r.item_id = c.id
  LEFT JOIN content_revisions p ON p.id = r.revision_id
  LEFT JOIN revision_approvals da ON da.revision_id = d.id
  LEFT JOIN revision_approvals pa ON pa.revision_id = p.id
`;

const publicQuery = `
  SELECT l.generation, c.type, c.path, r.data, (
    SELECT first_release.created_at FROM release_routes history
    JOIN release_sets first_release ON first_release.generation = history.generation
    WHERE history.item_id = route.item_id AND history.revision_id = route.revision_id
    ORDER BY history.generation LIMIT 1
  ) AS published_at
  FROM live_release l
  JOIN release_routes route ON route.generation = l.generation
  JOIN content_items c ON c.id = route.item_id
  JOIN content_revisions r ON r.id = route.revision_id
  WHERE l.singleton = 1 AND c.type <> 'form_settings'
    AND ${revisionEligibilitySql('r', '?1')}
    AND (c.type <> 'legal' OR ?1 = 1 OR (
      json_extract(r.data, '$.legal.effectiveDate') <= ?2 AND length(COALESCE(json_extract(r.data, '$.legal.contactEmail'), '')) > 0
      AND length(COALESCE(json_extract(r.data, '$.body'), '')) > 0 AND json_array_length(r.data, '$.sections') > 0
      AND (c.path <> '/privacy/' OR (CAST(json_extract(r.data, '$.legal.retentionDays') AS INTEGER) = ?3
        AND json_extract(r.data, '$.legal.retentionPolicyRef') = ?4 AND json_array_length(r.data, '$.legal.processors') > 0))))
    AND NOT EXISTS (SELECT 1 FROM content_revocations WHERE revision_id = r.id)
`;

function publicArgs(locals: StoreLocals) {
  const retention = getRetentionPolicy(locals);
  return [Number(Boolean(locals.localPreview || locals.stagingPreview)), currentPolicyDate(), retention?.days ?? null, retention?.policyRef ?? null];
}

function toRevision(row: RevisionRow): Revision {
  const input = JSON.parse(row.data) as RevisionInput;
  const approval = row.approval_ref && row.approved_at ? {
    reference: row.approval_ref, approvedAt: row.approved_at,
    ...(row.eligibility === 'synthetic' ? { previewOnly: true as const } : {}),
  } : null;
  return {
    ...input, id: row.id, type: row.type, path: row.path, savedAt: row.saved_at, version: row.version, approval,
    approvalStatus: revisionStatus(row.eligibility, row.withdrawn, Boolean(approval)),
  };
}

function toContent(row: ItemRow): ContentRecord {
  return {
    id: row.id, type: row.type, path: row.path, version: row.version,
    draft: toRevision({
      id: row.draft_id, data: row.draft_data, saved_at: row.draft_date, type: row.type, path: row.path, version: row.version,
      withdrawn: Boolean(row.draft_revoked), eligibility: row.draft_eligibility,
      approval_ref: row.draft_approval_ref, approved_at: row.draft_approved_at,
    }),
    draftRevoked: Boolean(row.draft_revoked),
    published: row.published_id && row.published_data && row.published_date && row.published_eligibility && row.published_version
      ? toRevision({
        id: row.published_id, data: row.published_data, saved_at: row.published_date, type: row.type, path: row.path,
        version: row.published_version, withdrawn: Boolean(row.published_revoked), eligibility: row.published_eligibility,
        approval_ref: row.published_approval_ref, approved_at: row.published_approved_at,
      })
      : null,
    publishedRevoked: Boolean(row.published_revoked),
  };
}

function projectPublic(input: RevisionInput, type: ContentType, sourcePath: string, releaseGeneration: number, publishedAt: string): PublicPage {
  const { title, description, body, sections, legal, composition, seo, project, brand } = input;
  const path = project && sourcePath.startsWith('/work/') ? `/work/${project.slug}/` : sourcePath;
  return {
    releaseGeneration, type, path, title, description, body, sections, publishedAt,
    ...(path !== sourcePath ? { sourcePath } : {}),
    ...(legal ? { legal: {
      effectiveDate: legal.effectiveDate, contactEmail: legal.contactEmail,
      ...(legal.retentionDays === undefined ? {} : { retentionDays: legal.retentionDays }),
      ...(legal.processors ? { processors: legal.processors } : {}),
    } } : {}),
    ...(composition ? { composition } : {}), ...(seo ? { seo } : {}), ...(brand ? { brand } : {}),
    ...(project ? { project: {
      ...project, evidenceRef: '', permissionRef: '', showClient: project.kind === 'client' && project.showClient,
      clientName: project.kind === 'client' && project.showClient ? project.clientName : '',
      results: project.showResults ? project.results : '', coverId: project.showMedia ? project.coverId : '',
      galleryIds: project.showMedia ? project.galleryIds : [],
    } } : {}),
  };
}

function toPublic(row: PublicRow) {
  return projectPublic(JSON.parse(row.data) as RevisionInput, row.type, row.path, row.generation, row.published_at);
}

async function previewPage(locals: StoreLocals) {
  const revision = locals.isOwner ? locals.previewRevision : undefined;
  if (!revision || revision.type === 'form_settings') return null;
  const generation = await getLiveGeneration(locals);
  return projectPublic(revision, revision.type, revision.path, generation, revision.savedAt);
}

export async function getPublicPage(locals: StoreLocals, path: string) {
  if (locals.isOwner && locals.previewRevision) {
    const preview = await previewPage(locals);
    if (preview?.path === path || preview?.sourcePath === path) return preview;
  }
  const row = await database(locals).prepare(`${publicQuery} AND (${canonicalPathSql('c', 'r')}) = ?5`)
    .bind(...publicArgs(locals), path).first<PublicRow>();
  return row ? toPublic(row) : null;
}

export async function listPublicArticles(locals: StoreLocals) {
  const { results } = await database(locals).prepare(`${publicQuery} AND c.type = 'article'
    ORDER BY published_at DESC, c.path LIMIT 50`).bind(...publicArgs(locals)).all<PublicRow>();
  const items = results.map(toPublic);
  const preview = await previewPage(locals);
  return preview?.type === 'article' ? [preview, ...items.filter(item => item.path !== preview.path)] : items;
}

export async function listPublicPages(locals: StoreLocals) {
  const { results } = await database(locals).prepare(`${publicQuery} ORDER BY c.path`)
    .bind(...publicArgs(locals)).all<PublicRow>();
  const preview = await previewPage(locals);
  const items = results.map(toPublic);
  const source = preview?.sourcePath ?? preview?.path;
  const pages = preview ? [...items.filter(item => (item.sourcePath ?? item.path) !== source), preview] : items;
  const hasArticles = pages.some(page => page.type === 'article');
  return pages.filter(page => page.path !== '/insights/' || hasArticles);
}

export async function getFormerProjectRoute(locals: StoreLocals, requested: string) {
  if (!/^\/work\/[a-z0-9]+(?:-[a-z0-9]+)*\/$/.test(requested)) return null;
  const path = canonicalPathSql('c', 'r');
  const row = await database(locals).prepare(`SELECT (${path}) AS destination
    FROM live_release l JOIN release_routes active ON active.generation = l.generation
    JOIN content_items c ON c.id = active.item_id JOIN content_revisions r ON r.id = active.revision_id
    WHERE l.singleton = 1 AND c.path LIKE '/work/%/' AND json_type(r.data, '$.project.slug') = 'text'
      AND ${revisionEligibilitySql('r', '?1')} AND (${path}) <> ?2
      AND NOT EXISTS (SELECT 1 FROM content_revocations v WHERE v.revision_id = r.id)
      AND EXISTS (SELECT 1 FROM release_routes earlier JOIN content_revisions old ON old.id = earlier.revision_id
        WHERE earlier.item_id = c.id AND earlier.generation < l.generation
          AND ${revisionEligibilitySql('old', '?1')} AND (${canonicalPathSql('c', 'old')}) = ?2
          AND NOT EXISTS (SELECT 1 FROM content_revocations v WHERE v.revision_id = old.id))
    ORDER BY c.path LIMIT 1`).bind(Number(Boolean(locals.localPreview)), requested).first<{ destination: string }>();
  return row?.destination ?? null;
}

export async function getPublicForm(locals: StoreLocals): Promise<PublicForm> {
  const preview = locals.isOwner && locals.previewRevision?.type === 'form_settings' ? locals.previewRevision : null;
  const form = preview?.config;
  if (preview && form) {
    const { serviceCodes, ...copy } = form;
    return { ...copy, configRevision: preview.id, releaseGeneration: await getLiveGeneration(locals),
      services: serviceCodes.flatMap(code => serviceCatalog.filter(item => item.code === code)) };
  }
  const row = await database(locals).prepare(`
    SELECT l.generation, r.id, r.data, k.emergency_closed, ${captureLegalSql('l')} AS legal_ready
    FROM live_release l
    JOIN release_routes route ON route.generation = l.generation AND route.item_id = 'contact-form'
    JOIN content_revisions r ON r.id = route.revision_id
    JOIN capture_control k ON k.singleton = 1
    WHERE l.singleton = 1 AND ${revisionEligibilitySql('r')}
      AND NOT EXISTS (SELECT 1 FROM content_revocations WHERE revision_id = r.id)
  `).bind(...captureLegalArgs(locals), Number(Boolean(locals.localPreview)))
    .first<{ generation: number; id: string; data: string; emergency_closed: number; legal_ready: number }>();
  const config = row ? (JSON.parse(row.data) as RevisionInput).config ?? defaultForm : defaultForm;
  const { serviceCodes, ...copy } = config;
  const services = serviceCodes.flatMap(code => serviceCatalog.filter(item => item.code === code));
  const address = copy.fallbackEmail || locals.fallbackEmail;
  const fallbackEmail = address && validPublicEmail(address) ? address : undefined;
  const formOpen = Boolean(!locals.inquiryCaptureBlocked && row && row.emergency_closed === 0 && row.legal_ready
    && config.enabled && locals.attemptSecret && (fallbackEmail || locals.localPreview));
  return {
    ...copy,
    fallbackEmail,
    configRevision: row?.id ?? 'unconfigured',
    releaseGeneration: row?.generation ?? null,
    enabled: formOpen && await canCaptureWithRetention(locals),
    services,
  };
}

export function ownerDatabase(locals: StoreLocals) {
  if (!locals.isOwner) throw new Error('Owner access required');
  return database(locals);
}

export async function listContent(locals: StoreLocals, type?: ContentType, after = '') {
  const { results } = await ownerDatabase(locals).prepare(`${contentQuery}
    WHERE c.id > ? AND (? IS NULL OR c.type = ?) ORDER BY c.id LIMIT 50`)
    .bind(after, type ?? null, type ?? null).all<ItemRow>();
  return results.map(toContent);
}

export async function getContent(locals: StoreLocals, id: string) {
  const row = await ownerDatabase(locals).prepare(`${contentQuery} WHERE c.id = ?`).bind(id).first<ItemRow>();
  return row ? toContent(row) : null;
}

export async function getRevision(locals: StoreLocals, id: string) {
  const row = await ownerDatabase(locals).prepare(`
    SELECT r.id, r.data, r.version, r.eligibility, r.created_at AS saved_at, c.type, c.path,
      a.reference AS approval_ref, a.approved_at, EXISTS (SELECT 1 FROM content_revocations WHERE revision_id = r.id) AS withdrawn
    FROM content_revisions r JOIN content_items c ON c.id = r.item_id
    LEFT JOIN revision_approvals a ON a.revision_id = r.id WHERE r.id = ?
  `).bind(id).first<RevisionRow>();
  return row ? toRevision(row) : null;
}

interface HistoryRow {
  id: string;
  title: string;
  savedAt: string;
  version: number;
  isDraft: number;
  isPublished: number;
  revoked: number;
  eligible: number;
  eligibility: StoredEligibility;
  approvalRef: string | null;
  approvedAt: string | null;
}

export async function listRevisions(locals: StoreLocals, id: string) {
  const { results } = await ownerDatabase(locals).prepare(`
    SELECT r.id, json_extract(r.data, '$.title') AS title, r.created_at AS savedAt, r.version,
      (r.id = c.draft_revision_id) AS isDraft, CASE WHEN r.id = p.revision_id THEN 1 ELSE 0 END AS isPublished,
      (v.revision_id IS NOT NULL) AS revoked,
      (${revisionEligibilitySql('r')} AND v.revision_id IS NULL) AS eligible,
      r.eligibility, a.reference AS approvalRef, a.approved_at AS approvedAt
    FROM content_revisions r
    JOIN content_items c ON c.id = r.item_id
    JOIN live_release l ON l.singleton = 1
    LEFT JOIN release_routes p ON p.generation = l.generation AND p.item_id = c.id
    LEFT JOIN content_revocations v ON v.revision_id = r.id
    LEFT JOIN revision_approvals a ON a.revision_id = r.id
    WHERE c.id = ? ORDER BY r.version DESC LIMIT 30
  `).bind(Number(Boolean(locals.localPreview)), id).all<HistoryRow>();
  return results.map(({ isDraft, isPublished, revoked, eligible, eligibility, approvalRef, approvedAt, ...row }) => ({
    ...row, isDraft: Boolean(isDraft), isPublished: Boolean(isPublished), revoked: Boolean(revoked), eligible: Boolean(eligible),
    approval: approvalRef && approvedAt ? { reference: approvalRef, approvedAt,
      ...(eligibility === 'synthetic' ? { previewOnly: true as const } : {}),
    } : null,
    approvalStatus: revisionStatus(eligibility, Boolean(revoked), Boolean(approvalRef)),
  }));
}

export async function getLiveGeneration(locals: StoreLocals) {
  const row = await ownerDatabase(locals).prepare('SELECT generation FROM live_release WHERE singleton = 1')
    .first<{ generation: number }>();
  if (!row) throw new Error('Release state is unavailable');
  return row.generation;
}

export async function getCaptureControl(locals: StoreLocals) {
  return ownerDatabase(locals).prepare(`SELECT generation, emergency_closed AS emergencyClosed
    FROM live_release JOIN capture_control USING (singleton) WHERE singleton = 1`)
    .first<{ generation: number; emergencyClosed: number }>();
}

const inquiryQuery = `
  SELECT i.id, i.name, i.email, i.intent, i.service, i.service_label AS serviceLabel,
    i.description, i.company, i.status, i.version, i.created_at AS createdAt,
    o.state AS notificationStatus, i.delete_due_at AS deleteDueAt, i.retention_policy_ref AS retentionPolicyRef,
    i.retention_extension_days AS retentionExtensionDays
  FROM inquiries i JOIN notification_outbox o ON o.inquiry_id = i.id
  WHERE NOT EXISTS (SELECT 1 FROM inquiry_dispositions WHERE id = i.id)
`;

type InquiryRow = Omit<InquiryRecord, 'company'> & { company: string | null };

function toInquiry({ company, ...row }: InquiryRow): InquiryRecord {
  return company === null ? row : { ...row, company };
}

export async function listInquiries(locals: StoreLocals, status?: InquiryStatus, cursor?: { time: string; id: string }) {
  const { results } = await ownerDatabase(locals).prepare(`${inquiryQuery}
    AND (? IS NULL OR i.status = ?) AND (? IS NULL OR (i.created_at, i.id) < (?, ?))
    ORDER BY i.created_at DESC, i.id DESC LIMIT 50`)
    .bind(status ?? null, status ?? null, cursor?.time ?? null, cursor?.time ?? null, cursor?.id ?? null)
    .all<InquiryRow>();
  return results.map(toInquiry);
}

export async function getInquiry(locals: StoreLocals, id: string) {
  const row = await ownerDatabase(locals).prepare(`${inquiryQuery} AND i.id = ?`).bind(id).first<InquiryRow>();
  return row ? toInquiry(row) : null;
}
