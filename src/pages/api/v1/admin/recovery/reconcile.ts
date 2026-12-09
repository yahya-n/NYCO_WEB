import { env } from 'cloudflare:workers';
import { admin, data } from '../../../../../lib/server/admin-http';
import { reconcileRestoredDatabase } from '../../../../../lib/server/dispositions';
import { expectKeys, readBody, RequestError } from '../../../../../lib/server/http';
import { getRecoveryTarget } from '../../../../../lib/server/recovery';

export const POST = admin(async ({ request }) => {
  const body = await readBody(request);
  expectKeys(body, ['confirm']);
  if (body.confirm !== true) throw new RequestError(422, 'confirm_recovery');
  const { candidate, journal, live } = await getRecoveryTarget(env);
  return data(await reconcileRestoredDatabase(candidate, journal, live));
}, true);
