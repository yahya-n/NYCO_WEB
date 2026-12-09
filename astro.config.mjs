import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';
import node from '@astrojs/node';
import { fileURLToPath } from 'node:url';

const render = process.env.NYCO_RUNTIME === 'render';
const publicOrigin = process.env.PUBLIC_ORIGIN || process.env.RENDER_EXTERNAL_URL || 'https://nyco.company';
const origins = new Set([publicOrigin, process.env.OWNER_ORIGIN, process.env.RENDER_EXTERNAL_URL].filter(Boolean));
const allowedDomains = [...origins].map(value => {
  const url = new URL(value);
  if (url.origin !== value.replace(/\/$/, '') || url.protocol !== 'https:') throw new Error('NYCO origins must be HTTPS origins');
  return { hostname: url.hostname, protocol: 'https', port: '443' };
});

const excludeLocalSecrets = {
  name: 'nyco-exclude-local-secrets',
  apply: 'build',
  generateBundle: {
    order: 'post',
    handler(_options, bundle) {
      // The Cloudflare adapter emits local development variables for its preview server.
      for (const name of Object.keys(bundle)) {
        if (name === '.dev.vars' || name.endsWith('/.dev.vars')) delete bundle[name];
      }
    },
  },
};

export default defineConfig({
  site: render ? publicOrigin : 'https://nyco.company/',
  output: 'server',
  adapter: render ? node({ mode: 'standalone' }) : cloudflare({ imageService: 'passthrough' }),
  image: render ? { service: { entrypoint: 'astro/assets/services/noop' } } : undefined,
  session: false,
  trailingSlash: 'ignore',
  devToolbar: { enabled: false },
  server: { host: '127.0.0.1', port: 4321 },
  security: { checkOrigin: true, ...(render ? { allowedDomains } : {}) },
  vite: render ? {
    resolve: { alias: {
      'cloudflare:workers': fileURLToPath(new URL('./src/lib/server/render/env.ts', import.meta.url)),
      'cloudflare:sockets': fileURLToPath(new URL('./src/lib/server/render/sockets.ts', import.meta.url)),
    } },
  } : { plugins: [excludeLocalSecrets] },
});
