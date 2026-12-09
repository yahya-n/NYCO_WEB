import { env } from 'cloudflare:workers';
import { admin } from '../../../../../../lib/server/admin-http';
import { mediaImage } from '../../../../../../lib/server/media';

export const GET = admin(({ locals, params }) => mediaImage(locals, env, params.id ?? '', params.variant ?? '', true));
