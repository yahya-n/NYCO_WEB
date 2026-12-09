import { admin, data } from '../../../../lib/server/admin-http';
import { publishRelease } from '../../../../lib/server/editing';
import { operationFrom, readBody } from '../../../../lib/server/http';
import { getPublicForm } from '../../../../lib/server/store';

export const POST = admin(async ({ locals, request }) => {
  const release = await publishRelease(locals, operationFrom(request), await readBody(request));
  const form = await getPublicForm(locals).catch(() => null);
  return data({ ...release, ...(form?.releaseGeneration === release.generation ? { inquiryFormOpen: form.enabled } : {}) }, 201);
}, true);
