import type { Database } from './database';

const minute = 60_000;
const leaseDuration = minute;
const sendTimeout = 8_000;
const sendWindow = 20 * 60 * minute;
const batchLimit = 5;
const attemptLimit = 3;
const defaultInbox = 'https://owner.nyco.company/inquiries/';

export type Outcome =
  | { status: 'accepted'; providerId: string }
  | { status: 'retryable'; category: 'throttled' | 'unavailable' }
  | { status: 'failed'; category: 'rejected' | 'unauthorized' }
  | { status: 'unknown' };

export interface NotificationProvider {
  // The stable key identifies the notification. Retryable requires definite non-acceptance.
  send(input: { idempotencyKey: string; subject: string; body: string; signal: AbortSignal }): Promise<Outcome>;
}

export const testNotification = {
  subject: 'NYCO notification test',
  body: 'This is a test of the NYCO inquiry notification setup.',
};

export function inquiryNotification(inboxUrl = defaultInbox) {
  return {
    subject: 'New NYCO website inquiry',
    body: `An inquiry is waiting in the NYCO owner inbox.\n\n${inboxUrl}`,
  };
}

interface Lease {
  inquiry_id: string;
  attempts: number;
  first_attempt_at: string;
}

export async function sendBoundedNotification(
  provider: NotificationProvider, message: Omit<Parameters<NotificationProvider['send']>[0], 'signal'>,
): Promise<Outcome> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const deadline = new Promise<Outcome>((resolve) => {
      timer = setTimeout(() => {
        controller.abort();
        resolve({ status: 'unknown' });
      }, sendTimeout);
    });
    return await Promise.race([deadline, provider.send({ ...message, signal: controller.signal })]);
  } catch {
    return { status: 'unknown' };
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

function notificationState(outcome: Outcome, lease: Lease, now: number) {
  const currentTime = new Date(now).toISOString();
  if (outcome.status === 'accepted' && /^[a-zA-Z0-9_.:/-]{1,160}$/.test(outcome.providerId)) {
    return { state: 'provider_accepted', nextRun: currentTime, providerId: outcome.providerId, reason: null };
  }
  if (outcome.status === 'failed') {
    return { state: 'failed', nextRun: currentTime, providerId: null, reason: outcome.category };
  }
  if (outcome.status === 'retryable') {
    const nextRun = now + (2 ** (lease.attempts - 1)) * minute;
    const withinWindow = nextRun < Date.parse(lease.first_attempt_at) + sendWindow;
    if (lease.attempts < attemptLimit && withinWindow) {
      return { state: 'retry_wait', nextRun: new Date(nextRun).toISOString(), providerId: null, reason: outcome.category };
    }
    return { state: 'failed', nextRun: currentTime, providerId: null, reason: 'retry_budget_exhausted' };
  }
  return { state: 'unknown', nextRun: currentTime, providerId: null, reason: 'acceptance_unconfirmed' };
}

export async function processNotificationBatch(
  db: Database, provider: NotificationProvider, now = Date.now(), inquiryId: string | null = null, inboxUrl = defaultInbox,
) {
  const timestamp = new Date(now).toISOString();
  const oldest = new Date(now - sendWindow).toISOString();
  const token = crypto.randomUUID();
  const [, , leased] = await db.batch<Lease>([
    db.prepare(`UPDATE notification_outbox SET state = 'unknown', failure_category = 'lease_expired',
      lease_until = NULL, lease_token = NULL WHERE inquiry_id IN (
        SELECT inquiry_id FROM notification_outbox WHERE state = 'leased'
          AND (lease_until IS NULL OR lease_until <= ?) AND (? IS NULL OR inquiry_id = ?) LIMIT 25
      )`).bind(timestamp, inquiryId, inquiryId),
    db.prepare(`UPDATE notification_outbox SET state = 'failed', failure_category = 'retry_window_elapsed'
      WHERE inquiry_id IN (
        SELECT inquiry_id FROM notification_outbox WHERE state IN ('queued', 'retry_wait')
          AND (COALESCE(first_attempt_at, next_run_at) <= ? OR attempts >= ?)
          AND (? IS NULL OR inquiry_id = ?) LIMIT 25
      )`).bind(oldest, attemptLimit, inquiryId, inquiryId),
    db.prepare(`UPDATE notification_outbox SET state = 'leased', lease_until = ?, lease_token = ?,
      attempts = attempts + 1, first_attempt_at = COALESCE(first_attempt_at, ?), last_attempt_at = ?
      WHERE inquiry_id IN (
        SELECT inquiry_id FROM notification_outbox WHERE state IN ('queued', 'retry_wait') AND next_run_at <= ?
          AND COALESCE(first_attempt_at, next_run_at) > ? AND attempts < ?
          AND NOT EXISTS (SELECT 1 FROM inquiry_dispositions d WHERE d.id = notification_outbox.inquiry_id)
          AND (? IS NULL OR inquiry_id = ?) ORDER BY next_run_at, inquiry_id LIMIT ?
      ) RETURNING inquiry_id, attempts, first_attempt_at`)
      .bind(new Date(now + leaseDuration).toISOString(), token, timestamp, timestamp, timestamp,
        oldest, attemptLimit, inquiryId, inquiryId, batchLimit),
  ]);

  const states = await Promise.all(leased.results.map(async (lease) => {
    const outcome = await sendBoundedNotification(provider, {
      idempotencyKey: `nyco-inquiry:${lease.inquiry_id}`,
      ...inquiryNotification(inboxUrl),
    });
    const state = notificationState(outcome, lease, now);
    const result = await db.prepare(`UPDATE notification_outbox SET state = ?, next_run_at = ?, provider_event_id = ?,
      failure_category = ?, lease_until = NULL, lease_token = NULL
      WHERE inquiry_id = ? AND state = 'leased' AND lease_token = ?`)
      .bind(state.state, state.nextRun, state.providerId, state.reason, lease.inquiry_id, token).run();
    return result.meta.changes === 1 ? state.state : 'lease_changed';
  }));
  return { leased: states.length, states };
}
