/*
 * fillmycheque - tests for the admin authentication and profile API (/api/admin/*)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { decode } from '../server/crypto/base32.js';
import { stepAt, totpAt } from '../server/crypto/totp.js';
import * as adminAccount from '../server/repo/admin-account.js';
import * as audit from '../server/repo/audit.js';
import { CookieJar } from './helpers/http.js';
import { GOOD_PASSWORD, addUser, api, makeAuthApp, signIn } from './helpers/auth.js';

const SEC = 1000;
const MIN = 60 * SEC;
const ADMIN_EMAIL = 'admin@example.test';
const TOKEN = 'test-setup-token-0123456789abcdefghijkl';
const ADMIN_PASSWORD = 'Copper-Lantern-Harbour-77';
const NEW_PASSWORD = 'Velvet-Compass-Meadow-31';
const RECOVERY_RE = /^[ABCDEFGHJKMNPQRSTVWXYZ23456789]{4}-[ABCDEFGHJKMNPQRSTVWXYZ23456789]{4}$/;
const AUDIT_NAME_RE = /^audit\/\d{13}_[a-z]{2}_(-|[A-Za-z0-9_-]{22})_[A-Za-z0-9_-]{6}\.enc$/;

/** Authenticator code for the time `offsetMs` from the app's clock. */
function codeAt(t, secret, offsetMs = 0) {
  return totpAt(decode(secret), stepAt(t.clock.now() + offsetMs));
}

/** Moves to the next 30-second step and returns its code (codes are single use). */
function nextCode(t, secret) {
  t.clock.advance(30 * SEC);
  return codeAt(t, secret);
}

async function startSetup(t, jar = new CookieJar(), body = {}) {
  return api(t.app, 'POST', '/api/admin/setup/start', { token: TOKEN, email: ADMIN_EMAIL, password: ADMIN_PASSWORD, ...body }, jar);
}

/** Runs the full first setup; returns the admin jar, secret and recovery codes. */
async function setupAdmin(t) {
  const jar = new CookieJar();
  const start = await startSetup(t, jar);
  assert.equal(start.status, 200, start.text);
  const confirm = await api(t.app, 'POST', '/api/admin/setup/confirm', { code: codeAt(t, start.json.secret) }, jar);
  assert.equal(confirm.status, 200, confirm.text);
  return { jar, secret: start.json.secret, recoveryCodes: confirm.json.recoveryCodes };
}

/** Signs the admin in with password + authenticator code on a new jar. */
async function adminSignIn(t, secret, password = ADMIN_PASSWORD, jar = new CookieJar()) {
  const first = await api(t.app, 'POST', '/api/admin/signin', { email: ADMIN_EMAIL, password }, jar);
  assert.equal(first.status, 200, first.text);
  const second = await api(t.app, 'POST', '/api/admin/verify', { code: nextCode(t, secret) }, jar);
  assert.equal(second.status, 200, second.text);
  return jar;
}

async function me(t, jar) {
  return api(t.app, 'GET', '/api/admin/me', undefined, jar);
}

async function auditFiles(t) {
  return [...t.store.dump().keys()].filter((p) => p.startsWith('audit/')).sort();
}

async function auditActions(t) {
  const out = [];
  for (const p of await auditFiles(t)) {
    const record = await t.ctx.secureStore.getJson(p);
    out.push(record.value.action);
  }
  return out;
}

