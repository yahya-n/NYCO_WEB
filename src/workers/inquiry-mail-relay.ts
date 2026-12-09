import { connect } from 'cloudflare:sockets';
import { createGmailSmtpProvider } from '../lib/server/gmail-smtp';
import { inquiryNotification, testNotification } from '../lib/server/notifications';

interface MailRelayBindings {
  MAIL_RELAY_SECRET: string;
  GMAIL_SMTP_USERNAME: string;
  GMAIL_SMTP_APP_PASSWORD: string;
  OWNER_INBOX_URL: string;
}

const encoder = new TextEncoder();
const subtle = crypto.subtle as SubtleCrypto & Pick<typeof import('@cloudflare/workers-types').crypto.subtle, 'timingSafeEqual'>;
const responseHeaders = { 'Cache-Control': 'no-store' };

async function authorized(request: Request, secret: string) {
  if (!secret) return false;
  const header = request.headers.get('Authorization') ?? '';
  const [expected, received] = await Promise.all([
    subtle.digest('SHA-256', encoder.encode(`Bearer ${secret}`)),
    subtle.digest('SHA-256', encoder.encode(header)),
  ]);
  return subtle.timingSafeEqual(expected, received);
}

export default {
  async fetch(request: Request, env: MailRelayBindings): Promise<Response> {
    const endpoint = new URL(request.url);
    if (request.method !== 'POST' || endpoint.pathname !== '/send' || endpoint.search) {
      return new Response(null, { status: 404, headers: responseHeaders });
    }
    if (!await authorized(request, env.MAIL_RELAY_SECRET)) {
      return new Response(null, { status: 401, headers: responseHeaders });
    }
    const idempotencyKey = request.headers.get('Idempotency-Key') ?? '';
    const test = /^nyco-email-test:[a-zA-Z0-9_-]{16,96}$/.test(idempotencyKey);
    const inquiry = /^nyco-inquiry:[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(idempotencyKey);
    if ((request.headers.get('Content-Length') ?? '0') !== '0' || (!test && !inquiry)) {
      return new Response(null, { status: 400, headers: responseHeaders });
    }

    // The request carries only an operation key. Both message templates and the mailbox are set here.
    const provider = createGmailSmtpProvider({
      username: env.GMAIL_SMTP_USERNAME,
      appPassword: env.GMAIL_SMTP_APP_PASSWORD,
      recipient: env.GMAIL_SMTP_USERNAME,
    }, connect);
    const message = test ? testNotification : inquiryNotification(env.OWNER_INBOX_URL);
    const outcome = await provider.send({ ...message, idempotencyKey, signal: AbortSignal.timeout(6_000) });
    return Response.json(outcome, { headers: responseHeaders });
  },
};
