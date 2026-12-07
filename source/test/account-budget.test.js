/*
 * fillmycheque - tests for per-account limits on profile routes, reads and the monthly write allowance
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { LIMITS } from '../public/js/shared/limits.js';
import { accountWriteAllowance } from '../server/http/user-limit.js';
import { monthOf, secondsToMonthEnd, usagePath } from '../server/storage/usage.js';
import { api } from './helpers/auth.js';
import { addSecondUser, createViaApi, newTemplateBody, setupUser } from './helpers/templates.js';

describe('profile routes are limited per account', () => {
  it('answers 429 after the per-minute number of profile writes', async () => {
    const t = await setupUser();
    let last;
    for (let i = 0; i <= LIMITS.userWritesPerMinute; i++) {
      last = await api(t.app, 'PATCH', '/api/me', { name: i % 2 ? 'Layla A' : 'Layla B' }, t.jar);
    }
    assert.equal(last.status, 429);
    assert.equal(last.json.error, 'rate_limited');
    // Another account is not affected.
    const omar = await addSecondUser(t);
    assert.equal((await api(t.app, 'PUT', '/api/me/permissions', { editPositions: true, photo: true }, omar.jar)).status, 200);
  });

  it('shares the limit between permissions, seen, sign out and the name', async () => {
    const t = await setupUser();
    for (let i = 0; i < LIMITS.userWritesPerMinute; i++) {
      await api(t.app, 'PUT', '/api/me/permissions', { editPositions: true, photo: i % 2 === 0 }, t.jar);
    }
    assert.equal((await api(t.app, 'POST', '/api/me/activity/seen', {}, t.jar)).status, 429);
    assert.equal((await api(t.app, 'POST', '/api/auth/logout', {}, t.jar)).status, 429);
  });

  it('pauses name and permission changes at the content share, but sign out everywhere still works', async () => {
    const t = await setupUser();
    const month = monthOf(t.clock.now());
    await t.ctx.secureStore.putJson(usagePath(month), { v: 1, writes: LIMITS.blobWriteLimit * LIMITS.contentWriteBudgetShare });
    let res = await api(t.app, 'PATCH', '/api/me', { name: 'Layla B' }, t.jar);
    assert.equal(res.status, 503);
    assert.equal(res.json.error, 'service_paused');
    res = await api(t.app, 'PUT', '/api/me/permissions', { editPositions: false, photo: false }, t.jar);
    assert.equal(res.status, 503);
    res = await api(t.app, 'POST', '/api/me/logout-all', {}, t.jar);
    assert.equal(res.status, 200);
  });

  it('limits reads per account', async () => {
    const t = await setupUser();
    let last;
    for (let i = 0; i <= LIMITS.userReadsPerMinute; i++) last = await api(t.app, 'GET', '/api/me', undefined, t.jar);
    assert.equal(last.status, 429);
    assert.equal(last.json.error, 'rate_limited');
    t.clock.advance(61 * 1000);
    assert.equal((await api(t.app, 'GET', '/api/templates', undefined, t.jar)).status, 200);
  });
});

describe('monthly write allowance per account', () => {
  it('charges the storage writes of each request to its account', async () => {
    const t = await setupUser();
    const month = monthOf(t.clock.now());
    const before = await t.ctx.usage.getAccountWrites(month, 'u:' + t.user.id);
    await createViaApi(t, 'Home');
    const after = await t.ctx.usage.getAccountWrites(month, 'u:' + t.user.id);
    // Template, index and directory count: more than one write for one request.
    assert.ok(after - before >= 2, String(after - before));
    // Kept across instances: the flush stores the per-account count.
    await t.ctx.usage.flush();
    const stored = (await t.ctx.secureStore.getJson(usagePath(month))).value;
    assert.equal(stored.accounts['u:' + t.user.id], after);
  });

  it('stops one account at its allowance without pausing anyone else', async () => {
    const t = await setupUser();
    const omar = await addSecondUser(t);
    const month = monthOf(t.clock.now());
    const allowance = accountWriteAllowance(t.config.maxUsers);
    assert.equal(allowance, Math.floor(LIMITS.blobWriteLimit * LIMITS.contentWriteBudgetShare / LIMITS.contentShareAccounts));
    await t.ctx.usage.flush();
    await t.ctx.secureStore.putJson(usagePath(month), { v: 1, writes: 100, accounts: { ['u:' + t.user.id]: allowance } });
    const res = await api(t.app, 'POST', '/api/templates', newTemplateBody('Office'), t.jar);
    assert.equal(res.status, 429);
    assert.equal(res.json.error, 'rate_limited');
    assert.equal(res.json.retryAfter, secondsToMonthEnd(t.clock.now()));
    assert.equal((await api(t.app, 'POST', '/api/templates', newTemplateBody('Office'), omar.jar)).status, 201);
    // Reads still work.
    assert.equal((await api(t.app, 'GET', '/api/templates', undefined, t.jar)).status, 200);
  });

  it('sizes the allowance from MAX_USERS', () => {
    const share = LIMITS.blobWriteLimit * LIMITS.contentWriteBudgetShare;
    assert.equal(accountWriteAllowance(1), share);
    assert.equal(accountWriteAllowance(2), share / 2);
    assert.equal(accountWriteAllowance(500), Math.floor(share / LIMITS.contentShareAccounts));
  });
});

describe('usage meter counts reads and lists', () => {
  it('counts reads and list calls', async () => {
    const t = await setupUser();
    const month = monthOf(t.clock.now());
    const reads = await t.ctx.usage.getApproxReads(month);
    await api(t.app, 'GET', '/api/me', undefined, t.jar);
    assert.ok((await t.ctx.usage.getApproxReads(month)) > reads);
    const writes = t.ctx.usage.pending();
    await t.ctx.secureStore.list('templates/');
    assert.equal(t.ctx.usage.pending(), writes + 1);
  });

  it('shows the approximate reads in the admin usage meter', async () => {
    const { setupAdminApp, adminApi } = await import('./helpers/admin.js');
    const t = await setupAdminApp();
    const res = await adminApi(t, 'GET', '/api/admin/usage');
    assert.equal(res.status, 200);
    assert.ok(Number.isInteger(res.json.blobReadsApprox));
  });
});
