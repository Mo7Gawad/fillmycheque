/*
 * fillmycheque - tests for the print reports (/api/prints, /api/admin/workspace/prints)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { LIMITS } from '../public/js/shared/limits.js';
import { parseReport } from '../server/routes/prints.js';
import { usagePath } from '../server/storage/usage.js';
import { adminApi, setupAdminApp } from './helpers/admin.js';
import { T0 } from './helpers/app.js';
import { addUser, api, makeAuthApp, signIn } from './helpers/auth.js';

const TODAY = '2026-12-07';
const WS_PRINTS = '/api/admin/workspace/prints';

async function stored(t) {
  await t.ctx.usage.flush();
  const rec = await t.ctx.secureStore.getJson(usagePath('2026-12'));
  return rec ? rec.value : null;
}

async function userApp() {
  const t = makeAuthApp();
  const user = await addUser(t.ctx, { email: 'farah@example.com' });
  const jar = await signIn(t, 'farah@example.com');
  return { ...t, user, jar };
}

describe('print report validation', () => {
  it('accepts 1 to 7 days within the last 7 UTC days, whole counts up to the cap', () => {
    const now = T0;
    assert.deepEqual(parseReport([{ day: TODAY, r: 2, t: 1 }], now), [{ day: TODAY, r: 2, t: 1 }]);
    assert.deepEqual(parseReport([{ day: '2026-12-01', r: 0, t: LIMITS.printReportMax }], now), [{ day: '2026-12-01', r: 0, t: 20 }]);
    // Zero entries are accepted and dropped.
    assert.deepEqual(parseReport([{ day: TODAY, r: 0, t: 0 }], now), []);
    const bad = [
      [], 'x', null, [{ day: '2026-11-30', r: 1, t: 0 }], [{ day: '2026-12-08', r: 1, t: 0 }],
      [{ day: TODAY, r: 21, t: 0 }], [{ day: TODAY, r: -1, t: 0 }], [{ day: TODAY, r: 1.5, t: 0 }],
      [{ day: TODAY, r: 1, t: 0 }, { day: TODAY, r: 1, t: 0 }], [{ day: TODAY, r: 1, t: 0, payee: 'x' }],
      [{ day: '07/12/2026', r: 1, t: 0 }], Array.from({ length: 8 }, () => ({ day: TODAY, r: 1, t: 0 }))
    ];
    for (const days of bad) {
      assert.throws(() => parseReport(days, now), (err) => err.status === 400 && err.code === 'invalid_input', JSON.stringify(days));
    }
  });

  it('accepts days of the previous month only on the first day of a month', () => {
    const first = Date.UTC(2026, 11, 1, 10);
    assert.deepEqual(parseReport([{ day: '2026-11-30', r: 1, t: 0 }], first), [{ day: '2026-11-30', r: 1, t: 0 }]);
    const second = Date.UTC(2026, 11, 2, 10);
    assert.deepEqual(parseReport([{ day: '2026-11-30', r: 1, t: 0 }, { day: '2026-12-02', r: 1, t: 0 }], second),
      [{ day: '2026-12-02', r: 1, t: 0 }]);
  });
});

describe('POST /api/prints', () => {
  it('counts a user report under the user and in the day totals, with no write of its own', async () => {
    const t = await userApp();
    await t.ctx.usage.flush();
    const res = await api(t.app, 'POST', '/api/prints', { days: [{ day: TODAY, r: 3, t: 2 }] }, t.jar);
    assert.equal(res.status, 200, res.text);
    const v = await stored(t);
    assert.equal(v.days['07'].pr, 3);
    assert.equal(v.days['07'].pt, 2);
    assert.equal(v.people['u:' + t.user.id].r, 3);
    assert.equal(v.people['u:' + t.user.id].t, 2);
  });

  it('needs a user session; an admin cookie does not count', async () => {
    const t = await setupAdminApp();
    for (const jar of [undefined, t.admin.jar]) {
      const res = await api(t.app, 'POST', '/api/prints', { days: [{ day: TODAY, r: 1, t: 0 }] }, jar);
      assert.equal(res.status, 401);
    }
  });

  it('refuses another origin and unknown fields', async () => {
    const t = await userApp();
    const origin = await api(t.app, 'POST', '/api/prints', { days: [{ day: TODAY, r: 1, t: 0 }] }, t.jar, { origin: 'https://evil.example' });
    assert.equal(origin.status, 403);
    assert.equal(origin.json.error, 'bad_origin');
    // Only counts can be sent: no field for cheque details exists.
    const extra = await api(t.app, 'POST', '/api/prints', { days: [{ day: TODAY, r: 1, t: 0 }], amount: '100' }, t.jar);
    assert.equal(extra.status, 400);
    assert.equal(extra.json.field, 'amount');
    const late = await api(t.app, 'POST', '/api/prints', { days: [{ day: '2026-11-01', r: 1, t: 0 }] }, t.jar);
    assert.equal(late.status, 400);
    const many = await api(t.app, 'POST', '/api/prints', { days: [{ day: TODAY, r: 99, t: 0 }] }, t.jar);
    assert.equal(many.status, 400);
  });

  it('limits reports per account (429) and caps the stored prints per day', async () => {
    const t = await userApp();
    let limited = null;
    for (let i = 0; i < LIMITS.printReportsPerHour + 1; i++) {
      const res = await api(t.app, 'POST', '/api/prints', { days: [{ day: TODAY, r: 20, t: 0 }] }, t.jar);
      if (res.status === 429) {
        limited = res;
        break;
      }
      assert.equal(res.status, 200);
    }
    assert.ok(limited, 'the limiter answered 429');
    assert.equal(limited.json.error, 'rate_limited');
    const v = await stored(t);
    assert.equal(v.people['u:' + t.user.id].r, LIMITS.printsCountedPerDay);
    assert.equal(v.days['07'].pr, LIMITS.printsCountedPerDay);
  });
});

describe('report writes', () => {
  it('charges an immediate flush to the account and stops when its allowance is used up', async () => {
    const t = await userApp();
    const key = 'u:' + t.user.id;
    await t.ctx.usage.flush();
    t.clock.advance(LIMITS.printFlushGap);
    const before = t.store.writes;
    const res = await api(t.app, 'POST', '/api/prints', { days: [{ day: TODAY, r: 1, t: 0 }] }, t.jar);
    assert.equal(res.status, 200);
    assert.equal(t.store.writes, before + 1, 'flushed at once');
    const rec = await t.ctx.secureStore.getJson(usagePath('2026-12'));
    assert.equal(rec.value.accounts[key], 1);

    // Allowance used up: reports wait for a normal flush.
    await t.ctx.secureStore.updateJson(usagePath('2026-12'), (v) => ({ ...v, accounts: { ...v.accounts, [key]: 100000 } }));
    t.clock.advance(LIMITS.printFlushGap);
    const mid = t.store.writes;
    const again = await api(t.app, 'POST', '/api/prints', { days: [{ day: TODAY, r: 1, t: 0 }] }, t.jar);
    assert.equal(again.status, 200);
    assert.equal(t.store.writes, mid);
  });
});

describe('POST /api/admin/workspace/prints', () => {
  it('never extends the admin idle time', async () => {
    const t = await setupAdminApp();
    t.clock.advance(20 * 60 * 1000);
    const res = await adminApi(t, 'POST', WS_PRINTS, { days: [{ day: TODAY, r: 1, t: 0 }] });
    assert.equal(res.status, 200, res.text);
    t.clock.advance(15 * 60 * 1000);
    const me = await adminApi(t, 'GET', '/api/admin/workspace/me');
    assert.equal(me.status, 401, 'idle since the last admin action');
  });

  it("counts the admin's own prints apart from users", async () => {
    const t = await setupAdminApp();
    const res = await adminApi(t, 'POST', WS_PRINTS, { days: [{ day: TODAY, r: 2, t: 4 }] });
    assert.equal(res.status, 200, res.text);
    const v = await stored(t);
    assert.equal(v.days['07'].ar, 2);
    assert.equal(v.days['07'].at, 4);
    assert.equal(v.days['07'].pr, undefined);
    assert.deepEqual({ r: v.people.admin.r, t: v.people.admin.t }, { r: 2, t: 4 });
    // The workspace id never becomes a per-account entry.
    assert.ok(Object.keys(v.people).every((k) => k === 'admin' || k.startsWith('u:') || k.startsWith('x:')));
  });

  it('needs an admin session: a user cookie answers 401', async () => {
    const t = await setupAdminApp();
    await addUser(t.ctx, { email: 'samir@example.com' });
    const jar = await signIn(t, 'samir@example.com');
    for (const j of [undefined, jar]) {
      const res = await api(t.app, 'POST', WS_PRINTS, { days: [{ day: TODAY, r: 1, t: 0 }] }, j);
      assert.equal(res.status, 401);
    }
    const origin = await api(t.app, 'POST', WS_PRINTS, { days: [{ day: TODAY, r: 1, t: 0 }] }, t.admin.jar, { origin: null });
    assert.equal(origin.status, 403);
  });
});
