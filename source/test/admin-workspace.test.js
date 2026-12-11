/*
 * fillmycheque - tests for the admin's own workspace (/api/admin/workspace/*)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { accountWriteAllowance, adminWriteAllowance } from '../server/http/user-limit.js';
import * as adminAccount from '../server/repo/admin-account.js';
import * as directory from '../server/repo/directory.js';
import { runDaily } from '../server/routes/cron.js';
import { monthOf } from '../server/storage/usage.js';
import { MIN, adminApi, setupAdminApp, stepUp } from './helpers/admin.js';
import { addUser, api, signIn } from './helpers/auth.js';
import { CookieJar } from './helpers/http.js';
import { createViaApi, fakeJpeg, newTemplateBody, sampleFields } from './helpers/templates.js';

const WS = '/api/admin/workspace';

async function wsMe(t, jar = t.admin.jar) {
  return api(t.app, 'GET', WS + '/me', undefined, jar);
}

async function wsCreate(t, name = 'Admin – Office') {
  const res = await adminApi(t, 'POST', WS + '/templates', newTemplateBody(name));
  assert.equal(res.status, 201, res.text);
  return res.json.template;
}

async function workspaceId(t) {
  return (await adminAccount.get(t.ctx)).account.workspaceId;
}

function storedUnder(t, prefix) {
  return [...t.store.dump().keys()].filter((p) => p.startsWith(prefix));
}

describe('admin workspace access', () => {
  it('needs an admin session: no cookie and a user cookie both answer 401', async () => {
    const t = await setupAdminApp();
    await addUser(t.ctx, { email: 'layla@example.net' });
    const userJar = await signIn(t, 'layla@example.net');
    for (const jar of [undefined, new CookieJar(), userJar]) {
      assert.equal((await api(t.app, 'GET', WS + '/me', undefined, jar)).status, 401);
      assert.equal((await api(t.app, 'GET', WS + '/templates', undefined, jar)).status, 401);
      const post = await api(t.app, 'POST', WS + '/templates', newTemplateBody(), jar);
      assert.equal(post.status, 401);
      assert.equal(post.json.error, 'signed_out');
    }
    // Nothing was created by the refused calls.
    assert.equal(await workspaceId(t), null);
  });

  it('follows the admin idle timeout and the 4-hour limit', async () => {
    const t = await setupAdminApp();
    t.clock.advance(29 * MIN);
    assert.equal((await wsMe(t)).status, 200);
    t.clock.advance(31 * MIN);
    const res = await wsMe(t);
    assert.equal(res.status, 401);
    assert.equal(t.admin.jar.get('fmc_a'), undefined);

    const t2 = await setupAdminApp();
    for (let elapsed = 0; elapsed < 4 * 60 - 25; elapsed += 25) {
      t2.clock.advance(25 * MIN);
      assert.equal((await wsMe(t2)).status, 200);
    }
    t2.clock.advance(25 * MIN);
    assert.equal((await wsMe(t2)).status, 401);
  });

  it('refuses writes from another origin', async () => {
    const t = await setupAdminApp();
    for (const origin of [null, 'https://evil.example']) {
      const res = await api(t.app, 'POST', WS + '/templates', newTemplateBody(), t.admin.jar, { origin });
      assert.equal(res.status, 403);
      assert.equal(res.json.error, 'bad_origin');
    }
  });

  it('ends with the admin session when the admin logs out everywhere', async () => {
    const t = await setupAdminApp();
    assert.equal((await wsMe(t)).status, 200);
    const copy = new CookieJar();
    copy.set('fmc_a', t.admin.jar.get('fmc_a'));
    assert.equal((await adminApi(t, 'POST', '/api/admin/logout', {})).status, 200);
    assert.equal((await wsMe(t, copy)).status, 401);
  });
});

describe('admin workspace id', () => {
  it('is created once on first use and kept afterwards', async () => {
    const t = await setupAdminApp();
    assert.equal(await workspaceId(t), null);
    const first = await wsMe(t);
    assert.equal(first.status, 200, first.text);
    const id = await workspaceId(t);
    assert.match(id, /^[A-Za-z0-9_-]{22}$/);
    assert.equal(first.json.id, id);
    assert.equal(first.json.workspace, true);
    assert.deepEqual(first.json.perms, { editPositions: true, photo: true });
    assert.ok(first.json.sessionEndsAt && first.json.idleEndsAt);
    const writes = t.store.writes;
    const second = await wsMe(t);
    assert.equal(second.json.id, id);
    assert.equal(t.store.writes, writes, 'no write once the id exists');
  });

  it('gives the same id to two parallel first calls', async () => {
    const t = await setupAdminApp();
    const [a, b] = await Promise.all([wsMe(t), adminApi(t, 'GET', WS + '/templates')]);
    assert.equal(a.status, 200, a.text);
    assert.equal(b.status, 200, b.text);
    const id = await workspaceId(t);
    assert.equal(a.json.id, id);
    await wsCreate(t);
    assert.ok(storedUnder(t, 'templates/' + id + '/').length > 0);
  });

  it('survives other admin record changes (name, sign-in)', async () => {
    const t = await setupAdminApp();
    const id = (await wsMe(t)).json.id;
    assert.equal((await adminApi(t, 'PATCH', '/api/admin/me', { name: 'Owner' })).status, 200);
    assert.equal(await workspaceId(t), id);
  });
});

describe('admin workspace templates and photos', () => {
  it('creates, lists, saves, deletes and keeps photos under its own folder', async () => {
    const t = await setupAdminApp();
    const tpl = await wsCreate(t);
    const id = await workspaceId(t);
    assert.ok(storedUnder(t, 'templates/' + id + '/').includes('templates/' + id + '/' + tpl.id + '.enc'));

    const list = await adminApi(t, 'GET', WS + '/templates');
    assert.deepEqual(list.json.items.map((i) => i.name), ['Admin – Office']);

    const fields = sampleFields();
    fields.date.x = 121;
    const saved = await adminApi(t, 'PUT', WS + '/templates/' + tpl.id, { baseRev: 1, fields, nudge: { x: 0, y: 0 } });
    assert.equal(saved.status, 200, saved.text);
    assert.equal(saved.json.template.rev, 2);
    assert.equal(saved.json.template.updatedBy, 'user');
    assert.equal(saved.json.template.origin, null);

    const data = fakeJpeg(200).toString('base64');
    const put = await adminApi(t, 'PUT', WS + '/templates/' + tpl.id + '/photo', { data });
    assert.equal(put.status, 200, put.text);
    assert.ok(storedUnder(t, 'photos/' + id + '/').length === 1);
    const got = await adminApi(t, 'GET', WS + '/templates/' + tpl.id + '/photo');
    assert.equal(got.json.data, data);
    assert.equal((await adminApi(t, 'DELETE', WS + '/templates/' + tpl.id + '/photo')).status, 200);
    assert.equal(storedUnder(t, 'photos/' + id + '/').length, 0);

    assert.equal((await adminApi(t, 'DELETE', WS + '/templates/' + tpl.id)).status, 200);
    assert.deepEqual((await adminApi(t, 'GET', WS + '/templates')).json.items, []);
  });

  it('saves the cheque and marks a workspace template ready', async () => {
    const t = await setupAdminApp();
    const tpl = await wsCreate(t);
    assert.equal(tpl.ready, false);
    const cheque = { bank: 'other', w: 180, h: 85, place: 'left' };
    let res = await adminApi(t, 'PUT', WS + '/templates/' + tpl.id, { baseRev: 1, fields: sampleFields(), nudge: { x: 0, y: 0 }, cheque });
    assert.equal(res.status, 200, res.text);
    assert.deepEqual(res.json.template.cheque, cheque);
    res = await adminApi(t, 'POST', WS + '/templates/' + tpl.id + '/ready', {});
    assert.equal(res.status, 200, res.text);
    res = await adminApi(t, 'GET', WS + '/templates/' + tpl.id);
    assert.equal(res.json.template.ready, true);
    const stale = await api(t.app, 'GET', WS + '/templates/' + tpl.id, undefined, t.admin.jar, { layout: false });
    assert.equal(stale.status, 409);
    assert.equal(stale.json.error, 'reload_required');
  });

  it('has no revert or ack routes and refuses unknown fields', async () => {
    const t = await setupAdminApp();
    const tpl = await wsCreate(t);
    assert.equal((await adminApi(t, 'POST', WS + '/templates/' + tpl.id + '/revert', {})).status, 404);
    assert.equal((await adminApi(t, 'POST', WS + '/templates/' + tpl.id + '/ack', {})).status, 404);
    const bad = await adminApi(t, 'POST', WS + '/templates', { ...newTemplateBody('X'), payee: 'Someone' });
    assert.equal(bad.status, 400);
  });

  it('is not a user: no directory entry and no place under MAX_USERS', async () => {
    const t = await setupAdminApp({ env: { MAX_USERS: '1' } });
    await wsCreate(t);
    const id = await workspaceId(t);
    const dir = await directory.get(t.ctx);
    assert.equal(dir.users.length, 0);
    assert.equal(storedUnder(t, 'users/').length, 0);
    const list = await adminApi(t, 'GET', '/api/admin/users');
    assert.ok(!JSON.stringify(list.json).includes(id));
    const invite = await adminApi(t, 'POST', '/api/admin/users/invite', { email: 'one@example.net', name: 'One' });
    assert.equal(invite.status, 200, invite.text);
  });

  it('keeps users and the workspace apart', async () => {
    const t = await setupAdminApp();
    const user = await addUser(t.ctx, { email: 'layla@example.net' });
    const jar = await signIn(t, 'layla@example.net');
    const userTpl = await createViaApi({ ...t, jar }, 'Home');
    const wsTpl = await wsCreate(t);
    // A user cannot reach a workspace template, nor the workspace a user's.
    assert.equal((await api(t.app, 'GET', '/api/templates/' + wsTpl.id, undefined, jar)).status, 404);
    assert.equal((await api(t.app, 'DELETE', '/api/templates/' + wsTpl.id, undefined, jar)).status, 404);
    assert.equal((await adminApi(t, 'GET', WS + '/templates/' + userTpl.id)).status, 404);
    assert.deepEqual((await api(t.app, 'GET', '/api/templates', undefined, jar)).json.items.map((i) => i.name), ['Home']);
    assert.deepEqual((await adminApi(t, 'GET', WS + '/templates')).json.items.map((i) => i.name), ['Admin – Office']);
    // The user's directory count is untouched by workspace work.
    const entry = (await directory.get(t.ctx)).users.find((e) => e.id === user.id);
    assert.equal(entry.templates, 1);
  });
});

describe('admin workspace and support mode', () => {
  it('cannot open the workspace in support mode', async () => {
    const t = await setupAdminApp();
    const tpl = await wsCreate(t);
    const id = await workspaceId(t);
    await stepUp(t);
    assert.equal((await adminApi(t, 'POST', '/api/admin/support/' + id + '/start', {})).status, 404);
    assert.equal((await adminApi(t, 'GET', '/api/admin/support/' + id + '/templates/' + tpl.id)).status, 404);
    assert.equal((await adminApi(t, 'POST', '/api/admin/users/' + id + '/block', {})).status, 404);
  });

  it('leaves support mode open while the workspace is used', async () => {
    const t = await setupAdminApp();
    const user = await addUser(t.ctx, { email: 'layla@example.net' });
    const jar = await signIn(t, 'layla@example.net');
    const userTpl = await createViaApi({ ...t, jar }, 'Home');
    await stepUp(t);
    assert.equal((await adminApi(t, 'POST', '/api/admin/support/' + user.id + '/start', {})).status, 200);
    await wsCreate(t);
    assert.equal((await adminApi(t, 'GET', WS + '/templates')).status, 200);
    const me = await adminApi(t, 'GET', '/api/admin/me');
    assert.deepEqual(me.json.support, { uid: user.id });
    const view = await adminApi(t, 'GET', '/api/admin/support/' + user.id + '/templates/' + userTpl.id);
    assert.equal(view.status, 200, view.text);
    // Support views never show workspace templates.
    assert.equal(view.json.template.name, 'Home');
  });
});

describe('admin workspace write allowance', () => {
  it("uses one user's share, counted apart from support work", async () => {
    const t = await setupAdminApp({ env: { MAX_USERS: '5' } });
    const res = await adminApi(t, 'POST', WS + '/templates', newTemplateBody());
    assert.equal(res.status, 201);
    const [used, limit] = String(res.headers['x-write-allowance']).split('/').map(Number);
    assert.equal(limit, accountWriteAllowance(5));
    assert.ok(limit < adminWriteAllowance());
    assert.ok(used > 0);
    const month = monthOf(t.clock.now());
    assert.equal(await t.ctx.usage.getAccountWrites(month, 'ws'), used);
    assert.equal(await t.ctx.usage.getAccountWrites(month, 'admin'), 0);
    const me = await wsMe(t);
    assert.deepEqual({ used: me.json.saveAllowance.used, limit: me.json.saveAllowance.limit }, { used, limit });
  });
});

describe('daily job and the workspace', () => {
  it('keeps workspace files while removing real orphans', async () => {
    const t = await setupAdminApp();
    const tpl = await wsCreate(t);
    const id = await workspaceId(t);
    const orphanUser = await addUser(t.ctx, { email: 'gone@example.net' });
    const orphanJar = await signIn(t, 'gone@example.net');
    await createViaApi({ ...t, jar: orphanJar }, 'Left behind');
    await t.store.delete('users/' + orphanUser.id + '.enc');

    const out = await runDaily(t.ctx);
    assert.equal(out.ok, true);
    assert.ok(out.purged.orphans >= 2, 'the deleted account\'s files went');
    assert.equal(out.purged.prev, 0);
    assert.ok(storedUnder(t, 'templates/' + id + '/').includes('templates/' + id + '/' + tpl.id + '.enc'));
    assert.equal(storedUnder(t, 'templates/' + orphanUser.id + '/').length, 0);
    assert.equal((await directory.get(t.ctx)).users.some((e) => e.id === id), false);
  });

  it('deletes nothing when the admin record cannot be read', async () => {
    const t = await setupAdminApp();
    await wsCreate(t);
    const id = await workspaceId(t);
    const read = t.store.read;
    t.store.read = (p) => (p === adminAccount.ADMIN_ACCOUNT_PATH ? Promise.reject(new Error('down')) : read(p));
    const out = await runDaily(t.ctx);
    t.store.read = read;
    assert.equal(out.partial, true);
    assert.equal(out.purged.orphans, 0);
    assert.ok(storedUnder(t, 'templates/' + id + '/').length > 0);
  });
});
