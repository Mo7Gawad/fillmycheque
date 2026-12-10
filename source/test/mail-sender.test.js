/*
 * fillmycheque - tests for the own email sender (/api/me/mail-sender, admin routes, delivery through it)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { LIMITS } from '../public/js/shared/limits.js';
import { createUserLimiter } from '../server/http/user-limit.js';
import { deliverToUser } from '../server/mail/deliver.js';
import { OwnMailError, senderFailReason, senderOf } from '../server/mail/user-mail.js';
import * as adminAccount from '../server/repo/admin-account.js';
import * as cheques from '../server/repo/cheques.js';
import * as chequeDue from '../server/repo/cheque-due.js';
import * as directory from '../server/repo/directory.js';
import {
  cleanMail, defaultMail, noteFailure, resetMail, senderView, setupStep, startSetup, urlHint, verifyTest
} from '../server/repo/mail-sender.js';
import { getUser, updateUser } from '../server/repo/users.js';
import { runDaily } from '../server/routes/cron.js';
import { validRelayUrl } from '../server/validate.js';
import { adminApi, auditEvents, lastAudit, setupAdminApp, stepUp } from './helpers/admin.js';
import { GOOD_PASSWORD, addUser, api, lastCode, signIn } from './helpers/auth.js';
import { CookieJar } from './helpers/http.js';

const BASE = '/api/me/mail-sender';
const URL_OK = 'https://script.google.com/macros/s/AKfycbz' + 'x'.repeat(40) + '/exec';
const URL_OTHER = 'https://script.google.com/macros/s/AKfycbz' + 'y'.repeat(40) + '/exec';
const MIN = 60 * 1000;

/** An app with an admin and one signed-in active user (Layla). */
async function setup() {
  const t = await setupAdminApp();
  const user = await addUser(t.ctx, { email: 'layla@example.net' });
  const jar = await signIn(t, 'layla@example.net');
  // Past the wait between two codes of the same account.
  t.clock.advance(2 * MIN);
  return { ...t, user, jar };
}

function lastOwn(t, template) {
  return [...t.ownMail.captured].reverse().find((m) => m.template === template);
}

/** Runs the whole guide for the user through the API and returns the secret. */
async function activate(t, jar = t.jar, base = BASE, call = (m, p, b) => api(t.app, m, p, b, jar)) {
  const secret = await call('POST', base + '/secret', base === BASE ? { password: GOOD_PASSWORD } : {});
  assert.equal(secret.status, 200, secret.text);
  const url = await call('POST', base + '/url', { url: URL_OK });
  assert.equal(url.status, 200, url.text);
  const test = await call('POST', base + '/test', {});
  assert.equal(test.status, 200, test.text);
  const verify = await call('POST', base + '/verify', { code: lastOwn(t, 'sender_test').data.code });
  assert.equal(verify.status, 200, verify.text);
  assert.deepEqual(verify.json, { ok: true, mode: 'own' });
  return secret.json.secret;
}

describe('relay URL rule', () => {
  it('accepts only Apps Script web app URLs', () => {
    assert.equal(validRelayUrl(URL_OK), URL_OK);
    assert.equal(validRelayUrl('  ' + URL_OK + ' '), URL_OK);
    const workspace = 'https://script.google.com/a/macros/example.com/s/AKfycbz' + 'x'.repeat(30) + '/exec';
    assert.equal(validRelayUrl(workspace), workspace);
    for (const bad of [
      URL_OK.replace('https:', 'http:'),
      URL_OK.replace('script.google.com', 'script.google.com.evil.test'),
      URL_OK.replace('script.google.com', 'evil.test'),
      URL_OK.replace('script.google.com', 'user@script.google.com'),
      URL_OK.replace('script.google.com', 'script.google.com:8443'),
      URL_OK + '?x=1',
      URL_OK + '#x',
      URL_OK.replace('/exec', '/dev'),
      'https://script.google.com/macros/s/short/exec',
      'https://script.googleusercontent.com/macros/echo?user_content_key=x',
      'https://script.google.com/macros/s/' + 'x'.repeat(300) + '/exec',
      'javascript:alert(1)',
      '',
      null,
      42
    ]) {
      assert.equal(validRelayUrl(bad), null, String(bad));
    }
  });
});

