import { admin, data } from '../../../../lib/server/admin-http';
import { reviewRelease } from '../../../../lib/server/editing';
import { readBody } from '../../../../lib/server/http';

export const POST = admin(async ({ locals, request }) => data(await reviewRelease(locals, await readBody(request))), true);
