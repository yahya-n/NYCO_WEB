import { admin, data } from '../../../../../lib/server/admin-http';
import { deleteInquiry, triageInquiry } from '../../../../../lib/server/editing';
import { operationFrom, readBody, RequestError, versionFrom } from '../../../../../lib/server/http';
import { getInquiry } from '../../../../../lib/server/store';

export const GET = admin(async ({ locals, params }) => {
  const item = await getInquiry(locals, params.id ?? '');
  if (!item) throw new RequestError(404, 'inquiry_missing');
  return data(item);
});

export const PATCH = admin(async ({ locals, params, request }) => data(await triageInquiry(
  locals, params.id ?? '', versionFrom(request), operationFrom(request), await readBody(request),
)), true);

export const DELETE = admin(async ({ locals, params, request }) => data(await deleteInquiry(
  locals, params.id ?? '', versionFrom(request), operationFrom(request), await readBody(request),
)), true);
