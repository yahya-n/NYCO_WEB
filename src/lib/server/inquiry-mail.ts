import { connect } from 'cloudflare:sockets';
import { database } from './database';
import { createGmailSmtpProvider } from './gmail-smtp';
import { validPublicEmail } from './legal-policy';
import { processNotificationBatch, type NotificationProvider, type Outcome } from './notifications';

function gmailProvider(bindings: NycoBindings) {
  const { GMAIL_SMTP_USERNAME: username, GMAIL_SMTP_APP_PASSWORD: appPassword, GMAIL_SMTP_TO: recipient } = bindings;
  if (!username || !appPassword || !recipient) return null;
  try {
    return createGmailSmtpProvider({ username, appPassword, recipient }, connect);
  } catch {
    return null;
  }
}

function relaySelected(bindings: NycoBindings) {
  return Boolean(bindings.CLOUDFLARE_MAIL_RELAY_URL || bindings.CLOUDFLARE_MAIL_RELAY_SECRET);
}

function cloudflareRelayProvider(bindings: NycoBindings): NotificationProvider | null {
  const { CLOUDFLARE_MAIL_RELAY_URL: url, CLOUDFLARE_MAIL_RELAY_SECRET: secret, INQUIRY_MAIL_TO: to } = bindings;
  if (!url || !secret || !/^[a-f0-9]{64}$/.test(secret) || !to || !validPublicEmail(to)) return null;
  const endpoint = URL.parse(url);
  if (!endpoint || endpoint.protocol !== 'https:' || endpoint.pathname !== '/send'
    || endpoint.username || endpoint.password || endpoint.hash || endpoint.search) return null;
  return {
    async send({ idempotencyKey, signal }) {
      const response = await fetch(endpoint, {
        method: 'POST', signal, redirect: 'error',
        headers: { Authorization: `Bearer ${secret}`, 'Idempotency-Key': idempotencyKey },
      });
      if (response.status === 401) return { status: 'failed', category: 'unauthorized' };
      if (response.status === 400 || response.status === 404) return { status: 'failed', category: 'rejected' };
      if (response.status === 429) return { status: 'retryable', category: 'throttled' };
      if (!response.ok) return { status: 'unknown' };
      const result: Outcome | null = await response.json();
      if (result?.status === 'accepted' && /^message-id:[a-f0-9]{64}$/.test(result.providerId)) return result;
      if (result?.status === 'failed' && ['unauthorized', 'rejected'].includes(result.category)) return result;
      if (result?.status === 'retryable' && ['unavailable', 'throttled'].includes(result.category)) return result;
      return { status: 'unknown' };
    },
  };
}

export function inquiryMailProvider(bindings: NycoBindings): NotificationProvider | null {
  if (!bindings.RENDER_EXTERNAL_URL) return gmailProvider(bindings);
  if (relaySelected(bindings)) return cloudflareRelayProvider(bindings);
  const { RESEND_API_KEY: key, INQUIRY_MAIL_FROM: from, INQUIRY_MAIL_TO: to } = bindings;
  if (!key || !from || !to || !validPublicEmail(from) || !validPublicEmail(to)) return null;
  return {
    async send({ idempotencyKey, subject, body, signal }) {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST', signal, redirect: 'error',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
        body: JSON.stringify({ from, to: [to], subject, text: body }),
      });
      if (response.ok) {
        const result: { id?: string } = await response.json();
        return result.id ? { status: 'accepted', providerId: result.id } : { status: 'unknown' };
      }
      if (response.status === 401 || response.status === 403) return { status: 'failed', category: 'unauthorized' };
      if (response.status === 429) return { status: 'retryable', category: 'throttled' };
      if ([400, 404, 422].includes(response.status)) return { status: 'failed', category: 'rejected' };
      return { status: 'unknown' };
    },
  };
}

export function inquiryMailSetup(bindings: NycoBindings) {
  const render = Boolean(bindings.RENDER_EXTERNAL_URL);
  const relay = render && relaySelected(bindings);
  const target = (render ? bindings.INQUIRY_MAIL_TO : bindings.GMAIL_SMTP_TO)?.trim();
  const usernamePresent = Boolean((relay ? target : render ? bindings.INQUIRY_MAIL_FROM : bindings.GMAIL_SMTP_USERNAME)?.trim());
  const credentialPresent = Boolean((relay ? bindings.CLOUDFLARE_MAIL_RELAY_SECRET : render ? bindings.RESEND_API_KEY : bindings.GMAIL_SMTP_APP_PASSWORD)?.trim());
  const configured = inquiryMailConfigured(bindings);
  const address = configured ? target?.split('@') : undefined;
  return {
    provider: relay ? 'Gmail via Cloudflare' : render ? 'Resend' : 'Gmail SMTP',
    credentialLabel: relay ? 'Relay secret' : render ? 'API key' : 'App password',
    state: configured ? 'configured' : usernamePresent && credentialPresent && target ? 'invalid' : 'incomplete',
    usernamePresent,
    credentialPresent,
    recipientPresent: Boolean(target),
    maskedRecipient: address ? `${address[0].slice(0, 1)}•••@${address[1]}` : null,
  } as const;
}

export function inquiryMailConfigured(bindings: NycoBindings) {
  return inquiryMailProvider(bindings) !== null;
}

export async function dispatchInquiryMail(bindings: NycoBindings, inquiryId: string | null) {
  const provider = inquiryMailProvider(bindings);
  if (!provider || !bindings.DB || bindings.RECOVERY_MODE === 'true') return;
  const inboxOrigin = bindings.OWNER_ORIGIN || bindings.RENDER_EXTERNAL_URL;
  const inboxPath = bindings.OWNER_ORIGIN ? '/inquiries/' : '/owner/inquiries/';
  const inboxUrl = inboxOrigin ? new URL(inboxPath, inboxOrigin).href : undefined;
  await processNotificationBatch(database({ db: bindings.DB }), provider, Date.now(), inquiryId, inboxUrl);
}
