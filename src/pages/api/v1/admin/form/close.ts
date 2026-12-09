import { admin, data } from '../../../../../lib/server/admin-http';
import { closeForm } from '../../../../../lib/server/editing';
import { operationFrom, readBody, versionFrom } from '../../../../../lib/server/http';

export const POST = admin(async ({ locals, request }) => data(
  await closeForm(locals, versionFrom(request), operationFrom(request), await readBody(request)),
), true);
