import { sha256 } from './database';
import type { NotificationProvider } from './notifications';

interface SmtpSocket {
  readable: ReadableStream<Uint8Array>;
  writable: WritableStream<Uint8Array>;
  closed: Promise<unknown>;
  close(): Promise<void>;
}

type Connect = (
  address: { hostname: string; port: number },
  options: { secureTransport: 'on' },
) => SmtpSocket;

type Outcome = Awaited<ReturnType<NotificationProvider['send']>>;

const encoder = new TextEncoder();
const temporaryFailure: Outcome = { status: 'retryable', category: 'unavailable' };
const ambiguous: Outcome = { status: 'unknown' };
const rejected: Outcome = { status: 'failed', category: 'rejected' };

function mailbox(address: string) {
  const value = address.trim();
  const [local] = value.split('@');
  if (value.length > 254 || local.length > 64 || !/^[a-z\d_+-]+(?:\.[a-z\d_+-]+)*@(?:[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?\.)+[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?$/i.test(value)) {
    throw new Error('Gmail SMTP mailbox configuration is invalid');
  }
  return value;
}

function replyReader(reader: ReadableStreamDefaultReader<Uint8Array>) {
  const decoder = new TextDecoder();
  let pending = '';
  return async () => {
    const lines: string[] = [];
    let code = '';
    while (lines.length < 40) {
      let end = pending.indexOf('\r\n');
      while (end === -1) {
        const chunk = await reader.read();
        if (chunk.done || chunk.value.length > 16_384 || pending.length > 2048) {
          throw new Error('SMTP reply unavailable');
        }
        pending += decoder.decode(chunk.value, { stream: true });
        end = pending.indexOf('\r\n');
      }
      if (end > 2048) throw new Error('Invalid SMTP reply');
      const line = pending.slice(0, end);
      pending = pending.slice(end + 2);
      const match = /^([2-5]\d\d)(?:([ -])([^\r\n]*))?$/.exec(line);
      if (!match || (code && match[1] !== code)) throw new Error('Invalid SMTP reply');
      code = match[1];
      lines.push(match[3] ?? '');
      if (match[2] !== '-') return { code: Number(code), lines };
    }
    throw new Error('SMTP reply exceeds limit');
  };
}

function negativeReply(code: number, auth = false, afterData = false): Outcome {
  if (code >= 400 && code < 500) return temporaryFailure;
  if (code >= 500 && code < 600) return auth ? { status: 'failed', category: 'unauthorized' } : rejected;
  return afterData ? ambiguous : rejected;
}

export function createGmailSmtpProvider(
  config: { username: string; appPassword: string; recipient: string },
  connect: Connect,
): NotificationProvider {
  const username = mailbox(config.username);
  const recipient = mailbox(config.recipient);
  const appPassword = config.appPassword.trim().replaceAll(' ', '');
  if (!/^[a-z\d]{16}$/i.test(appPassword)) throw new Error('Gmail SMTP app password configuration is invalid');

  return {
    async send({ idempotencyKey, subject, body, signal }): Promise<Outcome> {
      if (!/^[\x20-\x7e]{1,150}$/.test(subject) || !/^[\t\r\n\x20-\x7e]{1,4096}$/.test(body)) return rejected;
      const lines = body.split(/\r\n|\n|\r/);
      if (lines.some(line => line.length > 900)) return rejected;
      const traceId = await sha256(idempotencyKey);
      const message = [
        `From: NYCO Website <${username}>`,
        `To: <${recipient}>`,
        `Date: ${new Date().toUTCString().replace('GMT', '+0000')}`,
        `Subject: ${subject}`,
        `Message-ID: <${traceId}@nyco.company>`,
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset=UTF-8',
        'Content-Transfer-Encoding: 7bit',
        '',
        ...lines.map(line => line.startsWith('.') ? `.${line}` : line),
        '.',
        '',
      ].join('\r\n');
      let socket: SmtpSocket | undefined;
      let dataStarted = false;
      const close = () => {
        const closing = socket;
        socket = undefined;
        try {
          if (closing) void closing.close().catch(() => {});
        } catch {
          // Cleanup must not hide an already confirmed SMTP result.
        }
      };
      try {
        if (signal.aborted) return temporaryFailure;
        socket = connect({ hostname: 'smtp.gmail.com', port: 465 }, { secureTransport: 'on' });
        signal.addEventListener('abort', close, { once: true });
        void socket.closed.catch(() => {});
        const reply = replyReader(socket.readable.getReader());
        const writer = socket.writable.getWriter();
        const write = async (text: string) => {
          if (signal.aborted) throw new Error('SMTP exchange ended');
          await writer.write(encoder.encode(text));
        };
        const command = async (text: string) => {
          await write(`${text}\r\n`);
          return reply();
        };
        const greeting = await reply();
        if (greeting.code !== 220) return negativeReply(greeting.code);
        const capabilities = await command('EHLO nyco.company');
        if (capabilities.code !== 250) return negativeReply(capabilities.code);
        const plainAuth = capabilities.lines.some(line => /^AUTH(?:[ =]|$)/i.test(line)
          && line.slice(5).split(/ +/).some(method => method.toUpperCase() === 'PLAIN'));
        if (!plainAuth) return { status: 'failed', category: 'unauthorized' };

        const response = await command(`AUTH PLAIN ${btoa(`\0${username}\0${appPassword}`)}`);
        if (response.code !== 235) return negativeReply(response.code, true);
        const sender = await command(`MAIL FROM:<${username}>`);
        if (sender.code !== 250) return negativeReply(sender.code);
        const address = await command(`RCPT TO:<${recipient}>`);
        if (address.code !== 250 && address.code !== 251) return negativeReply(address.code);
        const data = await command('DATA');
        if (data.code !== 354) return negativeReply(data.code);

        // After handing a DATA payload to the socket, an interruption cannot prove non-acceptance.
        if (signal.aborted) return temporaryFailure;
        dataStarted = true;
        await write(message);
        const completion = await reply();
        if (completion.code !== 250) return negativeReply(completion.code, false, true);
        return { status: 'accepted', providerId: `message-id:${traceId}` };
      } catch {
        return dataStarted ? ambiguous : temporaryFailure;
      } finally {
        signal.removeEventListener('abort', close);
        close();
      }
    },
  };
}
