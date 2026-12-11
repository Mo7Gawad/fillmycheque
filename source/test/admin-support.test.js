/*
 * fillmycheque - tests for admin support mode (/api/admin/support/*)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { LIMITS } from '../public/js/shared/limits.js';
import * as templates from '../server/repo/templates.js';
import { nextVersionName, supportDetail } from '../server/routes/admin-support.js';
import { monthOf, usagePath } from '../server/storage/usage.js';
import { accountWriteAllowance, adminWriteAllowance } from '../server/http/user-limit.js';
import { MIN, addPending, adminApi, auditEvents, lastAudit, setupAdminApp, stepUp } from './helpers/admin.js';
import { addUser, api, signIn } from './helpers/auth.js';
import { CookieJar } from './helpers/http.js';
import { newId } from '../server/crypto/ids.js';
import { createViaApi, fakeJpeg, legacyFields, sampleFields, standardCheque } from './helpers/templates.js';

/** Admin app with Layla signed in and one template "Home". */
async function setup(options) {
  const t = await setupAdminApp(options);
  const user = await addUser(t.ctx, { email: 'layla@example.net' });
  const jar = await signIn(t, 'layla@example.net');
  const tpl = await createViaApi({ ...t, jar }, 'Home');
  return { ...t, user, jar, tpl };
}

function base(t) {
  return '/api/admin/support/' + t.user.id;
}

function tplPath(t, id = t.tpl.id) {
  return base(t) + '/templates/' + id;
}

async function startSupport(t) {
  const res = await adminApi(t, 'POST', base(t) + '/start', {});
  assert.equal(res.status, 200, res.text);
  return res;
}

function moved() {
  const fields = sampleFields();
  fields.figures.x = 134.5;
  return fields;
}

function saveBody(extra = {}) {
  return { mode: 'new', baseRev: 1, fields: moved(), nudge: { x: 0, y: 0 }, ...extra };
}

async function setPerms(t, perms) {
  const res = await api(t.app, 'PUT', '/api/me/permissions', perms, t.jar);
  assert.equal(res.status, 200, res.text);
}

async function userActivity(t) {
  return (await api(t.app, 'GET', '/api/me/activity', undefined, t.jar)).json.items;
}

function supportMails(t) {
  return t.mail.captured.filter((m) => m.template === 'support_change');
}

