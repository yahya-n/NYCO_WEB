import { admin, data } from '../../../../lib/server/admin-http';
import { publishRelease } from '../../../../lib/server/editing';
import { operationFrom, readBody } from '../../../../lib/server/http';

export const POST = admin(async ({ locals, request }) => data(
  await publishRelease(locals, operationFrom(request), await readBody(request)), 201,
), true);
