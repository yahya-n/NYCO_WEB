import { connect } from 'cloudflare:sockets';
import { database } from './database';
import { createGmailSmtpProvider } from './gmail-smtp';
import { validPublicEmail } from './legal-policy';
import { processNotificationBatch, type NotificationProvider } from './notifications';

function gmailProvider(bindings: NycoBindings) {
  const { GMAIL_SMTP_USERNAME: username, GMAIL_SMTP_APP_PASSWORD: appPassword, GMAIL_SMTP_TO: recipient } = bindings;
  if (!username || !appPassword || !recipient) return null;
  try {
    return createGmailSmtpProvider({ username, appPassword, recipient }, connect);
  } catch {
    return null;
  }
}

export function inquiryMailProvider(bindings: NycoBindings): NotificationProvider | null {
  if (!bindings.RENDER_EXTERNAL_URL) return gmailProvider(bindings);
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
  const usernamePresent = Boolean((render ? bindings.INQUIRY_MAIL_FROM : bindings.GMAIL_SMTP_USERNAME)?.trim());
  const credentialPresent = Boolean((render ? bindings.RESEND_API_KEY : bindings.GMAIL_SMTP_APP_PASSWORD)?.trim());
  const target = (render ? bindings.INQUIRY_MAIL_TO : bindings.GMAIL_SMTP_TO)?.trim();
  const configured = inquiryMailConfigured(bindings);
  const address = configured ? target?.split('@') : undefined;
  return {
    provider: render ? 'Resend' : 'Gmail SMTP',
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
  const inbox = bindings.OWNER_ORIGIN ? new URL('/inquiries/', bindings.OWNER_ORIGIN).href : undefined;
  await processNotificationBatch(database({ db: bindings.DB }), provider, Date.now(), inquiryId, inbox);
}
