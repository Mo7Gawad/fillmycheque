/*
 * fillmycheque - tests for caps and deletion under parallel requests (store with network-like delays)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { LIMITS } from '../public/js/shared/limits.js';
import * as codeQuota from '../server/repo/code-quota.js';
import * as directory from '../server/repo/directory.js';
import { runDaily } from '../server/routes/cron.js';
import { makeApp } from './helpers/app.js';
import { addUser, api, signIn } from './helpers/auth.js';
import { CookieJar } from './helpers/http.js';
import { slowStore } from './helpers/slow-store.js';
import { sampleFields } from './helpers/templates.js';

function userFiles(store) {
  return [...store.dump().keys()].filter((p) => /^users\/[A-Za-z0-9_-]{22}\.enc$/.test(p));
}

describe('access requests in parallel', () => {
  it('never pass the 20 pending cap, and the directory matches the user files', async () => {
    const t = makeApp({ store: slowStore() });
    const requests = [];
    for (let i = 0; i < 60; i++) {
      requests.push(api(t.app, 'POST', '/api/auth/request-access', { email: 'req' + i + '@example.net', name: 'Requester ' + i }));
    }
    const answers = await Promise.all(requests);
    for (const res of answers) assert.equal(res.status, 200);
    const files = userFiles(t.store);
    assert.ok(files.length <= LIMITS.maxPendingRequests, 'user files: ' + files.length);
    const dir = await directory.get(t.ctx);
    assert.equal(dir.users.length, files.length);
    const counts = await directory.counts(t.ctx);
    assert.ok(counts.pending <= LIMITS.maxPendingRequests);
  });

  it('never pass MAX_USERS', async () => {
    const t = makeApp({ store: slowStore(), env: { MAX_USERS: '5' } });
    const answers = await Promise.all(Array.from({ length: 15 }, (_, i) =>
      api(t.app, 'POST', '/api/auth/request-access', { email: 'm' + i + '@example.net', name: 'Person ' + i })));
    for (const res of answers) assert.equal(res.status, 200);
    assert.ok(userFiles(t.store).length <= 5, String(userFiles(t.store).length));
    assert.ok((await directory.counts(t.ctx)).total <= 5);
  });

  it('gives the place back when the user file cannot be written', async () => {
    const t = makeApp({ store: slowStore({ min: 0, max: 1 }) });
    const write = t.store.write;
    t.store.write = async (p, text, opts) => {
      if (p.startsWith('users/')) throw new Error('store down');
      return write(p, text, opts);
    };
    const res = await api(t.app, 'POST', '/api/auth/request-access', { email: 'x@example.net', name: 'X Person' });
    assert.equal(res.status, 200);
    assert.equal((await directory.get(t.ctx)).users.length, 0);
  });
});

describe('setup and reset codes in parallel', () => {
  it('never send more than the shared daily cap, and the count matches what was sent', async () => {
    const t = makeApp({ store: slowStore() });
    const emails = [];
    t.store.delay = { min: 0, max: 0 };
    for (let i = 0; i < 40; i++) {
      emails.push('reset' + i + '@example.net');
      await addUser(t.ctx, { email: emails[i] });
    }
    t.store.delay = { min: 2, max: 12 };
    await Promise.all(emails.map((email) => api(t.app, 'POST', '/api/auth/reset/start', { email }, new CookieJar())));
    const sent = t.mail.captured.filter((m) => m.template === 'reset_code').length;
    assert.ok(sent <= LIMITS.unauthCodesGlobalPerDay, 'sent ' + sent);
    assert.ok(sent > 0);
    const record = await t.ctx.secureStore.getJson(codeQuota.CODE_QUOTA_PATH);
    assert.equal(record.value.count, sent);
  });

  it('gives the slot back when the email cannot be sent', async () => {
    const t = makeApp({ store: slowStore({ min: 0, max: 1 }) });
    await addUser(t.ctx, { email: 'layla@example.net' });
    t.mail.send = async () => {
      throw new Error('relay down');
    };
    const res = await api(t.app, 'POST', '/api/auth/reset/start', { email: 'layla@example.net' }, new CookieJar());
    assert.equal(res.status, 200);
    const record = await t.ctx.secureStore.getJson(codeQuota.CODE_QUOTA_PATH);
    assert.equal(record.value.count, 0);
  });
});

describe('account deletion racing template saves', () => {
  it('leaves no template, photo or index of the account behind', async () => {
    const t = makeApp({ store: slowStore() });
    const user = await addUser(t.ctx, { email: 'layla@example.net' });
    const jar = await signIn(t, 'layla@example.net');
    const creates = Array.from({ length: 8 }, (_, i) => api(t.app, 'POST', '/api/templates',
      { name: 'Book ' + i, fields: sampleFields(), nudge: { x: 0, y: 0 } }, jar));
    const del = api(t.app, 'POST', '/api/me/delete', { confirm: 'DELETE', password: 'Tangerine-Orbit-42' }, jar);
    const [deleted] = await Promise.all([del, ...creates]);
    assert.equal(deleted.status, 200);
    assert.equal(t.store.dump().has('users/' + user.id + '.enc'), false);
    // Whatever a request that was already running wrote is swept by the daily job.
    await runDaily(t.ctx);
    const left = [...t.store.dump().keys()].filter((p) => p.includes(user.id) && !p.startsWith('audit/'));
    assert.deepEqual(left, []);
    // The session ended before the content was removed.
    assert.equal((await api(t.app, 'GET', '/api/templates', undefined, jar)).status, 401);
  });

  it('the daily job leaves the files of existing accounts alone', async () => {
    const t = makeApp({ store: slowStore({ min: 0, max: 1 }) });
    await addUser(t.ctx, { email: 'omar@example.net' });
    const jar = await signIn(t, 'omar@example.net');
    const created = await api(t.app, 'POST', '/api/templates', { name: 'Home', fields: sampleFields(), nudge: { x: 0, y: 0 } }, jar);
    assert.equal(created.status, 201);
    const out = await runDaily(t.ctx);
    assert.equal(out.purged.orphans, 0);
    assert.equal((await api(t.app, 'GET', '/api/templates/' + created.json.template.id, undefined, jar)).status, 200);
  });
});