describe('support mode: start and end', () => {
  it('needs a fresh code to start and returns the user and template list', async () => {
    const t = await setup();
    t.clock.advance(11 * MIN);
    let res = await adminApi(t, 'POST', base(t) + '/start', {});
    assert.equal(res.status, 403);
    assert.equal(res.json.error, 'stepup_required');
    assert.equal((await adminApi(t, 'GET', tplPath(t))).json.error, 'support_not_started');

    await stepUp(t);
    res = await startSupport(t);
    assert.deepEqual(res.json.user, {
      id: t.user.id, email: 'layla@example.net', name: 'Layla Noor', status: 'active', perms: { editPositions: true, photo: false }
    });
    assert.deepEqual(res.json.items.map((i) => i.name), ['Home']);
    const event = await lastAudit(t, 'support.started');
    assert.equal(event.userEmail, 'layla@example.net');
    assert.ok((await userActivity(t)).some((i) => i.action === 'support.started'));
  });

  it('refuses support routes before start, for another user, and after end', async () => {
    const t = await setup();
    const omar = await addUser(t.ctx, { email: 'omar@example.org', name: 'Omar' });
    const omarJar = await signIn(t, 'omar@example.org');
    const omarTpl = await createViaApi({ ...t, jar: omarJar }, 'Office');

    assert.equal((await adminApi(t, 'GET', tplPath(t))).json.error, 'support_not_started');
    assert.equal((await adminApi(t, 'POST', tplPath(t) + '/save', saveBody())).json.error, 'support_not_started');

    await startSupport(t);
    assert.equal((await adminApi(t, 'GET', tplPath(t))).status, 200);
    const other = '/api/admin/support/' + omar.id + '/templates/' + omarTpl.id;
    let res = await adminApi(t, 'GET', other);
    assert.equal(res.status, 403);
    assert.equal(res.json.error, 'support_not_started');
    // Omar's template id under Layla's support context is simply not hers.
    assert.equal((await adminApi(t, 'GET', tplPath(t, omarTpl.id))).status, 404);

    res = await adminApi(t, 'POST', '/api/admin/support/end', {});
    assert.equal(res.status, 200);
    assert.ok(await lastAudit(t, 'support.ended'));
    assert.equal((await adminApi(t, 'GET', tplPath(t))).json.error, 'support_not_started');
    // Without a session nothing works at all.
    assert.equal((await api(t.app, 'GET', tplPath(t))).status, 401);
  });

  it('reports the open support session in /api/admin/me until it ends', async () => {
    const t = await setup();
    assert.equal((await adminApi(t, 'GET', '/api/admin/me')).json.support, null);
    await startSupport(t);
    assert.deepEqual((await adminApi(t, 'GET', '/api/admin/me')).json.support, { uid: t.user.id });
    assert.equal((await adminApi(t, 'POST', '/api/admin/support/end', {})).status, 200);
    assert.equal((await adminApi(t, 'GET', '/api/admin/me')).json.support, null);
  });

  it('does not start for pending or unknown users', async () => {
    const t = await setup();
    const pending = await addPending(t, 'req@example.net');
    let res = await adminApi(t, 'POST', '/api/admin/support/' + pending.id + '/start', {});
    assert.equal(res.status, 409);
    assert.equal(res.json.error, 'invalid_state');
    res = await adminApi(t, 'POST', '/api/admin/support/AAAAAAAAAAAAAAAAAAAAAA/start', {});
    assert.equal(res.status, 404);
  });

  it('does not start for blocked users, and blocking ends an open support session', async () => {
    const t = await setup();
    await startSupport(t);
    assert.equal((await adminApi(t, 'POST', '/api/admin/users/' + t.user.id + '/block', {})).status, 200);
    // The support session was closed by the block (server copy cleared).
    let res = await adminApi(t, 'GET', tplPath(t));
    assert.equal(res.status, 403);
    assert.equal(res.json.error, 'support_not_started');
    res = await adminApi(t, 'POST', base(t) + '/start', {});
    assert.equal(res.status, 409);
    assert.equal(res.json.error, 'invalid_state');
    res = await adminApi(t, 'POST', tplPath(t) + '/save', saveBody());
    assert.equal(res.status, 403);
    assert.equal(supportMails(t).length, 0);
  });

  it('refuses a copy of the admin cookie taken before support ended', async () => {
    const t = await setup();
    await startSupport(t);
    const copy = new CookieJar();
    for (const [k, v] of t.admin.jar.cookies) copy.cookies.set(k, v);
    assert.equal((await adminApi(t, 'POST', '/api/admin/support/end', {})).status, 200);
    let res = await api(t.app, 'GET', tplPath(t), undefined, copy);
    assert.equal(res.status, 403);
    assert.equal(res.json.error, 'support_not_started');
    res = await api(t.app, 'POST', tplPath(t) + '/save', saveBody(), copy);
    assert.equal(res.status, 403);
    assert.equal(res.json.error, 'support_not_started');
    const me = await api(t.app, 'GET', '/api/admin/me', undefined, copy);
    assert.equal(me.json.support, null);
    const actions = (await auditEvents(t)).map((e) => e.action);
    assert.ok(!actions.includes('support.saved_new'));
  });

  it('refuses a cookie of an earlier support session after switching to another user', async () => {
    const t = await setup();
    const other = await addUser(t.ctx, { email: 'omar@example.net', name: 'Omar' });
    await startSupport(t);
    const copy = new CookieJar();
    for (const [k, v] of t.admin.jar.cookies) copy.cookies.set(k, v);
    assert.equal((await adminApi(t, 'POST', '/api/admin/support/' + other.id + '/start', {})).status, 200);
    const res = await api(t.app, 'GET', tplPath(t), undefined, copy);
    assert.equal(res.status, 403);
  });

  it('does not resend the change email when an older cookie is replayed', async () => {
    const t = await setup();
    await startSupport(t);
    const copy = new CookieJar();
    for (const [k, v] of t.admin.jar.cookies) copy.cookies.set(k, v);
    assert.equal((await adminApi(t, 'POST', tplPath(t) + '/save', saveBody())).status, 200);
    assert.equal(supportMails(t).length, 1);
    const res = await api(t.app, 'POST', tplPath(t) + '/save', saveBody({ name: 'Home again' }), copy);
    assert.equal(res.status, 200);
    assert.equal(supportMails(t).length, 1);
  });
});

