/*
 * fillmycheque - tests for the admin analytics route (/api/admin/analytics)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { newId } from '../server/crypto/ids.js';
import { monthRange, parseMonths } from '../server/routes/admin-analytics.js';
import { usagePath } from '../server/storage/usage.js';
import { MIN, adminApi, setupAdminApp } from './helpers/admin.js';
import { T0 } from './helpers/app.js';
import { addUser, api, signIn } from './helpers/auth.js';

const ROUTE = '/api/admin/analytics';

describe('analytics range', () => {
  it('reads months as 1 to 36 or all', () => {
    assert.equal(parseMonths(null), 12);
    assert.equal(parseMonths('3'), 3);
    assert.equal(parseMonths('all'), 'all');
    for (const bad of ['0', '37', '-1', '2.5', 'x', '100']) {
      assert.throws(() => parseMonths(bad), (err) => err.status === 400);
    }
  });

  it('builds the month list, oldest first, across a year edge and capped at 36', () => {
    assert.deepEqual(monthRange(3, Date.UTC(2027, 0, 10), null), ['2026-11', '2026-12', '2027-01']);
    assert.deepEqual(monthRange('all', T0, '2026-10-02T00:00:00.000Z'), ['2026-10', '2026-11', '2026-12']);
    assert.equal(monthRange('all', T0, '2020-01-01T00:00:00.000Z').length, 36);
  });
});

describe('GET /api/admin/analytics', () => {
  it('needs an admin session; a user session answers 401', async () => {
    const t = await setupAdminApp();
    await addUser(t.ctx, { email: 'rania@example.com' });
    const jar = await signIn(t, 'rania@example.com');
    for (const j of [undefined, jar]) assert.equal((await api(t.app, 'GET', ROUTE, undefined, j)).status, 401);
    assert.equal((await api(t.app, 'GET', ROUTE + '?months=99', undefined, t.admin.jar)).status, 400);
  });

  it('answers counts per day, users from the directory, removed accounts apart, never the workspace', async () => {
    const t = await setupAdminApp();
    const active = await addUser(t.ctx, { email: 'hana@example.com', name: 'Hana' });
    const jar = await signIn(t, 'hana@example.com');
    assert.equal((await api(t.app, 'POST', '/api/prints', { days: [{ day: '2026-12-07', r: 4, t: 1 }] }, jar)).status, 200);
    // The admin's own workspace: a template and prints.
    assert.equal((await adminApi(t, 'POST', '/api/admin/workspace/prints', { days: [{ day: '2026-12-07', r: 2, t: 0 }] })).status, 200);
    // A removed account's earlier counts stay only in the totals.
    const gone = 'u:' + newId();
    await t.ctx.secureStore.putJson(usagePath('2026-11'), {
      v: 1, writes: 40, reads: 90, accounts: {}, days: { '20': { pr: 7, si: 2 } },
      people: { [gone]: { r: 7, t: 0, a: 1 << 19, n: { '20': 7 } } }
    });

    const res = await adminApi(t, 'GET', ROUTE + '?months=2');
    assert.equal(res.status, 200, res.text);
    const body = res.json;
    assert.deepEqual(body.months.map((m) => m.month), ['2026-11', '2026-12']);
    assert.equal(body.since, '2026-11');
    assert.equal(body.today, '2026-12-07');
    assert.equal(body.limits.blobWrites, 2000);
    assert.equal(body.limits.blobReads, 10000);
    assert.equal(body.limits.emailDaily, 100);
    const dec = body.months[1];
    assert.equal(dec.days['07'].pr, 4);
    assert.equal(dec.days['07'].pt, 1);
    assert.equal(dec.days['07'].ar, 2);
    assert.ok(dec.days['07'].si >= 1);
    assert.equal(dec.days['07'].au, 1);
    assert.equal(dec.mau, 1);
    assert.deepEqual(dec.adminPrints, { r: 2, t: 0 });
    assert.equal(body.months[0].days['20'].pr, 7);
    assert.deepEqual(body.removed, { real: 7, test: 0, entries: 1 });
    assert.equal(body.people.length, 1);
    const hana = body.people[0];
    assert.equal(hana.id, active.id);
    assert.deepEqual(hana.prints, { real: 4, test: 1 });
    assert.equal(hana.lastPrintDay, '2026-12-07');
    assert.equal(body.activeUsers.today, 1);
    assert.deepEqual(body.directory, { pending: 0, active: 1, blocked: 0, total: 1 });
    // Nothing from the workspace or its id is listed as a user.
    const wsId = (await adminApi(t, 'GET', '/api/admin/workspace/me')).json.id;
    assert.ok(!JSON.stringify(body).includes(wsId));
  });

  it('caches closed months for an hour and always reads the current month', async () => {
    const t = await setupAdminApp();
    await t.ctx.secureStore.putJson(usagePath('2026-11'), { v: 1, writes: 10, reads: 0, accounts: {}, days: { '01': { si: 1 } } });
    assert.equal((await adminApi(t, 'GET', ROUTE + '?months=2')).json.months[0].days['01'].si, 1);
    await t.ctx.secureStore.putJson(usagePath('2026-11'), { v: 1, writes: 10, reads: 0, accounts: {}, days: { '01': { si: 5 } } });
    t.clock.advance(10 * MIN);
    assert.equal((await adminApi(t, 'GET', ROUTE + '?months=2')).json.months[0].days['01'].si, 1);
    t.clock.advance(25 * MIN);
    assert.equal((await adminApi(t, 'GET', ROUTE + '?months=2')).json.months[0].days['01'].si, 1);
    t.clock.advance(26 * MIN);
    assert.equal((await adminApi(t, 'GET', ROUTE + '?months=2')).json.months[0].days['01'].si, 5);
  });

  it('writes nothing and counts its reads', async () => {
    const t = await setupAdminApp();
    await t.ctx.usage.flush();
    const writes = t.store.writes;
    const reads = t.ctx.usage.peek('2026-12').reads;
    assert.equal((await adminApi(t, 'GET', ROUTE + '?months=3')).status, 200);
    assert.equal(t.store.writes, writes);
    assert.ok(t.ctx.usage.peek('2026-12').reads > reads);
  });
});
