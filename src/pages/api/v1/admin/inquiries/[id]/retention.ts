import { admin, data } from '../../../../../../lib/server/admin-http';
import { extendInquiryRetention } from '../../../../../../lib/server/editing';
import { operationFrom, readBody, versionFrom } from '../../../../../../lib/server/http';

export const POST = admin(async ({ locals, params, request }) => data(await extendInquiryRetention(
  locals, params.id ?? '', versionFrom(request), operationFrom(request), await readBody(request),
)), true);
