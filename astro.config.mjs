import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';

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
  site: 'https://nyco.company/',
  output: 'server',
  adapter: cloudflare({ imageService: 'passthrough' }),
  session: false,
  trailingSlash: 'ignore',
  devToolbar: { enabled: false },
  server: { host: '127.0.0.1', port: 4321 },
  security: { checkOrigin: true },
  vite: { plugins: [excludeLocalSecrets] },
});
