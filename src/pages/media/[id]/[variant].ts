import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { mediaImage } from '../../../lib/server/media';

export const GET: APIRoute = ({ locals, params }) => mediaImage(locals, env, params.id ?? '', params.variant ?? '', false);
