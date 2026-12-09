import { sha256, type StoreLocals } from './database';
import { expectKeys, RequestError } from './http';
import type { NotificationStatus } from './models';
import { sendBoundedNotification, type NotificationProvider } from './notifications';
import { ownerDatabase } from './store';

export const notificationFilters = ['attention', 'queued', 'failed', 'unknown', 'accepted', 'all'] as const;
type Filter = typeof notificationFilters[number];
type Reconciliation = 'receipt_confirmed' | 'reviewed_no_receipt';

const reasons: Record<string, string> = {
  unavailable: 'The mail server could not accept the attempt.',
  throttled: 'The mail server temporarily limited attempts.',
  unauthorized: 'The mail server rejected sign-in.',
  rejected: 'The mail server declined the message.',
  retry_window_elapsed: 'The automatic retry window elapsed.',
  retry_budget_exhausted: 'Available retry attempts were used.',
  lease_expired: 'The attempt ended without a confirmed result.',
  acceptance_unconfirmed: 'Mail server acceptance could not be confirmed.',
  restore_suppressed: 'The recovered notification was held for review.',
};

function failureReason(category: string | null) {
  return category ? (Object.hasOwn(reasons, category) ? reasons[category] : 'Review the notification state.') : null;
}

export async function listNotificationOperations(locals: StoreLocals, filter: Filter) {
  const db = ownerDatabase(locals);
  const { results } = await db.prepare(`SELECT o.inquiry_id AS id, o.state, o.attempts,
      COALESCE(o.last_attempt_at, CASE WHEN o.attempts = 1 THEN o.first_attempt_at END) AS lastAttemptAt,
      CASE WHEN o.state IN ('queued', 'retry_wait') THEN o.next_run_at END AS nextAttemptAt,
      o.failure_category AS failureCategory, o.reconciliation, o.reconciled_at AS reconciledAt
    FROM notification_outbox o WHERE NOT EXISTS (SELECT 1 FROM inquiry_dispositions d WHERE d.id = o.inquiry_id)
      AND (? = 'all' OR (? = 'attention' AND o.reconciliation IS NULL AND o.state IN ('queued', 'leased', 'retry_wait', 'failed', 'unknown'))
        OR (? = 'queued' AND o.state IN ('queued', 'leased', 'retry_wait'))
        OR (? = 'failed' AND o.state = 'failed') OR (? = 'unknown' AND o.state = 'unknown')
        OR (? = 'accepted' AND o.state = 'provider_accepted'))
    ORDER BY COALESCE(o.last_attempt_at, o.first_attempt_at, o.next_run_at) DESC, o.inquiry_id LIMIT 50`)
    .bind(filter, filter, filter, filter, filter, filter).all<{
      id: string; state: NotificationStatus; attempts: number; lastAttemptAt: string | null;
      nextAttemptAt: string | null; failureCategory: string | null;
      reconciliation: Reconciliation | null; reconciledAt: string | null;
    }>();
  return results.map(({ failureCategory, ...row }) => ({ ...row, reason: failureReason(failureCategory) }));
}

export async function reconcileNotification(locals: StoreLocals, id: string, key: string, input: Record<string, unknown>) {
  expectKeys(input, ['action']);
  const action = input.action;
  if (action !== 'receipt_confirmed' && action !== 'reviewed_no_receipt') throw new RequestError(422, 'invalid_mail_review');
  const db = ownerDatabase(locals);
  const fingerprint = await sha256(JSON.stringify(['notification_review', id, action]));
  const result = { action };
  const existingResult = async () => {
    const row = await db.prepare('SELECT fingerprint FROM mutation_ops WHERE id = ?').bind(key).first<{ fingerprint: string }>();
    if (row && row.fingerprint !== fingerprint) throw new RequestError(409, 'operation_conflict');
    return row ? result : null;
  };
  if (await existingResult()) return result;
  const timestamp = new Date().toISOString();
  try {
    const [updated] = await db.batch([
      db.prepare(`UPDATE notification_outbox SET reconciliation = ?, reconciled_at = ?
        WHERE inquiry_id = ? AND state IN ('failed', 'unknown', 'provider_accepted')
          AND (reconciliation IS NULL OR (reconciliation = 'reviewed_no_receipt' AND ? = 'receipt_confirmed'))
          AND NOT EXISTS (SELECT 1 FROM inquiry_dispositions WHERE id = notification_outbox.inquiry_id)`)
        .bind(action, timestamp, id, action),
      db.prepare(`INSERT INTO mutation_ops SELECT ?, 'notification_review', ?, ?, ?, ? WHERE changes() = 1`)
        .bind(key, id, fingerprint, JSON.stringify(result), timestamp),
    ]);
    if (updated.meta.changes === 1) return result;
  } catch {
    if (await existingResult()) return result;
    throw new RequestError(503, 'operation_unknown');
  }
  if (await existingResult()) return result;
  throw new RequestError(409, 'mail_review_conflict');
}

