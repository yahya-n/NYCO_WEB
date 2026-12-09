import { v2 as cloudinary } from 'cloudinary';
import type { MediaBucket } from '../media';

export function cloudinaryMedia(url: string): MediaBucket {
  const parsed = new URL(url);
  if (parsed.protocol !== 'cloudinary:' || !parsed.hostname || !parsed.username || !parsed.password) {
    throw new Error('Invalid Cloudinary configuration');
  }
  cloudinary.config({
    cloud_name: parsed.hostname,
    api_key: decodeURIComponent(parsed.username),
    api_secret: decodeURIComponent(parsed.password),
    secure: true,
  });

  function publicId(key: string) {
    if (!/^[a-f0-9-]{36}\/(full|thumb)$/i.test(key)) throw new Error('Invalid media key');
    return `nyco-web/${key}`;
  }

  return {
    async put(key, bytes) {
      await new Promise<void>((resolve, reject) => {
        const upload = cloudinary.uploader.upload_stream({
          public_id: publicId(key), type: 'authenticated', resource_type: 'image',
          overwrite: false, allowed_formats: ['webp'], timeout: 12_000,
        }, (error, response) => {
          if (error || !response || response.type !== 'authenticated' || response.format !== 'webp') {
            reject(new Error('Cloudinary upload unavailable'));
          } else {
            resolve();
          }
        });
        upload.on('error', () => reject(new Error('Cloudinary upload unavailable')));
        upload.end(Buffer.from(bytes));
      });
    },
    async get(key) {
      const address = cloudinary.utils.private_download_url(publicId(key), 'webp', {
        type: 'authenticated', resource_type: 'image', expires_at: Math.floor(Date.now() / 1000) + 60,
      });
      const response = await fetch(address, { redirect: 'error', signal: AbortSignal.timeout(10_000) });
      if (response.status === 404) return null;
      if (!response.ok || !response.body) throw new Error('Cloudinary media unavailable');
      return { body: response.body };
    },
  };
}
