/*
 * fillmycheque - tests for deleting one's own account (POST /api/me/delete)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as activity from '../server/repo/activity.js';
import * as audit from '../server/repo/audit.js';
import * as chequeDue from '../server/repo/cheque-due.js';
import * as directory from '../server/repo/directory.js';
import * as emailIndex from '../server/repo/email-index.js';
import * as templates from '../server/repo/templates.js';
import { getUser } from '../server/repo/users.js';
import { CookieJar } from './helpers/http.js';
import { GOOD_PASSWORD, api } from './helpers/auth.js';
import { addSecondUser, createViaApi, fakeJpeg, sampleFields, setupUser } from './helpers/templates.js';

const DAY = 24 * 60 * 60 * 1000;

async function fillAccount(t) {
  const home = await createViaApi(t, 'Home');
  await createViaApi(t, 'Office');
  await api(t.app, 'PUT', '/api/templates/' + home.id + '/photo', { data: fakeJpeg().toString('base64') }, t.jar);
  const found = await templates.getTemplate(t.ctx, t.user.id, home.id);
  await templates.keepPrevious(t.ctx, t.user.id, home.id, found.template, null, new Date(t.clock.now() + 30 * DAY).toISOString());
  await activity.append(t.ctx, t.user.id, { action: 'support.overwrote', templateId: home.id, templateName: 'Home', revertable: true });
  // A cheque record, scheduled, so the reminder index has an entry of the account.
  const rec = await api(t.app, 'POST', '/api/cheques', { chequeDate: '2026-12-24', beneficiary: 'Layla Noor', amount: '1500' }, t.jar);
  await api(t.app, 'PATCH', '/api/cheques/' + rec.json.item.id, { rev: 1, status: 'scheduled' }, t.jar);
}

function userObjects(t, user) {
  return [...t.store.dump().keys()].filter((p) => p.includes(user.id) && !p.startsWith('audit/'));
}

describe('POST /api/me/delete', () => {
  it('needs confirm "DELETE" and the current password', async () => {
    const t = await setupUser();
    for (const body of [{}, { confirm: 'delete' }, { confirm: 'DELETE ' }, { confirm: true }]) {
      const res = await api(t.app, 'POST', '/api/me/delete', { ...body, password: GOOD_PASSWORD }, t.jar);
      assert.equal(res.status, 400, JSON.stringify(body));
      assert.equal(res.json.error, 'invalid_input');
    }
    // The password field is required and must be a string.
    assert.equal((await api(t.app, 'POST', '/api/me/delete', { confirm: 'DELETE' }, t.jar)).status, 400);
    assert.equal((await api(t.app, 'POST', '/api/me/delete', { confirm: 'DELETE', password: 123 }, t.jar)).status, 400);
    assert.equal((await api(t.app, 'POST', '/api/me/delete', { confirm: 'DELETE', password: GOOD_PASSWORD, also: 1 }, t.jar)).status, 400);
    assert.equal((await api(t.app, 'POST', '/api/me/delete', { confirm: 'DELETE', password: GOOD_PASSWORD }, new CookieJar())).status, 401);
    assert.equal((await api(t.app, 'POST', '/api/me/delete', { confirm: 'DELETE', password: GOOD_PASSWORD }, t.jar, { origin: 'https://evil.example' })).status, 403);
    assert.equal((await api(t.app, 'GET', '/api/me', undefined, t.jar)).status, 200);
  });

  it('refuses a wrong password and keeps the account', async () => {
    const t = await setupUser();
    await createViaApi(t, 'Home');
    const res = await api(t.app, 'POST', '/api/me/delete', { confirm: 'DELETE', password: 'Wrong-Password-99' }, t.jar);
    assert.equal(res.status, 401);
    assert.equal(res.json.error, 'bad_password');
    // Still signed in, data intact.
    assert.equal((await api(t.app, 'GET', '/api/me', undefined, t.jar)).status, 200);
    assert.ok(userObjects(t, t.user).length >= 1);
  });

  it('counts wrong passwords towards the account lockout and then refuses even the right one', async () => {
    const t = await setupUser();
    for (let i = 1; i < 5; i++) {
      const res = await api(t.app, 'POST', '/api/me/delete', { confirm: 'DELETE', password: 'Wrong-Password-' + i }, t.jar);
      assert.equal(res.status, 401);
      assert.equal(res.json.error, 'bad_password');
    }
    // The fifth failure pauses the account.
    let res = await api(t.app, 'POST', '/api/me/delete', { confirm: 'DELETE', password: 'Wrong-Password-5' }, t.jar);
    assert.equal(res.status, 429);
    assert.equal(res.json.error, 'paused');
    res = await api(t.app, 'POST', '/api/me/delete', { confirm: 'DELETE', password: GOOD_PASSWORD }, t.jar);
    assert.equal(res.status, 429);
    assert.ok(userObjects(t, t.user).length >= 1);
    const { user } = await getUser(t.ctx, t.user.id);
    assert.ok(Date.parse(user.lock.pausedUntil) > t.clock.now());
  });

  it('gives the same answer for a wrong password whatever it is, and writes no data away', async () => {
    const t = await setupUser();
    await createViaApi(t, 'Home');
    const before = userObjects(t, t.user).sort();
    const a = await api(t.app, 'POST', '/api/me/delete', { confirm: 'DELETE', password: 'x' }, t.jar);
    const b = await api(t.app, 'POST', '/api/me/delete', { confirm: 'DELETE', password: GOOD_PASSWORD + '!' }, t.jar);
    assert.equal(a.text, b.text);
    assert.deepEqual(userObjects(t, t.user).sort(), before);
  });

  it('removes every object of the user and leaves other users alone', async () => {
    const t = await setupUser();
    await fillAccount(t);
    const omar = await addSecondUser(t);
    const omarTpl = await createViaApi(t, 'Omar home', omar.jar);
    const omarRec = await api(t.app, 'POST', '/api/cheques', { chequeDate: '2026-12-26', beneficiary: 'Sara', amount: '9' }, omar.jar);
    await api(t.app, 'PATCH', '/api/cheques/' + omarRec.json.item.id, { rev: 1, status: 'scheduled' }, omar.jar);
    assert.ok(userObjects(t, t.user).length >= 7);

    const res = await api(t.app, 'POST', '/api/me/delete', { confirm: 'DELETE', password: GOOD_PASSWORD }, t.jar);
    assert.equal(res.status, 200);
    assert.deepEqual(res.json, { ok: true });
    assert.ok(res.cookies.some((c) => /^fmc_s=;/.test(c) || /Max-Age=0/i.test(c)));

    assert.deepEqual(userObjects(t, t.user), []);
    const keys = [...t.store.dump().keys()];
    for (const prefix of ['templates/' + t.user.id, 'photos/' + t.user.id, 'activity/' + t.user.id, 'otp/' + t.user.id, 'users/' + t.user.id,
      'cheques/' + t.user.id]) {
      assert.equal(keys.some((k) => k.startsWith(prefix)), false, prefix);
    }
    assert.equal(t.store.dump().has(emailIndex.emailPath(t.ctx, 'layla@example.net')), false);
    const dir = await directory.get(t.ctx);
    assert.deepEqual(dir.users.map((e) => e.id), [omar.user.id]);
    // The reminder index keeps Omar's entry only.
    const due = (await chequeDue.read(t.ctx)).items;
    assert.deepEqual(due.map((e) => e.o), [omar.user.id]);

    // The audit event keeps no email address.
    const events = await audit.list(t.ctx, { action: 'user.deleted_self' });
    assert.equal(events.items.length, 1);
    assert.equal(events.items[0].actor, 'user');
    assert.equal(events.items[0].userId, t.user.id);
    assert.equal(events.items[0].userEmail, null);
    assert.ok(!JSON.stringify(events.items[0]).includes('layla'));

    const mail = t.mail.captured.at(-1);
    assert.equal(mail.template, 'account_deleted');
    assert.equal(mail.to, 'layla@example.net');

    // The old session is gone.
    assert.equal((await api(t.app, 'GET', '/api/me', undefined, t.jar)).status, 401);
    assert.equal((await api(t.app, 'GET', '/api/templates', undefined, t.jar)).status, 401);

    // Omar's data is untouched.
    const omarRes = await api(t.app, 'GET', '/api/templates/' + omarTpl.id, undefined, omar.jar);
    assert.equal(omarRes.status, 200);
    assert.equal((await api(t.app, 'GET', '/api/me', undefined, omar.jar)).status, 200);
  });

  it('a later sign-in fails with bad_credentials', async () => {
    const t = await setupUser();
    await createViaApi(t, 'Home');
    assert.equal((await api(t.app, 'POST', '/api/me/delete', { confirm: 'DELETE', password: GOOD_PASSWORD }, t.jar)).status, 200);
    const res = await api(t.app, 'POST', '/api/auth/signin', { email: 'layla@example.net', password: GOOD_PASSWORD }, new CookieJar());
    assert.equal(res.status, 401);
    assert.equal(res.json.error, 'bad_credentials');
  });

  it('still succeeds when the goodbye email cannot be sent', async () => {
    const t = await setupUser();
    t.mail.send = async () => {
      throw new Error('relay down');
    };
    const res = await api(t.app, 'POST', '/api/me/delete', { confirm: 'DELETE', password: GOOD_PASSWORD }, t.jar);
    assert.equal(res.status, 200);
    assert.deepEqual(userObjects(t, t.user), []);
  });

  it('deletes accounts with many templates (listing in pages)', async () => {
    const t = await setupUser();
    for (let i = 1; i <= 20; i++) {
      // Spread out so the per-account write limit is not reached.
      t.clock.advance(5000);
      const tpl = await createViaApi(t, 'Book ' + i);
      if (i % 2) {
        const fields = sampleFields();
        fields.date.x = 100 + i;
        await api(t.app, 'PUT', '/api/templates/' + tpl.id, { baseRev: 1, fields, nudge: { x: 0, y: 0 } }, t.jar);
      }
    }
    assert.equal((await api(t.app, 'POST', '/api/me/delete', { confirm: 'DELETE', password: GOOD_PASSWORD }, t.jar)).status, 200);
    assert.deepEqual(userObjects(t, t.user), []);
  });

  it('removes the cheque records even when they were saved during the deletion', async () => {
    const t = await setupUser();
    const rec = await api(t.app, 'POST', '/api/cheques', { chequeDate: '2026-12-24', beneficiary: 'Layla Noor', amount: '1500' }, t.jar);
    assert.equal(rec.status, 201);
    // A record saved by a request that was already running when the account went.
    const { deleteUserData } = await import('../server/repo/user-data.js');
    const { create, chequesPath } = await import('../server/repo/cheques.js');
    const del = t.ctx.secureStore.delete;
    let once = false;
    t.ctx.secureStore.delete = async (p, ...rest) => {
      await del(p, ...rest);
      if (!once && p === 'users/' + t.user.id + '.enc') {
        once = true;
        await create(t.ctx, t.user.id, { chequeDate: '2026-12-24', beneficiary: 'Late', amount: '1.00', words: '', wordsLang: 'en',
          templateName: '', chequeNo: '', note: '' });
      }
    };
    try {
      await deleteUserData(t.ctx, t.user);
    } finally {
      t.ctx.secureStore.delete = del;
    }
    assert.ok(once);
    assert.equal(t.store.dump().has(chequesPath(t.user.id)), false);
  });
});
