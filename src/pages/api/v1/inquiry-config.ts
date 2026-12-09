import type { APIRoute } from 'astro';
import { issueAttempt } from '../../../lib/server/capture';
import { json, responseFor } from '../../../lib/server/http';
import { getPublicForm } from '../../../lib/server/store';

export const GET: APIRoute = async ({ locals }) => {
  try {
    const config = await getPublicForm(locals);
    return json(config.enabled ? { ...config, attempt: await issueAttempt(locals, config) } : config);
  } catch (error) {
    return responseFor(error, 'not_accepted');
  }
};