describe('support mode: viewing', () => {
  it('shows a template, audits it and records it in the user activity', async () => {
    const t = await setup();
    await startSupport(t);
    const res = await adminApi(t, 'GET', tplPath(t));
    assert.equal(res.status, 200);
    assert.equal(res.json.template.name, 'Home');
    assert.deepEqual(res.json.template.fields, sampleFields());
    const event = await lastAudit(t, 'support.viewed_template');
    assert.equal(event.templateName, 'Home');
    const items = await userActivity(t);
    assert.ok(items.some((i) => i.action === 'support.viewed_template' && i.detail === 'Viewed template "Home"'));
    assert.equal(supportMails(t).length, 0);
  });

  it('never reads the photo without the photo permission', async () => {
    const t = await setup();
    await api(t.app, 'PUT', '/api/templates/' + t.tpl.id + '/photo', { data: fakeJpeg(512).toString('base64') }, t.jar);
    await startSupport(t);

    const reads = [];
    const read = t.store.read;
    t.store.read = (p) => {
      reads.push(p);
      return read(p);
    };
    let res = await adminApi(t, 'GET', tplPath(t) + '/photo');
    assert.equal(res.status, 403);
    assert.equal(res.json.error, 'photo_not_allowed');
    assert.ok(!reads.some((p) => p.startsWith('photos/')));
    res = await adminApi(t, 'PUT', tplPath(t) + '/photo', { data: fakeJpeg(256).toString('base64') });
    assert.equal(res.json.error, 'photo_not_allowed');
    assert.ok(!reads.some((p) => p.startsWith('photos/')));
    assert.equal((await lastAudit(t, 'support.viewed_template')).detail, 'Photo not loaded (not allowed)');

    await setPerms(t, { editPositions: true, photo: true });
    res = await adminApi(t, 'GET', tplPath(t) + '/photo');
    assert.equal(res.status, 200);
    assert.equal(res.json.mime, 'image/jpeg');
    assert.ok(await lastAudit(t, 'support.viewed_photo'));
  });

  it('records each view once per support session, and again in a new session', async () => {
    const t = await setup();
    await setPerms(t, { editPositions: true, photo: true });
    await api(t.app, 'PUT', '/api/templates/' + t.tpl.id + '/photo', { data: fakeJpeg(512).toString('base64') }, t.jar);
    await startSupport(t);
    const count = async (action) => (await auditEvents(t)).filter((e) => e.action === action).length;
    for (let i = 0; i < 3; i++) {
      assert.equal((await adminApi(t, 'GET', tplPath(t))).status, 200);
      assert.equal((await adminApi(t, 'GET', tplPath(t) + '/photo')).status, 200);
    }
    assert.equal(await count('support.viewed_template'), 1);
    assert.equal(await count('support.viewed_photo'), 1);
    const views = (await userActivity(t)).filter((i) => i.action === 'support.viewed_template');
    assert.equal(views.length, 1);

    await adminApi(t, 'POST', '/api/admin/support/end', {});
    await stepUp(t);
    await startSupport(t);
    await adminApi(t, 'GET', tplPath(t));
    assert.equal(await count('support.viewed_template'), 2);
  });

  it('records a refused photo view once', async () => {
    const t = await setup();
    await startSupport(t);
    for (let i = 0; i < 3; i++) assert.equal((await adminApi(t, 'GET', tplPath(t) + '/photo')).status, 403);
    const refused = (await auditEvents(t)).filter((e) => e.detail === 'Photo not loaded (not allowed)');
    assert.equal(refused.length, 1);
  });

  it('still shows templates but writes nothing when the content budget is used up', async () => {
    const t = await setup();
    await startSupport(t);
    const month = monthOf(t.clock.now());
    await t.ctx.secureStore.putJson(usagePath(month), { v: 1, writes: LIMITS.blobWriteLimit * LIMITS.contentWriteBudgetShare });
    await t.ctx.usage.flush();
    const writesBefore = t.store.writes;
    const res = await adminApi(t, 'GET', tplPath(t));
    assert.equal(res.status, 200);
    assert.equal(res.json.template.name, 'Home');
    assert.equal(t.store.writes, writesBefore);
    assert.equal(await lastAudit(t, 'support.viewed_template'), undefined);
  });

  it('does not count reloaded views toward the write limit', async () => {
    const t = await setup();
    await startSupport(t);
    for (let i = 0; i < LIMITS.userWritesPerMinute + 5; i++) {
      const res = await adminApi(t, 'GET', tplPath(t));
      assert.equal(res.status, 200, 'view ' + i);
    }
    // Saving still works: only the first view took a step of the write limit.
    const res = await adminApi(t, 'POST', tplPath(t) + '/save', saveBody());
    assert.equal(res.status, 200, res.text);
    assert.equal((await auditEvents(t)).filter((e) => e.action === 'support.viewed_template').length, 1);
  });

  it('still limits views by the read limit', async () => {
    const t = await setup();
    await startSupport(t);
    let limited = null;
    for (let i = 0; i < LIMITS.userReadsPerMinute + 2 && !limited; i++) {
      const res = await adminApi(t, 'GET', tplPath(t));
      if (res.status === 429) limited = res;
    }
    assert.ok(limited);
    assert.equal(limited.json.error, 'rate_limited');
  });

  it('gives the admin its own monthly share, larger than a user share', async () => {
    const t = await setup();
    await startSupport(t);
    const month = monthOf(t.clock.now());
    assert.ok(adminWriteAllowance() > accountWriteAllowance(t.config.maxUsers));
    await t.ctx.usage.flush();
    // A user's whole allowance used by support work does not stop support saves.
    await t.ctx.secureStore.putJson(usagePath(month), { v: 1, writes: 100, accounts: { admin: accountWriteAllowance(t.config.maxUsers) } });
    let res = await adminApi(t, 'POST', tplPath(t) + '/save', saveBody());
    assert.equal(res.status, 200, res.text);
    await t.ctx.usage.flush();
    await t.ctx.secureStore.putJson(usagePath(month), { v: 1, writes: 100, accounts: { admin: adminWriteAllowance() } });
    res = await adminApi(t, 'POST', tplPath(t) + '/save', saveBody());
    assert.equal(res.status, 429);
    assert.equal(res.json.scope, 'month');
    // The user's own saves are not affected by the admin's share.
    const mine = await api(t.app, 'PUT', '/api/templates/' + t.tpl.id, { baseRev: 1, fields: moved(), nudge: { x: 0, y: 0 } }, t.jar);
    assert.equal(mine.status, 200, mine.text);
  });

  it('refuses to replace a photo the user keeps on their device only', async () => {
    const t = await setup();
    await setPerms(t, { editPositions: true, photo: true });
    await startSupport(t);
    const res = await adminApi(t, 'PUT', tplPath(t) + '/photo', { data: fakeJpeg(300).toString('base64') });
    assert.equal(res.status, 409);
    assert.equal(res.json.error, 'photo_not_online');
    const mine = await api(t.app, 'GET', '/api/templates/' + t.tpl.id, undefined, t.jar);
    assert.equal(mine.json.template.photoOnline, false);
    assert.equal(await lastAudit(t, 'support.replaced_photo'), undefined);
    assert.equal(supportMails(t).length, 0);
  });

  it('replaces the photo with permission and notifies the user once', async () => {
    const t = await setup();
    await setPerms(t, { editPositions: true, photo: true });
    await api(t.app, 'PUT', '/api/templates/' + t.tpl.id + '/photo', { data: fakeJpeg(512).toString('base64') }, t.jar);
    await startSupport(t);
    const data = fakeJpeg(300).toString('base64');
    let res = await adminApi(t, 'PUT', tplPath(t) + '/photo', { data, note: 'Clearer scan' });
    assert.equal(res.status, 200, res.text);
    assert.equal(res.json.bytes, 300);
    const mine = await api(t.app, 'GET', '/api/templates/' + t.tpl.id + '/photo', undefined, t.jar);
    assert.equal(mine.json.data, data);
    const event = await lastAudit(t, 'support.replaced_photo');
    assert.equal(event.note, 'Clearer scan');
    assert.deepEqual(supportMails(t).map((m) => m.data), [{ templateName: 'Home', note: 'Clearer scan' }]);

    res = await adminApi(t, 'PUT', tplPath(t) + '/photo', { data: 'bm90IGEganBlZw==' });
    assert.equal(res.status, 400);
    assert.equal(res.json.error, 'invalid_photo');
    assert.equal(supportMails(t).length, 1);
  });
});

