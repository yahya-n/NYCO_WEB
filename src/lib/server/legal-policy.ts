import type { StoreLocals } from './database';
import { productionEligibilitySql } from './eligibility';
import { expectKeys, object, RequestError } from './http';
import type { LegalMetadata, RevisionInput } from './models';
import { getRetentionPolicy, validApprovalRef } from './retention-policy';

export function validPublicEmail(email: string) {
  if (email.length > 254) return false;
  const [local, domain, extra] = email.split('@');
  return extra === undefined && local.length <= 64 && /^[a-z0-9_+-]+(?:\.[a-z0-9_+-]+)*$/i.test(local)
    && typeof domain === 'string' && /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(domain);
}

function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00.000Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function currentPolicyDate(now = Date.now()) {
  // Policy effective dates are day boundaries in the site's India time zone.
  return new Date(now + 330 * 60_000).toISOString().slice(0, 10);
}

function disclosure(value: unknown, max: number) {
  const output = typeof value === 'string' ? value.trim() : '';
  if (!output || output.length > max || /[\p{Cc}\p{Cs}\p{Bidi_Control}]/u.test(output)) {
    throw new RequestError(422, 'invalid_legal_processor');
  }
  return output;
}

export function parseLegalMetadata(value: unknown, path: string): LegalMetadata {
  const input = object(value);
  expectKeys(input, ['effectiveDate', 'contactEmail', ...(path === '/privacy/' ? ['retentionDays', 'retentionPolicyRef', 'processors'] : [])]);
  const { effectiveDate, contactEmail, retentionDays, retentionPolicyRef, processors } = input;
  if (typeof effectiveDate !== 'string' || (effectiveDate !== '' && !validDate(effectiveDate))) {
    throw new RequestError(422, 'invalid_legal_date', { effectiveDate: 'Enter a valid effective date.' });
  }
  if (typeof contactEmail !== 'string' || (contactEmail !== '' && !validPublicEmail(contactEmail.trim()))) {
    throw new RequestError(422, 'invalid_legal_contact', { contactEmail: 'Enter an email address for policy questions.' });
  }
  if (retentionDays !== undefined && (typeof retentionDays !== 'number' || !Number.isInteger(retentionDays) || retentionDays < 1 || retentionDays > 3650)) {
    throw new RequestError(422, 'invalid_legal_retention', { retentionDays: 'Enter a retention period from 1 to 3,650 days.' });
  }
  if (retentionPolicyRef !== undefined && (typeof retentionPolicyRef !== 'string'
    || (retentionPolicyRef !== '' && !validApprovalRef.test(retentionPolicyRef)))) {
    throw new RequestError(422, 'invalid_legal_reference', { retentionPolicyRef: 'Use the configured retention policy reference.' });
  }
  if (processors !== undefined && (!Array.isArray(processors) || processors.length > 12)) {
    throw new RequestError(422, 'invalid_legal_processor');
  }
  return {
    effectiveDate, contactEmail: contactEmail.trim(),
    ...(retentionDays === undefined ? {} : { retentionDays }),
    ...(retentionPolicyRef === undefined ? {} : { retentionPolicyRef }),
    ...(Array.isArray(processors) ? { processors: processors.map(value => {
      const entry = object(value);
      expectKeys(entry, ['name', 'purpose']);
      return { name: disclosure(entry.name, 100), purpose: disclosure(entry.purpose, 300) };
    }) } : {}),
  };
}

export function legalBlockers(locals: StoreLocals, path: string, draft: RevisionInput, checkEffective: boolean) {
  const blockers: string[] = [];
  const title = draft.title;
  if (!draft.body || draft.sections.length === 0 || draft.sections.some(section => section.paragraphs.length === 0)) {
    blockers.push(`${title} needs an introduction and complete policy sections.`);
  }
  const legal = draft.legal;
  if (!legal?.effectiveDate || !validDate(legal.effectiveDate)) blockers.push(`${title} needs an effective date.`);
  else if (checkEffective && legal.effectiveDate > currentPolicyDate()) blockers.push(`${title} takes effect on ${legal.effectiveDate}.`);
  if (!legal?.contactEmail || !validPublicEmail(legal.contactEmail)) blockers.push(`${title} needs a public contact for policy questions.`);
  if (path === '/privacy/') {
    const actual = getRetentionPolicy(locals);
    if (!actual) blockers.push('Configure inquiry retention before approving Privacy.');
    else if (legal?.retentionDays !== actual.days || legal.retentionPolicyRef !== actual.policyRef) {
      blockers.push(`Privacy must use the configured retention period (${actual.days} days) and policy reference.`);
    }
    if (!legal?.processors?.length) blockers.push('Privacy needs a disclosure for each processor and its purpose.');
  }
  return blockers;
}

function publishedPolicySql(release: string, path: '/privacy/' | '/terms/') {
  const privacyChecks = path === '/privacy/' ? `AND json_type(p.data, '$.legal.processors') = 'array'
      AND json_array_length(p.data, '$.legal.processors') > 0
      AND CAST(json_extract(p.data, '$.legal.retentionDays') AS INTEGER) = ? AND json_extract(p.data, '$.legal.retentionPolicyRef') = ?` : '';
  return `EXISTS (SELECT 1 FROM release_routes AS pr JOIN content_items AS pi ON pi.id = pr.item_id
    JOIN content_revisions AS p ON p.id = pr.revision_id
    WHERE pr.generation = ${release}.generation AND pi.path = '${path}' AND pi.type = 'legal'
      AND ${productionEligibilitySql('p')} AND NOT EXISTS (SELECT 1 FROM content_revocations WHERE revision_id = p.id)
      AND json_type(p.data, '$.legal.effectiveDate') = 'text' AND length(json_extract(p.data, '$.legal.effectiveDate')) = 10
      AND json_extract(p.data, '$.legal.effectiveDate') <= ?
      AND length(COALESCE(json_extract(p.data, '$.legal.contactEmail'), '')) > 0
      AND length(COALESCE(json_extract(p.data, '$.body'), '')) > 0
      AND json_array_length(p.data, '$.sections') > 0 ${privacyChecks})`;
}

export function captureLegalSql(release: string) {
  return `(? = 1 OR (${publishedPolicySql(release, '/privacy/')} AND (? = 0 OR ${publishedPolicySql(release, '/terms/')})))`;
}

export function captureLegalArgs(locals: StoreLocals) {
  const policy = getRetentionPolicy(locals);
  const today = currentPolicyDate();
  return [Number(Boolean(locals.localPreview)), today, policy?.days ?? null, policy?.policyRef ?? null, Number(Boolean(locals.requirePublishedTerms)), today];
}
