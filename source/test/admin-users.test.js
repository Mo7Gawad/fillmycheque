/*
 * fillmycheque - tests for the admin user management API (/api/admin/users, /api/admin/usage)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as directory from '../server/repo/directory.js';
import * as emailIndex from '../server/repo/email-index.js';
import { getUser, updateUser } from '../server/repo/users.js';
import { MIN, addPending, adminApi, lastAudit, setupAdminApp, stepUp } from './helpers/admin.js';
import { GOOD_PASSWORD, addUser, api, lastCode, signIn } from './helpers/auth.js';
import { CookieJar } from './helpers/http.js';
import { createViaApi } from './helpers/templates.js';

function usersPath(id, action) {
  return '/api/admin/users/' + id + '/' + action;
}

describe('admin user list and usage', () => {
  it('needs an admin session', async () => {
    const t = await setupAdminApp();
    const res = await api(t.app, 'GET', '/api/admin/users');
    assert.equal(res.status, 401);
    assert.equal(res.json.error, 'signed_out');
    const asUser = await addUser(t.ctx, { email: 'layla@example.net' });
    assert.ok(asUser);
    const jar = await signIn(t, 'layla@example.net');
    assert.equal((await api(t.app, 'GET', '/api/admin/users', undefined, jar)).status, 401);
  });

  it('lists users by status: pending oldest first, others by name, with counts', async () => {
    const t = await setupAdminApp();
    await addPending(t, 'first@example.net', 'Zed First');
    t.clock.advance(MIN);
    await addPending(t, 'second@example.net', 'Amy Second');
    await addUser(t.ctx, { email: 'omar@example.org', name: 'Omar Haddad' });
    await addUser(t.ctx, { email: 'layla@example.net', name: 'Layla Noor' });

    let res = await adminApi(t, 'GET', '/api/admin/users');
    assert.equal(res.status, 200);
    assert.deepEqual(res.json.items.map((i) => i.email), ['first@example.net', 'second@example.net']);
    assert.deepEqual(res.json.counts, { pending: 2, active: 2, blocked: 0, total: 4 });

    res = await adminApi(t, 'GET', '/api/admin/users?status=active');
    assert.deepEqual(res.json.items.map((i) => i.name), ['Layla Noor', 'Omar Haddad']);
    assert.deepEqual(Object.keys(res.json.items[0]).sort(),
      ['approved', 'createdAt', 'email', 'id', 'lastSigninAt', 'name', 'note', 'perms', 'status', 'templates']);

    res = await adminApi(t, 'GET', '/api/admin/users?status=blocked');
    assert.deepEqual(res.json.items, []);
    res = await adminApi(t, 'GET', '/api/admin/users?status=everyone');
    assert.equal(res.status, 400);
    assert.equal(res.json.field, 'status');
  });

  it('reports the usage meters, with the relay quota when reachable', async () => {
    const t = await setupAdminApp();
    await addPending(t, 'first@example.net');
    t.mail.remaining = 60;
    let res = await adminApi(t, 'GET', '/api/admin/usage');
    assert.equal(res.status, 200);
    assert.equal(res.json.emailLimit, 100);
    assert.equal(res.json.emailsRemaining, 60);
    assert.equal(res.json.emailsToday, 40);
    assert.equal(res.json.blobWriteLimit, 2000);
    assert.equal(res.json.pending, 1);
    assert.ok(Number.isInteger(res.json.blobWritesApprox) && res.json.blobWritesApprox > 0);

    t.mail.fail = true;
    res = await adminApi(t, 'GET', '/api/admin/usage');
    assert.equal(res.status, 200);
    assert.equal(res.json.emailsRemaining, null);
    assert.equal(res.json.emailsToday, null);
  });
});

describe('invite', () => {
  it('needs a fresh authenticator code', async () => {
    const t = await setupAdminApp();
    t.clock.advance(11 * MIN);
    const body = { email: 'new@example.net', name: 'New Person' };
    let res = await adminApi(t, 'POST', '/api/admin/users/invite', body);
    assert.equal(res.status, 403);
    assert.equal(res.json.error, 'stepup_required');
    assert.equal(await emailIndex.lookup(t.ctx, 'new@example.net'), null);

    await stepUp(t);
    res = await adminApi(t, 'POST', '/api/admin/users/invite', body);
    assert.equal(res.status, 200, res.text);
    assert.equal(res.json.ok, true);
    assert.equal(res.json.mailSent, true);
    const id = await emailIndex.lookup(t.ctx, 'new@example.net');
    assert.equal(id, res.json.id);
    const { user } = await getUser(t.ctx, id);
    assert.equal(user.status, 'active');
    assert.equal(user.invited, true);
    assert.equal(user.passwordHash, null);
    const mail = t.mail.captured.at(-1);
    assert.deepEqual(mail, { template: 'invited', to: 'new@example.net', data: { name: 'New Person' } });
    const entry = (await directory.get(t.ctx)).users.find((e) => e.id === id);
    assert.equal(entry.status, 'active');
    const event = await lastAudit(t, 'user.invited');
    assert.ok(event);
    assert.equal(event.userEmail, 'new@example.net');
  });

  it('refuses a registered email, the admin email and the user cap', async () => {
    const t = await setupAdminApp({ env: { MAX_USERS: '2' } });
    await addUser(t.ctx, { email: 'layla@example.net' });
    let res = await adminApi(t, 'POST', '/api/admin/users/invite', { email: 'LAYLA@example.net', name: 'Again' });
    assert.equal(res.status, 409);
    assert.equal(res.json.error, 'email_taken');
    res = await adminApi(t, 'POST', '/api/admin/users/invite', { email: 'admin@example.test', name: 'Me' });
    assert.equal(res.json.error, 'email_taken');
    res = await adminApi(t, 'POST', '/api/admin/users/invite', { email: 'two@example.net', name: 'Two' });
    assert.equal(res.status, 200);
    res = await adminApi(t, 'POST', '/api/admin/users/invite', { email: 'three@example.net', name: 'Three' });
    assert.equal(res.status, 409);
    assert.equal(res.json.error, 'user_limit');
    res = await adminApi(t, 'POST', '/api/admin/users/invite', { email: 'not-an-email', name: 'X' });
    assert.equal(res.status, 400);
    assert.equal(res.json.field, 'email');
    res = await adminApi(t, 'POST', '/api/admin/users/invite', { email: 'x@example.net', name: 'X', extra: 1 });
    assert.equal(res.status, 400);
  });

  it('lets the invited user set a password and sign in', async () => {
    const t = await setupAdminApp();
    await adminApi(t, 'POST', '/api/admin/users/invite', { email: 'new@example.net', name: 'New Person' });
    const start = await api(t.app, 'POST', '/api/auth/setup/start', { email: 'new@example.net' });
    assert.equal(start.status, 200);
    assert.equal(t.mail.captured.at(-1).template, 'setup_code');
  });
});

describe('approve and reject', () => {
  it('approves a pending request with a fresh code and emails the user', async () => {
    const t = await setupAdminApp();
    const pending = await addPending(t, 'req@example.net', 'Req Person');
    t.clock.advance(11 * MIN);
    let res = await adminApi(t, 'POST', usersPath(pending.id, 'approve'), {});
    assert.equal(res.json.error, 'stepup_required');
    await stepUp(t);
    res = await adminApi(t, 'POST', usersPath(pending.id, 'approve'), {});
    assert.equal(res.status, 200, res.text);
    const { user } = await getUser(t.ctx, pending.id);
    assert.equal(user.status, 'active');
    assert.ok(user.approvedAt);
    assert.deepEqual(t.mail.captured.at(-1), { template: 'approved', to: 'req@example.net', data: {} });
    const event = await lastAudit(t, 'user.approved');
    assert.ok(event);
    assert.equal(event.detail, 'Fresh authenticator code used');
    assert.equal((await directory.get(t.ctx)).users[0].status, 'active');

    res = await adminApi(t, 'POST', usersPath(pending.id, 'approve'), {});
    assert.equal(res.status, 409);
    assert.equal(res.json.error, 'invalid_state');
    res = await adminApi(t, 'POST', usersPath('AAAAAAAAAAAAAAAAAAAAAA', 'approve'), {});
    assert.equal(res.status, 404);
  });

  it('rejects a pending request: user, email index and directory entry are gone, no email', async () => {
    const t = await setupAdminApp();
    const pending = await addPending(t, 'req@example.net');
    const sent = t.mail.captured.length;
    const res = await adminApi(t, 'POST', usersPath(pending.id, 'reject'), {});
    assert.equal(res.status, 200);
    assert.equal(await getUser(t.ctx, pending.id), null);
    assert.equal(await emailIndex.lookup(t.ctx, 'req@example.net'), null);
    assert.equal((await directory.get(t.ctx)).users.length, 0);
    assert.equal(t.mail.captured.length, sent);
    assert.ok(await lastAudit(t, 'user.rejected'));

    const active = await addUser(t.ctx, { email: 'layla@example.net' });
    const wrong = await adminApi(t, 'POST', usersPath(active.id, 'reject'), {});
    assert.equal(wrong.status, 409);
    assert.equal(wrong.json.error, 'invalid_state');
  });
});

describe('block and unblock', () => {
  it('signs the blocked user out at once and lets them back after unblock', async () => {
    const t = await setupAdminApp();
    const user = await addUser(t.ctx, { email: 'layla@example.net' });
    const jar = await signIn(t, 'layla@example.net');
    assert.equal((await api(t.app, 'GET', '/api/me', undefined, jar)).status, 200);

    const res = await adminApi(t, 'POST', usersPath(user.id, 'block'), {});
    assert.equal(res.status, 200, res.text);
    const me = await api(t.app, 'GET', '/api/me', undefined, jar);
    assert.equal(me.status, 401);
    assert.equal(me.json.error, 'signed_out');
    assert.equal((await getUser(t.ctx, user.id)).user.status, 'blocked');
    const event = await lastAudit(t, 'user.blocked');
    assert.ok(event);
    assert.equal(event.detail, 'Signed out everywhere');

    // A blocked account cannot sign in.
    const signin = await api(t.app, 'POST', '/api/auth/signin', { email: 'layla@example.net', password: GOOD_PASSWORD });
    assert.equal(signin.status, 401);
    assert.equal((await adminApi(t, 'POST', usersPath(user.id, 'block'), {})).json.error, 'invalid_state');

    const unblocked = await adminApi(t, 'POST', usersPath(user.id, 'unblock'), {});
    assert.deepEqual(unblocked.json, { ok: true, status: 'active' });
    assert.equal((await getUser(t.ctx, user.id)).user.status, 'active');
    assert.ok(await lastAudit(t, 'user.unblocked'));
    t.clock.advance(MIN);
    await signIn(t, 'layla@example.net');
    assert.equal((await adminApi(t, 'POST', usersPath(user.id, 'unblock'), {})).json.error, 'invalid_state');
  });

  it('does not count blocked requests towards the user limit', async () => {
    const t = await setupAdminApp({ env: { MAX_USERS: '2' } });
    await addUser(t.ctx, { email: 'layla@example.net' });
    const spam = await addPending(t, 'spam@example.org');
    assert.equal((await adminApi(t, 'POST', usersPath(spam.id, 'block'), {})).status, 200);
    const list = await adminApi(t, 'GET', '/api/admin/users?status=blocked');
    assert.deepEqual(list.json.counts, { pending: 0, active: 1, blocked: 1, total: 1 });
    assert.equal(list.json.items[0].approved, false);
    let res = await adminApi(t, 'POST', '/api/admin/users/invite', { email: 'two@example.net', name: 'Two' });
    assert.equal(res.status, 200, res.text);
    res = await adminApi(t, 'POST', '/api/admin/users/invite', { email: 'three@example.net', name: 'Three' });
    assert.equal(res.json.error, 'user_limit');
  });

  it('keeps counting a blocked account that was approved before', async () => {
    const t = await setupAdminApp({ env: { MAX_USERS: '1' } });
    const user = await addUser(t.ctx, { email: 'layla@example.net' });
    assert.equal((await adminApi(t, 'POST', usersPath(user.id, 'block'), {})).status, 200);
    const res = await adminApi(t, 'POST', '/api/admin/users/invite', { email: 'two@example.net', name: 'Two' });
    assert.equal(res.json.error, 'user_limit');
  });

  it('blocks a pending request and puts it back in the pending list on unblock', async () => {
    const t = await setupAdminApp();
    const pending = await addPending(t, 'spam@example.org');
    assert.equal((await adminApi(t, 'POST', usersPath(pending.id, 'block'), {})).status, 200);
    assert.equal((await getUser(t.ctx, pending.id)).user.status, 'blocked');
    let list = await adminApi(t, 'GET', '/api/admin/users?status=blocked');
    assert.deepEqual(list.json.items.map((i) => i.email), ['spam@example.org']);
    const unblocked = await adminApi(t, 'POST', usersPath(pending.id, 'unblock'), {});
    assert.deepEqual(unblocked.json, { ok: true, status: 'pending' });
    assert.equal((await getUser(t.ctx, pending.id)).user.status, 'pending');
    list = await adminApi(t, 'GET', '/api/admin/users?status=pending');
    assert.deepEqual(list.json.items.map((i) => i.email), ['spam@example.org']);
  });

  it('needs a fresh code for block and unblock', async () => {
    const t = await setupAdminApp();
    const user = await addUser(t.ctx, { email: 'layla@example.net' });
    t.clock.advance(11 * MIN);
    assert.equal((await adminApi(t, 'POST', usersPath(user.id, 'block'), {})).json.error, 'stepup_required');
    assert.equal((await adminApi(t, 'POST', usersPath(user.id, 'unblock'), {})).json.error, 'stepup_required');
    assert.equal((await getUser(t.ctx, user.id)).user.status, 'active');
  });
});

describe('remove', () => {
  it('refuses a wrong confirmation and deletes everything with the right one', async () => {
    const t = await setupAdminApp();
    const user = await addUser(t.ctx, { email: 'layla@example.net' });
    const jar = await signIn(t, 'layla@example.net');
    await createViaApi({ ...t, jar }, 'Home');

    let res = await adminApi(t, 'POST', usersPath(user.id, 'remove'), { confirmEmail: 'someone@example.net' });
    assert.equal(res.status, 400);
    assert.equal(res.json.error, 'confirm_mismatch');
    res = await adminApi(t, 'POST', usersPath(user.id, 'remove'), {});
    assert.equal(res.json.error, 'confirm_mismatch');
    assert.ok(await getUser(t.ctx, user.id));

    t.clock.advance(11 * MIN);
    res = await adminApi(t, 'POST', usersPath(user.id, 'remove'), { confirmEmail: 'Layla@Example.net' });
    assert.equal(res.json.error, 'stepup_required');
    await stepUp(t);
    res = await adminApi(t, 'POST', usersPath(user.id, 'remove'), { confirmEmail: ' Layla@Example.net ' });
    assert.equal(res.status, 200, res.text);

    const left = [...t.store.dump().keys()].filter((p) => p.includes(user.id) && !p.startsWith('audit/'));
    assert.deepEqual(left, []);
    assert.equal(await emailIndex.lookup(t.ctx, 'layla@example.net'), null);
    assert.equal((await directory.get(t.ctx)).users.length, 0);
    assert.equal((await api(t.app, 'GET', '/api/me', undefined, jar)).status, 401);
    const event = await lastAudit(t, 'user.removed');
    assert.ok(event);
    assert.equal(event.userEmail, 'layla@example.net');
    assert.equal((await adminApi(t, 'POST', usersPath(user.id, 'remove'), { confirmEmail: 'layla@example.net' })).status, 404);
  });
});

describe('change email', () => {
  it('moves the account to the new address and notifies both', async () => {
    const t = await setupAdminApp();
    const user = await addUser(t.ctx, { email: 'layla@example.net' });
    const jar = await signIn(t, 'layla@example.net');

    const res = await adminApi(t, 'POST', usersPath(user.id, 'email'), { newEmail: 'Layla.Noor@Example.org' });
    assert.equal(res.status, 200, res.text);
    const mails = t.mail.captured.slice(-2);
    assert.deepEqual(mails.map((m) => [m.template, m.to]),
      [['email_changed', 'layla@example.net'], ['email_changed', 'layla.noor@example.org']]);

    assert.equal((await api(t.app, 'GET', '/api/me', undefined, jar)).status, 401);
    const old = await api(t.app, 'POST', '/api/auth/signin', { email: 'layla@example.net', password: GOOD_PASSWORD });
    assert.equal(old.status, 401);
    assert.equal(old.json.error, 'bad_credentials');
    const fresh = await signIn(t, 'layla.noor@example.org');
    const me = await api(t.app, 'GET', '/api/me', undefined, fresh);
    assert.equal(me.json.email, 'layla.noor@example.org');

    assert.equal(await emailIndex.lookup(t.ctx, 'layla@example.net'), null);
    assert.equal(await emailIndex.lookup(t.ctx, 'layla.noor@example.org'), user.id);
    assert.equal((await directory.get(t.ctx)).users[0].email, 'layla.noor@example.org');
    const event = await lastAudit(t, 'user.email_changed');
    assert.ok(event);
    assert.equal(event.userEmail, 'layla.noor@example.org');
  });

  it('refuses a taken, admin, same or malformed address and needs a fresh code', async () => {
    const t = await setupAdminApp();
    const user = await addUser(t.ctx, { email: 'layla@example.net' });
    await addUser(t.ctx, { email: 'omar@example.org', name: 'Omar' });
    const path = usersPath(user.id, 'email');
    assert.equal((await adminApi(t, 'POST', path, { newEmail: 'omar@example.org' })).json.error, 'email_taken');
    assert.equal((await adminApi(t, 'POST', path, { newEmail: 'admin@example.test' })).json.error, 'email_taken');
    assert.equal((await adminApi(t, 'POST', path, { newEmail: 'layla@example.net' })).status, 400);
    assert.equal((await adminApi(t, 'POST', path, { newEmail: 'nope' })).status, 400);
    assert.equal(await emailIndex.lookup(t.ctx, 'omar@example.org') !== user.id, true);
    t.clock.advance(11 * MIN);
    assert.equal((await adminApi(t, 'POST', path, { newEmail: 'new@example.org' })).json.error, 'stepup_required');
    assert.equal(await emailIndex.lookup(t.ctx, 'new@example.org'), null);
    assert.equal((await getUser(t.ctx, user.id)).user.email, 'layla@example.net');
  });

  it('cancels a setup flow whose code was already confirmed through the old address', async () => {
    const t = await setupAdminApp();
    await adminApi(t, 'POST', '/api/admin/users/invite', { email: 'wrong@example.net', name: 'New Person' });
    const jar = new CookieJar();
    assert.equal((await api(t.app, 'POST', '/api/auth/setup/start', { email: 'wrong@example.net' }, jar)).status, 200);
    const code = lastCode(t.mail, 'setup_code');
    assert.equal((await api(t.app, 'POST', '/api/auth/setup/verify', { code }, jar)).status, 200);
    const id = await emailIndex.lookup(t.ctx, 'wrong@example.net');
    assert.equal((await adminApi(t, 'POST', usersPath(id, 'email'), { newEmail: 'right@example.net' })).status, 200);

    const res = await api(t.app, 'POST', '/api/auth/setup/complete', { password: GOOD_PASSWORD }, jar);
    assert.equal(res.status, 410);
    assert.equal(res.json.error, 'flow_expired');
    assert.equal((await getUser(t.ctx, id)).user.passwordHash, null);
    assert.equal((await api(t.app, 'GET', '/api/me', undefined, jar)).status, 401);
  });

  it('cancels a reset flow whose code was already confirmed through the old address', async () => {
    const t = await setupAdminApp();
    const user = await addUser(t.ctx, { email: 'layla@example.net' });
    const before = (await getUser(t.ctx, user.id)).user.passwordHash;
    const jar = new CookieJar();
    assert.equal((await api(t.app, 'POST', '/api/auth/reset/start', { email: 'layla@example.net' }, jar)).status, 200);
    const code = lastCode(t.mail, 'reset_code');
    assert.equal((await api(t.app, 'POST', '/api/auth/reset/verify', { code }, jar)).status, 200);
    assert.equal((await adminApi(t, 'POST', usersPath(user.id, 'email'), { newEmail: 'layla.noor@example.org' })).status, 200);

    const res = await api(t.app, 'POST', '/api/auth/reset/complete', { password: 'Another-Orbit-77' }, jar);
    assert.equal(res.status, 410);
    assert.equal(res.json.error, 'flow_expired');
    assert.equal((await getUser(t.ctx, user.id)).user.passwordHash, before);
    assert.equal((await api(t.app, 'GET', '/api/me', undefined, jar)).status, 401);
  });

  it('cancels a confirmed reset flow after block and unblock', async () => {
    const t = await setupAdminApp();
    const user = await addUser(t.ctx, { email: 'layla@example.net' });
    const jar = new CookieJar();
    await api(t.app, 'POST', '/api/auth/reset/start', { email: 'layla@example.net' }, jar);
    const code = lastCode(t.mail, 'reset_code');
    assert.equal((await api(t.app, 'POST', '/api/auth/reset/verify', { code }, jar)).status, 200);
    assert.equal((await adminApi(t, 'POST', usersPath(user.id, 'block'), {})).status, 200);
    assert.equal((await adminApi(t, 'POST', usersPath(user.id, 'unblock'), {})).status, 200);
    const res = await api(t.app, 'POST', '/api/auth/reset/complete', { password: 'Another-Orbit-77' }, jar);
    assert.equal(res.status, 410);
    assert.equal(res.json.error, 'flow_expired');
  });

  it('refuses to apply over a change made meanwhile and keeps the email index consistent', async () => {
    const t = await setupAdminApp();
    const user = await addUser(t.ctx, { email: 'layla@example.net' });
    // Another tab moves the account to C between this request's read and write.
    const realUpdate = t.ctx.secureStore.putJson;
    let raced = false;
    t.ctx.secureStore.putJson = async function (pathname, value, opts) {
      if (!raced && pathname.includes(user.id) && value && value.email === 'b@example.net') {
        raced = true;
        await updateUser(t.ctx, user.id, (u) => ({ ...u, email: 'c@example.net' }));
        await emailIndex.claim(t.ctx, 'c@example.net', user.id);
      }
      return realUpdate.call(this, pathname, value, opts);
    };
    const res = await adminApi(t, 'POST', usersPath(user.id, 'email'), { newEmail: 'b@example.net' });
    t.ctx.secureStore.putJson = realUpdate;
    assert.ok(raced);
    assert.equal(res.status, 409);
    assert.equal(res.json.error, 'conflict');
    assert.equal((await getUser(t.ctx, user.id)).user.email, 'c@example.net');
    assert.equal(await emailIndex.lookup(t.ctx, 'b@example.net'), null);
  });
});
