import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

const adapterUrl = new URL('../src/lib/server/gmail-smtp.ts', import.meta.url);
const hook = registerHooks({
  resolve(specifier, context, nextResolve) {
    return nextResolve(context.parentURL === adapterUrl.href && specifier === './database' ? './database.ts' : specifier, context);
  },
});
const { createGmailSmtpProvider } = await import(adapterUrl.href);
hook.deregister();

const mailbox = {
  username: 'mailer@example.test',
  appPassword: Array(4).fill('0000').join(' '),
  recipient: 'owner@example.test',
};
const input = {
  idempotencyKey: 'nyco-inquiry:isolated-test-record',
  subject: 'New NYCO website inquiry',
  body: 'An inquiry is waiting in the NYCO owner inbox.\n\nhttps://owner.nyco.company/inquiries/\n.bare dot',
};
const encoder = new TextEncoder();
const decoder = new TextDecoder();

function fakeTransport({ final = '250 2.0.0 queued\r\n', auth = '235 2.7.0 valid\r\n', data = '354 continue\r\n', onData } = {}) {
  const writes = [];
  const connection = [];
  let closedCount = 0;
  return {
    writes,
    connection,
    closed: () => closedCount,
    connect(address, options) {
      connection.push({ address, options });
      let readController;
      let isClosed = false;
      const close = async () => {
        if (!isClosed) {
          isClosed = true;
          closedCount++;
          readController.close();
        }
      };
      const chunks = (...values) => values.forEach(value => readController.enqueue(encoder.encode(value)));
      const readable = new ReadableStream({
        start(controller) {
          readController = controller;
          chunks('220 smtp.example ESMTP\r', '\n');
        },
      });
      const writable = new WritableStream({
        write(chunk) {
          const command = decoder.decode(chunk);
          writes.push(command);
          if (command.startsWith('EHLO ')) chunks('250-SMTP ready\r\n250-AUTH LOGIN ', 'PLAIN\r\n250 SIZE 999\r\n');
          else if (command.startsWith('AUTH ')) chunks(auth);
          else if (command.startsWith('MAIL ')) chunks('250 sender okay\r\n');
          else if (command.startsWith('RCPT ')) chunks('250 recipient okay\r\n');
          else if (command === 'DATA\r\n') chunks(data);
          else {
            onData?.();
            if (final && !isClosed) chunks(final);
            else return close();
          }
        },
      });
      return { readable, writable, close, closed: Promise.resolve() };
    },
  };
}

function send(transport, signal = new AbortController().signal) {
  return createGmailSmtpProvider(mailbox, transport.connect).send({ ...input, signal });
}

test('Gmail SMTP uses the fixed TLS transport and an opaque stable Message-ID', async () => {
  const fake = fakeTransport();
  const second = fakeTransport();
  const firstResult = await send(fake);
  assert.equal(firstResult.status, 'accepted');
  assert.deepEqual(await send(second), firstResult);
  assert.deepEqual(fake.connection, [{ address: { hostname: 'smtp.gmail.com', port: 465 }, options: { secureTransport: 'on' } }]);
  assert.match(fake.writes[1], /^AUTH PLAIN [a-zA-Z0-9+/]+=*\r\n$/);
  assert.equal(fake.writes[2], 'MAIL FROM:<mailer@example.test>\r\n');
  assert.equal(fake.writes[3], 'RCPT TO:<owner@example.test>\r\n');
  assert.equal(fake.writes[4], 'DATA\r\n');
  const message = fake.writes[5];
  const trace = firstResult.providerId.replace('message-id:', '');
  assert.match(trace, /^[0-9a-f]{64}$/);
  assert.ok(message.includes(`Message-ID: <${trace}@nyco.company>\r\n`));
  assert.match(message, /\r\n\.\.bare dot\r\n\.\r\n$/);
  assert.doesNotMatch(message, /\b(?:Reply-To|X-Visitor)\b|isolated-test-record/);
  assert.equal(fake.closed(), 1);
});

test('Gmail SMTP treats explicit rejection as definitive and loss after DATA as unknown', async () => {
  const temporary = fakeTransport({ final: '451 4.3.0 temporary delivery error\r\n' });
  assert.deepEqual(await send(temporary), { status: 'retryable', category: 'unavailable' });
  const permanent = fakeTransport({ final: '550 5.7.1 rejected\r\n' });
  assert.deepEqual(await send(permanent), { status: 'failed', category: 'rejected' });
  const lost = fakeTransport({ final: '' });
  assert.deepEqual(await send(lost), { status: 'unknown' });
  const malformed = fakeTransport({ final: '250-pending\r\n451 mismatched response\r\n' });
  assert.deepEqual(await send(malformed), { status: 'unknown' });
  const controller = new AbortController();
  const aborted = fakeTransport({ onData: () => controller.abort() });
  assert.deepEqual(await send(aborted, controller.signal), { status: 'unknown' });
});

test('Gmail SMTP stops before a message body on auth or pre-DATA failures', async () => {
  const unauthenticated = fakeTransport({ auth: '535 5.7.8 bad credential\r\n' });
  assert.deepEqual(await send(unauthenticated), { status: 'failed', category: 'unauthorized' });
  assert.equal(unauthenticated.writes.length, 2);
  const notReady = fakeTransport({ data: '421 4.7.0 temporarily unavailable\r\n' });
  assert.deepEqual(await send(notReady), { status: 'retryable', category: 'unavailable' });
  assert.equal(notReady.writes.length, 5);
  const tcpUnavailable = { connect: () => { throw new Error('synthetic transport failure'); } };
  assert.deepEqual(await send(tcpUnavailable), { status: 'retryable', category: 'unavailable' });
});

test('Gmail SMTP rejects configuration and header injection without connecting', async () => {
  const fake = fakeTransport();
  assert.throws(() => createGmailSmtpProvider({ ...mailbox, recipient: 'owner@example.test\r\nBcc: visitor@example.test' }, fake.connect), /mailbox configuration/);
  const provider = createGmailSmtpProvider(mailbox, fake.connect);
  assert.deepEqual(await provider.send({ ...input, subject: 'Update\r\nBcc: visitor@example.test', signal: new AbortController().signal }), { status: 'failed', category: 'rejected' });
  assert.equal(fake.connection.length, 0);
});