describe('support mode: photo replace race', () => {
  it('answers 409 and keeps the photo off the account when the user switches to device-only meanwhile', async () => {
    const t = await setup();
    await setPerms(t, { editPositions: true, photo: true });
    await api(t.app, 'PUT', '/api/templates/' + t.tpl.id + '/photo', { data: fakeJpeg(512).toString('base64') }, t.jar);
    await startSupport(t);

    // The user chooses "this device only" after the admin's check and before
    // the admin's photo is stored.
    const write = t.store.write;
    let raced = false;
    t.store.write = async (p, text, opts) => {
      if (!raced && p.startsWith('photos/')) {
        raced = true;
        const off = await api(t.app, 'DELETE', '/api/templates/' + t.tpl.id + '/photo', undefined, t.jar);
        assert.equal(off.status, 200, off.text);
      }
      return write(p, text, opts);
    };
    const res = await adminApi(t, 'PUT', tplPath(t) + '/photo', { data: fakeJpeg(300).toString('base64') });
    t.store.write = write;
    assert.ok(raced);
    assert.equal(res.status, 409);
    assert.equal(res.json.error, 'conflict');
    const mine = await api(t.app, 'GET', '/api/templates/' + t.tpl.id, undefined, t.jar);
    assert.equal(mine.json.template.photoOnline, false);
    assert.equal(await t.ctx.secureStore.getJson(templates.photoPath(t.user.id, t.tpl.id)), null);
    assert.equal(await lastAudit(t, 'support.replaced_photo'), undefined);
    assert.equal(supportMails(t).length, 0);
  });

  it('puts the earlier photo back when the template changed but stays online', async () => {
    const t = await setup();
    await setPerms(t, { editPositions: true, photo: true });
    const original = fakeJpeg(512).toString('base64');
    await api(t.app, 'PUT', '/api/templates/' + t.tpl.id + '/photo', { data: original }, t.jar);
    await startSupport(t);
    const write = t.store.write;
    let raced = false;
    t.store.write = async (p, text, opts) => {
      if (!raced && p.startsWith('photos/')) {
        raced = true;
        const found = await templates.getTemplate(t.ctx, t.user.id, t.tpl.id);
        await t.ctx.secureStore.putJson(templates.templatePath(t.user.id, t.tpl.id), found.template, { ifMatch: found.etag });
      }
      return write(p, text, opts);
    };
    const res = await adminApi(t, 'PUT', tplPath(t) + '/photo', { data: fakeJpeg(300).toString('base64') });
    t.store.write = write;
    assert.equal(res.status, 409);
    const mine = await api(t.app, 'GET', '/api/templates/' + t.tpl.id + '/photo', undefined, t.jar);
    assert.equal(mine.json.data, original);
  });
});

