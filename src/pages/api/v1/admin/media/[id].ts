import { admin, data } from '../../../../../lib/server/admin-http';
import { readBody, RequestError } from '../../../../../lib/server/http';
import { archiveMedia, getMediaDetails, mediaUses } from '../../../../../lib/server/media';

export const GET = admin(async ({ locals, params }) => {
  const id = params.id ?? '';
  const asset = await getMediaDetails(locals, id);
  if (!asset) throw new RequestError(404, 'media_missing');
  return data({ asset, uses: await mediaUses(locals, id) });
});

export const DELETE = admin(async ({ locals, params, request }) => {
  if ((await readBody(request)).confirm !== true) throw new RequestError(422, 'confirm_media_archive');
  return data(await archiveMedia(locals, params.id ?? ''));
}, true);
