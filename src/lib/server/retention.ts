import type { StoreLocals } from './database';
import type { InquiryStatus } from './models';
import { getRetentionPolicy } from './retention-policy';
import { ownerDatabase } from './store';

export { getRetentionPolicy } from './retention-policy';

interface ScheduledInquiry {
  id: string;
  createdAt: string;
  deleteDueAt: string;
  version: number;
  status: InquiryStatus;
}

interface PendingDeletion {
  id: string;
  version: number;
  operationId: string;
  disposedAt: string;
}

export async function getInquiryRetention(locals: StoreLocals) {
  const db = ownerDatabase(locals);
  const current = new Date().toISOString();
  const metadata = 'i.id, i.created_at AS createdAt, i.version, i.status';
  const visible = 'FROM inquiries i WHERE NOT EXISTS (SELECT 1 FROM inquiry_dispositions WHERE id = i.id)';
  const scheduled = `SELECT ${metadata}, i.delete_due_at AS deleteDueAt ${visible}`;
  const [due, upcoming, pending, unscheduled] = await Promise.all([
    db.prepare(`${scheduled} AND i.delete_due_at <= ? ORDER BY i.delete_due_at, i.id LIMIT 25`)
      .bind(current).all<ScheduledInquiry>(),
    db.prepare(`${scheduled} AND i.delete_due_at > ? ORDER BY i.delete_due_at, i.id LIMIT 25`)
      .bind(current).all<ScheduledInquiry>(),
    db.prepare(`SELECT i.id, i.version, d.operation_id AS operationId, d.disposed_at AS disposedAt
      FROM inquiry_dispositions d JOIN inquiries i ON i.id = d.id
      JOIN mutation_ops m ON m.id = d.operation_id AND m.kind = 'delete_inquiry'
      WHERE CAST(json_extract(m.result, '$.pending') AS INTEGER) = 1 ORDER BY d.disposed_at, i.id LIMIT 25`).all<PendingDeletion>(),
    db.prepare(`SELECT ${metadata} ${visible} AND i.delete_due_at IS NULL ORDER BY i.created_at, i.id LIMIT 25`)
      .all<Omit<ScheduledInquiry, 'deleteDueAt'>>(),
  ]);
  return { policy: getRetentionPolicy(locals), due: due.results, upcoming: upcoming.results, pending: pending.results, unscheduled: unscheduled.results };
}
