import { database, sha256, toHex, type StoreLocals } from './database';
import { mediaReferences } from './content-metadata';
import { RequestError } from './http';
import { listPublicPages, ownerDatabase } from './store';

const assetId = /^[a-f0-9-]{36}$/i;
const variants = ['full', 'thumb'] as const;
type Variant = typeof variants[number];

interface MediaObjects {
  put(key: string, bytes: Uint8Array, options: {
    httpMetadata: { contentType: string }; onlyIf: { etagDoesNotMatch: string };
  }): Promise<unknown>;
}

export type MediaBucket = (MediaObjects | {
  putVariants(id: string, full: Uint8Array, thumb: Uint8Array): Promise<void>;
}) & {
  get(key: string): Promise<{ body: ReadableStream<Uint8Array> } | null>;
};

interface AssetRow {
  id: string; name: string; alt: string; caption: string; rightsRef: string; width: number; height: number;
  thumbnailWidth: number; thumbnailHeight: number; createdAt: string;
}

const fields = `id,name,alt,caption,rights_ref AS rightsRef,width,height,thumbnail_width AS thumbnailWidth,
  thumbnail_height AS thumbnailHeight,created_at AS createdAt`;
const referenced = `SELECT c.path, 'Draft' AS use FROM content_items c JOIN content_revisions r ON r.id = c.draft_revision_id
  WHERE EXISTS (SELECT 1 FROM json_tree(r.data) WHERE atom = ?)
  UNION SELECT c.path, 'Published' AS use FROM live_release l JOIN release_routes route ON route.generation = l.generation
  JOIN content_items c ON c.id = route.item_id JOIN content_revisions r ON r.id = route.revision_id
  WHERE l.singleton = 1 AND NOT EXISTS (SELECT 1 FROM content_revocations v WHERE v.revision_id = r.id)
    AND EXISTS (SELECT 1 FROM json_tree(r.data) WHERE atom = ?)`;

export async function listMedia(locals: StoreLocals) {
  const db = ownerDatabase(locals);
  const { results } = await db.prepare(`SELECT ${fields} FROM media_assets WHERE archived_at IS NULL
    ORDER BY created_at DESC, id LIMIT 100`).all<AssetRow>();
  return results;
}

export async function mediaUses(locals: StoreLocals, id: string) {
  const { results } = await ownerDatabase(locals).prepare(referenced).bind(id, id).all<{ path: string; use: string }>();
  return results;
}

export async function getMediaDetails(locals: StoreLocals, id: string) {
  if (!assetId.test(id)) return null;
  return ownerDatabase(locals).prepare(`SELECT ${fields} FROM media_assets WHERE archived_at IS NULL AND id = ?`).bind(id).first<AssetRow>();
}

function text(data: FormData, key: string, max: number, required = false) {
  const item = data.get(key);
  if (typeof item !== 'string' || item.length > max || /[\p{Cc}\p{Cs}\p{Bidi_Control}]/u.test(item)
    || (required && !item.trim())) throw new RequestError(422, 'invalid_media');
  return item.trim();
}

function webpMetadata(bytes: Uint8Array) {
  const chars = (offset: number, length: number) => String.fromCharCode(...bytes.subarray(offset, offset + length));
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const invalid = () => { throw new RequestError(422, 'invalid_media'); };
  if (bytes.length < 20 || chars(0, 4) !== 'RIFF' || chars(8, 4) !== 'WEBP' || view.getUint32(4, true) !== bytes.length - 8) invalid();

  const seen = new Set<string>();
  let canvas: { width: number; height: number } | undefined;
  let image: typeof canvas;
  // Only the chunks needed for a single still image are allowed in published uploads.
  for (let offset = 12; offset < bytes.length;) {
    const start = offset + 8;
    if (start > bytes.length) invalid();
    const chunk = chars(offset, 4);
    const size = view.getUint32(offset + 4, true);
    const end = start + size;
    const next = end + (size & 1);
    if (size === 0 || next > bytes.length || seen.has(chunk)) invalid();
    seen.add(chunk);

    if (chunk === 'VP8X') {
      // Restrict the extended format to color profiles and alpha.
      if (offset !== 12 || size !== 10 || (bytes[start] & ~0x30) !== 0) invalid();
      const dimension = (at: number) => 1 + bytes[at] + (bytes[at + 1] << 8) + (bytes[at + 2] << 16);
      canvas = { width: dimension(start + 4), height: dimension(start + 7) };
    } else if (chunk === 'VP8L') {
      if (image || seen.has('ALPH') || size < 5 || bytes[start] !== 47) invalid();
      const dimensions = view.getUint32(start + 1, true);
      if (dimensions >>> 29) invalid();
      image = { width: (dimensions & 0x3fff) + 1, height: ((dimensions >>> 14) & 0x3fff) + 1 };
    } else if (chunk === 'VP8 ') {
      if (image || size < 10 || (bytes[start] & 1) !== 0
        || bytes[start + 3] !== 157 || bytes[start + 4] !== 1 || bytes[start + 5] !== 42) invalid();
      image = { width: view.getUint16(start + 6, true) & 0x3fff, height: view.getUint16(start + 8, true) & 0x3fff };
    } else if (!canvas || image || (chunk !== 'ALPH' && chunk !== 'ICCP')) {
      invalid();
    }
    offset = next;
  }
  if (!image || (canvas && (canvas.width !== image.width || canvas.height !== image.height))) return invalid();
  return image;
}

async function readImage(data: FormData, key: Variant, maxSize: number, maxDimension: number) {
  const file = data.get(key);
  if (!(file instanceof File) || file.type !== 'image/webp' || file.size > maxSize) throw new RequestError(422, 'invalid_media');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const { width, height } = webpMetadata(bytes);
  if (width < 1 || height < 1 || width > maxDimension || height > maxDimension) throw new RequestError(422, 'invalid_media');
  return { bytes, width, height };
}

