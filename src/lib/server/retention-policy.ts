import type { StoreLocals } from './database';
import { getDispositionDatabase, verifyDispositionJournal } from './dispositions';

const day = 86_400_000;
export const maxExtensionDays = 30;
export const validApprovalRef = /^[A-Za-z0-9][A-Za-z0-9._:/-]{1,119}$/;

export function getRetentionPolicy(locals: StoreLocals) {
  const days = locals.retentionDays ?? (locals.localPreview ? 90 : 0);
  const policyRef = locals.retentionPolicyRef ?? (locals.localPreview ? `local-synthetic-${days}d` : '');
  if (!Number.isInteger(days) || days < 1 || days > 3650 || !validApprovalRef.test(policyRef)) return null;
  return {
    days, policyRef, maxExtensionDays,
    canDelete: Boolean(locals.dispositionDb && locals.db && locals.dispositionDb !== locals.db),
    synthetic: Boolean(locals.localPreview),
  };
}

export function addRetentionDays(timestamp: string, days: number) {
  return new Date(Date.parse(timestamp) + days * day).toISOString();
}

export async function canCaptureWithRetention(locals: StoreLocals) {
  if (!getRetentionPolicy(locals)?.canDelete) return false;
  if (locals.localPreview) return true;
  try {
    await verifyDispositionJournal(getDispositionDatabase(locals));
    return true;
  } catch {
    return false;
  }
}
