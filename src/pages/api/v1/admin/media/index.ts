import { env } from 'cloudflare:workers';
import { admin, data } from '../../../../../lib/server/admin-http';
import { addMedia, listMedia } from '../../../../../lib/server/media';

export const GET = admin(async ({ locals }) => data(await listMedia(locals)));
export const POST = admin(async ({ locals, request }) => data(await addMedia(locals, env, request), 201), true);
