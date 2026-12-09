import type { StoreLocals } from './database';
import { ownerDatabase } from './store';

const actions = {
  save_draft: { label: 'Draft saved', category: 'content' },
  create_article: { label: 'Insight draft created', category: 'content' },
  create_project: { label: 'Project draft created', category: 'content' },
  approve_revision: { label: 'Revision approved', category: 'content' },
  publish: { label: 'Release activated', category: 'content' },
  emergency_close: { label: 'Contact form closed', category: 'settings' },
  triage_inquiry: { label: 'Inquiry status updated', category: 'inquiries' },
  extend_retention: { label: 'Retention extended', category: 'inquiries' },
  delete_inquiry: { label: 'Inquiry deleted', category: 'inquiries' },
} as const;

type Action = keyof typeof actions;

export const activityFilters = [
  ['all', 'All'],
  ['content', 'Content'],
  ['inquiries', 'Inquiries'],
  ['settings', 'Settings'],
] as const;

type Filter = typeof activityFilters[number][0];

export async function listOwnerActivity(locals: StoreLocals, filter: Filter) {
  const kinds = (Object.keys(actions) as Action[]).filter(
    kind => filter === 'all' || actions[kind].category === filter,
  );
  const query = `
    SELECT kind, created_at AS timestamp,
      CASE
        WHEN kind = 'delete_inquiry' AND json_valid(result)
          AND CAST(json_extract(result, '$.pending') AS INTEGER) = 1 THEN 1
        ELSE 0
      END AS pending
    FROM mutation_ops WHERE kind IN (${kinds.map(() => '?').join(',')})
    ORDER BY created_at DESC, id DESC LIMIT 25
  `;
  const { results } = await ownerDatabase(locals).prepare(query)
    .bind(...kinds).all<{ kind: Action; timestamp: string; pending: number }>();
  return results.map(row => ({
    action: row.pending ? 'Inquiry deletion requested' : actions[row.kind].label,
    category: actions[row.kind].category,
    timestamp: row.timestamp,
    pending: Boolean(row.pending),
  }));
}
