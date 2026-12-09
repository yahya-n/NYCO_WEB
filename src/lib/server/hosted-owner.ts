import type { APIContext, AstroCookies } from 'astro';
import { createClient, type User } from '@supabase/supabase-js';
import { decodeJwt, EncryptJWT, jwtDecrypt } from 'jose';
import { readBodyText, requireOrigin } from './http';

export const hostedOwnerCookie = '__Host-nyco-owner';
const pendingCookie = '__Host-nyco-owner-pending';
const cookieOptions = { path: '/', httpOnly: true, sameSite: 'strict', secure: true } as const;
const sessionMinutes = 20;
const setupMinutes = 5;
const authenticatorName = 'NYCO CMS';

function settings(config: NycoBindings) {
  const { OWNER_EMAIL, OWNER_SUBJECT, SESSION_SECRET, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } = config;
  if (!OWNER_EMAIL || !OWNER_SUBJECT || !SESSION_SECRET || SESSION_SECRET.length < 32 || !SUPABASE_PUBLISHABLE_KEY
    || !SUPABASE_URL || !/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(SUPABASE_URL)) return null;
  const client = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    global: { fetch: (input, options) => fetch(input, { ...options, signal: AbortSignal.timeout(6500) }) },
  });
  return { client, email: OWNER_EMAIL, subject: OWNER_SUBJECT, secret: SESSION_SECRET };
}

type Settings = NonNullable<ReturnType<typeof settings>>;

function matchesOwner(config: Settings, user: User | null | undefined) {
  return Boolean(user && user.id === config.subject && user.email === config.email && user.email_confirmed_at);
}

async function encryptionKey(secret: string) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret)));
}

async function sessionCookie(cookies: AstroCookies, config: Settings, name: string, data: Record<string, unknown>, minutes: number) {
  const value = await new EncryptJWT(data).setProtectedHeader({ alg: 'dir', enc: 'A256GCM' })
    .setAudience(name).setExpirationTime(`${minutes}m`).encrypt(await encryptionKey(config.secret));
  cookies.set(name, value, { ...cookieOptions, maxAge: minutes * 60 });
}

async function readSession(config: Settings, name: string, value: string) {
  if (!value || value.length > 3800) return undefined;
  try {
    return (await jwtDecrypt(value, await encryptionKey(config.secret), {
      audience: name, keyManagementAlgorithms: ['dir'], contentEncryptionAlgorithms: ['A256GCM'],
    })).payload;
  } catch {
    return undefined;
  }
}

function hasMfa(config: Settings, token: string) {
  const claims = decodeJwt(token);
  return claims.sub === config.subject && claims.aal === 'aal2';
}

export async function authenticateHostedOwner(config: NycoBindings, value: string) {
  if (!value) return undefined;
  const configured = settings(config);
  if (!configured) return undefined;
  try {
    const session = await readSession(configured, hostedOwnerCookie, value);
    if (typeof session?.access !== 'string' || !hasMfa(configured, session.access)) return undefined;
    const { data, error } = await configured.client.auth.getUser(session.access);
    return !error && matchesOwner(configured, data.user) ? configured.email : undefined;
  } catch {
    return undefined;
  }
}

type SignIn = { stage: 'unavailable' | 'password' | 'code'; error?: string; qr?: string; setupKey?: string; redirect?: string };

