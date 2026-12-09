import { admin, data } from '../../../../../lib/server/admin-http';
import { createArticle, createProject } from '../../../../../lib/server/editing';
import { operationFrom, readBody, RequestError } from '../../../../../lib/server/http';
import { listContent } from '../../../../../lib/server/store';

export const GET = admin(async ({ locals, url }) => {
  const type = url.searchParams.get('type') ?? undefined;
  const cursor = url.searchParams.get('cursor') ?? '';
  if ((type !== undefined && type !== 'page' && type !== 'service' && type !== 'article' && type !== 'legal' && type !== 'form_settings')
    || (cursor && !/^[a-zA-Z0-9_-]{1,100}$/.test(cursor))) throw new RequestError(400, 'invalid_filter');
  return data(await listContent(locals, type, cursor));
});

export const POST = admin(async ({ locals, request }) => {
  const input = await readBody(request, 64 * 1024);
  const create = input.type === 'project' ? createProject : createArticle;
  return data(await create(locals, operationFrom(request), input), 201);
}, true);
