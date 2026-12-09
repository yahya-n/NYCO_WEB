import { defineMiddleware } from 'astro:middleware';
import { env } from 'cloudflare:workers';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { getFormerProjectRoute, getRevision, listPublicPages } from './lib/server/store';
import { validPublicEmail } from './lib/server/legal-policy';
import { brandPath } from './data/content-metadata';
import { authenticateHostedOwner, hostedOwnerCookie } from './lib/server/hosted-owner';

const publicHost = 'nyco.company';
const ownerHost = 'owner.nyco.company';
const localCookie = 'nyco_local_owner';
const localOrigin = /^http:\/\/(?:127\.0\.0\.1|localhost|\[::1\]):\d+$/;
const localSigningKey = 'nyco-loopback-preview-session-v1';
const encoder = new TextEncoder();
let accessKeys: ReturnType<typeof createRemoteJWKSet> | undefined;
let accessIssuer = '';

async function sign(secret: string, message: string) {
  const key = await crypto.subtle.importKey(
    'raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(message));
  return btoa(String.fromCharCode(...new Uint8Array(signature)))
    .replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

async function accessOwner(config: NycoBindings, token: string) {
  const { ACCESS_TEAM_ORIGIN, ACCESS_AUDIENCE, OWNER_SUBJECT, OWNER_EMAIL } = config;
  if (!ACCESS_TEAM_ORIGIN || !ACCESS_AUDIENCE || !OWNER_SUBJECT || !OWNER_EMAIL || !token
    || !/^https:\/\/[a-z\d-]+\.cloudflareaccess\.com$/i.test(ACCESS_TEAM_ORIGIN)) return undefined;
  if (!accessKeys || accessIssuer !== ACCESS_TEAM_ORIGIN) {
    accessKeys = createRemoteJWKSet(new URL('/cdn-cgi/access/certs', ACCESS_TEAM_ORIGIN));
    accessIssuer = ACCESS_TEAM_ORIGIN;
  }
  try {
    const { payload } = await jwtVerify(token, accessKeys, {
      issuer: ACCESS_TEAM_ORIGIN,
      audience: ACCESS_AUDIENCE,
      subject: OWNER_SUBJECT,
      algorithms: ['RS256'],
      requiredClaims: ['exp', 'iat', 'sub', 'email', 'type'],
    });
    return payload.type === 'app' && payload.email === OWNER_EMAIL ? OWNER_EMAIL : undefined;
  } catch {
    return undefined;
  }
}

function reply(message: string, status: number) {
  return new Response(message, {
    status,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

export const onRequest = defineMiddleware(async (context, next) => {
  const { url, request, locals, cookies } = context;
  const path = url.pathname;
  const config = env as NycoBindings;
  const local = import.meta.env.DEV && localOrigin.test(url.origin);
  const renderOrigin = config.RENDER_EXTERNAL_URL?.replace(/\/$/, '');
  const publicOrigin = (config.PUBLIC_ORIGIN || renderOrigin || `https://${publicHost}`).replace(/\/$/, '');
  const ownerOrigin = (config.OWNER_ORIGIN ?? `https://${ownerHost}`).replace(/\/$/, '');
  const stagingPreview = config.RENDER_PREVIEW === 'true' && /^https:\/\/[a-z0-9-]+\.onrender\.com$/.test(renderOrigin ?? '');
  const renderPreviewSite = stagingPreview && url.origin === renderOrigin;
  const publicSite = url.origin === publicOrigin || renderPreviewSite;
  const ownerSite = url.origin === ownerOrigin && !publicSite;
  const hostedOwner = Boolean(renderOrigin);
  const ownerPath = path === '/owner' || path.startsWith('/owner/');
  const localEntry = /^\/api\/local-owner\/(?:session|sign-out)\/?$/.test(path);
  const adminApi = path === '/api/v1/admin' || path.startsWith('/api/v1/admin/');
  const previewOwner = renderPreviewSite && (ownerPath || adminApi);
  const ownerRequest = ownerSite || previewOwner || (local && (ownerPath || adminApi || localEntry));
  const signInPath = ownerSite ? '/sign-in/' : '/owner/sign-in/';
  const signIn = path === signInPath || path === signInPath.slice(0, -1);
  const recoveryMode = config.RECOVERY_MODE === 'true';
  const recoveryPage = /^\/(?:owner\/)?recovery\/?$/.test(path);
  const recoveryApi = /^\/api\/v1\/admin\/recovery\/reconcile\/?$/.test(path);

  if (!local && !publicSite && !ownerSite) return reply('Page not found', 404);
  if (renderOrigin && stagingPreview && publicSite && !renderPreviewSite
    && /^\/owner(?:\/sign-in)?\/?$/.test(path) && (request.method === 'GET' || request.method === 'HEAD')) {
    return new Response(null, {
      status: 302,
      headers: { Location: `${renderOrigin}/owner/`, 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' },
    });
  }
  if ((!local && localEntry) || (!local && !previewOwner && ownerPath) || (publicSite && !previewOwner && adminApi)
    || (ownerSite && path.startsWith('/api/') && !adminApi)) return reply('Page not found', 404);
  const fallback = local ? 'hello@nyco.example' : config.PUBLIC_FALLBACK_EMAIL;
  const fallbackEmail = fallback && validPublicEmail(fallback) ? fallback : undefined;
  if (recoveryMode && !ownerRequest) {
    return reply(fallbackEmail ? `Website temporarily unavailable. Contact ${fallbackEmail}.` : 'Website temporarily unavailable.', 503);
  }
  if (publicSite && config.SITE_RELEASE_ENABLED !== 'true') return reply('Website unavailable', 503);

  locals.localPreview = local;
  locals.stagingPreview = stagingPreview;
  // Only the custom public origin can collect inquiries while the Render preview is enabled.
  locals.inquiryCaptureBlocked = stagingPreview && (publicOrigin === renderOrigin || (renderPreviewSite && !ownerRequest));
  locals.hostedOwner = hostedOwner;
  locals.publicOrigin = local ? url.origin : publicOrigin;
  locals.ownerBase = local || previewOwner ? '/owner' : '';
  locals.isOwner = false;
  locals.csrfToken = '';
  locals.db = config.DB;
  locals.dispositionDb = config.DISPOSITION_DB;
  locals.retentionDays = /^\d{1,4}$/.test(config.INQUIRY_RETENTION_DAYS ?? '')
    ? Number(config.INQUIRY_RETENTION_DAYS) : undefined;
  locals.retentionPolicyRef = config.INQUIRY_RETENTION_POLICY_REF;
  locals.recoveryMode = recoveryMode;
  locals.requirePublishedTerms = config.TERMS_REQUIRED === 'true';
  const attemptSecret = local ? 'nyco-local-inquiries-synthetic-data-only' : config.INQUIRY_ATTEMPT_SECRET;
  locals.attemptSecret = attemptSecret && attemptSecret.trim().length >= 32 ? attemptSecret : undefined;
  locals.cfClientIp = local ? '127.0.0.1' : hostedOwner
    ? request.headers.get('X-Forwarded-For')?.split(',').at(-1)?.trim()
    : request.headers.get('CF-Connecting-IP') ?? undefined;
  locals.fallbackEmail = fallbackEmail;

  if (localEntry) {
    if (request.method !== 'POST') return reply('Method not allowed', 405);
    if (request.headers.get('origin') !== url.origin) return reply('Request denied', 403);
    if (path.includes('/sign-out')) {
      cookies.delete(localCookie, { path: '/' });
      return new Response(null, {
        status: 303,
        headers: { Location: '/owner/sign-in/', 'Cache-Control': 'no-store' },
      });
    }
    const expires = String(Math.floor(Date.now() / 1000) + 3600);
    const signature = await sign(localSigningKey, `${url.origin}:${expires}`);
    cookies.set(localCookie, `${expires}.${signature}`, {
      httpOnly: true, sameSite: 'strict', path: '/', maxAge: 3600,
    });
    return new Response(null, {
      status: 303,
      headers: { Location: recoveryMode ? '/owner/recovery/' : '/owner/', 'Cache-Control': 'no-store' },
    });
  }

  if (ownerRequest) {
    let session = '';
    if (local) {
      const value = cookies.get(localCookie)?.value ?? '';
      const [expires, signature] = value.split('.');
      if (/^\d{10}$/.test(expires) && Number(expires) > Date.now() / 1000
        && signature === await sign(localSigningKey, `${url.origin}:${expires}`)) {
        locals.owner = 'Yahya';
        session = value;
      }
    } else if (hostedOwner) {
      session = cookies.get(hostedOwnerCookie)?.value ?? '';
      locals.owner = await authenticateHostedOwner(config, session);
    } else if (config.SESSION_SECRET && config.SESSION_SECRET.length >= 32) {
      session = request.headers.get('Cf-Access-Jwt-Assertion') ?? '';
      locals.owner = await accessOwner(config, session);
    }

    if (locals.owner) {
      locals.isOwner = true;
      locals.csrfToken = await sign(
        local ? localSigningKey : config.SESSION_SECRET!,
        `nyco:csrf:${url.origin}:${session}`,
      );
    } else if (!adminApi && (local || hostedOwner) && !signIn) {
      return new Response(null, {
        status: 303,
        headers: { Location: signInPath, 'Cache-Control': 'no-store' },
      });
    } else if (!local && !(hostedOwner && signIn)) {
      return reply('Access denied', 403);
    }
  }

  if (recoveryMode && !recoveryPage && !recoveryApi && !signIn) {
    return reply('Recovery in progress', 503);
  }

  let previewDestination: string | undefined;
  const frame = /^\/preview\/([A-Za-z0-9_-]{1,100})\/render\/?$/.exec(ownerSite ? path : path.replace(/^\/owner(?=\/)/, ''));
  if (frame && ownerRequest && locals.isOwner) {
    const revision = await getRevision(locals, frame[1]);
    if (!revision) return reply('Revision not found', 404);
    locals.previewRevision = revision;
    locals.previewFrame = true;
    previewDestination = revision.type === 'form_settings' ? '/contact/' : revision.path === brandPath ? '/' : revision.path;
    if (revision.project) previewDestination = `/work/${revision.project.slug}/`;
  }
  const response = await (previewDestination ? next(previewDestination) : ownerSite && !adminApi ? next(`/owner${path}${url.search}`) : next());
  if (response.status === 404 && !ownerRequest && (request.method === 'GET' || request.method === 'HEAD')
    && /^\/(?:[a-z0-9]+(?:-[a-z0-9]+)*\/?){1,4}$/.test(path) && !path.startsWith('/api/')) {
    const from = path.endsWith('/') ? path : `${path}/`;
    const published = await listPublicPages(locals).catch(() => []);
    const target = published.find(page => page.path !== brandPath && page.seo?.redirects.includes(from) && page.path !== from);
    const destination = target?.path ?? (/^\/work\/[a-z0-9-]+\/$/.test(from)
      ? await getFormerProjectRoute(locals, from).catch(() => null) : null);
    if (destination && /^\/(?:[a-z0-9_-]+\/)*$/.test(destination)) {
      return new Response(null, { status: 308, headers: { Location: destination, 'Cache-Control': 'no-store' } });
    }
  }
  const headers = new Headers(response.headers);
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-Frame-Options', locals.previewFrame ? 'SAMEORIGIN' : 'DENY');
  headers.set('Referrer-Policy', 'strict-origin');
  if (!local) {
    const frameAncestors = locals.previewFrame ? "'self'" : "'none'";
    const formAction = locals.previewFrame ? "'none'" : "'self'";
    headers.set('Content-Security-Policy', `default-src 'self'; base-uri 'none'; form-action ${formAction}; frame-ancestors ${frameAncestors}; frame-src 'self'; object-src 'none'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'`);
  }
  headers.set('Cache-Control', ownerRequest || local ? 'private, no-store' : 'no-store');
  if (ownerRequest || local || stagingPreview) headers.set('X-Robots-Tag', 'noindex, nofollow');
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
});