describe('support mode: saving', () => {
  it('saves a new version and leaves the original untouched', async () => {
    const t = await setup();
    await startSupport(t);
    const res = await adminApi(t, 'POST', tplPath(t) + '/save', saveBody({ note: 'Amount moved 2 mm left' }));
    assert.equal(res.status, 200, res.text);
    const copy = res.json.template;
    assert.equal(copy.name, 'Home V2');
    assert.equal(copy.updatedBy, 'admin');
    assert.deepEqual(copy.origin, {
      kind: 'added', at: copy.updatedAt, note: 'Amount moved 2 mm left', changed: ['figures'], ack: false
    });
    assert.equal(copy.fields.figures.x, 134.5);

    const original = (await api(t.app, 'GET', '/api/templates/' + t.tpl.id, undefined, t.jar)).json.template;
    assert.deepEqual(original, t.tpl);
    const list = (await api(t.app, 'GET', '/api/templates', undefined, t.jar)).json.items;
    assert.deepEqual(list.map((i) => i.name), ['Home', 'Home V2']);

    const event = await lastAudit(t, 'support.saved_new');
    assert.equal(event.templateName, 'Home V2');
    assert.equal(event.note, 'Amount moved 2 mm left');
    assert.equal(event.userEmail, 'layla@example.net');
    assert.equal(event.detail, 'From "Home": Amount X 14 cm → 13.8 cm');
    const items = await userActivity(t);
    assert.ok(items.some((i) => i.action === 'support.saved_new' && i.templateId === copy.id && i.revertable === false));

    const again = await adminApi(t, 'POST', tplPath(t) + '/save', saveBody());
    assert.equal(again.json.template.name, 'Home V3');
    assert.equal(again.json.template.origin.note, null);
    const named = await adminApi(t, 'POST', tplPath(t) + '/save', saveBody({ name: 'home v2' }));
    assert.equal(named.status, 409);
    assert.equal(named.json.error, 'name_taken');
  });

  it('sends exactly one support_change email per support session', async () => {
    const t = await setup();
    await startSupport(t);
    for (let i = 0; i < 3; i++) {
      const res = await adminApi(t, 'POST', tplPath(t) + '/save', saveBody({ note: 'Try ' + i }));
      assert.equal(res.status, 200, res.text);
    }
    assert.deepEqual(supportMails(t).map((m) => m.data), [{ templateName: 'Home V2', note: 'Try 0' }]);
    assert.equal(supportMails(t)[0].to, 'layla@example.net');

    await adminApi(t, 'POST', '/api/admin/support/end', {});
    await startSupport(t);
    await adminApi(t, 'POST', tplPath(t) + '/save', saveBody());
    await adminApi(t, 'POST', tplPath(t) + '/save', saveBody());
    assert.equal(supportMails(t).length, 2);
  });

  it('overwrites only with confirmation, keeps the previous version and lets the user revert', async () => {
    const t = await setup();
    await startSupport(t);
    let res = await adminApi(t, 'POST', tplPath(t) + '/save', saveBody({ mode: 'overwrite' }));
    assert.equal(res.status, 400);
    assert.equal(res.json.error, 'confirm_required');
    res = await adminApi(t, 'POST', tplPath(t) + '/save', saveBody({ mode: 'overwrite', confirmOverwrite: false }));
    assert.equal(res.json.error, 'confirm_required');
    res = await adminApi(t, 'POST', tplPath(t) + '/save', { ...saveBody({ mode: 'overwrite', confirmOverwrite: true }), baseRev: undefined });
    assert.equal(res.status, 400);
    assert.equal(res.json.field, 'baseRev');
    assert.equal(t.store.dump().has(templates.prevPath(t.user.id, t.tpl.id)), false);

    res = await adminApi(t, 'POST', tplPath(t) + '/save', saveBody({ mode: 'overwrite', confirmOverwrite: true, note: 'Fixed amount' }));
    assert.equal(res.status, 200, res.text);
    const saved = res.json.template;
    assert.equal(saved.id, t.tpl.id);
    assert.equal(saved.rev, 2);
    assert.equal(saved.name, 'Home');
    assert.equal(saved.origin.kind, 'edited');
    assert.deepEqual(saved.origin.changed, ['figures']);
    assert.ok(t.store.dump().has(templates.prevPath(t.user.id, t.tpl.id)));

    const item = (await api(t.app, 'GET', '/api/templates', undefined, t.jar)).json.items[0];
    assert.equal(Date.parse(item.prevUntil) - t.clock.now(), 30 * 24 * 60 * MIN);
    assert.equal(item.origin.kind, 'edited');
    const event = await lastAudit(t, 'support.overwrote');
    assert.equal(event.detail, 'Amount X 14 cm → 13.8 cm');
    assert.equal(event.note, 'Fixed amount');
    let items = await userActivity(t);
    assert.ok(items.some((i) => i.action === 'support.overwrote' && i.revertable === true));

    const revert = await api(t.app, 'POST', '/api/templates/' + t.tpl.id + '/revert', {}, t.jar);
    assert.equal(revert.status, 200, revert.text);
    assert.deepEqual(revert.json.template.fields, sampleFields());
    assert.equal(revert.json.template.origin, null);
    assert.equal(t.store.dump().has(templates.prevPath(t.user.id, t.tpl.id)), false);
    items = await userActivity(t);
    assert.ok(!items.some((i) => i.revertable));
  });

  it('answers 409 conflict when the user saved in between, and keeps no copy', async () => {
    const t = await setup();
    await startSupport(t);
    const view = await adminApi(t, 'GET', tplPath(t));
    assert.equal(view.json.template.rev, 1);
    const fields = sampleFields();
    fields.date.y = 27;
    const mine = await api(t.app, 'PUT', '/api/templates/' + t.tpl.id, { baseRev: 1, fields, nudge: { x: 0, y: 0 } }, t.jar);
    assert.equal(mine.status, 200);

    const res = await adminApi(t, 'POST', tplPath(t) + '/save', saveBody({ mode: 'overwrite', confirmOverwrite: true }));
    assert.equal(res.status, 409);
    assert.equal(res.json.error, 'conflict');
    assert.equal(res.json.current.rev, 2);
    assert.equal(res.json.current.updatedBy, 'user');
    assert.equal(t.store.dump().has(templates.prevPath(t.user.id, t.tpl.id)), false);
    const current = (await api(t.app, 'GET', '/api/templates/' + t.tpl.id, undefined, t.jar)).json.template;
    assert.equal(current.fields.date.y, 27);
    assert.equal(supportMails(t).length, 0);
  });

  it('refuses saves when the user turned off position edits', async () => {
    const t = await setup();
    await setPerms(t, { editPositions: false, photo: false });
    await startSupport(t);
    const res = await adminApi(t, 'POST', tplPath(t) + '/save', saveBody());
    assert.equal(res.status, 403);
    assert.equal(res.json.error, 'edit_not_allowed');
    assert.equal((await api(t.app, 'GET', '/api/templates', undefined, t.jar)).json.items.length, 1);
    // A permission change during the session applies at once.
    await setPerms(t, { editPositions: true, photo: false });
    assert.equal((await adminApi(t, 'POST', tplPath(t) + '/save', saveBody())).status, 200);
  });

  it('validates the body', async () => {
    const t = await setup();
    await startSupport(t);
    const path = tplPath(t) + '/save';
    assert.equal((await adminApi(t, 'POST', path, saveBody({ mode: 'replace' }))).json.field, 'mode');
    assert.equal((await adminApi(t, 'POST', path, saveBody({ note: 'x'.repeat(201) }))).json.field, 'note');
    assert.equal((await adminApi(t, 'POST', path, saveBody({ note: 'bad‮note' }))).json.field, 'note');
    assert.equal((await adminApi(t, 'POST', path, saveBody({ fields: {} }))).json.field, 'fields');
    assert.equal((await adminApi(t, 'POST', path, saveBody({ chequeText: 'x' }))).json.field, 'chequeText');
    assert.equal((await adminApi(t, 'POST', tplPath(t, 'AAAAAAAAAAAAAAAAAAAAAA') + '/save', saveBody())).status, 404);
  });
});

