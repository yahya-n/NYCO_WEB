import { handle } from '@astrojs/cloudflare/handler';
import { dispatchInquiryMail } from './lib/server/inquiry-mail';

export default {
  fetch: handle,
  async scheduled(_event: unknown, env: NycoBindings) {
    if (env.SITE_RELEASE_ENABLED === 'true' && env.RECOVERY_MODE !== 'true') await dispatchInquiryMail(env, null);
  },
};
