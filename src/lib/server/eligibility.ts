import type { ApprovalStatus } from './models';

export type StoredEligibility = 'approved' | 'unreviewed' | 'synthetic';

export function productionEligibilitySql(revision: string) {
  return `(${revision}.eligibility = 'approved' OR (${revision}.eligibility = 'unreviewed' AND EXISTS (
    SELECT 1 FROM revision_approvals AS approval WHERE approval.revision_id = ${revision}.id)))`;
}

export function revisionEligibilitySql(revision: string, localArgument = '?') {
  return `(${productionEligibilitySql(revision)} OR (${localArgument} = 1 AND ${revision}.eligibility = 'synthetic'))`;
}

export function revisionStatus(eligibility: StoredEligibility, withdrawn: boolean, approval: boolean): ApprovalStatus {
  if (withdrawn) return 'withdrawn';
  if (approval || eligibility === 'approved') return 'approved';
  return eligibility;
}

export function canonicalPathSql(item: string, revision: string) {
  return `CASE WHEN ${item}.path LIKE '/work/%/' AND json_type(${revision}.data, '$.project.slug') = 'text'
    THEN '/work/' || json_extract(${revision}.data, '$.project.slug') || '/' ELSE ${item}.path END`;
}