describe('sender state (pure)', () => {
  it('starts on the default sender and drops anything malformed', () => {
    assert.deepEqual(cleanMail(undefined), defaultMail());
    assert.deepEqual(cleanMail({ mode: 'own', own: { url: 'https://evil.test/exec', secret: 'x' } }), defaultMail());
    assert.equal(senderOf({ mail: defaultMail() }).kind, 'default');
    assert.equal(senderOf(null).kind, 'default');
  });

  it('keeps a working own sender while a new set-up is made, and resets', () => {
    const now = Date.UTC(2026, 11, 7, 8);
    const own = { mode: 'own', own: { url: URL_OK, secret: 'a'.repeat(43), since: new Date(now).toISOString(), by: 'user' }, setup: null };
    const next = startSetup(own, now, { id: 'A'.repeat(22), secret: 'b'.repeat(43) });
    assert.equal(next.mode, 'own');
    assert.equal(next.own.url, URL_OK);
    assert.equal(setupStep(next.setup, now), 'url');
    assert.deepEqual(resetMail(next, 'setup').setup, null);
    assert.equal(resetMail(next, 'setup').mode, 'own');
    assert.deepEqual(resetMail(next, 'all'), defaultMail());
    assert.equal(resetMail(defaultMail(), 'all'), undefined);
    assert.equal(urlHint(URL_OK), 'AKfycb…xxxx');
    // The view never holds the secret or the URL.
    const view = JSON.stringify(senderView(next, 'layla@example.net', now));
    assert.equal(view.includes('a'.repeat(43)), false);
    assert.equal(view.includes('b'.repeat(43)), false);
    assert.equal(view.includes(URL_OK), false);
  });

  it('notes a failure at most once a day', () => {
    const now = Date.UTC(2026, 11, 7, 8);
    const own = cleanMail({ mode: 'own', own: { url: URL_OK, secret: 'a'.repeat(43), since: null, by: 'user' } });
    const first = noteFailure(own, now, 'auth');
    assert.equal(first.own.failReason, 'auth');
    assert.equal(noteFailure(first, now + 60 * MIN, 'http'), undefined);
    assert.equal(noteFailure(first, now + LIMITS.senderFailNoteEvery, 'http').own.failReason, 'http');
    assert.equal(noteFailure(defaultMail(), now, 'auth'), undefined);
  });

  it('cancels the test code after the last wrong try', () => {
    const now = Date.UTC(2026, 11, 7, 8);
    let mail = cleanMail({
      setup: { id: 'A'.repeat(22), secret: 'b'.repeat(43), url: URL_OK, tests: [],
        test: { mac: 'c'.repeat(64), expiresAt: new Date(now + MIN).toISOString(), tries: 0 } }
    });
    for (let i = 1; i < LIMITS.senderTestTries; i++) {
      const out = verifyTest(mail, now, () => false, 'user');
      assert.equal(out.result, 'bad');
      assert.equal(out.triesLeft, LIMITS.senderTestTries - i);
      mail = out.mail;
    }
    const last = verifyTest(mail, now, () => false, 'user');
    assert.equal(last.result, 'cancelled');
    assert.equal(last.mail.setup.test, null);
  });

  it('maps relay reasons to the fixed list', () => {
    assert.equal(senderFailReason('auth'), 'auth');
    assert.equal(senderFailReason('replay'), 'auth');
    assert.equal(senderFailReason('bad_template'), 'refused');
    assert.equal(senderFailReason('something_else'), 'refused');
  });
});