export async function hostedSignIn(context: APIContext, config: NycoBindings): Promise<SignIn> {
  const configured = settings(config);
  if (!configured) return { stage: 'unavailable' };
  const { client, email } = configured;
  const { request, cookies, locals } = context;
  const signIn = `${locals.ownerBase}/sign-in/`;
  const session = await readSession(configured, pendingCookie, cookies.get(pendingCookie)?.value ?? '');
  const pendingSetup = {
    stage: 'code' as const,
    setupKey: typeof session?.setupKey === 'string' ? session.setupKey : undefined,
  };

  if (request.method !== 'POST') {
    return session ? pendingSetup : { stage: 'password' };
  }

  try {
    requireOrigin(request);
    if (!request.headers.get('Content-Type')?.startsWith('application/x-www-form-urlencoded')) {
      return { stage: 'password', error: 'Use the sign-in form to continue.' };
    }
    const body = new URLSearchParams(await readBodyText(request, 4096));
    const action = body.get('action');
    if (action === 'sign-out' || action === 'restart') {
      if (action === 'sign-out') {
        const ownerSession = await readSession(configured, hostedOwnerCookie, cookies.get(hostedOwnerCookie)?.value ?? '');
        if (typeof ownerSession?.access === 'string') await client.auth.admin.signOut(ownerSession.access, 'local').catch(() => {});
        cookies.delete(hostedOwnerCookie, cookieOptions);
      }
      cookies.delete(pendingCookie, cookieOptions);
      return { stage: 'password', redirect: signIn };
    }

    if (action === 'password' && !locals.isOwner) {
      if (session) return pendingSetup;
      const password = body.get('password');
      if (!password || password.length > 1024) return { stage: 'password', error: 'Enter your owner password.' };
      cookies.delete(pendingCookie, cookieOptions);
      const { data, error } = await client.auth.signInWithPassword({ email, password });
      if (error || !data.session || !matchesOwner(configured, data.user)) {
        return { stage: 'password', error: 'Sign-in failed. Try again in a moment.' };
      }
      const { access_token: access, refresh_token: refresh } = data.session;
      const factors = data.user.factors ?? [];
      let factorId = factors.find(factor => factor.factor_type === 'totp' && factor.status === 'verified')?.id;
      let setup: { qr?: string; setupKey?: string } = {};
      if (!factorId) {
        const cutoff = Date.now() - setupMinutes * 60_000;
        const expired = factors.find(factor => factor.factor_type === 'totp' && factor.status === 'unverified'
          && /^NYCO CMS [a-f0-9]{8}$/.test(factor.friendly_name ?? '') && Date.parse(factor.created_at) < cutoff);
        if (expired) await client.auth.mfa.unenroll({ factorId: expired.id });
        // Each setup can proceed independently if another browser lost its pending session.
        const { data: factor, error: enrollError } = await client.auth.mfa.enroll({
          factorType: 'totp', issuer: authenticatorName,
          friendlyName: `${authenticatorName} ${crypto.randomUUID().slice(0, 8)}`,
        });
        if (enrollError || !factor) return { stage: 'password', error: 'Authenticator setup is unavailable.' };
        factorId = factor.id;
        const svg = factor.totp.qr_code.replace(/^data:image\/svg\+xml;utf-8,/, '');
        setup = { qr: `data:image/svg+xml,${encodeURIComponent(svg)}`, setupKey: factor.totp.secret };
      }
      await sessionCookie(cookies, configured, pendingCookie, { access, refresh, factorId, setupKey: setup.setupKey }, setupMinutes);
      return { stage: 'code', ...setup };
    }

    if (action === 'code' && typeof session?.access === 'string' && typeof session.refresh === 'string' && typeof session.factorId === 'string') {
      const code = body.get('code') ?? '';
      const failed: SignIn = { ...pendingSetup, error: 'Enter a current code from your authenticator.' };
      if (!/^\d{6}$/.test(code)) return failed;
      const { data, error } = await client.auth.setSession({ access_token: session.access, refresh_token: session.refresh });
      if (error || !matchesOwner(configured, data.user)) return failed;
      const { data: verified, error: verifyError } = await client.auth.mfa.challengeAndVerify({ factorId: session.factorId, code });
      if (verifyError || !verified || !hasMfa(configured, verified.access_token)) return failed;
      cookies.delete(pendingCookie, cookieOptions);
      await sessionCookie(cookies, configured, hostedOwnerCookie, { access: verified.access_token }, sessionMinutes);
      return { stage: 'code', redirect: locals.ownerBase + (locals.recoveryMode ? '/recovery/' : '/') };
    }
  } catch {
    return { stage: 'password', error: 'Sign-in is unavailable. Try again in a moment.' };
  }
  return { stage: 'password', error: 'Your sign-in expired. Enter your password to continue.' };
}
