import { admin, data } from '../../../../../lib/server/admin-http';
import { operationFrom, readBody } from '../../../../../lib/server/http';
import { withdrawRevision } from '../../../../../lib/server/recovery';

export const POST = admin(async ({ locals, request }) => data(await withdrawRevision(
  locals, operationFrom(request), await readBody(request),
)), true);