describe('admin setup', () => {
  it('reports whether setup is open', async () => {
    const t = makeAuthApp();
    assert.deepEqual((await api(t.app, 'GET', '/api/admin/setup/status')).json, { open: true });
    await setupAdmin(t);
    assert.deepEqual((await api(t.app, 'GET', '/api/admin/setup/status')).json, { open: false });

    const noToken = makeAuthApp({ env: { ADMIN_SETUP_TOKEN: 'short' } });
    assert.deepEqual((await api(noToken.app, 'GET', '/api/admin/setup/status')).json, { open: false });
    const res = await startSetup(noToken);
    assert.equal(res.status, 403);
    assert.equal(res.json.error, 'setup_closed');
  });

  it('refuses a wrong token or a wrong email with the same answer and no writes', async () => {
    const t = makeAuthApp();
    const before = t.store.writes;
    const badToken = await startSetup(t, new CookieJar(), { token: TOKEN + 'x' });
    const badEmail = await startSetup(t, new CookieJar(), { email: 'someone@example.test' });
    const shortToken = await startSetup(t, new CookieJar(), { token: 'a' });
    for (const res of [badToken, badEmail, shortToken]) {
      assert.equal(res.status, 401);
      assert.deepEqual(res.json, { error: 'bad_credentials' });
      assert.equal(res.cookies.length, 0);
    }
    assert.equal(t.store.writes, before);
  });

  it('refuses a weak password', async () => {
    const t = makeAuthApp();
    const res = await startSetup(t, new CookieJar(), { password: 'password123' });
    assert.equal(res.status, 400);
    assert.equal(res.json.error, 'weak_password');
  });

  it('enrols the authenticator, returns 10 recovery codes and signs in', async () => {
    const t = makeAuthApp();
    const jar = new CookieJar();
    const start = await startSetup(t, jar);
    assert.equal(start.status, 200);
    const { otpauthUri, secret } = start.json;
    assert.match(secret, /^[A-Z2-7]{32}$/);
    assert.equal(otpauthUri, 'otpauth://totp/fillmycheque:admin?secret=' + secret + '&issuer=fillmycheque&algorithm=SHA1&digits=6&period=30');
    assert.ok(jar.get('fmc_a1'));
    assert.equal(jar.get('fmc_a'), undefined);

    const stored = await adminAccount.get(t.ctx);
    assert.equal(stored.account.totp.status, 'pending');
    assert.equal(stored.account.email, ADMIN_EMAIL);

    const wrong = await api(t.app, 'POST', '/api/admin/setup/confirm', { code: codeAt(t, secret, 5 * MIN) }, jar);
    assert.equal(wrong.status, 401);
    assert.equal(wrong.json.error, 'bad_code');

    const ok = await api(t.app, 'POST', '/api/admin/setup/confirm', { code: codeAt(t, secret) }, jar);
    assert.equal(ok.status, 200);
    assert.equal(ok.json.recoveryCodes.length, 10);
    for (const code of ok.json.recoveryCodes) assert.match(code, RECOVERY_RE);
    assert.equal(new Set(ok.json.recoveryCodes).size, 10);
    assert.ok(jar.get('fmc_a'));
    assert.equal(jar.get('fmc_a1'), undefined);

    const account = (await adminAccount.get(t.ctx)).account;
    assert.equal(account.totp.status, 'active');
    assert.equal(account.recovery.length, 10);
    // Only MACs are stored, never the codes.
    for (const code of ok.json.recoveryCodes) assert.ok(!JSON.stringify(account).includes(code));

    const profile = await me(t, jar);
    assert.equal(profile.status, 200);
    assert.equal(profile.json.recoveryLeft, 10);
    assert.deepEqual(await auditActions(t), ['admin.setup']);
    assert.equal(t.mail.captured.length, 0);
  });

  it('is closed once an admin is active', async () => {
    const t = makeAuthApp();
    await setupAdmin(t);
    const res = await startSetup(t);
    assert.equal(res.status, 403);
    assert.equal(res.json.error, 'setup_closed');
  });

  it('can be restarted before confirmation; the older step cookie stops working', async () => {
    const t = makeAuthApp();
    const first = new CookieJar();
    const a = await startSetup(t, first);
    const second = new CookieJar();
    const b = await startSetup(t, second);
    assert.notEqual(a.json.secret, b.json.secret);
    const stale = await api(t.app, 'POST', '/api/admin/setup/confirm', { code: codeAt(t, a.json.secret) }, first);
    assert.equal(stale.status, 410);
    assert.equal(stale.json.error, 'flow_expired');
    const ok = await api(t.app, 'POST', '/api/admin/setup/confirm', { code: codeAt(t, b.json.secret) }, second);
    assert.equal(ok.status, 200);
  });

  it('needs the setup step cookie to confirm', async () => {
    const t = makeAuthApp();
    const start = await startSetup(t);
    const res = await api(t.app, 'POST', '/api/admin/setup/confirm', { code: codeAt(t, start.json.secret) }, new CookieJar());
    assert.equal(res.status, 410);
  });
});

