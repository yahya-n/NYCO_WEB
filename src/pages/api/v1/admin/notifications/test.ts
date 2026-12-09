import { env } from 'cloudflare:workers';
import { admin, data } from '../../../../../lib/server/admin-http';
import { operationFrom, readBody } from '../../../../../lib/server/http';
import { gmailProvider } from '../../../../../lib/server/inquiry-mail';
import { runMailTest } from '../../../../../lib/server/notification-ops';

export const POST = admin(async ({ locals, request }) => data(await runMailTest(
  locals, operationFrom(request), await readBody(request), gmailProvider(env),
)), true);
