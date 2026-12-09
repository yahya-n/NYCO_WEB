import { admin, data } from '../../../../../lib/server/admin-http';
import { listNotificationOperations, notificationFilters } from '../../../../../lib/server/notification-ops';

export const GET = admin(async ({ locals, url }) => {
  const raw = url.searchParams.get('status');
  const filter = notificationFilters.find(value => value === raw) ?? 'attention';
  return data(await listNotificationOperations(locals, filter));
});