describe('admin sign-in', () => {
  it('signs in with password and authenticator code', async () => {
    const t = makeAuthApp();
    const { secret } = await setupAdmin(t);
    const jar = new CookieJar();
    const first = await api(t.app, 'POST', '/api/admin/signin', { email: 'Admin@Example.test', password: ADMIN_PASSWORD }, jar);
    assert.equal(first.status, 200);
    assert.deepEqual(first.json, { ok: true });
    assert.ok(jar.get('fmc_a1'));
    assert.equal(jar.get('fmc_a'), undefined);
    const second = await api(t.app, 'POST', '/api/admin/verify', { code: nextCode(t, secret) }, jar, {
      headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36 Edg/130.0' }
    });
    assert.equal(second.status, 200);
    assert.deepEqual(second.json, { ok: true, recoveryLeft: 10 });
    assert.equal(jar.get('fmc_a1'), undefined);
    const profile = await me(t, jar);
    assert.equal(profile.status, 200);
    const current = profile.json.sessions.find((s) => s.current);
    assert.equal(current.device, 'Windows · Edge');
    assert.ok((await auditActions(t)).includes('admin.signin'));
    assert.equal(t.mail.captured.length, 0);
  });

  it('answers wrong email and wrong password identically; unknown email writes nothing', async () => {
    const t = makeAuthApp();
    await setupAdmin(t);
    const before = t.store.writes;
    const badEmail = await api(t.app, 'POST', '/api/admin/signin', { email: 'other@example.test', password: ADMIN_PASSWORD });
    assert.equal(t.store.writes, before);
    const badPassword = await api(t.app, 'POST', '/api/admin/signin', { email: ADMIN_EMAIL, password: 'Not-The-Password-1' });
    for (const res of [badEmail, badPassword]) {
      assert.equal(res.status, 401);
      assert.deepEqual(res.json, { error: 'bad_credentials' });
      assert.equal(res.cookies.length, 0);
    }
  });

  it('answers bad_credentials before any admin exists', async () => {
    const t = makeAuthApp();
    const res = await api(t.app, 'POST', '/api/admin/signin', { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
    assert.equal(res.status, 401);
    assert.equal(res.json.error, 'bad_credentials');
  });

  it('needs the password step before the code', async () => {
    const t = makeAuthApp();
    const { secret } = await setupAdmin(t);
    const res = await api(t.app, 'POST', '/api/admin/verify', { code: nextCode(t, secret) }, new CookieJar());
    assert.equal(res.status, 410);
    assert.equal(res.json.error, 'flow_expired');
  });

  it('rejects a code that was already used (replay)', async () => {
    const t = makeAuthApp();
    const { secret } = await setupAdmin(t);
    t.clock.advance(30 * SEC);
    const code = codeAt(t, secret);
    const jar1 = new CookieJar();
    await api(t.app, 'POST', '/api/admin/signin', { email: ADMIN_EMAIL, password: ADMIN_PASSWORD }, jar1);
    assert.equal((await api(t.app, 'POST', '/api/admin/verify', { code }, jar1)).status, 200);
    const jar2 = new CookieJar();
    await api(t.app, 'POST', '/api/admin/signin', { email: ADMIN_EMAIL, password: ADMIN_PASSWORD }, jar2);
    const replay = await api(t.app, 'POST', '/api/admin/verify', { code }, jar2);
    assert.equal(replay.status, 401);
    assert.equal(replay.json.error, 'bad_code');
    assert.equal(replay.json.triesLeft, 4);
  });

  it('accepts codes 30 seconds early or late and rejects 60 seconds', async () => {
    const t = makeAuthApp();
    const { secret } = await setupAdmin(t);
    const tryCode = async (offset) => {
      t.clock.advance(2 * MIN);
      const jar = new CookieJar();
      await api(t.app, 'POST', '/api/admin/signin', { email: ADMIN_EMAIL, password: ADMIN_PASSWORD }, jar);
      return (await api(t.app, 'POST', '/api/admin/verify', { code: codeAt(t, secret, offset) }, jar)).status;
    };
    assert.equal(await tryCode(-30 * SEC), 200);
    assert.equal(await tryCode(30 * SEC), 200);
    assert.equal(await tryCode(-60 * SEC), 401);
    assert.equal(await tryCode(60 * SEC), 401);
  });

  it('accepts each recovery code once and counts down', async () => {
    const t = makeAuthApp();
    const { recoveryCodes } = await setupAdmin(t);
    const jar = new CookieJar();
    await api(t.app, 'POST', '/api/admin/signin', { email: ADMIN_EMAIL, password: ADMIN_PASSWORD }, jar);
    // Typed in lower case without the dash: still accepted.
    const typed = recoveryCodes[0].toLowerCase().replace('-', ' ');
    const ok = await api(t.app, 'POST', '/api/admin/verify', { recoveryCode: typed }, jar);
    assert.equal(ok.status, 200);
    assert.deepEqual(ok.json, { ok: true, recoveryLeft: 9 });
    const actions = await auditActions(t);
    assert.ok(actions.includes('admin.recovery_used'));
    const signin = (await Promise.all((await auditFiles(t)).map((p) => t.ctx.secureStore.getJson(p))))
      .map((r) => r.value).find((e) => e.action === 'admin.signin');
    assert.equal(signin.detail, 'Password + recovery code');

    const again = new CookieJar();
    await api(t.app, 'POST', '/api/admin/signin', { email: ADMIN_EMAIL, password: ADMIN_PASSWORD }, again);
    const reuse = await api(t.app, 'POST', '/api/admin/verify', { recoveryCode: recoveryCodes[0] }, again);
    assert.equal(reuse.status, 401);
    assert.equal(reuse.json.error, 'bad_code');
    const next = await api(t.app, 'POST', '/api/admin/verify', { recoveryCode: recoveryCodes[1] }, again);
    assert.equal(next.json.recoveryLeft, 8);
  });

  it('refuses a body with both or neither factor', async () => {
    const t = makeAuthApp();
    const { secret, recoveryCodes } = await setupAdmin(t);
    const jar = new CookieJar();
    await api(t.app, 'POST', '/api/admin/signin', { email: ADMIN_EMAIL, password: ADMIN_PASSWORD }, jar);
    const both = await api(t.app, 'POST', '/api/admin/verify', { code: nextCode(t, secret), recoveryCode: recoveryCodes[0] }, jar);
    assert.equal(both.status, 400);
    const neither = await api(t.app, 'POST', '/api/admin/verify', {}, jar);
    assert.equal(neither.status, 400);
  });

  it('pauses for 15 minutes after 5 wrong codes, audits the pause once and writes nothing while paused', async () => {
    const t = makeAuthApp();
    const { secret } = await setupAdmin(t);
    const jar = new CookieJar();
    await api(t.app, 'POST', '/api/admin/signin', { email: ADMIN_EMAIL, password: ADMIN_PASSWORD }, jar);
    // A code from ten minutes ahead is well-formed but outside the window.
    const bad = () => codeAt(t, secret, 10 * MIN);
    for (let i = 1; i <= 4; i++) {
      const res = await api(t.app, 'POST', '/api/admin/verify', { code: bad() }, jar);
      assert.equal(res.status, 401);
      assert.deepEqual(res.json, { error: 'bad_code', triesLeft: 5 - i });
    }
    const fifth = await api(t.app, 'POST', '/api/admin/verify', { code: bad() }, jar);
    assert.equal(fifth.status, 429);
    assert.equal(fifth.json.error, 'paused');
    assert.equal(fifth.json.retryAfter, 15 * 60);

    const before = t.store.writes;
    const blocked = await api(t.app, 'POST', '/api/admin/signin', { email: ADMIN_EMAIL, password: ADMIN_PASSWORD }, new CookieJar());
    assert.equal(blocked.status, 429);
    assert.equal(blocked.json.error, 'paused');
    const verifyBlocked = await api(t.app, 'POST', '/api/admin/verify', { code: codeAt(t, secret) }, jar);
    assert.equal(verifyBlocked.status, 429);
    assert.equal(t.store.writes, before);
    assert.equal((await auditActions(t)).filter((a) => a === 'admin.locked').length, 1);

    t.clock.advance(15 * MIN + SEC);
    await adminSignIn(t, secret);
    assert.equal(t.mail.captured.length, 0);
  });

  it('counts wrong passwords towards the pause', async () => {
    const t = makeAuthApp();
    await setupAdmin(t);
    let last;
    for (let i = 0; i < 5; i++) {
      last = await api(t.app, 'POST', '/api/admin/signin', { email: ADMIN_EMAIL, password: 'Wrong-Password-' + i });
    }
    assert.equal(last.status, 429);
    assert.equal(last.json.error, 'paused');
  });

  it('caps parallel wrong codes: each attempt is reserved before the code is checked', async () => {
    const t = makeAuthApp();
    const { secret } = await setupAdmin(t);
    const jar = new CookieJar();
    await api(t.app, 'POST', '/api/admin/signin', { email: ADMIN_EMAIL, password: ADMIN_PASSWORD }, jar);
    const bad = codeAt(t, secret, 10 * MIN);
    const results = await Promise.all(Array.from({ length: 10 },
      () => api(t.app, 'POST', '/api/admin/verify', { code: bad }, jar)));
    const statuses = results.map((r) => r.status);
    assert.ok(statuses.every((s) => s === 401 || s === 429), statuses.join(','));
    assert.ok(statuses.filter((s) => s === 401).length <= 5, statuses.join(','));
    assert.ok(statuses.filter((s) => s === 429).length >= 5, statuses.join(','));
    // Every code that was checked was also counted.
    const lock = (await adminAccount.get(t.ctx)).account.lock;
    assert.equal(lock.dayFails, statuses.filter((s) => s === 401).length);
  });

  it('caps parallel wrong passwords the same way', async () => {
    const t = makeAuthApp();
    await setupAdmin(t);
    const results = await Promise.all(Array.from({ length: 10 },
      (_, i) => api(t.app, 'POST', '/api/admin/signin', { email: ADMIN_EMAIL, password: 'Wrong-Password-' + i })));
    const statuses = results.map((r) => r.status);
    assert.ok(statuses.filter((s) => s === 401).length <= 5, statuses.join(','));
    assert.ok(statuses.filter((s) => s === 429).length >= 5, statuses.join(','));
  });

  it('leaves no failure behind after a correct password and code', async () => {
    const t = makeAuthApp();
    const { secret } = await setupAdmin(t);
    for (let i = 0; i < 16; i++) await adminSignIn(t, secret);
    const lock = (await adminAccount.get(t.ctx)).account.lock;
    assert.equal(lock.fails, 0);
    assert.equal(lock.dayFails, 0);
    assert.equal(lock.lockedUntil, null);
  });

  it('accepts the password step cookie only once', async () => {
    const t = makeAuthApp();
    const { secret, recoveryCodes } = await setupAdmin(t);
    const jar = new CookieJar();
    await api(t.app, 'POST', '/api/admin/signin', { email: ADMIN_EMAIL, password: ADMIN_PASSWORD }, jar);
    const stepCookie = jar.get('fmc_a1');
    assert.ok(stepCookie);
    assert.equal((await api(t.app, 'POST', '/api/admin/verify', { code: nextCode(t, secret) }, jar)).status, 200);

    // A copy of the cookie cannot open a second session, with a later code
    // or with a recovery code.
    for (const body of [{ code: nextCode(t, secret) }, { recoveryCode: recoveryCodes[0] }]) {
      const copy = new CookieJar();
      copy.set('fmc_a1', stepCookie);
      const res = await api(t.app, 'POST', '/api/admin/verify', body, copy);
      assert.equal(res.status, 410);
      assert.equal(res.json.error, 'flow_expired');
    }
    assert.equal((await adminAccount.get(t.ctx)).account.sessions.length, 2);
  });

  it('keeps the password step usable after a wrong code', async () => {
    const t = makeAuthApp();
    const { secret } = await setupAdmin(t);
    const jar = new CookieJar();
    await api(t.app, 'POST', '/api/admin/signin', { email: ADMIN_EMAIL, password: ADMIN_PASSWORD }, jar);
    assert.equal((await api(t.app, 'POST', '/api/admin/verify', { code: codeAt(t, secret, 10 * MIN) }, jar)).status, 401);
    assert.equal((await api(t.app, 'POST', '/api/admin/verify', { code: nextCode(t, secret) }, jar)).status, 200);
  });
});

describe('admin session limits and step-up', () => {
  it('signs out after 30 minutes without activity; activity slides the idle limit', async () => {
    const t = makeAuthApp();
    const { jar } = await setupAdmin(t);
    t.clock.advance(29 * MIN);
    assert.equal((await me(t, jar)).status, 200);
    t.clock.advance(29 * MIN);
    assert.equal((await me(t, jar)).status, 200);
    t.clock.advance(31 * MIN);
    const res = await me(t, jar);
    assert.equal(res.status, 401);
    assert.equal(res.json.error, 'signed_out');
    assert.equal(jar.get('fmc_a'), undefined);
  });

  it('ends the session after 4 hours even with activity', async () => {
    const t = makeAuthApp();
    const { jar } = await setupAdmin(t);
    for (let elapsed = 0; elapsed < 4 * 60 - 25; elapsed += 25) {
      t.clock.advance(25 * MIN);
      assert.equal((await me(t, jar)).status, 200, 'still signed in after ' + (elapsed + 25) + ' min');
    }
    t.clock.advance(25 * MIN);
    assert.equal((await me(t, jar)).status, 401);
  });

  it('reports the session and idle end times', async () => {
    const t = makeAuthApp();
    const { jar } = await setupAdmin(t);
    const start = t.clock.now();
    t.clock.advance(5 * MIN);
    const res = await me(t, jar);
    assert.equal(res.json.sessionEndsAt, new Date(start + 4 * 60 * MIN).toISOString());
    assert.equal(res.json.idleEndsAt, new Date(start + 35 * MIN).toISOString());
    assert.equal(res.json.email, ADMIN_EMAIL);
    assert.equal(res.json.name, 'Site owner');
    // The setup code counts as the last authenticator code; no support mode yet.
    assert.equal(res.json.lastCodeAt, new Date(start).toISOString());
    assert.equal(res.json.support, null);
  });

  it('requires a recent code on [fresh] routes and step-up refreshes it', async () => {
    const t = makeAuthApp();
    const { jar, secret } = await setupAdmin(t);
    t.ctx.router.add('POST', '/admin/test-fresh', () => ({ ok: true, fresh: true }), { auth: 'adminFresh', fields: [] });

    assert.equal((await api(t.app, 'POST', '/api/admin/test-fresh', {}, jar)).status, 200);
    t.clock.advance(11 * MIN);
    const stale = await api(t.app, 'POST', '/api/admin/test-fresh', {}, jar);
    assert.equal(stale.status, 403);
    assert.equal(stale.json.error, 'stepup_required');

    const wrong = await api(t.app, 'POST', '/api/admin/stepup', { code: codeAt(t, secret, 10 * MIN) }, jar);
    assert.equal(wrong.status, 401);
    assert.deepEqual(wrong.json, { error: 'bad_code', triesLeft: 4 });

    const ok = await api(t.app, 'POST', '/api/admin/stepup', { code: nextCode(t, secret) }, jar);
    assert.equal(ok.status, 200);
    assert.equal((await api(t.app, 'POST', '/api/admin/test-fresh', {}, jar)).status, 200);
    t.clock.advance(9 * MIN);
    assert.equal((await api(t.app, 'POST', '/api/admin/test-fresh', {}, jar)).status, 200);
  });

  it('refuses a step-up code that was already used', async () => {
    const t = makeAuthApp();
    const { jar, secret } = await setupAdmin(t);
    const code = nextCode(t, secret);
    assert.equal((await api(t.app, 'POST', '/api/admin/stepup', { code }, jar)).status, 200);
    assert.equal((await api(t.app, 'POST', '/api/admin/stepup', { code }, jar)).status, 401);
  });

  it('logs out this device, or every device', async () => {
    const t = makeAuthApp();
    const { jar: a, secret } = await setupAdmin(t);
    const b = await adminSignIn(t, secret);
    const c = await adminSignIn(t, secret);
    assert.equal((await api(t.app, 'POST', '/api/admin/logout', {}, a)).status, 200);
    assert.equal((await me(t, a)).status, 401);
    assert.equal((await me(t, b)).status, 200);

    assert.equal((await api(t.app, 'POST', '/api/admin/logout-all', {}, b)).status, 200);
    assert.equal((await me(t, b)).status, 401);
    assert.equal((await me(t, c)).status, 401);
    assert.ok((await auditActions(t)).includes('admin.logout_all'));
  });

  it('keeps user and admin cookies apart', async () => {
    const t = makeAuthApp();
    const { jar: adminJar } = await setupAdmin(t);
    await addUser(t.ctx, { email: 'layla@example.net' });
    const userJar = await signIn(t, 'layla@example.net', GOOD_PASSWORD);

    assert.equal((await me(t, userJar)).status, 401);
    assert.equal((await api(t.app, 'GET', '/api/me', undefined, adminJar)).status, 401);

    // A user session value placed under the admin cookie name does not open.
    const forged = new CookieJar();
    forged.set('fmc_a', userJar.get('fmc_s'));
    assert.equal((await me(t, forged)).status, 401);
    const forgedUser = new CookieJar();
    forgedUser.set('fmc_s', adminJar.get('fmc_a'));
    assert.equal((await api(t.app, 'GET', '/api/me', undefined, forgedUser)).status, 401);
  });
});

describe('admin forgot password', () => {
  it('needs both an authenticator code and a recovery code', async () => {
    const t = makeAuthApp();
    const { jar: oldJar, secret, recoveryCodes } = await setupAdmin(t);
    const bodies = [
      { email: ADMIN_EMAIL, code: nextCode(t, secret), recoveryCode: 'AAAA-AAAA' },
      { email: ADMIN_EMAIL, code: codeAt(t, secret, 10 * MIN), recoveryCode: recoveryCodes[0] },
      { email: 'other@example.test', code: nextCode(t, secret), recoveryCode: recoveryCodes[0] }
    ];
    for (const body of bodies) {
      const res = await api(t.app, 'POST', '/api/admin/forgot', body, new CookieJar());
      assert.equal(res.status, 401);
      assert.deepEqual(res.json, { error: 'bad_credentials' });
      assert.equal(res.cookies.length, 0);
    }

    const jar = new CookieJar();
    const ok = await api(t.app, 'POST', '/api/admin/forgot', { email: ADMIN_EMAIL, code: nextCode(t, secret), recoveryCode: recoveryCodes[0] }, jar);
    assert.equal(ok.status, 200);
    assert.ok(jar.get('fmc_a1'));

    const weak = await api(t.app, 'POST', '/api/admin/forgot/complete', { password: 'password123' }, jar);
    assert.equal(weak.status, 400);
    assert.equal(weak.json.error, 'weak_password');

    const stepCookie = jar.get('fmc_a1');
    const done = await api(t.app, 'POST', '/api/admin/forgot/complete', { password: NEW_PASSWORD }, jar);
    assert.equal(done.status, 200);
    assert.ok(jar.get('fmc_a'));
    assert.equal((await me(t, jar)).status, 200);
    assert.equal((await me(t, jar)).json.recoveryLeft, 9);
    // Every other device is signed out.
    assert.equal((await me(t, oldJar)).status, 401);

    // The step cookie cannot set the password a second time.
    const replay = new CookieJar();
    replay.set('fmc_a1', stepCookie);
    const again = await api(t.app, 'POST', '/api/admin/forgot/complete', { password: 'Another-Fine-Password-9' }, replay);
    assert.equal(again.status, 410);

    // The old password no longer works; the new one does.
    const oldPw = await api(t.app, 'POST', '/api/admin/signin', { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
    assert.equal(oldPw.status, 401);
    await adminSignIn(t, secret, NEW_PASSWORD);
    const actions = await auditActions(t);
    assert.ok(actions.includes('admin.password_changed'));
    assert.ok(actions.includes('admin.recovery_used'));
    assert.equal(t.mail.captured.length, 0);
  });

  it('needs the reset step cookie to complete', async () => {
    const t = makeAuthApp();
    await setupAdmin(t);
    const res = await api(t.app, 'POST', '/api/admin/forgot/complete', { password: NEW_PASSWORD }, new CookieJar());
    assert.equal(res.status, 410);
  });
});

describe('admin profile', () => {
  it('changes the name', async () => {
    const t = makeAuthApp();
    const { jar } = await setupAdmin(t);
    const res = await api(t.app, 'PATCH', '/api/admin/me', { name: '  Mohamed  A. ' }, jar);
    assert.equal(res.status, 200);
    assert.equal((await me(t, jar)).json.name, 'Mohamed A.');
    assert.equal((await api(t.app, 'PATCH', '/api/admin/me', { name: '' }, jar)).status, 400);
  });

  it('changes the password with a code, signs out other devices and keeps this one', async () => {
    const t = makeAuthApp();
    const { jar, secret } = await setupAdmin(t);
    const other = await adminSignIn(t, secret);

    const wrongCurrent = await api(t.app, 'POST', '/api/admin/password', { currentPassword: 'Wrong-Password-1', newPassword: NEW_PASSWORD, code: nextCode(t, secret) }, jar);
    assert.equal(wrongCurrent.status, 401);
    assert.equal(wrongCurrent.json.error, 'bad_password');

    const wrongCode = await api(t.app, 'POST', '/api/admin/password', { currentPassword: ADMIN_PASSWORD, newPassword: NEW_PASSWORD, code: codeAt(t, secret, 10 * MIN) }, jar);
    assert.equal(wrongCode.status, 401);
    assert.equal(wrongCode.json.error, 'bad_code');

    const before = (await adminAccount.get(t.ctx)).account.sessionVersion;
    const ok = await api(t.app, 'POST', '/api/admin/password', { currentPassword: ADMIN_PASSWORD, newPassword: NEW_PASSWORD, code: nextCode(t, secret) }, jar);
    assert.equal(ok.status, 200);
    const account = (await adminAccount.get(t.ctx)).account;
    assert.equal(account.sessionVersion, before + 1);
    assert.equal(account.sessions.length, 1);
    assert.equal((await me(t, jar)).status, 200);
    assert.equal((await me(t, other)).status, 401);
    await adminSignIn(t, secret, NEW_PASSWORD);
  });

  it('regenerates recovery codes and the old ones stop working', async () => {
    const t = makeAuthApp();
    const { jar, secret, recoveryCodes } = await setupAdmin(t);
    const res = await api(t.app, 'POST', '/api/admin/recovery-codes', { code: nextCode(t, secret) }, jar);
    assert.equal(res.status, 200);
    assert.equal(res.json.recoveryCodes.length, 10);
    for (const code of res.json.recoveryCodes) assert.match(code, RECOVERY_RE);

    const old = new CookieJar();
    await api(t.app, 'POST', '/api/admin/signin', { email: ADMIN_EMAIL, password: ADMIN_PASSWORD }, old);
    assert.equal((await api(t.app, 'POST', '/api/admin/verify', { recoveryCode: recoveryCodes[0] }, old)).status, 401);
    const fresh = await api(t.app, 'POST', '/api/admin/verify', { recoveryCode: res.json.recoveryCodes[0] }, old);
    assert.equal(fresh.status, 200);
    assert.equal(fresh.json.recoveryLeft, 9);
    assert.ok((await auditActions(t)).includes('admin.recovery_regenerated'));
  });

  it('replaces the authenticator app', async () => {
    const t = makeAuthApp();
    const { jar, secret } = await setupAdmin(t);
    const start = await api(t.app, 'POST', '/api/admin/totp/replace/start', { code: nextCode(t, secret) }, jar);
    assert.equal(start.status, 200);
    const newSecret = start.json.secret;
    assert.notEqual(newSecret, secret);
    assert.ok(start.json.otpauthUri.includes('secret=' + newSecret));
    assert.equal((await adminAccount.get(t.ctx)).account.totpPending.secret, newSecret);

    // A code from the old entry does not confirm the new one.
    const wrong = await api(t.app, 'POST', '/api/admin/totp/replace/confirm', { code: nextCode(t, secret) }, jar);
    assert.equal(wrong.status, 401);
    const ok = await api(t.app, 'POST', '/api/admin/totp/replace/confirm', { code: codeAt(t, newSecret) }, jar);
    assert.equal(ok.status, 200);
    const account = (await adminAccount.get(t.ctx)).account;
    assert.equal(account.totp.secret, newSecret);
    assert.equal(account.totpPending, null);
    assert.equal((await me(t, jar)).json.totpSince, new Date(t.clock.now()).toISOString());

    // The old app no longer signs in; the new one does.
    const old = new CookieJar();
    await api(t.app, 'POST', '/api/admin/signin', { email: ADMIN_EMAIL, password: ADMIN_PASSWORD }, old);
    assert.equal((await api(t.app, 'POST', '/api/admin/verify', { code: nextCode(t, secret) }, old)).status, 401);
    await adminSignIn(t, newSecret);
    assert.ok((await auditActions(t)).includes('admin.totp_replaced'));
  });

  it('signs out every other device when the authenticator is replaced', async () => {
    const t = makeAuthApp();
    const { jar, secret } = await setupAdmin(t);
    const other = await adminSignIn(t, secret);
    assert.equal((await me(t, other)).status, 200);
    const start = await api(t.app, 'POST', '/api/admin/totp/replace/start', { code: nextCode(t, secret) }, jar);
    assert.equal(start.status, 200);
    const ok = await api(t.app, 'POST', '/api/admin/totp/replace/confirm', { code: codeAt(t, start.json.secret) }, jar);
    assert.equal(ok.status, 200);

    const gone = await me(t, other);
    assert.equal(gone.status, 401);
    assert.equal(gone.json.error, 'signed_out');
    // This device keeps a fresh session.
    const mine = await me(t, jar);
    assert.equal(mine.status, 200);
    assert.equal(mine.json.sessions.length, 1);
    assert.equal((await adminAccount.get(t.ctx)).account.sessions.length, 1);
  });

  it('starts a replacement with a recovery code', async () => {
    const t = makeAuthApp();
    const { jar, recoveryCodes } = await setupAdmin(t);
    const start = await api(t.app, 'POST', '/api/admin/totp/replace/start', { recoveryCode: recoveryCodes[3] }, jar);
    assert.equal(start.status, 200);
    t.clock.advance(16 * MIN);
    const late = await api(t.app, 'POST', '/api/admin/totp/replace/confirm', { code: codeAt(t, start.json.secret) }, jar);
    assert.equal(late.status, 410);
    assert.equal((await me(t, jar)).json.recoveryLeft, 9);
  });
});

describe('admin audit log', () => {
  it('names files by pattern and never stores codes, passwords, secrets or the admin email', async () => {
    const t = makeAuthApp();
    const { jar, secret, recoveryCodes } = await setupAdmin(t);
    const used = [];
    const signinJar = new CookieJar();
    await api(t.app, 'POST', '/api/admin/signin', { email: ADMIN_EMAIL, password: ADMIN_PASSWORD }, signinJar);
    await api(t.app, 'POST', '/api/admin/verify', { recoveryCode: recoveryCodes[0] }, signinJar);
    const code = nextCode(t, secret);
    used.push(code);
    const regen = await api(t.app, 'POST', '/api/admin/recovery-codes', { code }, jar);
    await api(t.app, 'POST', '/api/admin/logout-all', {}, jar);

    const files = await auditFiles(t);
    assert.ok(files.length >= 5);
    const codes = { as: 'admin.setup', an: 'admin.signin', ru: 'admin.recovery_used', rg: 'admin.recovery_regenerated', ao: 'admin.logout_all' };
    for (const p of files) {
      assert.match(p, AUDIT_NAME_RE);
      const record = await t.ctx.secureStore.getJson(p);
      const text = JSON.stringify(record.value);
      const parts = audit.parseAuditPath(p);
      assert.equal(record.value.action, codes[parts.code]);
      assert.equal(parts.subject, null);
      for (const secretText of [...recoveryCodes, ...regen.json.recoveryCodes, ...used, secret, ADMIN_PASSWORD, ADMIN_EMAIL]) {
        assert.ok(!text.includes(secretText), 'audit event must not contain secrets');
      }
    }
  });

  it('lists newest first with filters and paging, reading only the page', async () => {
    const t = makeAuthApp();
    const uid = 'AAAAAAAAAAAAAAAAAAAAAA';
    for (let i = 0; i < 25; i++) {
      t.clock.advance(MIN);
      await audit.append(t.ctx, { action: i % 2 ? 'user.approved' : 'admin.signin', userId: i % 2 ? uid : null, detail: 'n' + i });
    }
    const first = await audit.list(t.ctx, {});
    assert.equal(first.items.length, 20);
    assert.equal(first.items[0].detail, 'n24');
    assert.ok(first.cursor);
    const second = await audit.list(t.ctx, { cursor: first.cursor });
    assert.equal(second.items.length, 5);
    assert.equal(second.items[4].detail, 'n0');

    const approved = await audit.list(t.ctx, { action: 'user.approved' });
    assert.equal(approved.items.length, 12);
    assert.ok(approved.items.every((e) => e.action === 'user.approved' && e.userId === uid));
    assert.equal((await audit.list(t.ctx, { user: uid })).items.length, 12);

    t.clock.advance(2 * 24 * 60 * MIN);
    assert.equal((await audit.list(t.ctx, { days: 1 })).items.length, 0);
    assert.equal((await audit.list(t.ctx, { days: 3 })).items.length, 20);

    await assert.rejects(() => audit.list(t.ctx, { action: 'nope' }), (err) => err.code === 'invalid_input');
    await assert.rejects(() => audit.list(t.ctx, { cursor: '!!' }), (err) => err.code === 'invalid_input');
    await assert.rejects(() => audit.list(t.ctx, { days: 400 }), (err) => err.code === 'invalid_input');
  });
});