export async function addMedia(locals: StoreLocals, env: NycoBindings, request: Request) {
  const db = ownerDatabase(locals);
  const bucket = env.MEDIA;
  if (!bucket) throw new RequestError(503, 'media_storage_unavailable');
  const key = request.headers.get('Idempotency-Key') ?? '';
  if (!assetId.test(key)) throw new RequestError(400, 'operation_key_required');
  if (!request.headers.get('Content-Type')?.startsWith('multipart/form-data;')
    || Number(request.headers.get('Content-Length')) > 2_700_000 || !request.body) throw new RequestError(413, 'invalid_media');
  const limit = 2_700_000;
  let length = 0;
  const boundedBody = request.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      length += chunk.byteLength;
      if (length > limit) throw new RequestError(413, 'invalid_media');
      controller.enqueue(chunk);
    },
  }));
  const data = await new Response(boundedBody, { headers: { 'Content-Type': request.headers.get('Content-Type')! } })
    .formData().catch(() => { throw new RequestError(422, 'invalid_media'); });
  const name = text(data, 'name', 100, true);
  const alt = text(data, 'alt', 240, true);
  const caption = text(data, 'caption', 280);
  const rights = text(data, 'rights', 96, true);
  if (data.get('confirmed') !== 'yes' || !/^[a-z0-9:_-]{1,96}$/i.test(rights)) throw new RequestError(422, 'invalid_media_rights');
  const [full, thumb] = await Promise.all([readImage(data, 'full', 2_200_000, 1920), readImage(data, 'thumb', 350_000, 480)]);
  const hashes = await Promise.all([full.bytes, thumb.bytes].map(async bytes =>
    toHex(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)))));
  const fingerprint = await sha256(JSON.stringify([name, alt, caption, rights, hashes]));
  await db.prepare('INSERT INTO media_uploads VALUES (?,?) ON CONFLICT (id) DO NOTHING').bind(key, fingerprint).run();
  const reserved = await db.prepare('SELECT fingerprint FROM media_uploads WHERE id = ?').bind(key).first<{ fingerprint: string }>();
  if (reserved?.fingerprint !== fingerprint) throw new RequestError(409, 'operation_conflict');
  const complete = await getMediaDetails(locals, key);
  if (complete) return complete;
  if ('putVariants' in bucket) {
    await bucket.putVariants(key, full.bytes, thumb.bytes);
  } else {
    const writeOptions = { httpMetadata: { contentType: 'image/webp' }, onlyIf: { etagDoesNotMatch: '*' } };
    // A retry never mutates an existing asset's bytes.
    await Promise.all([bucket.put(`${key}/full`, full.bytes, writeOptions), bucket.put(`${key}/thumb`, thumb.bytes, writeOptions)]);
  }
  const createdAt = new Date().toISOString();
  await db.prepare('INSERT INTO media_assets VALUES (?,?,?,?,?,?,?,?,?,?,NULL) ON CONFLICT (id) DO NOTHING')
    .bind(key, name, alt, caption, rights, full.width, full.height, thumb.width, thumb.height, createdAt).run();
  const result = await getMediaDetails(locals, key);
  if (!result) throw new RequestError(503, 'media_storage_unavailable');
  return result;
}

export async function archiveMedia(locals: StoreLocals, id: string) {
  if (!assetId.test(id)) throw new RequestError(404, 'media_missing');
  const db = ownerDatabase(locals);
  const result = await db.prepare(`UPDATE media_assets SET archived_at = ? WHERE id = ? AND archived_at IS NULL
    AND NOT EXISTS (${referenced})`).bind(new Date().toISOString(), id, id, id).run();
  if (result.meta.changes !== 1) {
    const asset = await db.prepare('SELECT archived_at FROM media_assets WHERE id = ?').bind(id).first<{ archived_at: string | null }>();
    if (!asset) throw new RequestError(404, 'media_missing');
    if (!asset.archived_at) throw new RequestError(409, 'media_in_use');
  }
  return { archived: true };
}

export async function mediaImage(locals: StoreLocals, env: NycoBindings, id: string, variant: string, privateView: boolean) {
  if (!assetId.test(id) || !variants.some(value => value === variant) || !env.MEDIA
    || (privateView && !locals.isOwner)) return new Response(null, { status: 404 });
  if (!privateView && !(await listPublicPages(locals)).some(page => mediaReferences(page).includes(id))) {
    return new Response(null, { status: 404 });
  }
  const approved = await database(locals).prepare('SELECT id FROM media_assets WHERE id = ? AND archived_at IS NULL').bind(id).first();
  const object = approved ? await env.MEDIA.get(`${id}/${variant}`) : null;
  if (!object) return new Response(null, { status: 404 });
  return new Response(object.body as unknown as ReadableStream, {
    headers: { 'Content-Type': 'image/webp', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' },
  });
}

export async function presentationMedia(locals: StoreLocals, ids: string[]) {
  if (!ids.length) return new Map<string, AssetRow>();
  const { results } = await database(locals).prepare(`SELECT ${fields} FROM media_assets WHERE archived_at IS NULL
    AND id IN (SELECT value FROM json_each(?))`).bind(JSON.stringify(ids)).all<AssetRow>();
  return new Map(results.map(asset => [asset.id, asset]));
}

export function mediaUrl(locals: { previewRevision?: unknown }, id: string, variant: Variant = 'full') {
  return `${locals.previewRevision ? '/api/v1/admin/media' : '/media'}/${id}/${variant}`;
}
