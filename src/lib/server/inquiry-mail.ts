import { connect } from 'cloudflare:sockets';
import { database } from './database';
import { createGmailSmtpProvider } from './gmail-smtp';
import { processNotificationBatch } from './notifications';

export function gmailProvider(bindings: NycoBindings) {
  const { GMAIL_SMTP_USERNAME: username, GMAIL_SMTP_APP_PASSWORD: appPassword, GMAIL_SMTP_TO: recipient } = bindings;
  if (!username || !appPassword || !recipient) return null;
  try {
    return createGmailSmtpProvider({ username, appPassword, recipient }, connect);
  } catch {
    return null;
  }
}

export function inquiryMailSetup(bindings: NycoBindings) {
  const usernamePresent = Boolean(bindings.GMAIL_SMTP_USERNAME?.trim());
  const credentialPresent = Boolean(bindings.GMAIL_SMTP_APP_PASSWORD?.trim());
  const target = bindings.GMAIL_SMTP_TO?.trim();
  const configured = inquiryMailConfigured(bindings);
  const address = configured ? target?.split('@') : undefined;
  return {
    state: configured ? 'configured' : usernamePresent && credentialPresent && target ? 'invalid' : 'incomplete',
    usernamePresent,
    credentialPresent,
    recipientPresent: Boolean(target),
    maskedRecipient: address ? `${address[0].slice(0, 1)}•••@${address[1]}` : null,
  } as const;
}

export function inquiryMailConfigured(bindings: NycoBindings) {
  return gmailProvider(bindings) !== null;
}

export async function dispatchInquiryMail(bindings: NycoBindings, inquiryId: string | null) {
  const provider = gmailProvider(bindings);
  if (!provider || !bindings.DB) return;
  await processNotificationBatch(database({ db: bindings.DB }), provider, Date.now(), inquiryId);
}
