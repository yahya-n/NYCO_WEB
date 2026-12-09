import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { SignJWT } from 'jose';

const serverRoot = new URL('../src/lib/server/', import.meta.url).href;
const hook = registerHooks({
  resolve(specifier, context, nextResolve) {
    const localImport = context.parentURL?.startsWith(serverRoot) && /^\.\/[a-z-]+$/.test(specifier);
    return nextResolve(localImport ? `${specifier}.ts` : specifier, context);
  },
});
const { authenticateHostedOwner, hostedOwnerCookie, hostedSignIn } = await import('../src/lib/server/hosted-owner.ts');
hook.deregister();

test('unfinished authenticator enrollments allow retry and issue an owner session only after verification', async t => {
  const origin = 'https://cms.example.test';
  const owner = {
    id: crypto.randomUUID(), email: 'owner@example.test', email_confirmed_at: new Date().toISOString(),
    factors: [
      { id: 'legacy', factor_type: 'totp', status: 'unverified', friendly_name: '', created_at: new Date(0).toISOString() },
      { id: 'expired', factor_type: 'totp', status: 'unverified', friendly_name: 'NYCO CMS 00000000', created_at: new Date(0).toISOString() },
    ],
  };
  const config = {
    OWNER_SUBJECT: owner.id, OWNER_EMAIL: owner.email, SUPABASE_URL: 'https://aaaaaaaaaaaaaaaaaaaa.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_mock', SESSION_SECRET: 'synthetic-owner-session-secret-for-the-regression-test',
  };
  const key = new TextEncoder().encode('synthetic-go-true-signing-key-for-the-regression-test');
  const token = (aal) => new SignJWT({ aal }).setProtectedHeader({ alg: 'HS256' }).setSubject(owner.id)
    .setIssuedAt().setExpirationTime('1h').sign(key);
  const [firstFactorToken, verifiedToken] = await Promise.all([token('aal1'), token('aal2')]);
  const loginResponse = access_token => Response.json({ access_token, refresh_token: 'mock-refresh', expires_in: 3600, user: owner });
  const enrollmentNames = [];
  const removedFactors = [];
  const svg = '<svg><path fill="#000"/></svg>';

  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const request = new Request(input, init);
    const { pathname } = new URL(request.url);
    switch (pathname) {
      case '/auth/v1/token': return loginResponse(firstFactorToken);
      case '/auth/v1/user': return Response.json(owner);
      case '/auth/v1/factors/expired':
        assert.equal(request.method, 'DELETE');
        removedFactors.push('expired');
        owner.factors = owner.factors.filter(factor => factor.id !== 'expired');
        return Response.json({ id: 'expired' });
      case '/auth/v1/factors': {
        const body = await request.json();
        const name = body.friendly_name ?? '';
        if (owner.factors.some(factor => factor.friendly_name === name)) {
          return Response.json({ code: 'mfa_factor_name_conflict', msg: 'Duplicate factor name' }, { status: 422 });
        }
        const id = `enrollment-${enrollmentNames.length + 1}`;
        enrollmentNames.push(name);
        owner.factors.push({ id, factor_type: 'totp', status: 'unverified', friendly_name: name, created_at: new Date().toISOString() });
        return Response.json({ id, type: 'totp', totp: { qr_code: svg, secret: 'SYNTHETICKEY' } });
      }
      case '/auth/v1/factors/enrollment-1/challenge': return Response.json({ id: 'mock-challenge' });
      case '/auth/v1/factors/enrollment-1/verify':
        assert.equal((await request.json()).code, '123456');
        return loginResponse(verifiedToken);
      default: throw new Error(`Unexpected mock request ${pathname}`);
    }
  });

  function browser() {
    const values = new Map();
    return {
      values,
      signIn(fields) {
        const request = new Request(`${origin}/owner/sign-in/`, fields && {
          method: 'POST', headers: { Origin: origin }, body: new URLSearchParams(fields),
        });
        return hostedSignIn({ request, locals: { ownerBase: '/owner', isOwner: false }, cookies: {
          get: name => values.get(name),
          set: (name, value, options) => values.set(name, { value, options }),
          delete: name => values.delete(name),
        } }, config);
      },
    };
  }

  const first = browser();
  const password = { action: 'password', password: 'synthetic-password' };
  const initial = await first.signIn(password);
  assert.equal(initial.stage, 'code');
  assert.equal(initial.qr, `data:image/svg+xml,${encodeURIComponent(svg)}`);
  assert.equal(first.values.has(hostedOwnerCookie), false);
  assert.deepEqual(removedFactors, ['expired']);
  assert.equal((await first.signIn()).setupKey, initial.setupKey);
  assert.equal((await first.signIn(password)).setupKey, initial.setupKey);
  assert.equal(enrollmentNames.length, 1);
  assert.equal((await browser().signIn(password)).stage, 'code');
  assert.equal(new Set(enrollmentNames).size, 2);
  assert.ok(enrollmentNames.every(name => name.startsWith('NYCO CMS ')));
  assert.equal((await first.signIn({ action: 'code', code: '123456' })).redirect, '/owner/');
  const cookie = first.values.get(hostedOwnerCookie);
  assert.equal(cookie.options.httpOnly, true);
  assert.equal(cookie.options.secure, true);
  assert.equal(await authenticateHostedOwner(config, cookie.value), owner.email);
});