describe('support helpers', () => {
  it('describes changes in editor coordinates', () => {
    const from = { fields: sampleFields(), nudge: { x: 0, y: 0 } };
    const to = { fields: sampleFields(), nudge: { x: 0, y: 0.5 } };
    to.fields.figures.x = 134.5;
    to.fields.payee.pt = 12;
    assert.equal(supportDetail(from, to), 'Beneficiary size auto → 12 pt; Amount X 14 cm → 13.8 cm; Shift Y 0 cm → 0.05 cm');
    assert.equal(supportDetail(from, from), null);
    to.fields.figures.x = 136.52;
    assert.equal(supportDetail(from, { fields: to.fields, nudge: from.nudge }), 'Beneficiary size auto → 12 pt; Amount X 13.995 cm → 13.997 cm');
  });

  it('keeps two decimal places of the old value', () => {
    // Amount X is shown as stored + 3.45, so 120 reads 123.45 in the editor.
    const from = { fields: sampleFields(), nudge: { x: 0, y: 0 } };
    const to = { fields: sampleFields(), nudge: { x: 0, y: 0.25 } };
    from.fields.figures.x = 120;
    to.fields.figures.x = 96.55;
    assert.equal(supportDetail(from, to), 'Amount X 12.35 cm → 10 cm; Shift Y 0 cm → 0.03 cm');
  });

  it('picks the next free version name within 60 characters', () => {
    assert.equal(nextVersionName('Home', [{ name: 'Home' }]), 'Home V2');
    assert.equal(nextVersionName('Home', [{ name: 'Home' }, { name: 'home v2' }]), 'Home V3');
    assert.equal(nextVersionName('Home V2', [{ name: 'Home V2' }]), 'Home V3');
    const long = 'L'.repeat(60);
    const name = nextVersionName(long, [{ name: long }]);
    assert.equal(name.length, 60);
    assert.ok(name.endsWith(' V2'));
  });
});

