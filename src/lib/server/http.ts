import type { APIContext } from 'astro';

export class RequestError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fieldErrors?: Record<string, string>;

  constructor(status: number, code: string, fieldErrors?: Record<string, string>) {
    super(code);
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

export function json(payload: unknown, status = 200, headers?: HeadersInit) {
  const result = new Headers(headers);
  result.set('Cache-Control', 'no-store');
  result.set('X-Content-Type-Options', 'nosniff');
  return Response.json(payload, { status, headers: result });
}

export function responseFor(error: unknown, fallback = 'unavailable') {
  if (!(error instanceof RequestError)) return json({ code: fallback }, 503);
  return json({ code: error.code, ...(error.fieldErrors ? { fieldErrors: error.fieldErrors } : {}) }, error.status,
    error.status === 429 ? { 'Retry-After': '900' } : undefined);
}

export function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new RequestError(400, 'invalid_request');
  return value as Record<string, unknown>;
}

export function expectKeys(value: Record<string, unknown>, allowed: string[]) {
  if (Object.keys(value).some(key => !allowed.includes(key))) throw new RequestError(400, 'invalid_request');
}

// Inspect object keys after JSON.parse validates structure to catch aliases such as "name" and "\u006eame".
function checkUniqueKeys(source: string) {
  const tokens = source.match(/"(?:[^"\\]|\\.)*"|[\[\]{}:,]|[^\s\[\]{}:,"]+/gs) ?? [];
  let position = 0;
  function visit(depth: number) {
    if (depth > 24) throw new RequestError(400, 'invalid_request');
    const start = tokens[position++];
    if (start === '[') {
      while (tokens[position] !== ']') {
        visit(depth + 1);
        if (tokens[position] === ',') position++;
      }
      position++;
    }
    if (start === '{') {
      const keys = new Set<string>();
      while (tokens[position] !== '}') {
        const key: string = JSON.parse(tokens[position++]);
        if (keys.has(key)) throw new RequestError(400, 'invalid_request');
        keys.add(key);
        position++;
        visit(depth + 1);
        if (tokens[position] === ',') position++;
      }
      position++;
    }
  }
  visit(0);
}

export async function readBodyText(request: Request, maximum: number) {
  if (Number(request.headers.get('content-length')) > maximum) throw new RequestError(413, 'too_large');
  const reader = request.body?.getReader();
  if (!reader) throw new RequestError(400, 'invalid_request');
  const bytes = new Uint8Array(maximum);
  let used = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (used + value.length > maximum) {
        await reader.cancel();
        throw new RequestError(413, 'too_large');
      }
      bytes.set(value, used);
      used += value.length;
    }
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, used));
  } catch (error) {
    if (error instanceof RequestError) throw error;
    throw new RequestError(400, 'invalid_request');
  } finally {
    reader.releaseLock();
  }
}

export async function readBody(request: Request, maximum = 16 * 1024) {
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    throw new RequestError(415, 'unsupported_media');
  }
  const source = await readBodyText(request, maximum);
  try {
    const result: unknown = JSON.parse(source);
    checkUniqueKeys(source);
    return object(result);
  } catch (error) {
    if (error instanceof RequestError) throw error;
    throw new RequestError(400, 'invalid_request');
  }
}

export function requireOrigin(request: Request) {
  if (request.headers.get('origin') !== new URL(request.url).origin) throw new RequestError(403, 'origin_denied');
}

export function requireOwner({ request, locals }: APIContext, write = false) {
  if (!locals.isOwner) throw new RequestError(401, 'owner_required');
  if (!write) return;
  requireOrigin(request);
  if (!locals.csrfToken || request.headers.get('x-csrf-token') !== locals.csrfToken) {
    throw new RequestError(403, 'csrf_denied');
  }
}

export function versionFrom(request: Request) {
  const value = request.headers.get('if-match')?.replace(/^"(\d+)"$/, '$1') ?? '';
  if (!/^\d{1,9}$/.test(value)) throw new RequestError(428, 'version_required');
  return Number(value);
}

export function operationFrom(request: Request) {
  const key = request.headers.get('idempotency-key');
  if (!key || !/^[a-zA-Z0-9_-]{16,96}$/.test(key)) throw new RequestError(400, 'operation_key_required');
  return key;
}
