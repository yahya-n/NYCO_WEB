# NYCO Website & CMS

Astro and TypeScript implementation of [Hallmark Coral](docs/README.md), using the [Stitch project](https://stitch.withgoogle.com/projects/12295463327388865012) as the visual reference.

## Run locally

Use Node.js 22.23.4 or newer.

```sh
npm ci
npm run db:local
npm run dev
```

Open [the website](http://127.0.0.1:4321/) or [the CMS](http://127.0.0.1:4321/owner/). On the CMS sign-in screen, select **Open local CMS**. The local session works on loopback in Astro development mode. The D1 database persists in `.wrangler/state`. Running the local setup again applies pending migrations and preserves existing drafts, releases and inquiries.

The starting article, privacy copy and example email address are for local review. Use synthetic inquiries while testing. Successful submissions appear in **Inquiries**.

## Gmail notifications

Run `npm run setup:gmail` from this workspace. The terminal prompts for the Gmail address, destination inbox and 16-character Google app password. The password is hidden while entering it and is stored in the ignored `.dev.vars` file for local development. The Gmail address must match the account that issued the app password. [Google Account app passwords](https://support.google.com/accounts/answer/185833)

Restart the preview with `npm exec -- astro dev stop` followed by `npm run dev` if the server is running. Submit a synthetic [Contact inquiry](http://127.0.0.1:4321/contact/) and check your Gmail inbox for **New NYCO website inquiry**. The CMS shows **Accepted by email provider** when Gmail accepts the message. Check Gmail itself to confirm receipt.

Notifications use `smtp.gmail.com` over TLS on port 465. Each contains a link to the protected owner inbox. The inquiry details stay in the CMS. Without SMTP variables, new notifications stay queued locally. [Gmail SMTP settings](https://developers.google.com/workspace/gmail/imap/imap-smtp#server_addresses_and_ports)

## Verify

```sh
npm run check
npm test
npm run build
npm run recovery:drill
```

The public pages render from a release snapshot. In the CMS, save a draft, open its private preview, and explicitly activate the reviewed release. Contact form settings use the same process. The inquiry inbox keeps capture status separate from notification status.

Open **Inquiries → Retention review** for due and pending cases. `npm run recovery:drill` creates its own synthetic databases and checks a checksum-verified restore, current dispositions and suppression of historical email. [HC-10 operations and evidence](docs/10-DEPLOYMENT-AND-TESTING-RUNBOOK.md#hc-10-recovery-and-retention)

## Production

The checked-in Wrangler configuration uses a local database identifier. Production requires approved, isolated bindings, exact public and owner host setup, Cloudflare Access with MFA and verified owner identity, contact and email verification, eligible content and privacy approval, and the cost and recovery checks in the [deployment runbook](docs/10-DEPLOYMENT-AND-TESTING-RUNBOOK.md).

Before enabling inquiry capture, set `INQUIRY_ATTEMPT_SECRET` as a Worker secret generated from at least 32 random bytes.

On a provisioned Worker, bind `GMAIL_SMTP_USERNAME` and `GMAIL_SMTP_TO` as server variables and `GMAIL_SMTP_APP_PASSWORD` as a Worker secret. Each capture starts its own notification attempt. The Worker also supports a Cron Trigger for bounded retries of due notifications once the production schedule is approved. SMTP outcomes with uncertain acceptance are left for manual review.

### Render, Supabase and Cloudinary

Select a Free Node web service. Set the build command to `npm ci && npm run build:render` and the start command to `npm run start:render`. Render supplies `PORT` and `RENDER_EXTERNAL_URL`.

Run `node scripts/render-schema.mjs` against a fresh pair of private schemas in Supabase. Set `NYCO_DATABASE_URL` and `NYCO_JOURNAL_DATABASE_URL` to separate TLS connection strings. Give the journal role read and insert access to `nyco_dispositions.disposition_events` and usage on its identity sequence. Use Supabase's official root certificate for `NYCO_DATABASE_CA`. A primary restore must target a separate schema and leave `nyco_dispositions` current.

For the Render preview, seed with `node scripts/render-preview.mjs` and set `SITE_RELEASE_ENABLED=true` and `RENDER_PREVIEW=true`. The preview hostname serves starter pages with `noindex` and keeps inquiry capture closed. The owner workspace is at `/owner/` after the exact Supabase user ID and email are set as `OWNER_SUBJECT` and `OWNER_EMAIL`. Also set `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and a random `SESSION_SECRET`. The owner signs in with a password and verifies a code from an authenticator app.

Set `PUBLIC_ORIGIN` to a verified custom HTTPS domain to serve the public preview there. Open `/owner/` on that domain to reach the CMS on the Render hostname.

Render stores both WebP variants in a private Supabase table with a 64 MiB media quota. To use Cloudinary for new uploads, set `CLOUDINARY_URL` to its authenticated connection URL. Existing database images remain available through the same media permission checks.

For Gmail notifications on Render Free, deploy [`src/workers/inquiry-mail-relay.ts`](src/workers/inquiry-mail-relay.ts) as a Cloudflare Worker module with `cloudflare:sockets` external. Set `GMAIL_SMTP_USERNAME` to the owner mailbox and `OWNER_INBOX_URL` to the protected CMS inbox. Set `GMAIL_SMTP_APP_PASSWORD` and `MAIL_RELAY_SECRET` as Worker secrets. Use a randomly generated 64-character hexadecimal relay secret. On Render, set `CLOUDFLARE_MAIL_RELAY_SECRET` to the same secret, `CLOUDFLARE_MAIL_RELAY_URL` to the Worker's HTTPS `/send` endpoint, and `INQUIRY_MAIL_TO` to the owner mailbox.

The Resend integration uses `RESEND_API_KEY`, `INQUIRY_MAIL_FROM`, and `INQUIRY_MAIL_TO` with a verified sender. Email retries run while Render is awake.

Use the CMS Contact form checklist to publish an approved Privacy policy and activate inquiries on the custom public domain. Inquiries can use the canonical domain while the Render hostname serves as a preview and CMS entry point.

For a live release, set `PUBLIC_ORIGIN` and `OWNER_ORIGIN` to the verified HTTPS domains and remove `RENDER_PREVIEW`. Publish approved site revisions and configure the privacy policy, fallback address and retention settings before opening the form. Review the release and recovery steps in the [deployment runbook](docs/10-DEPLOYMENT-AND-TESTING-RUNBOOK.md).