describe('own sender set-up by the user', () => {
  it('needs a session', async () => {
    const t = await setup();
    const res = await api(t.app, 'GET', BASE, undefined, new CookieJar());
    assert.equal(res.status, 401);
  });

  it('runs the whole guide: script, secret once, URL, test code, activation', async () => {
    const t = await setup();
    let res = await api(t.app, 'GET', BASE, undefined, t.jar);
    assert.equal(res.status, 200);
    assert.deepEqual(res.json, { mode: 'default', own: null, setup: null, email: 'layla@example.net' });

    // The script is filled for this account and this site, without a secret.
    res = await api(t.app, 'GET', BASE + '/script', undefined, t.jar);
    assert.equal(res.status, 200);
    assert.match(res.json.code, /var FIXED_TO = "layla@example\.net";/);
    assert.match(res.json.code, /var FIXED_APP_URL = "http:\/\/localhost:3000";/);
    assert.equal(res.json.code.includes('__FIXED_'), false);

    res = await api(t.app, 'POST', BASE + '/test', {}, t.jar);
    assert.equal(res.status, 409);
    assert.equal(res.json.error, 'setup_incomplete');

    res = await api(t.app, 'POST', BASE + '/secret', { password: GOOD_PASSWORD }, t.jar);
    assert.equal(res.status, 200);
    const secret = res.json.secret;
    assert.match(secret, /^[A-Za-z0-9_-]{43}$/);
    assert.equal(res.headers['cache-control'], 'no-store');

    // Never shown again, never stored in clear.
    res = await api(t.app, 'GET', BASE, undefined, t.jar);
    assert.equal(res.text.includes(secret), false);
    assert.equal(res.json.setup.step, 'url');
    const me = await api(t.app, 'GET', '/api/me', undefined, t.jar);
    assert.equal(me.text.includes(secret), false);
    for (const [, text] of t.store.dump()) assert.equal(String(text).includes(secret), false);

    res = await api(t.app, 'POST', BASE + '/url', { url: 'https://evil.test/macros/s/' + 'x'.repeat(30) + '/exec' }, t.jar);
    assert.equal(res.status, 400);
    assert.equal(res.json.field, 'url');
    res = await api(t.app, 'POST', BASE + '/url', { url: URL_OK }, t.jar);
    assert.equal(res.status, 200);
    res = await api(t.app, 'GET', BASE, undefined, t.jar);
    assert.equal(res.json.setup.step, 'test');
    assert.equal(res.json.setup.urlHint, 'AKfycb…xxxx');
    assert.equal(res.text.includes(URL_OK), false);

    const defaultSends = t.mail.captured.length;
    res = await api(t.app, 'POST', BASE + '/test', {}, t.jar);
    assert.equal(res.status, 200);
    assert.deepEqual(res.json, { ok: true, expiresIn: LIMITS.senderTestTtlSeconds });
    const sent = lastOwn(t, 'sender_test');
    assert.equal(sent.to, 'layla@example.net');
    assert.equal(sent.url, URL_OK);
    assert.equal(sent.secret, secret);
    assert.equal(t.mail.captured.length, defaultSends, 'the default sender sends nothing');

    const code = sent.data.code;
    res = await api(t.app, 'POST', BASE + '/verify', { code: code === '000000' ? '111111' : '000000' }, t.jar);
    assert.equal(res.status, 401);
    assert.equal(res.json.error, 'bad_code');
    assert.equal(res.json.triesLeft, LIMITS.senderTestTries - 1);

    res = await api(t.app, 'POST', BASE + '/verify', { code }, t.jar);
    assert.equal(res.status, 200);
    assert.deepEqual(res.json, { ok: true, mode: 'own' });

    res = await api(t.app, 'GET', BASE, undefined, t.jar);
    assert.equal(res.json.mode, 'own');
    assert.equal(res.json.own.by, 'user');
    assert.equal(res.json.setup, null);
    const meAfter = await api(t.app, 'GET', '/api/me', undefined, t.jar);
    assert.deepEqual(meAfter.json.mailSender, { mode: 'own', failedAt: null });
    const entry = (await directory.get(t.ctx)).users.find((u) => u.id === t.user.id);
    assert.equal(entry.sender, 'own');
    const event = await lastAudit(t, 'user.mail_sender_on');
    assert.equal(event.actor, 'user');
    assert.equal(event.userId, t.user.id);
    // The user's own change is not an admin activity item.
    const activity = await api(t.app, 'GET', '/api/me/activity', undefined, t.jar);
    assert.equal(activity.json.items.length, 0);
  });

  it('sends codes and notices only through the own sender once active, with no fallback', async () => {
    const t = await setup();
    await activate(t);
    const before = t.mail.captured.length;
    // A new sign-in: the code comes through the own sender.
    const jar = new CookieJar();
    let res = await api(t.app, 'POST', '/api/auth/signin', { email: 'layla@example.net', password: GOOD_PASSWORD }, jar);
    assert.equal(res.status, 200);
    assert.equal(t.mail.captured.length, before);
    const code = lastOwn(t, 'signin_code').data.code;
    res = await api(t.app, 'POST', '/api/auth/verify', { code }, jar);
    assert.equal(res.status, 200);
    t.clock.advance(2 * MIN);

    // The own sender fails: the sign-in answers own_mail_failed, nothing
    // goes through the default sender, and the failure is noted once.
    t.ownMail.fail = 'auth';
    const ownCalls = t.ownMail.calls;
    res = await api(t.app, 'POST', '/api/auth/signin', { email: 'layla@example.net', password: GOOD_PASSWORD }, new CookieJar());
    assert.equal(res.status, 503);
    assert.equal(res.json.error, 'own_mail_failed');
    assert.equal(t.ownMail.calls, ownCalls + 1);
    assert.equal(t.mail.captured.length, before);
    let found = await getUser(t.ctx, t.user.id);
    const failedAt = found.user.mail.own.failedAt;
    assert.ok(failedAt);
    assert.equal(found.user.mail.own.failReason, 'auth');
    t.clock.advance(2 * MIN);
    res = await api(t.app, 'POST', '/api/auth/signin', { email: 'layla@example.net', password: GOOD_PASSWORD }, new CookieJar());
    assert.equal(res.status, 503);
    found = await getUser(t.ctx, t.user.id);
    assert.equal(found.user.mail.own.failedAt, failedAt, 'noted at most once a day');
    const view = await api(t.app, 'GET', BASE, undefined, jar);
    assert.equal(view.json.own.failedAt, failedAt);

    // Wrong password: no code is sent at all, the answer is unchanged.
    res = await api(t.app, 'POST', '/api/auth/signin', { email: 'layla@example.net', password: 'Wrong-Password-123' }, new CookieJar());
    assert.equal(res.status, 401);

    // Reset codes go through the own sender too, behind the neutral answer.
    t.ownMail.fail = null;
    res = await api(t.app, 'POST', '/api/auth/reset/start', { email: 'layla@example.net' }, new CookieJar());
    assert.equal(res.status, 200);
    assert.ok(lastOwn(t, 'reset_code'));
    assert.equal(t.mail.captured.length, before);
    // A send that works again clears the noted failure.
    found = await getUser(t.ctx, t.user.id);
    assert.equal(found.user.mail.own.failedAt, null);
  });

  it('the user switches back to the default sender at any time', async () => {
    const t = await setup();
    await activate(t);
    let res = await api(t.app, 'POST', BASE + '/reset', { scope: 'nope' }, t.jar);
    assert.equal(res.status, 400);
    res = await api(t.app, 'POST', BASE + '/reset', { scope: 'all' }, t.jar);
    assert.equal(res.status, 200);
    assert.deepEqual(res.json, { ok: true, mode: 'default' });
    assert.equal((await lastAudit(t, 'user.mail_sender_off')).actor, 'user');
    const entry = (await directory.get(t.ctx)).users.find((u) => u.id === t.user.id);
    assert.equal(entry.sender, undefined);
    const before = t.mail.captured.length;
    await signIn(t, 'layla@example.net');
    assert.equal(t.mail.captured.length, before + 1);
  });

  it('a set-up in progress never breaks the working sender; cancelling drops only the set-up', async () => {
    const t = await setup();
    await activate(t);
    await api(t.app, 'POST', BASE + '/secret', { password: GOOD_PASSWORD }, t.jar);
    await api(t.app, 'POST', BASE + '/url', { url: URL_OTHER }, t.jar);
    let res = await api(t.app, 'GET', BASE, undefined, t.jar);
    assert.equal(res.json.mode, 'own');
    assert.equal(res.json.setup.step, 'test');
    res = await api(t.app, 'POST', BASE + '/reset', { scope: 'setup' }, t.jar);
    assert.deepEqual(res.json, { ok: true, mode: 'own' });
    await api(t.app, 'POST', '/api/auth/signin', { email: 'layla@example.net', password: GOOD_PASSWORD }, new CookieJar());
    assert.equal(lastOwn(t, 'signin_code').url, URL_OK);
  });

  it('reports a failed test send with a fixed reason and keeps the set-up', async () => {
    const t = await setup();
    await api(t.app, 'POST', BASE + '/secret', { password: GOOD_PASSWORD }, t.jar);
    await api(t.app, 'POST', BASE + '/url', { url: URL_OK }, t.jar);
    for (const [given, reason] of [['auth', 'auth'], ['bad_recipient', 'bad_recipient'], ['bad_reply', 'bad_reply'], ['weird', 'refused']]) {
      t.ownMail.fail = given;
      const res = await api(t.app, 'POST', BASE + '/test', {}, t.jar);
      assert.equal(res.status, 502);
      assert.deepEqual(res.json, { error: 'sender_test_failed', reason });
    }
    const res = await api(t.app, 'GET', BASE, undefined, t.jar);
    assert.equal(res.json.mode, 'default');
    assert.equal(res.json.setup.step, 'test');
  });

  it('a test code lasts 10 minutes, and a new secret or URL cancels it', async () => {
    const t = await setup();
    await api(t.app, 'POST', BASE + '/secret', { password: GOOD_PASSWORD }, t.jar);
    await api(t.app, 'POST', BASE + '/url', { url: URL_OK }, t.jar);
    await api(t.app, 'POST', BASE + '/test', {}, t.jar);
    let code = lastOwn(t, 'sender_test').data.code;
    t.clock.advance(LIMITS.senderTestTtl + 1000);
    let res = await api(t.app, 'POST', BASE + '/verify', { code }, t.jar);
    assert.equal(res.status, 410);
    assert.equal(res.json.error, 'code_expired');

    await api(t.app, 'POST', BASE + '/test', {}, t.jar);
    code = lastOwn(t, 'sender_test').data.code;
    await api(t.app, 'POST', BASE + '/url', { url: URL_OTHER }, t.jar);
    res = await api(t.app, 'POST', BASE + '/verify', { code }, t.jar);
    assert.equal(res.status, 410);
    assert.equal(res.json.error, 'code_cancelled');
  });

  it('allows at most 5 test sends a day, and a new secret does not give more', async () => {
    const t = await setup();
    // A limiter with room, so only the daily test cap is exercised here.
    t.ctx.userLimiter = createUserLimiter({ clock: t.clock, limits: { reads: [{ windowMs: MIN, limit: 1000 }], writes: [{ windowMs: MIN, limit: 1000 }], sender: [{ windowMs: MIN, limit: 1000 }] } });
    await api(t.app, 'POST', BASE + '/secret', { password: GOOD_PASSWORD }, t.jar);
    await api(t.app, 'POST', BASE + '/url', { url: URL_OK }, t.jar);
    for (let i = 0; i < LIMITS.senderTestsPerDay; i++) {
      const res = await api(t.app, 'POST', BASE + '/test', {}, t.jar);
      assert.equal(res.status, 200, res.text);
    }
    let res = await api(t.app, 'POST', BASE + '/test', {}, t.jar);
    assert.equal(res.status, 429);
    assert.equal(res.json.error, 'too_many_tests');
    assert.ok(res.json.retryAfter > 0);
    await api(t.app, 'POST', BASE + '/secret', { password: GOOD_PASSWORD }, t.jar);
    await api(t.app, 'POST', BASE + '/url', { url: URL_OK }, t.jar);
    res = await api(t.app, 'POST', BASE + '/test', {}, t.jar);
    assert.equal(res.json.error, 'too_many_tests');
    t.clock.advance(24 * 60 * MIN);
    res = await api(t.app, 'POST', BASE + '/test', {}, t.jar);
    assert.equal(res.status, 200);
  });

  it('needs the current password for a secret; a wrong one counts towards the lockout', async () => {
    const t = await setup();
    let res = await api(t.app, 'POST', BASE + '/secret', {}, t.jar);
    assert.equal(res.status, 400);
    assert.equal(res.json.field, 'password');
    res = await api(t.app, 'POST', BASE + '/secret', { password: 'Wrong-Password-123' }, t.jar);
    assert.equal(res.status, 401);
    assert.equal(res.json.error, 'bad_password');
    assert.equal(res.text.includes('secret"'), false);
    const found = await getUser(t.ctx, t.user.id);
    assert.equal(found.user.mail === undefined || found.user.mail.setup === null || found.user.mail.setup === undefined, true);
    assert.ok(JSON.stringify(found.user).includes('"fail'), 'the failure is counted on the account');
    res = await api(t.app, 'POST', BASE + '/secret', { password: GOOD_PASSWORD, extra: 1 }, t.jar);
    assert.equal(res.status, 400);
    res = await api(t.app, 'POST', BASE + '/secret', { password: GOOD_PASSWORD }, t.jar);
    assert.equal(res.status, 200);
  });

  it('tells the holder through the default sender when an own sender is turned on', async () => {
    const t = await setup();
    const before = t.mail.captured.length;
    await activate(t);
    const notices = t.mail.captured.slice(before).filter((m) => m.template === 'sender_changed');
    assert.equal(notices.length, 1);
    assert.equal(notices[0].to, 'layla@example.net');
    assert.equal(lastOwn(t, 'sender_changed'), undefined);
    // A failed notice does not undo the change.
    const t2 = await setup();
    t2.mail.fail = true;
    await activate(t2);
    assert.equal((await getUser(t2.ctx, t2.user.id)).user.mail.mode, 'own');
  });

  it('a reset resend answers like an unknown address when the own sender fails', async () => {
    const t = await setup();
    await activate(t);
    t.ownMail.fail = 'auth';
    t.clock.advance(2 * MIN);
    const known = new CookieJar();
    let res = await api(t.app, 'POST', '/api/auth/reset/start', { email: 'layla@example.net' }, known);
    assert.equal(res.status, 200);
    const unknown = new CookieJar();
    const other = await api(t.app, 'POST', '/api/auth/reset/start', { email: 'nobody@example.net' }, unknown);
    assert.equal(other.status, 200);
    t.clock.advance(2 * MIN);
    res = await api(t.app, 'POST', '/api/auth/resend', {}, known);
    const shadow = await api(t.app, 'POST', '/api/auth/resend', {}, unknown);
    assert.equal(res.status, 200, res.text);
    assert.deepEqual(res.json, shadow.json);
    // Signed in, the error stays explicit.
    const pw = await api(t.app, 'POST', '/api/me/password/start', { currentPassword: GOOD_PASSWORD, newPassword: 'Copper-Kettle-Morning-58' }, t.jar);
    assert.equal(pw.status, 503);
    assert.equal(pw.json.error, 'own_mail_failed');
  });

  it('limits set-up steps per account (sender group) but never the switch back', async () => {
    const t = await setup();
    let last;
    for (let i = 0; i < LIMITS.senderStepsPerHour + 1; i++) last = await api(t.app, 'POST', BASE + '/secret', { password: GOOD_PASSWORD }, t.jar);
    assert.equal(last.status, 429);
    assert.equal(last.json.error, 'rate_limited');
    const res = await api(t.app, 'POST', BASE + '/reset', { scope: 'all' }, t.jar);
    assert.equal(res.status, 200);
  });

  it('stops set-up steps once the content budget is used, but not the switch back', async () => {
    const t = await setup();
    t.ctx.usage.getApproxWrites = async () => LIMITS.blobWriteLimit;
    let res = await api(t.app, 'POST', BASE + '/secret', { password: GOOD_PASSWORD }, t.jar);
    assert.equal(res.status, 503);
    assert.equal(res.json.error, 'service_paused');
    res = await api(t.app, 'POST', BASE + '/reset', { scope: 'all' }, t.jar);
    assert.equal(res.status, 200);
  });

  it('stores nothing outside the user record, the directory and the audit log', async () => {
    const t = await setup();
    const before = new Set(t.store.dump().keys());
    await activate(t);
    const added = [...t.store.dump().keys()].filter((p) => !before.has(p));
    for (const p of added) assert.match(p, /^(?:audit\/|meta\/usage-)/, p);
    // Deleting the account leaves nothing of the sender behind.
    const res = await api(t.app, 'POST', '/api/me/delete', { confirm: 'DELETE', password: GOOD_PASSWORD }, t.jar);
    assert.equal(res.status, 200);
    assert.equal(await getUser(t.ctx, t.user.id), null);
    // The goodbye email went through the account's own sender.
    assert.ok(lastOwn(t, 'account_deleted'));
  });
});

