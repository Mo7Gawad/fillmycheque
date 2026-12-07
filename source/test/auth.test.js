/*
 * fillmycheque - tests for the user authentication API (/api/auth/*)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as codeQuota from '../server/repo/code-quota.js';
import * as directory from '../server/repo/directory.js';
import * as emailIndex from '../server/repo/email-index.js';
import { getUser, updateUser } from '../server/repo/users.js';
import { CookieJar } from './helpers/http.js';
import { GOOD_PASSWORD, addUser, api, lastCode, makeAuthApp, signIn, wrongCode } from './helpers/auth.js';

const MIN = 60 * 1000;

function codesSent(mail) {
  return mail.captured.filter((m) => m.template.endsWith('_code')).length;
}

describe('POST /api/auth/request-access', () => {
  it('creates a pending user, index entry and directory entry for a new email', async () => {
    const t = makeAuthApp();
    const res = await api(t.app, 'POST', '/api/auth/request-access', { email: ' New.Person@Example.NET ', name: 'New  Person', note: 'Friend of Ahmed' });
    assert.equal(res.status, 200);
    assert.deepEqual(res.json, { ok: true });
    assert.equal(res.cookies.length, 0);
    const uid = await emailIndex.lookup(t.ctx, 'new.person@example.net');
    assert.ok(uid);
    const { user } = await getUser(t.ctx, uid);
    assert.equal(user.status, 'pending');
    assert.equal(user.name, 'New Person');
    assert.equal(user.requestNote, 'Friend of Ahmed');
    assert.equal(user.passwordHash, null);
    assert.deepEqual(user.perms, { editPositions: true, photo: false });
    const dir = await directory.get(t.ctx);
    assert.equal(dir.users.length, 1);
    assert.equal(dir.users[0].status, 'pending');
    assert.equal(t.mail.captured.length, 0);
    // Stored paths never contain the email or the name.
    for (const path of t.store.dump().keys()) assert.ok(!/person|example/i.test(path));
  });

  it('answers identically for existing, admin and capped emails, with no writes and no mail', async () => {
    const t = makeAuthApp();
    await addUser(t.ctx, { email: 'layla@example.net' });
    const before = t.store.writes;
    const answers = [];
    for (const email of ['layla@example.net', 'admin@example.test', 'ADMIN@example.test']) {
      const res = await api(t.app, 'POST', '/api/auth/request-access', { email, name: 'Someone' });
      answers.push([res.status, res.text, res.cookies.length]);
    }
    const fresh = await api(t.app, 'POST', '/api/auth/request-access', { email: 'fresh@example.net', name: 'Fresh' });
    for (const a of answers) assert.deepEqual(a, [fresh.status, fresh.text, fresh.cookies.length]);
    assert.equal(t.store.writes - before, 3, 'only the fresh request wrote (user, index, directory)');
    assert.equal(t.mail.captured.length, 0);
  });

  it('stops creating requests once 20 are pending', async () => {
    const t = makeAuthApp();
    for (let i = 0; i < 20; i++) {
      const res = await api(t.app, 'POST', '/api/auth/request-access', { email: 'p' + i + '@example.net', name: 'Person ' + i });
      assert.equal(res.status, 200);
    }
    assert.equal((await directory.counts(t.ctx)).pending, 20);
    const before = t.store.writes;
    const res = await api(t.app, 'POST', '/api/auth/request-access', { email: 'p20@example.net', name: 'Person 20' });
    assert.equal(res.status, 200);
    assert.deepEqual(res.json, { ok: true });
    assert.equal(t.store.writes, before);
    assert.equal(await emailIndex.lookup(t.ctx, 'p20@example.net'), null);
    assert.equal(t.mail.captured.length, 0);
  });

  it('respects MAX_USERS', async () => {
    const t = makeAuthApp({ env: { MAX_USERS: '2' } });
    await addUser(t.ctx, { email: 'a1@example.net' });
    await addUser(t.ctx, { email: 'a2@example.net' });
    const res = await api(t.app, 'POST', '/api/auth/request-access', { email: 'a3@example.net', name: 'Third' });
    assert.equal(res.status, 200);
    assert.equal(await emailIndex.lookup(t.ctx, 'a3@example.net'), null);
  });

  it('rejects malformed input by field only', async () => {
    const t = makeAuthApp();
    const cases = [
      [{ email: 'not-an-email', name: 'X' }, 'email'],
      [{ email: 'x@example.net', name: '' }, 'name'],
      [{ email: 'x@example.net', name: 'a'.repeat(61) }, 'name'],
      [{ email: 'x@example.net', name: 'Bad‮Name' }, 'name'],
      [{ email: 'x@example.net', name: 'X', note: 'n'.repeat(141) }, 'note'],
      [{ email: 'x@example.net', name: 'X', extra: 1 }, 'extra']
    ];
    for (const [body, field] of cases) {
      const res = await api(t.app, 'POST', '/api/auth/request-access', body);
      assert.equal(res.status, 400);
      assert.deepEqual(res.json, { error: 'invalid_input', field });
    }
    assert.equal(t.store.writes, 0);
  });

  it('accepts a note of exactly 140 characters', async () => {
    const t = makeAuthApp();
    const res = await api(t.app, 'POST', '/api/auth/request-access', { email: 'n@example.net', name: 'N', note: 'n'.repeat(140) });
    assert.equal(res.status, 200);
    assert.ok(await emailIndex.lookup(t.ctx, 'n@example.net'));
  });

  it('holds neutral answers for a minimum time', async () => {
    const t = makeAuthApp({ authFloorMs: 120 });
    const started = Date.now();
    await api(t.app, 'POST', '/api/auth/request-access', { email: 'slow@example.net', name: 'Slow' });
    assert.ok(Date.now() - started >= 110);
  });
});

describe('POST /api/auth/signin and /api/auth/verify', () => {
  it('signs in with password and the emailed code', async () => {
    const t = makeAuthApp();
    const user = await addUser(t.ctx, { email: 'layla@example.net' });
    const jar = new CookieJar();
    const ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0';
    const first = await api(t.app, 'POST', '/api/auth/signin', { email: 'Layla@Example.net', password: GOOD_PASSWORD }, jar);
    assert.equal(first.status, 200);
    assert.deepEqual(first.json, { ok: true, masked: 'l•••@example.net', expiresIn: 300, resendIn: 60 });
    assert.ok(jar.get('fmc_f'));
    assert.equal(t.mail.captured.length, 1);
    assert.equal(t.mail.captured[0].template, 'signin_code');
    assert.equal(t.mail.captured[0].to, 'layla@example.net');
    const code = lastCode(t.mail, 'signin_code');
    assert.match(code, /^\d{6}$/);

    const second = await api(t.app, 'POST', '/api/auth/verify', { code }, jar, { headers: { 'user-agent': ua } });
    assert.equal(second.status, 200);
    assert.deepEqual(second.json, { ok: true });
    assert.ok(jar.get('fmc_s'));
    assert.equal(jar.get('fmc_f'), undefined);
    const { user: saved } = await getUser(t.ctx, user.id);
    assert.equal(saved.sessions.length, 1);
    assert.equal(saved.sessions[0].device, 'Windows · Edge');
    assert.equal(saved.lastSigninAt, new Date(t.clock.now()).toISOString());
    const dir = await directory.get(t.ctx);
    assert.equal(dir.users[0].lastSigninAt, saved.lastSigninAt);

    const me = await api(t.app, 'GET', '/api/me', undefined, jar);
    assert.equal(me.status, 200);
    assert.equal(me.json.email, 'layla@example.net');

    // The code is single use.
    const again = await api(t.app, 'POST', '/api/auth/verify', { code }, jar);
    assert.equal(again.status, 410);
    assert.equal(again.json.error, 'flow_expired');
  });

  it('updates the directory sign-in time only on the first sign-in of a day', async () => {
    const t = makeAuthApp();
    await addUser(t.ctx, { email: 'layla@example.net' });
    await signIn(t, 'layla@example.net');
    const firstDir = (await directory.get(t.ctx)).users[0].lastSigninAt;
    t.clock.advance(2 * MIN);
    await signIn(t, 'layla@example.net');
    assert.equal((await directory.get(t.ctx)).users[0].lastSigninAt, firstDir);
    t.clock.advance(24 * 60 * MIN);
    await signIn(t, 'layla@example.net');
    assert.notEqual((await directory.get(t.ctx)).users[0].lastSigninAt, firstDir);
  });

  it('answers 401 for unknown emails with no store write and no email', async () => {
    const t = makeAuthApp();
    await addUser(t.ctx, { email: 'layla@example.net' });
    const before = t.store.writes + t.store.deletes;
    const res = await api(t.app, 'POST', '/api/auth/signin', { email: 'nobody@example.net', password: GOOD_PASSWORD });
    assert.equal(res.status, 401);
    assert.deepEqual(res.json, { error: 'bad_credentials' });
    assert.equal(res.cookies.length, 0);
    for (let i = 0; i < 8; i++) await api(t.app, 'POST', '/api/auth/signin', { email: 'nobody@example.net', password: 'x' + i });
    assert.equal(t.store.writes + t.store.deletes, before);
    assert.equal(t.mail.captured.length, 0);
  });

  it('treats ADMIN_EMAIL, pending, blocked and password-less accounts as wrong credentials', async () => {
    const t = makeAuthApp();
    await addUser(t.ctx, { email: 'pending@example.net', status: 'pending' });
    await addUser(t.ctx, { email: 'blocked@example.net', status: 'blocked' });
    await addUser(t.ctx, { email: 'invited@example.net', password: null });
    const wrong = await api(t.app, 'POST', '/api/auth/signin', { email: 'nobody@example.net', password: GOOD_PASSWORD });
    const before = t.store.writes;
    for (const email of ['admin@example.test', 'pending@example.net', 'blocked@example.net', 'invited@example.net']) {
      const res = await api(t.app, 'POST', '/api/auth/signin', { email, password: GOOD_PASSWORD });
      assert.equal(res.status, 401, email);
      assert.equal(res.text, wrong.text);
    }
    assert.equal(t.store.writes, before);
    assert.equal(t.mail.captured.length, 0);
  });

  it('pauses after 5 wrong passwords and refuses without writing while paused', async () => {
    const t = makeAuthApp();
    await addUser(t.ctx, { email: 'layla@example.net' });
    for (let i = 1; i <= 4; i++) {
      const res = await api(t.app, 'POST', '/api/auth/signin', { email: 'layla@example.net', password: 'wrong-password-' + i });
      assert.equal(res.status, 401);
      assert.equal(res.json.error, 'bad_credentials');
    }
    const fifth = await api(t.app, 'POST', '/api/auth/signin', { email: 'layla@example.net', password: 'wrong-password-5' });
    assert.equal(fifth.status, 429);
    assert.equal(fifth.json.error, 'paused');
    assert.equal(fifth.json.retryAfter, 900);
    assert.equal(fifth.headers['retry-after'], '900');

    const before = t.store.writes;
    for (const password of ['wrong-again-1', GOOD_PASSWORD]) {
      const res = await api(t.app, 'POST', '/api/auth/signin', { email: 'layla@example.net', password });
      assert.equal(res.status, 429);
      assert.equal(res.json.error, 'paused');
    }
    assert.equal(t.store.writes, before);
    assert.equal(t.mail.captured.length, 0);

    t.clock.advance(15 * MIN);
    const ok = await api(t.app, 'POST', '/api/auth/signin', { email: 'layla@example.net', password: GOOD_PASSWORD });
    assert.equal(ok.status, 200);
  });

  it('locks after 15 failures in a day and sends one warning email', async () => {
    const t = makeAuthApp();
    await addUser(t.ctx, { email: 'layla@example.net' });
    const results = [];
    for (let round = 0; round < 3; round++) {
      for (let i = 0; i < 5; i++) {
        const res = await api(t.app, 'POST', '/api/auth/signin', { email: 'layla@example.net', password: 'wrong-password-' + round + i });
        results.push(res.json.error);
      }
      t.clock.advance(15 * MIN);
    }
    assert.equal(results.filter((e) => e === 'paused').length, 2);
    assert.equal(results[14], 'locked');
    const locked = t.mail.captured.filter((m) => m.template === 'account_locked');
    assert.equal(locked.length, 1);
    assert.equal(locked[0].to, 'layla@example.net');

    const res = await api(t.app, 'POST', '/api/auth/signin', { email: 'layla@example.net', password: GOOD_PASSWORD });
    assert.equal(res.status, 429);
    assert.equal(res.json.error, 'locked');
    assert.ok(res.json.retryAfter > 3600);
    t.clock.advance(24 * 60 * MIN);
    const later = await api(t.app, 'POST', '/api/auth/signin', { email: 'layla@example.net', password: GOOD_PASSWORD });
    assert.equal(later.status, 200);
  });

  it('does not persist lockout failures once the write budget is nearly used', async () => {
    const t = makeAuthApp();
    await addUser(t.ctx, { email: 'layla@example.net' });
    t.ctx.usage.getApproxWrites = async () => 1999;
    const before = t.store.writes;
    for (let i = 0; i < 6; i++) {
      const res = await api(t.app, 'POST', '/api/auth/signin', { email: 'layla@example.net', password: 'wrong-password-' + i });
      assert.equal(res.status, 401);
    }
    assert.equal(t.store.writes, before);
  });

  it('counts wrong codes: tries left go down and the 5th cancels the code', async () => {
    const t = makeAuthApp();
    const user = await addUser(t.ctx, { email: 'layla@example.net' });
    const jar = new CookieJar();
    await api(t.app, 'POST', '/api/auth/signin', { email: 'layla@example.net', password: GOOD_PASSWORD }, jar);
    const code = lastCode(t.mail, 'signin_code');
    for (let i = 1; i <= 4; i++) {
      const res = await api(t.app, 'POST', '/api/auth/verify', { code: wrongCode(code) }, jar);
      assert.equal(res.status, 401);
      assert.deepEqual(res.json, { error: 'bad_code', triesLeft: 5 - i });
    }
    const fifth = await api(t.app, 'POST', '/api/auth/verify', { code: wrongCode(code) }, jar);
    assert.equal(fifth.status, 410);
    assert.equal(fifth.json.error, 'code_cancelled');
    // The 5 wrong codes also paused the account.
    const { user: saved } = await getUser(t.ctx, user.id);
    assert.ok(saved.lock.pausedUntil);
    const right = await api(t.app, 'POST', '/api/auth/verify', { code }, jar);
    assert.equal(right.status, 429);
    assert.equal(right.json.error, 'paused');
  });

  it('expires the code after 5 minutes', async () => {
    const t = makeAuthApp();
    await addUser(t.ctx, { email: 'layla@example.net' });
    const jar = new CookieJar();
    await api(t.app, 'POST', '/api/auth/signin', { email: 'layla@example.net', password: GOOD_PASSWORD }, jar);
    const code = lastCode(t.mail, 'signin_code');
    t.clock.advance(5 * MIN);
    const res = await api(t.app, 'POST', '/api/auth/verify', { code }, jar);
    assert.equal(res.status, 410);
    assert.equal(res.json.error, 'code_expired');
  });

  it('rejects a missing, tampered or other-type flow cookie', async () => {
    const t = makeAuthApp();
    await addUser(t.ctx, { email: 'layla@example.net' });
    const none = await api(t.app, 'POST', '/api/auth/verify', { code: '123456' }, new CookieJar());
    assert.equal(none.status, 410);
    assert.equal(none.json.error, 'flow_expired');

    const jar = new CookieJar();
    await api(t.app, 'POST', '/api/auth/signin', { email: 'layla@example.net', password: GOOD_PASSWORD }, jar);
    const code = lastCode(t.mail, 'signin_code');
    const tampered = new CookieJar();
    const value = jar.get('fmc_f');
    // Change a character in the middle: the last base64url characters can
    // hold unused bits, so changing them does not always change the bytes.
    const i = 30;
    tampered.set('fmc_f', value.slice(0, i) + (value[i] === 'A' ? 'B' : 'A') + value.slice(i + 1));
    const bad = await api(t.app, 'POST', '/api/auth/verify', { code }, tampered);
    assert.equal(bad.status, 410);
    assert.equal(bad.json.error, 'flow_expired');

    // A signin flow cookie cannot be used on the setup or reset steps.
    for (const path of ['/api/auth/setup/verify', '/api/auth/reset/verify']) {
      const res = await api(t.app, 'POST', path, { code }, jar);
      assert.equal(res.status, 410);
      assert.equal(res.json.error, 'flow_expired');
    }
    // A setup flow cookie cannot be used to finish a sign-in.
    const setupJar = new CookieJar();
    await api(t.app, 'POST', '/api/auth/setup/start', { email: 'layla@example.net' }, setupJar);
    const cross = await api(t.app, 'POST', '/api/auth/verify', { code }, setupJar);
    assert.equal(cross.status, 410);
    // The original flow still works.
    const ok = await api(t.app, 'POST', '/api/auth/verify', { code }, jar);
    assert.equal(ok.status, 200);
  });

  it('rejects malformed codes without counting them', async () => {
    const t = makeAuthApp();
    await addUser(t.ctx, { email: 'layla@example.net' });
    const jar = new CookieJar();
    await api(t.app, 'POST', '/api/auth/signin', { email: 'layla@example.net', password: GOOD_PASSWORD }, jar);
    const before = t.store.writes;
    for (const code of ['12345', '1234567', 'abcdef', 123456]) {
      const res = await api(t.app, 'POST', '/api/auth/verify', { code }, jar);
      assert.equal(res.status, 400);
      assert.deepEqual(res.json, { error: 'invalid_input', field: 'code' });
    }
    assert.equal(t.store.writes, before);
  });

  it('answers 503 mail_unavailable and keeps no code when the relay fails', async () => {
    const t = makeAuthApp();
    await addUser(t.ctx, { email: 'layla@example.net' });
    t.mail.fail = true;
    const res = await api(t.app, 'POST', '/api/auth/signin', { email: 'layla@example.net', password: GOOD_PASSWORD });
    assert.equal(res.status, 503);
    assert.equal(res.json.error, 'mail_unavailable');
    assert.equal(res.cookies.length, 0);
    t.mail.fail = false;
    // The failed send does not count towards the 60-second wait.
    const again = await api(t.app, 'POST', '/api/auth/signin', { email: 'layla@example.net', password: GOOD_PASSWORD });
    assert.equal(again.status, 200);
  });

  it('requires the Origin header on POST', async () => {
    const t = makeAuthApp();
    for (const path of ['/api/auth/signin', '/api/auth/request-access', '/api/auth/verify', '/api/auth/logout']) {
      const res = await api(t.app, 'POST', path, {}, undefined, { origin: null });
      assert.equal(res.status, 403, path);
      assert.equal(res.json.error, 'bad_origin');
      const evil = await api(t.app, 'POST', path, {}, undefined, { origin: 'https://evil.example' });
      assert.equal(evil.status, 403);
    }
  });
});

describe('POST /api/auth/resend', () => {
  it('enforces the 60-second wait and 3 codes per 15 minutes', async () => {
    const t = makeAuthApp();
    await addUser(t.ctx, { email: 'layla@example.net' });
    const jar = new CookieJar();
    await api(t.app, 'POST', '/api/auth/signin', { email: 'layla@example.net', password: GOOD_PASSWORD }, jar);
    const first = lastCode(t.mail, 'signin_code');

    const early = await api(t.app, 'POST', '/api/auth/resend', {}, jar);
    assert.equal(early.status, 429);
    assert.equal(early.json.error, 'resend_wait');
    assert.equal(early.json.retryAfter, 60);

    t.clock.advance(MIN);
    const second = await api(t.app, 'POST', '/api/auth/resend', {}, jar);
    assert.equal(second.status, 200);
    assert.deepEqual(second.json, { ok: true, expiresIn: 300, resendIn: 60 });
    const newCode = lastCode(t.mail, 'signin_code');
    assert.equal(codesSent(t.mail), 2);

    t.clock.advance(MIN);
    assert.equal((await api(t.app, 'POST', '/api/auth/resend', {}, jar)).status, 200);
    t.clock.advance(MIN);
    const fourth = await api(t.app, 'POST', '/api/auth/resend', {}, jar);
    assert.equal(fourth.status, 429);
    assert.equal(fourth.json.error, 'too_many_codes');
    assert.equal(fourth.json.retryAfter, 12 * 60);
    assert.equal(codesSent(t.mail), 3);

    // Only the newest code works.
    if (first !== newCode) {
      const old = await api(t.app, 'POST', '/api/auth/verify', { code: first }, jar);
      assert.equal(old.status, 401);
    }
    const ok = await api(t.app, 'POST', '/api/auth/verify', { code: lastCode(t.mail, 'signin_code') }, jar);
    assert.equal(ok.status, 200);
  });

  it('limits a fresh sign-in by the same per-account limits', async () => {
    const t = makeAuthApp();
    await addUser(t.ctx, { email: 'layla@example.net' });
    await api(t.app, 'POST', '/api/auth/signin', { email: 'layla@example.net', password: GOOD_PASSWORD });
    const res = await api(t.app, 'POST', '/api/auth/signin', { email: 'layla@example.net', password: GOOD_PASSWORD });
    assert.equal(res.status, 429);
    assert.equal(res.json.error, 'resend_wait');
  });

  it('allows at most 10 codes a day', async () => {
    const t = makeAuthApp();
    await addUser(t.ctx, { email: 'layla@example.net' });
    let status = 0;
    for (let i = 0; i < 10; i++) {
      const res = await api(t.app, 'POST', '/api/auth/signin', { email: 'layla@example.net', password: GOOD_PASSWORD });
      assert.equal(res.status, 200, 'code ' + (i + 1));
      t.clock.advance(5 * MIN + 1000);
    }
    const res = await api(t.app, 'POST', '/api/auth/signin', { email: 'layla@example.net', password: GOOD_PASSWORD });
    status = res.status;
    assert.equal(status, 429);
    assert.equal(res.json.error, 'too_many_codes');
  });

  it('needs a flow cookie', async () => {
    const t = makeAuthApp();
    const res = await api(t.app, 'POST', '/api/auth/resend', {}, new CookieJar());
    assert.equal(res.status, 410);
    assert.equal(res.json.error, 'flow_expired');
  });
});

describe('account setup (invited or approved users)', () => {
  it('runs start, verify and complete, then signs in on this device', async () => {
    const t = makeAuthApp();
    const user = await addUser(t.ctx, { email: 'invited@example.net', password: null });
    const jar = new CookieJar();
    const start = await api(t.app, 'POST', '/api/auth/setup/start', { email: 'invited@example.net' }, jar);
    assert.equal(start.status, 200);
    assert.deepEqual(start.json, { ok: true, expiresIn: 300, resendIn: 60 });
    const code = lastCode(t.mail, 'setup_code');
    assert.ok(code);

    const verify = await api(t.app, 'POST', '/api/auth/setup/verify', { code }, jar);
    assert.equal(verify.status, 200);
    // The verified flow cannot verify again.
    assert.equal((await api(t.app, 'POST', '/api/auth/setup/verify', { code }, jar)).status, 410);

    const weak = await api(t.app, 'POST', '/api/auth/setup/complete', { password: 'password123' }, jar);
    assert.equal(weak.status, 400);
    assert.equal(weak.json.error, 'weak_password');
    assert.equal(weak.json.rules.notCommon, false);
    const named = await api(t.app, 'POST', '/api/auth/setup/complete', { password: 'invited-and-long-enough' }, jar);
    assert.equal(named.status, 400);
    assert.equal(named.json.rules.noEmailName, false);

    const done = await api(t.app, 'POST', '/api/auth/setup/complete', { password: GOOD_PASSWORD }, jar);
    assert.equal(done.status, 200);
    assert.ok(jar.get('fmc_s'));
    assert.equal(jar.get('fmc_f'), undefined);
    const { user: saved } = await getUser(t.ctx, user.id);
    assert.ok(saved.passwordHash.startsWith('scrypt$v1$'));
    assert.equal(saved.passwordChangedAt, new Date(t.clock.now()).toISOString());
    assert.equal((await api(t.app, 'GET', '/api/me', undefined, jar)).status, 200);

    // A second setup attempt for the same account sends no code.
    t.clock.advance(2 * MIN);
    const again = await api(t.app, 'POST', '/api/auth/setup/start', { email: 'invited@example.net' }, new CookieJar());
    assert.equal(again.status, 200);
    assert.equal(t.mail.captured.filter((m) => m.template === 'setup_code').length, 1);
  });

  it('answers the same for unknown emails, writes nothing and fails every code', async () => {
    const t = makeAuthApp();
    await addUser(t.ctx, { email: 'invited@example.net', password: null });
    const real = await api(t.app, 'POST', '/api/auth/setup/start', { email: 'invited@example.net' }, new CookieJar());
    const before = t.store.writes;
    const jar = new CookieJar();
    const fake = await api(t.app, 'POST', '/api/auth/setup/start', { email: 'ghost@example.net' }, jar);
    assert.equal(fake.status, real.status);
    assert.equal(fake.text, real.text);
    assert.equal(fake.cookies.length, real.cookies.length);
    for (let i = 1; i <= 4; i++) {
      const res = await api(t.app, 'POST', '/api/auth/setup/verify', { code: '123456' }, jar);
      assert.equal(res.status, 401);
      assert.deepEqual(res.json, { error: 'bad_code', triesLeft: 5 - i });
    }
    const fifth = await api(t.app, 'POST', '/api/auth/setup/verify', { code: '123456' }, jar);
    assert.equal(fifth.status, 410);
    assert.equal(fifth.json.error, 'code_cancelled');
    assert.equal((await api(t.app, 'POST', '/api/auth/setup/verify', { code: '123456' }, jar)).json.error, 'code_expired');

    const early = await api(t.app, 'POST', '/api/auth/resend', {}, jar);
    assert.equal(early.status, 429);
    assert.equal(early.json.error, 'resend_wait');
    t.clock.advance(MIN);
    const resent = await api(t.app, 'POST', '/api/auth/resend', {}, jar);
    assert.equal(resent.status, 200);
    assert.deepEqual(resent.json, { ok: true, expiresIn: 300, resendIn: 60 });
    assert.equal((await api(t.app, 'POST', '/api/auth/setup/verify', { code: '123456' }, jar)).json.triesLeft, 4);
    t.clock.advance(5 * MIN);
    assert.equal((await api(t.app, 'POST', '/api/auth/setup/verify', { code: '123456' }, jar)).json.error, 'code_expired');

    assert.equal(t.store.writes, before);
    assert.equal(t.mail.captured.length, 1);
  });

  it('does not send setup codes to accounts that already have a password, are pending or the admin', async () => {
    const t = makeAuthApp();
    await addUser(t.ctx, { email: 'layla@example.net' });
    await addUser(t.ctx, { email: 'pending@example.net', status: 'pending', password: null });
    for (const email of ['layla@example.net', 'pending@example.net', 'admin@example.test']) {
      const res = await api(t.app, 'POST', '/api/auth/setup/start', { email }, new CookieJar());
      assert.equal(res.status, 200);
    }
    assert.equal(t.mail.captured.length, 0);
  });
});

describe('password reset', () => {
  it('bumps the session version, signs out old devices and signs in this one', async () => {
    const t = makeAuthApp();
    const user = await addUser(t.ctx, { email: 'layla@example.net' });
    const oldJar = await signIn(t, 'layla@example.net');
    assert.equal((await api(t.app, 'GET', '/api/me', undefined, oldJar)).status, 200);
    t.clock.advance(MIN);

    const jar = new CookieJar();
    const start = await api(t.app, 'POST', '/api/auth/reset/start', { email: 'layla@example.net' }, jar);
    assert.equal(start.status, 200);
    const code = lastCode(t.mail, 'reset_code');
    assert.equal((await api(t.app, 'POST', '/api/auth/reset/complete', { password: 'Another-Long-Pass-9' }, jar)).status, 410);
    assert.equal((await api(t.app, 'POST', '/api/auth/reset/verify', { code }, jar)).status, 200);
    const weak = await api(t.app, 'POST', '/api/auth/reset/complete', { password: 'short' }, jar);
    assert.equal(weak.status, 400);
    assert.equal(weak.json.rules.length, false);
    const done = await api(t.app, 'POST', '/api/auth/reset/complete', { password: 'Another-Long-Pass-9' }, jar);
    assert.equal(done.status, 200);
    assert.ok(jar.get('fmc_s'));

    const old = await api(t.app, 'GET', '/api/me', undefined, oldJar);
    assert.equal(old.status, 401);
    assert.equal(old.json.error, 'signed_out');
    assert.ok(old.cookies.some((c) => c.startsWith('fmc_s=;')));
    assert.equal((await api(t.app, 'GET', '/api/me', undefined, jar)).status, 200);

    const { user: saved } = await getUser(t.ctx, user.id);
    assert.equal(saved.sessionVersion, user.sessionVersion + 1);
    assert.equal(saved.sessions.length, 1);
    assert.equal(t.mail.captured.at(-1).template, 'password_changed');

    t.clock.advance(MIN);
    await assert.rejects(signIn(t, 'layla@example.net', GOOD_PASSWORD));
    t.clock.advance(MIN);
    await signIn(t, 'layla@example.net', 'Another-Long-Pass-9');
  });

  it('sends no reset code to accounts without a password and answers the same', async () => {
    const t = makeAuthApp();
    await addUser(t.ctx, { email: 'invited@example.net', password: null });
    const a = await api(t.app, 'POST', '/api/auth/reset/start', { email: 'invited@example.net' }, new CookieJar());
    const b = await api(t.app, 'POST', '/api/auth/reset/start', { email: 'nobody@example.net' }, new CookieJar());
    assert.equal(a.text, b.text);
    assert.equal(t.mail.captured.length, 0);
  });

  it('counts wrong reset codes towards the lockout', async () => {
    const t = makeAuthApp();
    const user = await addUser(t.ctx, { email: 'layla@example.net' });
    const jar = new CookieJar();
    await api(t.app, 'POST', '/api/auth/reset/start', { email: 'layla@example.net' }, jar);
    const code = lastCode(t.mail, 'reset_code');
    await api(t.app, 'POST', '/api/auth/reset/verify', { code: wrongCode(code) }, jar);
    const { user: saved } = await getUser(t.ctx, user.id);
    assert.equal(saved.lock.fails, 1);
  });
});

describe('POST /api/auth/logout', () => {
  it('removes only this session', async () => {
    const t = makeAuthApp();
    const user = await addUser(t.ctx, { email: 'layla@example.net' });
    const a = await signIn(t, 'layla@example.net');
    t.clock.advance(MIN);
    const b = await signIn(t, 'layla@example.net');
    const out = await api(t.app, 'POST', '/api/auth/logout', {}, a);
    assert.equal(out.status, 200);
    assert.equal(a.get('fmc_s'), undefined);
    const { user: saved } = await getUser(t.ctx, user.id);
    assert.equal(saved.sessions.length, 1);
    assert.equal((await api(t.app, 'GET', '/api/me', undefined, b)).status, 200);
  });

  it('answers 200 when already signed out and writes nothing', async () => {
    const t = makeAuthApp();
    const before = t.store.writes;
    const res = await api(t.app, 'POST', '/api/auth/logout', {}, new CookieJar());
    assert.equal(res.status, 200);
    assert.equal(t.store.writes, before);
  });

  it('signs out a blocked user on the next request', async () => {
    const t = makeAuthApp();
    const user = await addUser(t.ctx, { email: 'layla@example.net' });
    const jar = await signIn(t, 'layla@example.net');
    await updateUser(t.ctx, user.id, (u) => ({ ...u, status: 'blocked' }));
    const res = await api(t.app, 'GET', '/api/me', undefined, jar);
    assert.equal(res.status, 401);
    assert.equal(res.json.error, 'signed_out');
  });
});

describe('per-IP limiter on auth routes', () => {
  it('answers 429 rate_limited after 20 requests a minute from one address', async () => {
    const t = makeAuthApp();
    let last;
    for (let i = 0; i < 21; i++) {
      last = await api(t.app, 'POST', '/api/auth/signin', { email: 'x@example.net', password: 'y' }, undefined, { ip: '192.0.2.1' });
    }
    assert.equal(last.status, 429);
    assert.equal(last.json.error, 'rate_limited');
  });
});

function flowCookieLength(res) {
  const cookie = res.cookies.find((c) => c.startsWith('fmc_f='));
  assert.ok(cookie, 'a flow cookie was set');
  return cookie.length;
}

describe('flow cookies do not reveal accounts', () => {
  for (const [step, verify, password] of [['setup', '/api/auth/setup/verify', null], ['reset', '/api/auth/reset/verify', GOOD_PASSWORD]]) {
    it('has the same length for real and unknown emails on ' + step + ' start, wrong code and resend', async () => {
      const t = makeAuthApp();
      await addUser(t.ctx, { email: 'layla@example.net', password });
      const realJar = new CookieJar();
      const fakeJar = new CookieJar();
      const start = '/api/auth/' + step + '/start';
      const realStart = await api(t.app, 'POST', start, { email: 'layla@example.net' }, realJar);
      const fakeStart = await api(t.app, 'POST', start, { email: 'ghost@example.net' }, fakeJar);
      assert.equal(realStart.text, fakeStart.text);
      assert.equal(flowCookieLength(realStart), flowCookieLength(fakeStart));

      const code = lastCode(t.mail, step + '_code');
      assert.ok(code);
      const realWrong = await api(t.app, 'POST', verify, { code: wrongCode(code) }, realJar);
      const fakeWrong = await api(t.app, 'POST', verify, { code: wrongCode(code) }, fakeJar);
      assert.equal(realWrong.text, fakeWrong.text);
      assert.equal(flowCookieLength(realWrong), flowCookieLength(fakeWrong));

      t.clock.advance(MIN);
      const realResend = await api(t.app, 'POST', '/api/auth/resend', {}, realJar);
      const fakeResend = await api(t.app, 'POST', '/api/auth/resend', {}, fakeJar);
      assert.equal(realResend.text, fakeResend.text);
      assert.equal(flowCookieLength(realResend), flowCookieLength(fakeResend));
    });
  }

  it('keeps the same length after the last wrong try cancels the code', async () => {
    const t = makeAuthApp();
    await addUser(t.ctx, { email: 'layla@example.net' });
    const realJar = new CookieJar();
    const fakeJar = new CookieJar();
    await api(t.app, 'POST', '/api/auth/reset/start', { email: 'layla@example.net' }, realJar);
    await api(t.app, 'POST', '/api/auth/reset/start', { email: 'ghost@example.net' }, fakeJar);
    const code = lastCode(t.mail, 'reset_code');
    let real;
    let fake;
    for (let i = 0; i < 5; i++) {
      real = await api(t.app, 'POST', '/api/auth/reset/verify', { code: wrongCode(code) }, realJar);
      fake = await api(t.app, 'POST', '/api/auth/reset/verify', { code: wrongCode(code) }, fakeJar);
    }
    assert.equal(real.json.error, 'code_cancelled');
    assert.equal(real.text, fake.text);
    assert.equal(flowCookieLength(real), flowCookieLength(fake));
  });
});

describe('setup and reset code budgets', () => {
  it('a reset never replaces an outstanding sign-in code', async () => {
    const t = makeAuthApp();
    await addUser(t.ctx, { email: 'layla@example.net' });
    const jar = new CookieJar();
    await api(t.app, 'POST', '/api/auth/signin', { email: 'layla@example.net', password: GOOD_PASSWORD }, jar);
    const code = lastCode(t.mail, 'signin_code');
    await api(t.app, 'POST', '/api/auth/reset/start', { email: 'layla@example.net' }, new CookieJar());
    assert.ok(lastCode(t.mail, 'reset_code'));
    const res = await api(t.app, 'POST', '/api/auth/verify', { code }, jar);
    assert.equal(res.status, 200);
  });

  it('caps reset codes at 3 a day per account without touching the sign-in budget', async () => {
    const t = makeAuthApp();
    await addUser(t.ctx, { email: 'layla@example.net' });
    for (let i = 0; i < 6; i++) {
      const res = await api(t.app, 'POST', '/api/auth/reset/start', { email: 'layla@example.net' }, new CookieJar());
      assert.equal(res.status, 200);
      assert.deepEqual(res.json, { ok: true, expiresIn: 300, resendIn: 60 });
      t.clock.advance(6 * MIN);
    }
    assert.equal(t.mail.captured.filter((m) => m.template === 'reset_code').length, 3);
    // Sign-in still works: its codes have their own budget.
    await signIn(t, 'layla@example.net');
  });

  it('refuses a reset resend once the daily reset budget is used, while sign-in still works', async () => {
    const t = makeAuthApp();
    await addUser(t.ctx, { email: 'layla@example.net' });
    let jar;
    for (let i = 0; i < 3; i++) {
      jar = new CookieJar();
      await api(t.app, 'POST', '/api/auth/reset/start', { email: 'layla@example.net' }, jar);
      t.clock.advance(6 * MIN);
    }
    // Only two codes fall in the last 15 minutes; the daily reset cap refuses.
    const refused = await api(t.app, 'POST', '/api/auth/resend', {}, jar);
    assert.equal(refused.status, 429);
    assert.equal(refused.json.error, 'too_many_codes');
    await signIn(t, 'layla@example.net');
  });

  it('stops sending setup and reset codes once the shared daily cap is reached, with the same answers', async () => {
    const t = makeAuthApp();
    await addUser(t.ctx, { email: 'layla@example.net' });
    await addUser(t.ctx, { email: 'invited@example.net', password: null });
    const now = t.clock.now();
    for (let i = 0; i < 30; i++) await codeQuota.record(t.ctx, now);
    assert.equal(await codeQuota.hasRoom(t.ctx, now), false);

    const realJar = new CookieJar();
    const fakeJar = new CookieJar();
    const real = await api(t.app, 'POST', '/api/auth/reset/start', { email: 'layla@example.net' }, realJar);
    const fake = await api(t.app, 'POST', '/api/auth/reset/start', { email: 'ghost@example.net' }, fakeJar);
    const setup = await api(t.app, 'POST', '/api/auth/setup/start', { email: 'invited@example.net' }, new CookieJar());
    assert.equal(real.status, 200);
    assert.equal(real.text, fake.text);
    assert.equal(setup.text, fake.text);
    t.clock.advance(MIN);
    const resend = await api(t.app, 'POST', '/api/auth/resend', {}, realJar);
    const fakeResend = await api(t.app, 'POST', '/api/auth/resend', {}, fakeJar);
    assert.equal(resend.status, 200);
    assert.equal(resend.text, fakeResend.text);
    assert.equal(flowCookieLength(resend), flowCookieLength(fakeResend));
    assert.equal(codesSent(t.mail), 0);

    // Sign-in codes are not affected by the cap.
    await signIn(t, 'layla@example.net');
    // A new UTC day starts a new count.
    t.clock.advance(24 * 60 * MIN);
    await api(t.app, 'POST', '/api/auth/reset/start', { email: 'layla@example.net' }, new CookieJar());
    assert.ok(lastCode(t.mail, 'reset_code'));
  });

  it('counts each setup or reset code sent towards the shared cap', async () => {
    const t = makeAuthApp();
    await addUser(t.ctx, { email: 'layla@example.net' });
    await api(t.app, 'POST', '/api/auth/reset/start', { email: 'layla@example.net' }, new CookieJar());
    await api(t.app, 'POST', '/api/auth/reset/start', { email: 'ghost@example.net' }, new CookieJar());
    const record = await t.ctx.secureStore.getJson(codeQuota.CODE_QUOTA_PATH);
    assert.equal(record.value.count, 1);
  });
});

describe('reset flow replay', () => {
  it('refuses a copy of the reset_ok cookie once the password has been reset', async () => {
    const t = makeAuthApp();
    await addUser(t.ctx, { email: 'layla@example.net' });
    const jar = new CookieJar();
    await api(t.app, 'POST', '/api/auth/reset/start', { email: 'layla@example.net' }, jar);
    const code = lastCode(t.mail, 'reset_code');
    assert.equal((await api(t.app, 'POST', '/api/auth/reset/verify', { code }, jar)).status, 200);
    const copy = new CookieJar();
    copy.set('fmc_f', jar.get('fmc_f'));

    assert.equal((await api(t.app, 'POST', '/api/auth/reset/complete', { password: 'Another-Long-Pass-9' }, jar)).status, 200);
    const replay = await api(t.app, 'POST', '/api/auth/reset/complete', { password: 'Attacker-Choice-77' }, copy);
    assert.equal(replay.status, 410);
    assert.equal(replay.json.error, 'flow_expired');
    assert.equal(copy.get('fmc_s'), undefined);

    t.clock.advance(MIN);
    await signIn(t, 'layla@example.net', 'Another-Long-Pass-9');
    t.clock.advance(MIN);
    await assert.rejects(signIn(t, 'layla@example.net', 'Attacker-Choice-77'));
  });
});

describe('a pending sign-in after a reset or sign-out everywhere', () => {
  it('refuses the code of a sign-in started before a password reset', async () => {
    const t = makeAuthApp();
    await addUser(t.ctx, { email: 'layla@example.net' });
    const attacker = new CookieJar();
    assert.equal((await api(t.app, 'POST', '/api/auth/signin', { email: 'layla@example.net', password: GOOD_PASSWORD }, attacker)).status, 200);
    const code = lastCode(t.mail, 'signin_code');

    t.clock.advance(MIN);
    const victim = new CookieJar();
    await api(t.app, 'POST', '/api/auth/reset/start', { email: 'layla@example.net' }, victim);
    assert.equal((await api(t.app, 'POST', '/api/auth/reset/verify', { code: lastCode(t.mail, 'reset_code') }, victim)).status, 200);
    assert.equal((await api(t.app, 'POST', '/api/auth/reset/complete', { password: 'Another-Long-Pass-9' }, victim)).status, 200);

    const res = await api(t.app, 'POST', '/api/auth/verify', { code }, attacker);
    assert.equal(res.status, 410);
    assert.equal(res.json.error, 'flow_expired');
    assert.equal(attacker.get('fmc_s'), undefined);
    assert.equal((await api(t.app, 'GET', '/api/me', undefined, attacker)).status, 401);
    // Resend is refused as well.
    assert.equal((await api(t.app, 'POST', '/api/auth/resend', {}, attacker)).status, 410);
  });

  it('refuses the code of a sign-in started before "sign out everywhere"', async () => {
    const t = makeAuthApp();
    await addUser(t.ctx, { email: 'layla@example.net' });
    const owner = await signIn(t, 'layla@example.net');
    t.clock.advance(MIN);
    const pending = new CookieJar();
    assert.equal((await api(t.app, 'POST', '/api/auth/signin', { email: 'layla@example.net', password: GOOD_PASSWORD }, pending)).status, 200);
    const code = lastCode(t.mail, 'signin_code');
    assert.equal((await api(t.app, 'POST', '/api/me/logout-all', {}, owner)).status, 200);
    const res = await api(t.app, 'POST', '/api/auth/verify', { code }, pending);
    assert.equal(res.status, 410);
    assert.equal(res.json.error, 'flow_expired');
  });

  it('still signs in normally when nothing changed in between', async () => {
    const t = makeAuthApp();
    await addUser(t.ctx, { email: 'layla@example.net' });
    const jar = await signIn(t, 'layla@example.net');
    assert.equal((await api(t.app, 'GET', '/api/me', undefined, jar)).status, 200);
  });
});

describe('request-access timing', () => {
  it('holds the answer for the longer start floor', async () => {
    const t = makeAuthApp({ authFloorMs: 50 });
    const started = Date.now();
    await api(t.app, 'POST', '/api/auth/request-access', { email: 'layla@example.net', name: 'Layla' });
    assert.ok(Date.now() - started >= 140);
  });
});