describe('support mode: cheque setup layout', () => {
  const OTHER = { bank: 'other', w: 180, h: 85, place: 'right' };

  async function putLegacy(t) {
    const id = newId();
    const at = new Date(t.clock.now()).toISOString();
    await t.ctx.secureStore.putJson(templates.templatePath(t.user.id, id), {
      v: 1, id, name: 'Old', fields: legacyFields(), nudge: { x: 1, y: 0 }, rev: 2, createdAt: at, updatedAt: at,
      updatedBy: 'user', origin: null, photoOnline: false
    });
    await t.ctx.secureStore.updateJson(templates.indexPath(t.user.id), (current) => ({
      v: 1, items: [...current.items, { id, name: 'Old', createdAt: at, updatedAt: at, updatedBy: 'user', rev: 2, origin: null, prevUntil: null, photoOnline: false }]
    }));
    return id;
  }

  it('shows a legacy template normalised, without writing it', async () => {
    const t = await setup();
    const id = await putLegacy(t);
    await startSupport(t);
    const res = await adminApi(t, 'GET', tplPath(t, id));
    assert.equal(res.status, 200, res.text);
    assert.deepEqual(res.json.template.cheque, standardCheque());
    assert.deepEqual(res.json.template.nudge, { x: 4.05, y: 0.35 });
    assert.deepEqual(res.json.template.fields, sampleFields());
    assert.equal(res.json.template.ready, true);
    const raw = (await t.ctx.secureStore.getJson(templates.templatePath(t.user.id, id))).value;
    assert.equal(raw.v, 1);
  });

  it('asks a stale admin page to reload', async () => {
    const t = await setup();
    await startSupport(t);
    const view = await api(t.app, 'GET', tplPath(t), undefined, t.admin.jar, { layout: false });
    assert.equal(view.status, 409);
    assert.equal(view.json.error, 'reload_required');
    const save = await api(t.app, 'POST', tplPath(t) + '/save', saveBody(), t.admin.jar, { layout: false });
    assert.equal(save.status, 409);
    assert.equal(save.json.error, 'reload_required');
  });

  it('keeps the cheque when the save leaves it out, and never marks ready', async () => {
    const t = await setup();
    await api(t.app, 'POST', '/api/templates/' + t.tpl.id + '/ready', {}, t.jar);
    await startSupport(t);
    // Overwrite with positions only: cheque kept, ready kept.
    let res = await adminApi(t, 'POST', tplPath(t) + '/save', saveBody({ mode: 'overwrite', confirmOverwrite: true }));
    assert.equal(res.status, 200, res.text);
    assert.deepEqual(res.json.template.cheque, standardCheque());
    assert.equal(res.json.template.ready, true);
    // A new version starts not ready, with the source's cheque.
    res = await adminApi(t, 'POST', tplPath(t) + '/save', saveBody());
    assert.deepEqual(res.json.template.cheque, standardCheque());
    assert.equal(res.json.template.ready, false);
    // ready is not a support body field.
    res = await adminApi(t, 'POST', tplPath(t) + '/save', saveBody({ ready: true }));
    assert.equal(res.status, 400);
    assert.equal(res.json.field, 'ready');
  });

  it('saves a cheque change, clears ready and lists cheque in the change', async () => {
    const t = await setup();
    await api(t.app, 'POST', '/api/templates/' + t.tpl.id + '/ready', {}, t.jar);
    await startSupport(t);
    let res = await adminApi(t, 'POST', tplPath(t) + '/save', { ...saveBody({ mode: 'overwrite', confirmOverwrite: true }), cheque: OTHER });
    assert.equal(res.status, 200, res.text);
    assert.deepEqual(res.json.template.cheque, OTHER);
    assert.equal(res.json.template.ready, false);
    assert.deepEqual(res.json.template.origin.changed, ['figures', 'cheque']);
    const event = await lastAudit(t, 'support.overwrote');
    assert.equal(event.detail, 'Amount X 14 cm → 13.8 cm; Cheque Emirates NBD 19.5 × 9.5 cm, middle → Other bank 18 × 8.5 cm, right');

    res = await adminApi(t, 'POST', tplPath(t) + '/save', { ...saveBody({ baseRev: 2 }), cheque: { ...OTHER, w: 99 } });
    assert.equal(res.status, 400);
    assert.equal(res.json.field, 'cheque');

    // The user's revert brings the old cheque and ready flag back.
    res = await api(t.app, 'POST', '/api/templates/' + t.tpl.id + '/revert', {}, t.jar);
    assert.deepEqual(res.json.template.cheque, standardCheque());
    assert.equal(res.json.template.ready, true);
  });

  it('describes width and cheque changes', () => {
    const from = { fields: sampleFields(), nudge: { x: 0, y: 0 }, cheque: standardCheque() };
    const to = structuredClone(from);
    to.fields.date.w = 49.5;
    to.cheque = OTHER;
    assert.equal(supportDetail(from, to), 'Date width 5.2 cm → 4.95 cm; Cheque Emirates NBD 19.5 × 9.5 cm, middle → Other bank 18 × 8.5 cm, right');
  });
});
