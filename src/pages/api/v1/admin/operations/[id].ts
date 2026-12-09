import { admin, data } from '../../../../../lib/server/admin-http';
import { getOperation } from '../../../../../lib/server/editing';
import { RequestError } from '../../../../../lib/server/http';

export const GET = admin(async ({ locals, params }) => {
  const result = await getOperation(locals, params.id ?? '');
  if (!result) throw new RequestError(404, 'operation_missing');
  return data(result);
});