describe('own sender under the admin', () => {
  it('reads need an admin session, changes a fresh authenticator code', async () => {
    const t = await setup();
    const base = '/api/admin/users/' + t.user.id + '/mail-sender';
    let res = await api(t.app, 'GET', base, undefined, t.jar);
    assert.equal(res.status, 401);
    res = await adminApi(t, 'GET', base);
    assert.equal(res.status, 200);
    assert.equal(res.json.email, 'layla@example.net');
    t.clock.advance(LIMITS.stepUpFreshFor + MIN);
    res = await adminApi(t, 'POST', base + '/reset', { scope: 'all' });
    assert.equal(res.status, 403);
    assert.equal(res.json.error, 'stepup_required');
    await stepUp(t);
    res = await adminApi(t, 'POST', base + '/reset', { scope: 'all' });
    assert.equal(res.status, 200);
  });

  it('the admin sets up and resets a user sender; the user sees both in the activity', async () => {
    const t = await setup();
    const base = '/api/admin/users/' + t.user.id + '/mail-sender';
    await activate(t, null, base, (m, p, b) => adminApi(t, m, p, b));
    let found = await getUser(t.ctx, t.user.id);
    assert.equal(found.user.mail.mode, 'own');
    assert.equal(found.user.mail.own.by, 'admin');
    let event = await lastAudit(t, 'user.mail_sender_on');
    assert.equal(event.actor, 'admin');
    // The test code went to the user's own address.
    assert.equal(lastOwn(t, 'sender_test').to, 'layla@example.net');

    const res = await adminApi(t, 'POST', base + '/reset', { scope: 'all' });
    assert.deepEqual(res.json, { ok: true, mode: 'default' });
    found = await getUser(t.ctx, t.user.id);
    assert.equal(found.user.mail.mode, 'default');
    event = await lastAudit(t, 'user.mail_sender_off');
    assert.equal(event.actor, 'admin');
    const activity = await api(t.app, 'GET', '/api/me/activity', undefined, t.jar);
    assert.deepEqual(activity.json.items.map((i) => i.action), ['sender.admin_off', 'sender.admin_on']);
    assert.equal(activity.json.unread, 2);
  });

  it('answers 404 for unknown ids and the workspace, 409 for users that are not active', async () => {
    const t = await setup();
    const ws = await api(t.app, 'GET', '/api/admin/workspace/cheques', undefined, t.admin.jar);
    assert.equal(ws.status, 200);
    const { account } = await adminAccount.get(t.ctx);
    for (const id of [account.workspaceId, 'A'.repeat(22)]) {
      const res = await adminApi(t, 'GET', '/api/admin/users/' + id + '/mail-sender');
      assert.equal(res.status, 404, id);
    }
    const pending = await addUser(t.ctx, { email: 'omar@example.org', status: 'pending', password: null });
    const res = await adminApi(t, 'POST', '/api/admin/users/' + pending.id + '/mail-sender/secret', {});
    assert.equal(res.status, 409);
    assert.equal(res.json.error, 'invalid_state');
  });

  it('keeps each account to its own sender', async () => {
    const t = await setup();
    const omar = await addUser(t.ctx, { email: 'omar@example.org', name: 'Omar Haddad' });
    const omarJar = await signIn(t, 'omar@example.org');
    t.clock.advance(2 * MIN);
    await activate(t);
    // Omar's account is untouched and his codes go through the default sender.
    const res = await api(t.app, 'GET', BASE, undefined, omarJar);
    assert.equal(res.json.mode, 'default');
    assert.equal(res.json.email, 'omar@example.org');
    const before = t.mail.captured.length;
    await signIn(t, 'omar@example.org');
    assert.equal(t.mail.captured.length, before + 1);
    assert.equal((await getUser(t.ctx, omar.id)).user.mail.mode, 'default');
  });

  it('an email change by the admin switches the user back to the default sender', async () => {
    const t = await setup();
    await activate(t);
    const res = await adminApi(t, 'POST', '/api/admin/users/' + t.user.id + '/email', { newEmail: 'layla.noor@example.net' });
    assert.equal(res.status, 200, res.text);
    const found = await getUser(t.ctx, t.user.id);
    assert.equal(found.user.mail.mode, 'default');
    assert.equal(found.user.mail.own, null);
    // email_changed always goes through the default sender, to both addresses.
    assert.equal(t.mail.captured.filter((m) => m.template === 'email_changed').length, 2);
    assert.equal((await lastAudit(t, 'user.mail_sender_off')).detail, 'Email address changed; back to the default sender');
    const entry = (await directory.get(t.ctx)).users.find((u) => u.id === t.user.id);
    assert.equal(entry.sender, undefined);
  });

  it('the admin uses an own sender for the digest and the workspace reminders', async () => {
    const t = await setup();
    await activate(t, null, '/api/admin/me/mail-sender', (m, p, b) => adminApi(t, m, p, b));
    assert.equal(lastOwn(t, 'sender_test').to, 'admin@example.test');
    assert.equal((await lastAudit(t, 'admin.mail_sender_on')).action, 'admin.mail_sender_on');

    // A waiting request: the digest goes through the admin's own sender.
    await addUser(t.ctx, { email: 'new@example.org', status: 'pending', password: null });
    // A workspace record scheduled 10 days ahead.
    const { account } = await adminAccount.get(t.ctx);
    const ws = await adminAccount.ensureWorkspaceId(t.ctx, await adminAccount.get(t.ctx));
    const item = await cheques.create(t.ctx, ws.workspaceId, {
      chequeDate: '2026-12-24', beneficiary: 'Layla Noor', amount: '1500.50', words: '', wordsLang: 'en', templateName: 'Home', chequeNo: '', note: ''
    });
    await cheques.update(t.ctx, ws.workspaceId, item.id, { rev: 1, status: 'scheduled' });
    await chequeDue.upsert(t.ctx, { o: ws.workspaceId, k: 'w', r: item.id, d: '2026-12-24' }, { today: '2026-12-01', liveIds: [item.id] });
    assert.ok(account);
    const before = t.mail.captured.length;
    t.clock.set(Date.UTC(2026, 11, 14, 5));
    const out = await runDaily(t.ctx);
    assert.equal(out.reminders.sent, 1);
    assert.ok(lastOwn(t, 'admin_digest'));
    assert.equal(lastOwn(t, 'cheque_due_soon').to, 'admin@example.test');
    assert.equal(lastOwn(t, 'cheque_due_soon').data.place, 'ws');
    assert.equal(t.mail.captured.length, before, 'nothing through the default sender');
  });

  it('the admin switches their own sender back', async () => {
    const t = await setup();
    await activate(t, null, '/api/admin/me/mail-sender', (m, p, b) => adminApi(t, m, p, b));
    const res = await adminApi(t, 'POST', '/api/admin/me/mail-sender/reset', { scope: 'all' });
    assert.deepEqual(res.json, { ok: true, mode: 'default' });
    assert.equal((await lastAudit(t, 'admin.mail_sender_off')).actor, 'admin');
    assert.equal((await adminAccount.get(t.ctx)).account.mail.mode, 'default');
  });
});

