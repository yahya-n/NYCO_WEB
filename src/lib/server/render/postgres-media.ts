import type { Database } from '../database';
import { RequestError } from '../http';
import type { MediaBucket } from '../media';

// Leave most of the Free database quota available for content and inquiries.
const mediaBudget = 64 * 1024 * 1024;

export function postgresMedia(db: Database): MediaBucket {
  return {
    async putVariants(id, full, thumb) {
      const stored = await db.prepare(`INSERT INTO media_files (id, full_image, thumbnail)
        SELECT ?, ?, ? WHERE (SELECT COALESCE(sum(octet_length(full_image) + octet_length(thumbnail)), 0)
          FROM media_files) + ? <= ? ON CONFLICT (id) DO NOTHING`)
        .bind(id, Buffer.from(full), Buffer.from(thumb), full.byteLength + thumb.byteLength, mediaBudget).run();
      if (stored.meta.changes === 1 || await db.prepare('SELECT id FROM media_files WHERE id = ?').bind(id).first()) return;
      throw new RequestError(409, 'media_storage_full');
    },
    async get(key) {
      const match = /^([a-f0-9-]{36})\/(full|thumb)$/i.exec(key);
      if (!match) return null;
      const row = await db.prepare(`SELECT CASE WHEN ? = 'thumb' THEN thumbnail ELSE full_image END AS image
        FROM media_files WHERE id = ?`).bind(match[2], match[1]).first<{ image: Uint8Array }>();
      return row ? { body: new Blob([new Uint8Array(row.image)]).stream() } : null;
    },
  };
}
