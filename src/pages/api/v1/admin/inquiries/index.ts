import { admin, data } from '../../../../../lib/server/admin-http';
import { RequestError } from '../../../../../lib/server/http';
import { listInquiries } from '../../../../../lib/server/store';

export const GET = admin(async ({ locals, url }) => {
  const status = url.searchParams.get('status') ?? undefined;
  const cursor = url.searchParams.get('cursor');
  if (status !== undefined && status !== 'new' && status !== 'in_progress' && status !== 'closed') throw new RequestError(400, 'invalid_filter');
  let marker;
  if (cursor) {
    const [time, id, rest] = cursor.split('~');
    if (rest !== undefined || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(time)
      || !id || !/^[a-zA-Z0-9_-]{1,100}$/.test(id)) throw new RequestError(400, 'invalid_cursor');
    marker = { time, id };
  }
  return data(await listInquiries(locals, status, marker));
});
