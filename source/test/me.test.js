/*
 * fillmycheque - tests for the current user API (/api/me/*)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as directory from '../server/repo/directory.js';
import { getUser } from '../server/repo/users.js';
import { activityPath } from '../server/routes/me.js';
import { CookieJar } from './helpers/http.js';
import { GOOD_PASSWORD, addUser, api, lastCode, makeAuthApp, signIn, wrongCode } from './helpers/auth.js';

const MIN = 60 * 1000;
const NEW_PASSWORD = 'Marigold-Lantern-77';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';

async function setup(options) {
  const t = makeAuthApp(options);
  const user = await addUser(t.ctx, { email: 'layla@example.net' });
  const jar = await signIn(t, 'layla@example.net');
  return { ...t, user, jar };
}

describe('GET /api/me', () => {
  it('returns the profile, recent sessions and unread activity count', async () => {
    const t = await setup();
    for (let i = 0; i < 6; i++) {
      // Stay within the code limits (3 per 15 minutes).
      t.clock.advance(5 * MIN);
      await signIn(t, 'layla@example.net', GOOD_PASSWORD, { userAgent: IPHONE });
    }
    const res = await api(t.app, 'GET', '/api/me', undefined, t.jar);
    assert.equal(res.status, 200);
    assert.equal(res.headers['cache-control'], 'no-store');
    assert.equal(res.json.email, 'layla@example.net');
    assert.equal(res.json.name, 'Layla Noor');
    assert.deepEqual(res.json.perms, { editPositions: true, photo: false });
    assert.ok(res.json.passwordChangedAt);
    assert.equal(res.json.sessions.length, 5);
    assert.equal(res.json.sessions[0].device, 'iPhone · Safari');
    // The current (oldest) session is not among the newest five.
    assert.ok(res.json.sessions.every((s) => s.current === false));
    assert.deepEqual(Object.keys(res.json.sessions[0]).sort(), ['at', 'current', 'device']);
    assert.equal(res.json.activityUnread, 0);
    // The opaque account id is returned (device data scoping); session ids never are.
    assert.match(res.json.id, /^[A-Za-z0-9_-]{22}$/);
    assert.ok(!res.text.includes('"sid"'));
    assert.ok(!res.text.includes('scrypt'));
  });

  it('marks the current session', async () => {
    const t = await setup();
    const res = await api(t.app, 'GET', '/api/me', undefined, t.jar);
    assert.equal(res.json.sessions.length, 1);
    assert.equal(res.json.sessions[0].current, true);
  });

  it('answers 401 signed_out without a session or with a tampered cookie', async () => {
    const t = await setup();
    const none = await api(t.app, 'GET', '/api/me', undefined, new CookieJar());
    assert.equal(none.status, 401);
    assert.deepEqual(none.json, { error: 'signed_out' });
    const tampered = new CookieJar();
    const value = t.jar.get('fmc_s');
    tampered.set('fmc_s', (value[0] === 'A' ? 'B' : 'A') + value.slice(1));
    const res = await api(t.app, 'GET', '/api/me', undefined, tampered);
    assert.equal(res.status, 401);
    assert.equal(res.json.error, 'signed_out');
  });

  it('expires the session after 7 days', async () => {
    const t = await setup();
    t.clock.advance(7 * 24 * 60 * MIN);
    assert.equal((await api(t.app, 'GET', '/api/me', undefined, t.jar)).status, 401);
  });
});

describe('PATCH /api/me', () => {
  it('changes the name and the directory entry', async () => {
    const t = await setup();
    const res = await api(t.app, 'PATCH', '/api/me', { name: '  Layla   N. ' }, t.jar);
    assert.equal(res.status, 200);
    assert.deepEqual(res.json, { ok: true, name: 'Layla N.' });
    assert.equal((await getUser(t.ctx, t.user.id)).user.name, 'Layla N.');
    assert.equal((await directory.get(t.ctx)).users[0].name, 'Layla N.');
  });

  it('validates the name', async () => {
    const t = await setup();
    for (const name of ['', '   ', 'x'.repeat(61), 'Bad​Name', 42, null]) {
      const res = await api(t.app, 'PATCH', '/api/me', { name }, t.jar);
      assert.equal(res.status, 400);
      assert.deepEqual(res.json, { error: 'invalid_input', field: 'name' });
    }
    assert.equal((await api(t.app, 'PATCH', '/api/me', { name: 'x'.repeat(60) }, t.jar)).status, 200);
    assert.equal((await api(t.app, 'PATCH', '/api/me', { name: 'Ok', email: 'x@example.net' }, t.jar)).json.field, 'email');
  });

  it('needs Origin and a session', async () => {
    const t = await setup();
    assert.equal((await api(t.app, 'PATCH', '/api/me', { name: 'A' }, t.jar, { origin: null })).status, 403);
    assert.equal((await api(t.app, 'PATCH', '/api/me', { name: 'A' }, new CookieJar())).status, 401);
  });
});

describe('PUT /api/me/permissions', () => {
  it('updates the user and the directory', async () => {
    const t = await setup();
    const res = await api(t.app, 'PUT', '/api/me/permissions', { editPositions: false, photo: true }, t.jar);
    assert.equal(res.status, 200);
    assert.deepEqual(res.json, { ok: true, perms: { editPositions: false, photo: true } });
    assert.deepEqual((await getUser(t.ctx, t.user.id)).user.perms, { editPositions: false, photo: true });
    assert.deepEqual((await directory.get(t.ctx)).users[0].perms, { editPositions: false, photo: true });
    assert.deepEqual((await api(t.app, 'GET', '/api/me', undefined, t.jar)).json.perms, { editPositions: false, photo: true });
  });

  it('requires both booleans', async () => {
    const t = await setup();
    const cases = [[{ editPositions: true }, 'photo'], [{ editPositions: 'yes', photo: false }, 'editPositions'], [{ editPositions: true, photo: 1 }, 'photo']];
    for (const [body, field] of cases) {
      const res = await api(t.app, 'PUT', '/api/me/permissions', body, t.jar);
      assert.equal(res.status, 400);
      assert.equal(res.json.field, field);
    }
  });
});

describe('password change', () => {
  it('needs the current password and a code, then signs out other sessions', async () => {
    const t = await setup();
    t.clock.advance(MIN);
    const other = await signIn(t, 'layla@example.net');
    t.clock.advance(15 * MIN);

    const wrong = await api(t.app, 'POST', '/api/me/password/start', { currentPassword: 'not-my-password', newPassword: NEW_PASSWORD }, t.jar);
    assert.equal(wrong.status, 401);
    assert.equal(wrong.json.error, 'bad_password');
    assert.equal((await getUser(t.ctx, t.user.id)).user.lock.fails, 1);

    const weak = await api(t.app, 'POST', '/api/me/password/start', { currentPassword: GOOD_PASSWORD, newPassword: 'qwerty12345' }, t.jar);
    assert.equal(weak.status, 400);
    assert.equal(weak.json.error, 'weak_password');

    const start = await api(t.app, 'POST', '/api/me/password/start', { currentPassword: GOOD_PASSWORD, newPassword: NEW_PASSWORD }, t.jar);
    assert.equal(start.status, 200);
    assert.deepEqual(start.json, { ok: true, masked: 'l•••@example.net', expiresIn: 300, resendIn: 60 });
    const code = lastCode(t.mail, 'pwchange_code');

    // The password does not change before the code is confirmed.
    const before = await getUser(t.ctx, t.user.id);
    assert.ok(await t.ctx.passwords.verifyPassword(GOOD_PASSWORD, before.user.passwordHash));

    const bad = await api(t.app, 'POST', '/api/me/password/confirm', { code: wrongCode(code) }, t.jar);
    assert.equal(bad.status, 401);
    assert.deepEqual(bad.json, { error: 'bad_code', triesLeft: 4 });

    // Resend keeps the pending password.
    t.clock.advance(MIN);
    assert.equal((await api(t.app, 'POST', '/api/auth/resend', {}, t.jar)).status, 200);
    const code2 = lastCode(t.mail, 'pwchange_code');

    const ok = await api(t.app, 'POST', '/api/me/password/confirm', { code: code2 }, t.jar);
    assert.equal(ok.status, 200);
    assert.deepEqual(ok.json, { ok: true });
    assert.equal(t.mail.captured.at(-1).template, 'password_changed');

    const after = await getUser(t.ctx, t.user.id);
    assert.equal(after.user.sessionVersion, before.user.sessionVersion + 1);
    assert.equal(after.user.sessions.length, 1);
    assert.ok(await t.ctx.passwords.verifyPassword(NEW_PASSWORD, after.user.passwordHash));

    assert.equal((await api(t.app, 'GET', '/api/me', undefined, t.jar)).status, 200, 'this device stays signed in');
    const gone = await api(t.app, 'GET', '/api/me', undefined, other);
    assert.equal(gone.status, 401);
    assert.equal(gone.json.error, 'signed_out');
  });

  it('refuses a pwchange flow that belongs to another user', async () => {
    const t = await setup();
    await addUser(t.ctx, { email: 'omar@example.net', name: 'Omar' });
    const omar = await signIn(t, 'omar@example.net');
    await api(t.app, 'POST', '/api/me/password/start', { currentPassword: GOOD_PASSWORD, newPassword: NEW_PASSWORD }, t.jar);
    const code = lastCode(t.mail, 'pwchange_code');
    omar.set('fmc_f', t.jar.get('fmc_f'));
    const res = await api(t.app, 'POST', '/api/me/password/confirm', { code }, omar);
    assert.equal(res.status, 410);
    assert.equal(res.json.error, 'flow_expired');
  });

  it('refuses confirm without the flow cookie', async () => {
    const t = await setup();
    const res = await api(t.app, 'POST', '/api/me/password/confirm', { code: '123456' }, t.jar);
    assert.equal(res.status, 410);
  });

  it('counts wrong current passwords towards the lockout', async () => {
    const t = await setup();
    let res;
    for (let i = 0; i < 5; i++) {
      res = await api(t.app, 'POST', '/api/me/password/start', { currentPassword: 'nope-' + i, newPassword: NEW_PASSWORD }, t.jar);
    }
    assert.equal(res.status, 429);
    assert.equal(res.json.error, 'paused');
    const right = await api(t.app, 'POST', '/api/me/password/start', { currentPassword: GOOD_PASSWORD, newPassword: NEW_PASSWORD }, t.jar);
    assert.equal(right.status, 429);
  });
});

describe('POST /api/me/logout-all', () => {
  it('signs out every session including this one', async () => {
    const t = await setup();
    t.clock.advance(MIN);
    const other = await signIn(t, 'layla@example.net');
    const res = await api(t.app, 'POST', '/api/me/logout-all', {}, t.jar);
    assert.equal(res.status, 200);
    assert.equal(t.jar.get('fmc_s'), undefined);
    const { user } = await getUser(t.ctx, t.user.id);
    assert.equal(user.sessions.length, 0);
    assert.equal(user.sessionVersion, t.user.sessionVersion + 1);
    assert.equal((await api(t.app, 'GET', '/api/me', undefined, other)).status, 401);
  });
});

describe('activity', () => {
  async function writeActivity(t, items) {
    await t.ctx.secureStore.putJson(activityPath(t.user.id), { v: 1, items });
  }

  it('lists items newest first and counts unread ones', async () => {
    const t = await setup();
    let res = await api(t.app, 'GET', '/api/me/activity', undefined, t.jar);
    assert.deepEqual(res.json, { items: [], unread: 0 });
    // Nothing to mark: no write.
    const writes = t.store.writes;
    assert.equal((await api(t.app, 'POST', '/api/me/activity/seen', {}, t.jar)).status, 200);
    assert.equal(t.store.writes, writes);

    const at1 = new Date(t.clock.now() + MIN).toISOString();
    const at2 = new Date(t.clock.now() + 2 * MIN).toISOString();
    await writeActivity(t, [
      { at: at1, action: 'support.saved_new', templateId: null, templateName: 'Home', note: 'Moved amount', detail: 'Amount X 136.5 → 134.5', revertable: false, secret: 'dropped' },
      { at: at2, action: 'support.overwrote', templateId: null, templateName: 'Office', note: null, detail: null, revertable: true }
    ]);
    res = await api(t.app, 'GET', '/api/me/activity', undefined, t.jar);
    assert.equal(res.json.unread, 2);
    assert.deepEqual(res.json.items.map((i) => i.at), [at2, at1]);
    assert.equal(res.json.items[1].secret, undefined);
    assert.equal((await api(t.app, 'GET', '/api/me', undefined, t.jar)).json.activityUnread, 2);

    t.clock.advance(3 * MIN);
    assert.equal((await api(t.app, 'POST', '/api/me/activity/seen', {}, t.jar)).status, 200);
    assert.equal((await api(t.app, 'GET', '/api/me/activity', undefined, t.jar)).json.unread, 0);
    assert.equal((await api(t.app, 'GET', '/api/me', undefined, t.jar)).json.activityUnread, 0);
  });

  it('needs a session', async () => {
    const t = await setup();
    assert.equal((await api(t.app, 'GET', '/api/me/activity', undefined, new CookieJar())).status, 401);
    assert.equal((await api(t.app, 'POST', '/api/me/activity/seen', {}, new CookieJar())).status, 401);
  });
});