describe('delivery through the own sender', () => {
  it('reminders of a user with an own sender go through it; a failure is retried, never sent by default', async () => {
    const t = await setup();
    await activate(t);
    const item = await cheques.create(t.ctx, t.user.id, {
      chequeDate: '2026-12-24', beneficiary: 'Layla Noor', amount: '1500.50', words: '', wordsLang: 'en', templateName: 'Home', chequeNo: '', note: ''
    });
    await cheques.update(t.ctx, t.user.id, item.id, { rev: 1, status: 'scheduled' });
    await chequeDue.upsert(t.ctx, { o: t.user.id, k: 'u', r: item.id, d: '2026-12-24' }, { today: '2026-12-01', liveIds: [item.id] });
    const before = t.mail.captured.length;
    t.ownMail.fail = 'http';
    t.clock.set(Date.UTC(2026, 11, 14, 5));
    let out = await runDaily(t.ctx);
    assert.equal(out.reminders.sent, 0);
    assert.equal(out.reminders.failed, 1);
    assert.equal(t.mail.captured.length, before);
    t.ownMail.fail = null;
    t.clock.set(Date.UTC(2026, 11, 15, 5));
    out = await runDaily(t.ctx);
    assert.equal(out.reminders.sent, 1);
    assert.equal(lastOwn(t, 'cheque_due_soon').to, 'layla@example.net');
    assert.equal(t.mail.captured.length, before);
  });

  it('templates outside the list always use the default sender; own sends are not counted as default emails', async () => {
    const t = await setup();
    await activate(t);
    const { user } = await getUser(t.ctx, t.user.id);
    const counted = [];
    const recordMail = t.ctx.usage.recordMail;
    t.ctx.usage.recordMail = (r) => {
      counted.push(r);
      return recordMail.call(t.ctx.usage, r);
    };
    await deliverToUser(t.ctx, user, 'approved', {}, 'en');
    assert.equal(t.mail.captured.at(-1).template, 'approved');
    await deliverToUser(t.ctx, user, 'signin_code', { code: '123456' }, 'en');
    assert.equal(lastOwn(t, 'signin_code').to, 'layla@example.net');
    assert.equal(counted.length, 1, 'only the default send is counted');
    // Security notices always use the default sender, so an own sender
    // cannot hide them.
    for (const template of ['password_changed', 'account_locked', 'sender_changed']) {
      await deliverToUser(t.ctx, user, template, {}, 'en');
      assert.equal(t.mail.captured.at(-1).template, template);
      assert.equal(lastOwn(t, template), undefined);
    }
    t.ownMail.fail = 'quota';
    await assert.rejects(deliverToUser(t.ctx, user, 'signin_code', { code: '123456' }, 'en'), (err) => err instanceof OwnMailError && err.reason === 'quota');
  });

  it('a password change code goes through the own sender, its notice through the default sender', async () => {
    const t = await setup();
    await activate(t);
    const res = await api(t.app, 'POST', '/api/me/password/start', { currentPassword: GOOD_PASSWORD, newPassword: 'Copper-Kettle-Morning-58' }, t.jar);
    assert.equal(res.status, 200, res.text);
    const code = lastOwn(t, 'pwchange_code').data.code;
    assert.equal(lastCode(t.mail, 'pwchange_code'), undefined);
    const done = await api(t.app, 'POST', '/api/me/password/confirm', { code }, t.jar);
    assert.equal(done.status, 200, done.text);
    assert.equal(lastOwn(t, 'password_changed'), undefined);
    assert.equal(t.mail.captured.at(-1).template, 'password_changed');
    assert.equal(t.mail.captured.at(-1).to, 'layla@example.net');
    const events = await auditEvents(t);
    assert.ok(events.length > 0);
  });

  it('keeps the sender on the record through other writes', async () => {
    const t = await setup();
    await activate(t);
    await updateUser(t.ctx, t.user.id, (u) => ({ ...u, name: 'Layla N.' }));
    assert.equal((await getUser(t.ctx, t.user.id)).user.mail.mode, 'own');
  });
});
