/*
 * fillmycheque - stored language: one write only when it changes, and emails in the recipient's language
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as adminAccount from '../server/repo/admin-account.js';
import { getUser, userPath } from '../server/repo/users.js';
import { adminApi, setupAdminApp, stepUp } from './helpers/admin.js';
import { CookieJar } from './helpers/http.js';
import { addUser, api, lastCode, makeAuthApp, signIn } from './helpers/auth.js';

async function setup() {
  const t = makeAuthApp();
  const user = await addUser(t.ctx, { email: 'layla@example.net' });
  const jar = await signIn(t, 'layla@example.net');
  return { ...t, user, jar };
}

describe('PATCH /api/me { lang }', () => {
  it('stores the language with one write, and none when it is unchanged', async () => {
    const t = await setup();
    assert.equal((await api(t.app, 'GET', '/api/me', undefined, t.jar)).json.lang, null);
    let before = t.store.writes;
    const res = await api(t.app, 'PATCH', '/api/me', { lang: 'ar' }, t.jar);
    assert.equal(res.status, 200);
    assert.deepEqual(res.json, { ok: true, name: 'Layla Noor', lang: 'ar' });
    assert.equal(t.store.writes - before, 1);
    assert.equal((await getUser(t.ctx, t.user.id)).user.lang, 'ar');
    before = t.store.writes;
    assert.equal((await api(t.app, 'PATCH', '/api/me', { lang: 'ar' }, t.jar)).status, 200);
    assert.equal(t.store.writes, before);
    assert.equal((await api(t.app, 'GET', '/api/me', undefined, t.jar)).json.lang, 'ar');
  });

  it('takes a code of an earlier version (a page open from before) as ar', async () => {
    const t = await setup();
    const res = await api(t.app, 'PATCH', '/api/me', { lang: 'ar-EG' }, t.jar);
    assert.deepEqual(res.json, { ok: true, name: 'Layla Noor', lang: 'ar' });
    assert.equal((await t.ctx.secureStore.getJson(userPath(t.user.id))).value.lang, 'ar');
  });

  it('accepts only the fixed languages', async () => {
    const t = await setup();
    for (const lang of ['fr', 'AR', 'ar-SA', 'ar-ae', '', null, 3]) {
      const res = await api(t.app, 'PATCH', '/api/me', { lang }, t.jar);
      assert.equal(res.status, 400);
      assert.deepEqual(res.json, { error: 'invalid_input', field: 'lang' });
    }
    assert.equal((await api(t.app, 'PATCH', '/api/me', {}, t.jar)).status, 400);
  });
});

describe('emails in the recipient language', () => {
  it('keeps the picked language at sign-in, in the same write', async () => {
    const t = makeAuthApp();
    await addUser(t.ctx, { email: 'layla@example.net' });
    const jar = new CookieJar();
    // A cookie set by an earlier version is stored as ar.
    jar.store(['fmc_lang=ar-EG; Path=/']);
    await api(t.app, 'POST', '/api/auth/signin', { email: 'layla@example.net', password: 'Tangerine-Orbit-42' }, jar);
    await api(t.app, 'POST', '/api/auth/verify', { code: lastCode(t.mail, 'signin_code') }, jar);
    const found = await userByEmail(t, 'layla@example.net');
    assert.equal(found.lang, 'ar');
  });

  it('sends codes anybody can ask for in the stored language, not the asker\'s', async () => {
    const t = await setup();
    await api(t.app, 'PATCH', '/api/me', { lang: 'ar' }, t.jar);
    const stranger = new CookieJar();
    stranger.store(['fmc_lang=ar-EG; Path=/']);
    // Past the wait between two codes.
    t.clock.advance(5 * 60 * 1000);
    const sent = t.mail.captured.length;
    await api(t.app, 'POST', '/api/auth/signin', { email: 'layla@example.net', password: 'Tangerine-Orbit-42' }, stranger);
    assert.equal(t.mail.captured.length, sent + 1);
    assert.equal(t.mail.captured.at(-1).template, 'signin_code');
    assert.equal(t.mail.captured.at(-1).lang, 'ar');
  });

  it('stores no language with an access request, whatever the requester sends', async () => {
    const t = makeAuthApp();
    const jar = new CookieJar();
    jar.store(['fmc_lang=ar-EG; Path=/']);
    const res = await api(t.app, 'POST', '/api/auth/request-access', { email: 'someone@example.net', name: 'Some One' }, jar);
    assert.equal(res.status, 200);
    const found = await userByEmail(t, 'someone@example.net');
    assert.equal(found.status, 'pending');
    assert.equal(found.lang, null);
  });

  it('sends English with no lang when nothing is stored', async () => {
    const t = makeAuthApp();
    await addUser(t.ctx, { email: 'omar@example.net' });
    await signIn(t, 'omar@example.net');
    assert.equal('lang' in t.mail.captured.at(-1), false);
  });

  it('invites in the language the admin picked', async () => {
    const t = await setupAdminApp();
    await stepUp(t);
    const res = await adminApi(t, 'POST', '/api/admin/users/invite', { email: 'new@example.net', name: 'New Person', lang: 'ar' });
    assert.equal(res.status, 200);
    assert.deepEqual(t.mail.captured.at(-1), { template: 'invited', to: 'new@example.net', data: { name: 'New Person' }, lang: 'ar' });
    assert.equal((await getUser(t.ctx, res.json.id)).user.lang, 'ar');
    await stepUp(t);
    const bad = await adminApi(t, 'POST', '/api/admin/users/invite', { email: 'x@example.net', name: 'X', lang: 'xx' });
    assert.deepEqual(bad.json, { error: 'invalid_input', field: 'lang' });
  });

  it('stores the admin language with one write, and none when unchanged', async () => {
    const t = await setupAdminApp();
    let before = t.store.writes;
    const res = await adminApi(t, 'PATCH', '/api/admin/me', { lang: 'ar' });
    assert.equal(res.status, 200);
    assert.equal(res.json.lang, 'ar');
    assert.equal(t.store.writes - before, 1);
    before = t.store.writes;
    await adminApi(t, 'PATCH', '/api/admin/me', { lang: 'ar' });
    assert.equal(t.store.writes, before);
    assert.equal((await adminAccount.get(t.ctx)).account.lang, 'ar');
    assert.equal((await adminApi(t, 'GET', '/api/admin/me')).json.lang, 'ar');
    assert.equal((await adminApi(t, 'PATCH', '/api/admin/me', { lang: 'de' })).status, 400);
  });
});

describe('languages stored by an earlier version (ar-AE, ar-EG)', () => {
  // Writes the stored record as an earlier version left it.
  async function storeRaw(t, path, patch) {
    const found = await t.ctx.secureStore.getJson(path);
    await t.ctx.secureStore.putJson(path, { ...found.value, ...patch }, { ifMatch: found.etag });
  }

  it('reads a user record as ar without writing, and stores ar on the next write', async () => {
    const t = await setup();
    await storeRaw(t, userPath(t.user.id), { lang: 'ar-AE' });
    const before = t.store.writes;
    assert.equal((await getUser(t.ctx, t.user.id)).user.lang, 'ar');
    assert.equal((await api(t.app, 'GET', '/api/me', undefined, t.jar)).json.lang, 'ar');
    // Picking Arabic again is no change: no write just to rename the code.
    assert.equal((await api(t.app, 'PATCH', '/api/me', { lang: 'ar' }, t.jar)).status, 200);
    assert.equal(t.store.writes, before);
    assert.equal((await t.ctx.secureStore.getJson(userPath(t.user.id))).value.lang, 'ar-AE');
    // A write that happens anyway (a new name) stores ar.
    assert.equal((await api(t.app, 'PATCH', '/api/me', { name: 'Layla N' }, t.jar)).status, 200);
    assert.equal((await t.ctx.secureStore.getJson(userPath(t.user.id))).value.lang, 'ar');
  });

  it('sends emails to such an account in ar', async () => {
    const t = await setup();
    await storeRaw(t, userPath(t.user.id), { lang: 'ar-EG' });
    t.clock.advance(5 * 60 * 1000);
    await api(t.app, 'POST', '/api/auth/signin', { email: 'layla@example.net', password: 'Tangerine-Orbit-42' }, new CookieJar());
    assert.equal(t.mail.captured.at(-1).template, 'signin_code');
    assert.equal(t.mail.captured.at(-1).lang, 'ar');
  });

  it('reads the admin record as ar', async () => {
    const t = await setupAdminApp();
    await storeRaw(t, adminAccount.ADMIN_ACCOUNT_PATH, { lang: 'ar-EG' });
    assert.equal((await adminAccount.get(t.ctx)).account.lang, 'ar');
    assert.equal((await adminApi(t, 'GET', '/api/admin/me')).json.lang, 'ar');
    const before = t.store.writes;
    await adminApi(t, 'PATCH', '/api/admin/me', { lang: 'ar' });
    assert.equal(t.store.writes, before);
  });
});

async function userByEmail(t, email) {
  const list = await t.ctx.secureStore.list('users/');
  for (const item of list.items || list) {
    const path = item.pathname || item.path || item;
    const found = await t.ctx.secureStore.getJson(path);
    if (found && found.value && found.value.email === email) return found.value;
  }
  return null;
}
