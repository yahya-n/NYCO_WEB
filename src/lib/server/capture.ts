import { database, toHex, type StoreLocals } from './database';
import { revisionEligibilitySql } from './eligibility';
import { expectKeys, object, RequestError } from './http';
import { captureLegalArgs, captureLegalSql } from './legal-policy';
import type { Field, InquiryInput, PublicForm } from './models';
import { getPublicForm } from './store';
import { addRetentionDays, getRetentionPolicy } from './retention-policy';

const attemptLifetime = 15 * 60_000;
const encoder = new TextEncoder();
const oneLine = /[\p{Cc}\p{Cs}\p{Bidi_Control}]/u;
const multiLine = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\p{Cs}\p{Bidi_Control}]/u;

type Attempt = { scope: 'inquiry'; version: 1; revision: string; nonce: string; expires: number };

function equalLengthHex(value: string) {
  return Uint8Array.from(value.match(/../g) ?? [], byte => Number.parseInt(byte, 16));
}

async function keyFor(locals: StoreLocals) {
  if (!locals.attemptSecret) throw new RequestError(503, 'not_accepted');
  return crypto.subtle.importKey('raw', encoder.encode(locals.attemptSecret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

async function signature(key: CryptoKey, text: string) {
  return toHex(new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(text))));
}

export async function issueAttempt(locals: StoreLocals, config: PublicForm) {
  await checkRateLimit(locals, 'credential', 40);
  const key = await keyFor(locals);
  const attempt: Attempt = {
    scope: 'inquiry', version: 1, revision: config.configRevision, nonce: crypto.randomUUID(),
    expires: Date.now() + attemptLifetime,
  };
  const payload = btoa(JSON.stringify(attempt)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
  return `${payload}.${await signature(key, `attempt:${payload}`)}`;
}

async function checkAttempt(locals: StoreLocals, token: string, revision: string) {
  if (!/^[A-Za-z0-9_-]{50,350}\.[0-9a-f]{64}$/.test(token)) throw new RequestError(400, 'invalid_request');
  const [payload, hash] = token.split('.');
  const key = await keyFor(locals);
  if (!await crypto.subtle.verify('HMAC', key, equalLengthHex(hash), encoder.encode(`attempt:${payload}`))) {
    throw new RequestError(400, 'invalid_request');
  }
  const attempt = JSON.parse(atob(payload.replaceAll('-', '+').replaceAll('_', '/'))) as Attempt;
  if (attempt.scope !== 'inquiry' || attempt.version !== 1 || attempt.revision !== revision) {
    throw new RequestError(409, 'attempt_conflict');
  }
  if (attempt.expires <= Date.now() || attempt.expires > Date.now() + attemptLifetime) {
    throw new RequestError(409, 'attempt_expired');
  }
  return { key, nonce: attempt.nonce, expiry: attempt.expires };
}

export async function checkRateLimit(locals: StoreLocals, scope: string, maximum: number) {
  const address = locals.cfClientIp || (locals.localPreview ? 'loopback' : null);
  if (!address) throw new RequestError(503, 'not_accepted');
  const window = Math.floor(Date.now() / attemptLifetime);
  const db = database(locals);
  // A changing keyed bucket limits attempts without retaining addresses or linking windows.
  const bucket = await signature(await keyFor(locals), `rate:${scope}:${window}:${address}`);
  const [count] = await db.batch<{ hits: number }>([
    db.prepare(`INSERT INTO rate_windows (bucket, window) VALUES (?, ?)
      ON CONFLICT (bucket, window) DO UPDATE SET hits = rate_windows.hits + 1 WHERE rate_windows.hits < ? RETURNING hits`)
      .bind(bucket, window, maximum),
    db.prepare(`DELETE FROM rate_windows WHERE (bucket, "window") IN
      (SELECT bucket, "window" FROM rate_windows WHERE "window" < ? LIMIT 25)`).bind(window - 4),
  ]);
  if (!count.results[0]) throw new RequestError(429, 'rate_limited');
}

function validEmail(value: string) {
  const parts = value.split('@');
  if (parts.length !== 2) return false;
  const [local, host] = parts;
  return local.length <= 64 && /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+$/.test(local)
    && !local.startsWith('.') && !local.endsWith('.') && !local.includes('..')
    && /^(?:[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?\.)+[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?$/i.test(host);
}

function normalize(fields: unknown) {
  const input = object(fields);
  expectKeys(input, ['name', 'email', 'intent', 'service', 'description', 'company']);
  const errors: Partial<Record<Field, string>> = {};
  function field(name: Field, min: number, max: number, message: string, optional = false) {
    const original = input[name];
    if (optional && original === undefined) return '';
    const text = typeof original === 'string' ? original.trim() : '';
    const length = [...text].length;
    const unsafe = (name === 'description' ? multiLine : oneLine).test(typeof original === 'string' ? original : '');
    if (typeof original !== 'string' || length < min || length > max || unsafe) errors[name] = message;
    return text;
  }
  const name = field('name', 1, 100, 'Enter a name up to 100 characters.');
  const email = field('email', 1, 254, 'Enter a valid email address.');
  const intent = field('intent', 1, 20, 'Choose project or consultation.');
  const service = field('service', 1, 64, 'Choose a service.');
  const description = field('description', 20, 3000, 'Enter a description between 20 and 3,000 characters.');
  const company = field('company', 0, 150, 'Enter a company name up to 150 characters.', true);
  if (!validEmail(email)) errors.email = 'Enter a valid email address.';
  if (intent !== 'project' && intent !== 'consultation') errors.intent = 'Choose project or consultation.';
  if (Object.keys(errors).length) throw new RequestError(422, 'invalid_fields', errors);
  const normalized = { name, email, intent, service, description, ...(company ? { company } : {}) } as InquiryInput;
  return { normalized, hasCompany: Object.hasOwn(input, 'company') };
}

export async function submitInquiry(locals: StoreLocals, body: Record<string, unknown>, token: string) {
  if (locals.inquiryCaptureBlocked) throw new RequestError(409, 'form_closed');
  expectKeys(body, ['configRevision', 'inquiry']);
  if (typeof body.configRevision !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(body.configRevision)) {
    throw new RequestError(400, 'invalid_request');
  }
  const configRevision = body.configRevision;
  // Limit storage-backed lookup and write work before processing any supplied key.
  await checkRateLimit(locals, 'capture', 40);
  const { key, nonce, expiry } = await checkAttempt(locals, token, configRevision);
  const { normalized, hasCompany } = normalize(body.inquiry);
  const attemptHash = await signature(key, `key:${nonce}`);
  const requestHash = await signature(key, `payload:${JSON.stringify({ configRevision, inquiry: normalized })}`);
  const db = database(locals);
  const previous = () => db.prepare(`SELECT id, request_hash FROM inquiries
    WHERE attempt_hash = ? AND NOT EXISTS (SELECT 1 FROM inquiry_dispositions WHERE id = inquiries.id)`)
    .bind(attemptHash).first<{ id: string; request_hash: string }>();
  async function matchReplay() {
    const existing = await previous();
    if (!existing) return null;
    if (existing.request_hash !== requestHash) throw new RequestError(409, 'attempt_conflict');
    return { status: 'accepted_replay', inquiryId: existing.id } as const;
  }
  const prior = await matchReplay();
  if (prior) return prior;
  const disposed = await db.prepare('SELECT 1 FROM inquiry_dispositions WHERE attempt_hash = ?').bind(attemptHash).first();
  if (disposed) throw new RequestError(409, 'attempt_conflict');

  const config = await getPublicForm(locals);
  if (!config.enabled) throw new RequestError(409, 'form_closed');
  if (config.configRevision !== configRevision) throw new RequestError(409, 'config_changed');
  const service = config.services.find(item => item.code === normalized.service);
  if (!service) throw new RequestError(422, 'invalid_fields', { service: 'Choose an available service.' });
  if (!config.showCompany && hasCompany) throw new RequestError(422, 'invalid_fields', { company: 'Company is unavailable on this form.' });
  const retention = getRetentionPolicy(locals);
  if (!retention?.canDelete) throw new RequestError(503, 'not_accepted');
  const now = new Date().toISOString();
  const deleteDueAt = addRetentionDays(now, retention.days);
  const id = crypto.randomUUID();
  try {
    // Guard at commit time. The outbox trigger is part of this same insert transaction.
    const result = await db.prepare(`
      INSERT INTO inquiries (id, attempt_hash, request_hash, config_revision, name, email, intent, service,
        service_label, description, company, created_at, delete_due_at, retention_policy_ref)
      SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
      FROM live_release l
      JOIN release_routes rr ON rr.generation = l.generation AND rr.item_id = 'contact-form'
      JOIN content_revisions r ON r.id = rr.revision_id
      JOIN capture_control k ON k.singleton = 1
      WHERE l.singleton = 1 AND r.id = ? AND k.emergency_closed = 0 AND CAST(json_extract(r.data, '$.config.enabled') AS INTEGER) = 1
        AND ${revisionEligibilitySql('r')}
        AND ${captureLegalSql('l')}
        AND NOT EXISTS (SELECT 1 FROM content_revocations WHERE revision_id = r.id)
        AND NOT EXISTS (SELECT 1 FROM inquiry_dispositions WHERE attempt_hash = ?)
        AND ? > unixepoch('subsec') * 1000
      ON CONFLICT (attempt_hash) DO NOTHING
    `).bind(id, attemptHash, requestHash, configRevision, normalized.name, normalized.email, normalized.intent,
      normalized.service, service.label, normalized.description, normalized.company ?? null, now, deleteDueAt, retention.policyRef,
      configRevision, Number(Boolean(locals.localPreview)), ...captureLegalArgs(locals), attemptHash, expiry).run();
    if (result.meta.changes > 0) return { status: 'accepted', inquiryId: id } as const;
  } catch {
    const replay = await matchReplay();
    if (replay) return replay;
    throw new RequestError(503, 'acceptance_unknown');
  }
  const replay = await matchReplay();
  if (replay) return replay;
  if (expiry <= Date.now()) throw new RequestError(409, 'attempt_expired');
  const current = await getPublicForm(locals);
  throw new RequestError(409, !current.enabled ? 'form_closed' : current.configRevision !== configRevision ? 'config_changed' : 'attempt_conflict');
}