type TestStatus = 'sending' | 'provider_accepted' | 'failed' | 'unknown';
interface TestRow { state: TestStatus; createdAt: string; completedAt: string | null; failureCategory: string | null }
const testProjection = 'state, created_at AS createdAt, completed_at AS completedAt, failure_category AS failureCategory';
const testInterval = 15 * 60_000;

function toTestResult(row: TestRow, now = Date.now()) {
  const expired = row.state === 'sending' && Date.parse(row.createdAt) <= now - 60_000;
  return {
    state: expired ? 'unknown' as const : row.state, createdAt: row.createdAt, completedAt: row.completedAt,
    reason: failureReason(expired ? 'acceptance_unconfirmed' : row.failureCategory),
  };
}

export async function latestMailTest(locals: StoreLocals) {
  const row = await ownerDatabase(locals).prepare(`SELECT ${testProjection} FROM notification_test_runs ORDER BY created_at DESC LIMIT 1`).first<TestRow>();
  return row ? toTestResult(row) : null;
}

export async function runMailTest(locals: StoreLocals, key: string, input: Record<string, unknown>, provider: NotificationProvider | null) {
  expectKeys(input, ['confirm']);
  if (input.confirm !== true) throw new RequestError(422, 'confirm_mail_test');
  const db = ownerDatabase(locals);
  const previous = () => db.prepare(`SELECT ${testProjection} FROM notification_test_runs WHERE id = ?`).bind(key).first<TestRow>();
  const prior = await previous();
  if (prior) return toTestResult(prior);
  if (!provider) throw new RequestError(422, 'mail_not_configured');

  const now = Date.now();
  const start = new Date(now).toISOString();
  const claimed = await db.prepare(`INSERT INTO notification_test_runs (id, state, created_at)
    SELECT ?, 'sending', ? WHERE NOT EXISTS (SELECT 1 FROM notification_test_runs WHERE created_at > ?)
    ON CONFLICT (id) DO NOTHING`).bind(key, start, new Date(now - testInterval).toISOString()).run();
  if (claimed.meta.changes !== 1) {
    const existing = await previous();
    if (existing) return toTestResult(existing);
    throw new RequestError(429, 'mail_test_cooldown');
  }

  const outcome = await sendBoundedNotification(provider, {
    idempotencyKey: `nyco-email-test:${key}`,
    subject: 'NYCO notification test',
    body: 'This is a test of the NYCO Gmail notification setup. No inquiry was submitted.',
  });
  const state: TestStatus = outcome.status === 'accepted' ? 'provider_accepted' : outcome.status === 'unknown' ? 'unknown' : 'failed';
  const reason = outcome.status === 'accepted' ? null : outcome.status === 'unknown' ? 'acceptance_unconfirmed' : outcome.category;
  const completedAt = new Date().toISOString();
  await db.prepare(`UPDATE notification_test_runs SET state = ?, completed_at = ?, failure_category = ? WHERE id = ? AND state = 'sending'`)
    .bind(state, completedAt, reason, key).run();
  return toTestResult({ state, createdAt: start, completedAt, failureCategory: reason });
}
