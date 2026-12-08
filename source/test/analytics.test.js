/*
 * fillmycheque - tests for the analytics counters in the usage meter, anonymising and the monthly sweep
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { LIMITS } from '../public/js/shared/limits.js';
import { anonymiseAccount, monthsBetween, sweepMonth } from '../server/repo/analytics.js';
import { newId } from '../server/crypto/ids.js';
import { CRON_PATH } from '../server/repo/meta.js';
import { runDaily } from '../server/routes/cron.js';
import { createSecureStore } from '../server/storage/secure-store.js';
import { REMOVED_KEY, anonymiseIn, cleanDays, cleanPeople, mergeStats, emptyPending, popcount } from '../server/storage/stats.js';
import { createUsageTracker, usagePath } from '../server/storage/usage.js';
import { addUser, api, makeAuthApp } from './helpers/auth.js';

const MIN = 60 * 1000;
const DAY = 24 * 60 * MIN;
const MONTH = '2026-12';

function tracker(t) {
  // Written through an uncounted secure store, as the app does.
  return createUsageTracker({ secureStore: createSecureStore(t.store, t.ctx.envelope), clock: t.clock });
}

async function stored(t, month = MONTH) {
  const rec = await t.ctx.secureStore.getJson(usagePath(month));
  return rec ? rec.value : null;
}

describe('analytics merge', () => {
  it('adds day counters and keeps the lowest mail remaining', () => {
    const pending = emptyPending();
    pending.days['07'] = { si: 2, sf: 1, ms: 3, mr: 40 };
    const first = mergeStats({}, pending, { cap: 50 });
    assert.deepEqual(first.days['07'], { si: 2, sf: 1, ms: 3, mr: 40 });
    const next = emptyPending();
    next.days['07'] = { si: 1, ms: 1, mr: 55 };
    next.days['08'] = { rq: 1 };
    const second = mergeStats(first, next, { cap: 50 });
    assert.deepEqual(second.days['07'], { si: 3, sf: 1, ms: 4, mr: 40 });
    assert.deepEqual(second.days['08'], { rq: 1 });
  });

  it('caps the prints one account adds in a day, on the stored count', () => {
    const key = 'u:' + newId();
    const p = emptyPending();
    p.prints[key] = { '07': { r: 30, t: 10 } };
    const a = mergeStats({}, p, { cap: 50 });
    assert.deepEqual(a.people[key].n, { '07': 40 });
    // A second instance adds 30 more for the same day: only 10 are counted.
    const q = emptyPending();
    q.prints[key] = { '07': { r: 30, t: 0 } };
    const b = mergeStats(a, q, { cap: 50 });
    assert.equal(b.people[key].r, 40);
    assert.equal(b.people[key].t, 10);
    assert.equal(b.people[key].n['07'], 50);
    assert.equal(b.days['07'].pr, 40);
    assert.equal(b.days['07'].pt, 10);
    // Printing marks the day active.
    assert.equal(popcount(b.people[key].a), 1);
  });

  it("counts the admin's own prints apart (ar/at) and not as activity", () => {
    const p = emptyPending();
    p.prints.admin = { '03': { r: 2, t: 1 } };
    const out = mergeStats({}, p, { cap: 50 });
    assert.deepEqual(out.days['03'], { ar: 2, at: 1 });
    assert.equal(out.people.admin.a, 0);
  });

  it('drops malformed stored values and keys', () => {
    assert.deepEqual(cleanDays({ '32': { si: 1 }, '07': { si: -1, xx: 4, pr: 2.7 } }), { '07': { pr: 2 } });
    const people = cleanPeople({ 'u:bad': { r: 1 }, ws: { r: 1 }, admin: { r: 1, t: 'x', a: -4, n: { '40': 1 } } });
    assert.deepEqual(people, { admin: { r: 1, t: 0, a: 0, n: {} } });
  });

  it('anonymises one account without touching totals', () => {
    const key = 'u:' + newId();
    const value = { v: 1, writes: 9, accounts: { [key]: 4, admin: 2 }, days: { '07': { pr: 3 } }, people: { [key]: { r: 3, t: 0, a: 64, n: { '07': 3 } } } };
    const out = anonymiseIn(value, key);
    assert.equal(out.people[key], undefined);
    // Only the print counts are kept; activity and per-day counts are dropped.
    assert.deepEqual(out.people[REMOVED_KEY], { r: 3, t: 0, a: 0, n: {} });
    // A second removed account is merged into the same entry.
    const other = 'u:' + newId();
    const both = anonymiseIn({ ...out, people: { ...out.people, [other]: { r: 1, t: 2, a: 8, n: { '04': 3 } } } }, other);
    assert.deepEqual(both.people[REMOVED_KEY], { r: 4, t: 2, a: 0, n: {} });
    assert.deepEqual(out.accounts, { admin: 2 });
    assert.deepEqual(out.days, value.days);
    assert.equal(out.writes, 9);
    assert.equal(anonymiseIn(value, 'u:' + newId()), undefined);
  });

  it('lists months across a year edge', () => {
    assert.deepEqual(monthsBetween('2025-11', '2026-02'), ['2025-11', '2025-12', '2026-01', '2026-02']);
    assert.deepEqual(monthsBetween('2026-03', '2026-02'), []);
  });
});

describe('analytics recording in the usage meter', () => {
  it('passive events never flush on their own', async () => {
    const t = makeAuthApp();
    const usage = tracker(t);
    const before = t.store.writes;
    for (let i = 0; i < 20; i++) {
      usage.recordEvent('sf');
      usage.markActive('u:' + newId());
      usage.recordMail(50);
      t.clock.advance(20 * MIN);
      await usage.afterRequest();
    }
    assert.equal(t.store.writes, before);
    await usage.flush();
    assert.equal(t.store.writes, before + 1);
    const value = await stored(t);
    const days = Object.values(value.days);
    assert.equal(days.reduce((s, d) => s + (d.sf || 0), 0), 20);
    assert.equal(days.reduce((s, d) => s + (d.ms || 0), 0), 20);
    assert.equal(Object.keys(value.people).length, 20);
  });

  it('failed sign-ins for unknown emails write nothing', async () => {
    const t = makeAuthApp();
    await api(t.app, 'GET', '/api/health');
    await t.ctx.usage.flush();
    const before = t.store.writes;
    for (let i = 0; i < 5; i++) {
      const res = await api(t.app, 'POST', '/api/auth/signin', { email: 'nobody' + i + '@example.com', password: 'Whatever-Password-1' });
      assert.equal(res.status, 401);
    }
    assert.equal(t.store.writes, before);
    await t.ctx.usage.flush();
    const value = await stored(t);
    assert.equal(value.days['07'].sf, 5);
  });

  it('flushes a print report at once, but not within 60 s of another flush', async () => {
    const t = makeAuthApp();
    const usage = tracker(t);
    const key = 'u:' + newId();
    usage.recordPrints(key, [{ day: '2026-12-07', r: 1, t: 0 }], key);
    const before = t.store.writes;
    await usage.afterRequest();
    assert.equal(t.store.writes, before + 1, 'the first report is flushed');
    t.clock.advance(30 * 1000);
    usage.recordPrints(key, [{ day: '2026-12-07', r: 1, t: 1 }], key);
    await usage.afterRequest();
    assert.equal(t.store.writes, before + 1, 'too soon after the last flush');
    t.clock.advance(31 * 1000);
    await usage.afterRequest();
    assert.equal(t.store.writes, before + 2);
    const value = await stored(t);
    assert.deepEqual(value.people[key], { r: 2, t: 1, a: 64, n: { '07': 3 } });
    assert.equal(value.days['07'].pr, 2);
    assert.equal(value.days['07'].pt, 1);
    // Each immediate flush is charged to the reporting account.
    assert.equal(value.accounts[key], 2);
  });

  it('flushes a report without a charged account only with a normal flush', async () => {
    const t = makeAuthApp();
    const usage = tracker(t);
    const before = t.store.writes;
    usage.recordPrints('u:' + newId(), [{ day: '2026-12-07', r: 1, t: 0 }]);
    await usage.afterRequest();
    assert.equal(t.store.writes, before);
    t.clock.advance(6 * 60 * MIN);
    await usage.afterRequest();
    assert.equal(t.store.writes, before + 1);
  });

  it('limits one account to a few report writes a day, however often it reports', async () => {
    const t = makeAuthApp();
    const usage = tracker(t);
    const key = 'u:' + newId();
    const before = t.store.writes;
    // A report every 10 minutes for 24 hours, as the route would pass it.
    for (let i = 0; i < 144; i++) {
      usage.recordPrints(key, [{ day: new Date(t.clock.now()).toISOString().slice(0, 10), r: 0, t: 1 }], usage.canFlushReport(key) ? key : null);
      await usage.afterRequest();
      t.clock.advance(10 * MIN);
    }
    // The 24 hours span two UTC days: 2 immediate flushes each, plus the
    // 6-hourly flushes of buffered counts.
    const writes = t.store.writes - before;
    assert.ok(writes <= 2 * LIMITS.printInstantFlushesPerDay + 4, 'writes: ' + writes);
    const v = await stored(t);
    assert.ok(v.accounts[key] <= 2 * LIMITS.printInstantFlushesPerDay);
  });

  it('flushes at most 6 reports an hour in one instance', async () => {
    const t = makeAuthApp();
    const usage = tracker(t);
    const before = t.store.writes;
    for (let i = 0; i < 10; i++) {
      // Different accounts, so only the per-instance hourly limit applies.
      const charge = 'u:' + newId();
      usage.recordPrints('admin', [{ day: '2026-12-07', r: 1, t: 0 }], charge);
      await usage.afterRequest();
      t.clock.advance(2 * MIN);
    }
    // 6 immediate flushes; the rest waits for a normal flush.
    assert.equal(t.store.writes - before, 6);
    // The rest rides the next normal flush.
    t.clock.advance(6 * 60 * MIN);
    await usage.afterRequest();
    assert.equal(t.store.writes - before, 7);
    assert.equal((await stored(t)).people.admin.r, 10);
  });

  it('keeps a report buffered above the content share of the budget', async () => {
    const t = makeAuthApp();
    await t.ctx.secureStore.putJson(usagePath(MONTH), { v: 1, writes: Math.ceil(LIMITS.blobWriteLimit * LIMITS.contentWriteBudgetShare), reads: 0, accounts: {} });
    const usage = tracker(t);
    const before = t.store.writes;
    const key = 'u:' + newId();
    usage.recordPrints(key, [{ day: '2026-12-07', r: 1, t: 0 }], key);
    await usage.afterRequest();
    assert.equal(t.store.writes, before);
    // It rides the next normal flush (after a write).
    t.clock.advance(16 * MIN);
    await usage.afterRequest();
    assert.equal(t.store.writes, before);
    usage.recordWrite();
    await usage.afterRequest();
    assert.equal(t.store.writes, before + 1);
    assert.equal((await stored(t)).days['07'].pr, 1);
  });

  it('writes one file per flush and counts its own writes and reads in the day', async () => {
    const t = makeAuthApp();
    const usage = tracker(t);
    usage.recordWrite();
    usage.recordWrite();
    usage.recordRead();
    usage.recordEvent('si');
    const before = t.store.writes;
    await usage.flush();
    assert.equal(t.store.writes, before + 1);
    const value = await stored(t);
    assert.equal(value.writes, 3);
    assert.deepEqual(value.days['07'], { si: 1, w: 3, r: 1 });
  });

  it('drops passive counts at a month change but files late print reports in their month', async () => {
    const t = makeAuthApp({ now: Date.UTC(2026, 10, 30, 23, 50) });
    const usage = tracker(t);
    usage.recordEvent('rq');
    t.clock.advance(20 * MIN);
    // Now 1 December: the November counter is dropped.
    usage.recordEvent('si');
    usage.recordPrints('u:' + newId(), [{ day: '2026-11-30', r: 2, t: 0 }, { day: '2026-12-01', r: 1, t: 0 }]);
    await usage.flush();
    const dec = await stored(t, '2026-12');
    const nov = await stored(t, '2026-11');
    assert.equal(dec.days['01'].si, 1);
    assert.equal(dec.days['01'].pr, 1);
    assert.equal(dec.days['30'], undefined);
    assert.equal(nov.days['30'].pr, 2);
    assert.equal(nov.days['30'].rq, undefined);
  });

  it('forgets the unflushed counts of a deleted account', async () => {
    const t = makeAuthApp();
    const usage = tracker(t);
    const key = 'u:' + newId();
    usage.markActive(key);
    usage.recordPrints(key, [{ day: '2026-12-07', r: 1, t: 0 }]);
    usage.recordAccountWrites(key, 3);
    usage.forgetAccount(key);
    usage.recordEvent('dl');
    await usage.flush();
    const value = await stored(t);
    assert.equal(value.people[key], undefined);
    assert.equal(value.accounts[key], undefined);
    assert.equal(value.days['07'].dl, 1);
  });
});

describe('anonymising removed accounts', () => {
  it('merges the print counts in every month since the account was created and drops the rest', async () => {
    const t = makeAuthApp();
    const id = newId();
    const key = 'u:' + id;
    const other = 'u:' + newId();
    for (const month of ['2026-10', '2026-11', '2026-12']) {
      await t.ctx.secureStore.putJson(usagePath(month), {
        v: 1, writes: 5, reads: 1, accounts: { [key]: 2, [other]: 1 },
        days: { '02': { pr: 4 } }, people: { [key]: { r: 4, t: 1, a: 2, n: { '02': 5 } }, [other]: { r: 1, t: 0, a: 2, n: {} } }
      });
    }
    const changed = await anonymiseAccount(t.ctx, id, '2026-10-05T10:00:00.000Z');
    assert.equal(changed, 3);
    for (const month of ['2026-10', '2026-11', '2026-12']) {
      const v = await stored(t, month);
      assert.equal(v.people[key], undefined);
      assert.equal(v.accounts[key], undefined);
      assert.ok(v.people[other]);
      const xs = Object.keys(v.people).filter((k) => k.startsWith('x:'));
      assert.deepEqual(xs, [REMOVED_KEY]);
      // No activity pattern is left to match the person by.
      assert.deepEqual(v.people[REMOVED_KEY], { r: 4, t: 1, a: 0, n: {} });
      assert.deepEqual(v.days, { '02': { pr: 4 } });
    }
  });

  it('writes nothing when the account has no entries', async () => {
    const t = makeAuthApp();
    await t.ctx.secureStore.putJson(usagePath(MONTH), { v: 1, writes: 1, reads: 0, accounts: {}, people: {} });
    const before = t.store.writes;
    assert.equal(await anonymiseAccount(t.ctx, newId(), '2026-12-01T00:00:00.000Z'), 0);
    assert.equal(t.store.writes, before);
  });

  it('runs when an admin removes an account and when a user deletes theirs', async () => {
    const t = makeAuthApp();
    const user = await addUser(t.ctx, { email: 'nadia@example.com' });
    const key = 'u:' + user.id;
    t.ctx.usage.recordPrints(key, [{ day: '2026-12-07', r: 3, t: 1 }]);
    await t.ctx.usage.flush();
    assert.ok((await stored(t)).people[key]);
    const { deleteUserData } = await import('../server/repo/user-data.js');
    await deleteUserData(t.ctx, user);
    const v = await stored(t);
    assert.equal(v.people[key], undefined);
    assert.equal(v.days['07'].pr, 3);
    assert.equal(Object.keys(v.people).filter((k) => k.startsWith('x:')).length, 1);
  });

  it('the monthly sweep anonymises entries of accounts that no longer exist', async () => {
    const t = makeAuthApp();
    const kept = await addUser(t.ctx, { email: 'kept@example.com' });
    const gone = 'u:' + newId();
    for (const month of ['2026-11', '2026-12']) {
      await t.ctx.secureStore.putJson(usagePath(month), {
        v: 1, writes: 1, reads: 0, accounts: {}, days: {},
        people: { [gone]: { r: 2, t: 0, a: 1, n: {} }, ['u:' + kept.id]: { r: 1, t: 0, a: 1, n: {} }, admin: { r: 1, t: 0, a: 0, n: {} } }
      });
    }
    const out = await runDaily(t.ctx, { budgetMs: 60_000 });
    assert.equal(out.ok, true);
    for (const month of ['2026-11', '2026-12']) {
      const v = await stored(t, month);
      assert.equal(v.people[gone], undefined);
      assert.ok(v.people['u:' + kept.id]);
      assert.ok(v.people.admin);
    }
    assert.equal((await t.ctx.secureStore.getJson(CRON_PATH)).value.statsMonth, '2026-12');
    // Once a month: a second run the same month reads no usage file.
    await t.ctx.secureStore.putJson(usagePath('2026-12'), { v: 1, writes: 1, reads: 0, accounts: {}, days: {}, people: { [gone]: { r: 1, t: 0, a: 1, n: {} } } });
    await runDaily(t.ctx, { budgetMs: 60_000 });
    assert.ok((await stored(t, '2026-12')).people[gone]);
  });

  it('the sweep never anonymises an account that exists but was not listed', async () => {
    const t = makeAuthApp();
    // Created after the user listing the sweep was given.
    const late = await addUser(t.ctx, { email: 'late@example.com' });
    const gone = 'u:' + newId();
    await t.ctx.secureStore.putJson(usagePath(MONTH), {
      v: 1, people: { ['u:' + late.id]: { r: 2, t: 0, a: 1, n: { '01': 2 } }, [gone]: { r: 1, t: 0, a: 1, n: {} } }
    });
    assert.equal(await sweepMonth(t.ctx, MONTH, new Set()), 1);
    const v = await stored(t);
    assert.deepEqual(v.people['u:' + late.id], { r: 2, t: 0, a: 1, n: { '01': 2 } });
    assert.equal(v.people[gone], undefined);
  });

  it('sweepMonth writes nothing when every entry is known', async () => {
    const t = makeAuthApp();
    const id = newId();
    await t.ctx.secureStore.putJson(usagePath(MONTH), { v: 1, people: { ['u:' + id]: { r: 1, t: 0, a: 1, n: {} } } });
    const before = t.store.writes;
    assert.equal(await sweepMonth(t.ctx, MONTH, new Set([id])), 0);
    assert.equal(t.store.writes, before);
    t.clock.advance(DAY);
  });
});
