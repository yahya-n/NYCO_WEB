import { admin, data } from '../../../../../../lib/server/admin-http';
import { operationFrom, readBody } from '../../../../../../lib/server/http';
import { reconcileNotification } from '../../../../../../lib/server/notification-ops';

export const POST = admin(async ({ locals, params, request }) => data(await reconcileNotification(
  locals, params.id ?? '', operationFrom(request), await readBody(request),
)), true);
