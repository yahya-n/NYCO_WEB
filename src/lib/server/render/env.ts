import { cloudinaryMedia } from './cloudinary';
import { PostgresDatabase } from './postgres';
import { postgresMedia } from './postgres-media';
import { dispatchInquiryMail, inquiryMailConfigured } from '../inquiry-mail';

const names = [
  'SITE_RELEASE_ENABLED', 'PUBLIC_ORIGIN', 'OWNER_ORIGIN', 'RENDER_EXTERNAL_URL', 'RENDER_PREVIEW',
  'ACCESS_TEAM_ORIGIN', 'ACCESS_AUDIENCE', 'OWNER_SUBJECT', 'OWNER_EMAIL', 'SESSION_SECRET',
  'SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY', 'INQUIRY_ATTEMPT_SECRET', 'PUBLIC_FALLBACK_EMAIL',
  'INQUIRY_RETENTION_DAYS', 'INQUIRY_RETENTION_POLICY_REF', 'RECOVERY_MODE', 'RECOVERY_TARGET_MARKER',
  'TERMS_REQUIRED', 'RESEND_API_KEY', 'INQUIRY_MAIL_FROM', 'INQUIRY_MAIL_TO',
  'CLOUDFLARE_MAIL_RELAY_URL', 'CLOUDFLARE_MAIL_RELAY_SECRET',
] as const;

const { NYCO_DATABASE_URL, NYCO_JOURNAL_DATABASE_URL, NYCO_RECOVERY_DATABASE_URL, NYCO_DATABASE_CA, CLOUDINARY_URL } = process.env;
const db = NYCO_DATABASE_URL ? new PostgresDatabase(NYCO_DATABASE_URL, 'nyco_web', NYCO_DATABASE_CA) : undefined;
const databaseMedia = db ? postgresMedia(db) : undefined;
const cloudMedia = CLOUDINARY_URL ? cloudinaryMedia(CLOUDINARY_URL) : undefined;
export const env: NycoBindings = {
  ...Object.fromEntries(names.map(name => [name, process.env[name]])),
  DB: db,
  DISPOSITION_DB: NYCO_JOURNAL_DATABASE_URL ? new PostgresDatabase(NYCO_JOURNAL_DATABASE_URL, 'nyco_dispositions', NYCO_DATABASE_CA) : undefined,
  RECOVERY_DB: NYCO_RECOVERY_DATABASE_URL ? new PostgresDatabase(NYCO_RECOVERY_DATABASE_URL, 'nyco_web_restore', NYCO_DATABASE_CA) : undefined,
  MEDIA: cloudMedia && databaseMedia ? {
    ...cloudMedia, get: async key => await databaseMedia.get(key) ?? cloudMedia.get(key),
  } : cloudMedia ?? databaseMedia,
};

const hasPublicDomain = env.PUBLIC_ORIGIN && env.PUBLIC_ORIGIN !== env.RENDER_EXTERNAL_URL;
if (env.SITE_RELEASE_ENABLED === 'true' && env.RECOVERY_MODE !== 'true'
  && (env.RENDER_PREVIEW !== 'true' || hasPublicDomain) && inquiryMailConfigured(env)) {
  const retry = () => dispatchInquiryMail(env, null).catch(() => console.warn('NYCO could not process queued notifications.'));
  void retry();
  setInterval(retry, 60_000).unref();
}
