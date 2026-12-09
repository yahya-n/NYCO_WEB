import { admin, data } from '../../../../../lib/server/admin-http';
import { saveDraft } from '../../../../../lib/server/editing';
import { operationFrom, readBody, RequestError, versionFrom } from '../../../../../lib/server/http';
import { getContent } from '../../../../../lib/server/store';

export const GET = admin(async ({ locals, params }) => {
  const result = await getContent(locals, params.id ?? '');
  if (!result) throw new RequestError(404, 'content_missing');
  return data(result);
});

export const PATCH = admin(async ({ locals, params, request }) => data(await saveDraft(
  locals, params.id ?? '', versionFrom(request), operationFrom(request), await readBody(request, 64 * 1024),
)), true);
