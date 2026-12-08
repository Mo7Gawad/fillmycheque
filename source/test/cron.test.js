/*
 * fillmycheque - tests for the daily job (/api/cron/daily)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { newId } from '../server/crypto/ids.js';
import * as audit from '../server/repo/audit.js';
import * as directory from '../server/repo/directory.js';
import * as emailIndex from '../server/repo/email-index.js';
import { CRON_PATH } from '../server/repo/meta.js';
import { runDaily } from '../server/routes/cron.js';
import * as otp from '../server/repo/otp.js';
import { createTemplate, getIndex, indexPath, keepPrevious, prevPath } from '../server/repo/templates.js';
import { getUser, updateUser, userPath } from '../server/repo/users.js';
import { addUser, api, makeAuthApp } from './helpers/auth.js';
import { newTemplateBody } from './helpers/templates.js';

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const BEARER = 'Bearer test-cron-secret-0123456789';

function runCron(t, authorization = BEARER) {
  const headers = authorization === null ? {} : { authorization };
  return api(t.app, 'GET', '/api/cron/daily', undefined, undefined, { headers, origin: null });
}

/** Adds a user created `ageMs` before the current fake time. */
async function addUserAged(t, email, ageMs, status) {
  t.clock.advance(-ageMs);
  const user = await addUser(t.ctx, { email, status, password: status === 'pending' ? null : undefined });
  t.clock.advance(ageMs);
  return user;
}

async function exists(t, pathname) {
  return (await t.store.read(pathname)) !== null;
}

function digests(t) {
  return t.mail.captured.filter((m) => m.template === 'admin_digest');
}

describe('daily job', () => {
  it('requires the CRON_SECRET bearer', async () => {
    const t = makeAuthApp();
    for (const header of [null, '', 'Bearer', 'Bearer wrong-secret-0123456789', 'Basic test-cron-secret-0123456789',
      'bearer test-cron-secret-0123456789', BEARER + 'x', BEARER + ' x']) {
      const res = await runCron(t, header);
      assert.equal(res.status, 401, String(header));
      assert.deepEqual(res.json, { error: 'unauthorized' });
    }
    assert.equal(await exists(t, CRON_PATH), false, 'nothing ran');
    const ok = await runCron(t);
    assert.equal(ok.status, 200);
    assert.equal(ok.json.ok, true);
    assert.equal(ok.headers['cache-control'], 'no-store');
  });

  it('accepts the call without an Origin header and refuses other methods', async () => {
    const t = makeAuthApp();
    assert.equal((await runCron(t)).status, 200);
    const post = await api(t.app, 'POST', '/api/cron/daily', {}, undefined, { headers: { authorization: BEARER } });
    assert.equal(post.status, 405);
  });

  it('sends no digest when nothing is pending', async () => {
    const t = makeAuthApp();
    await addUserAged(t, 'layla@example.net', DAY, 'active');
    const res = await runCron(t);
    assert.equal(res.json.digest, false);
    assert.equal(digests(t).length, 0);
    assert.deepEqual(res.json.purged, { pending: 0, prev: 0, otp: 0, audit: 0, orphans: 0 });
    assert.deepEqual(res.json.reconciled, { added: 0, removed: 0 });
    const { items } = await audit.list(t.ctx, { action: 'system.purge' });
    assert.equal(items.length, 0, 'no purge event when nothing was deleted');
  });

  it('sends one digest with counts only, and no second one the same day', async () => {
    const t = makeAuthApp();
    await addUserAged(t, 'omar@example.org', 2 * DAY, 'pending');
    await addUserAged(t, 'sara@example.com', HOUR, 'pending');
    const first = await runCron(t);
    assert.equal(first.json.digest, true);
    assert.equal(digests(t).length, 1);
    const mail = digests(t)[0];
    assert.equal(mail.to, 'admin@example.test');
    assert.deepEqual(mail.data, { count: 2, newCount: 2 });
    const events = await audit.list(t.ctx, { action: 'system.digest' });
    assert.equal(events.items.length, 1);
    assert.equal(events.items[0].actor, 'system');
    assert.equal(events.items[0].userEmail, null);

    // Started again by hand later the same day: no second email.
    t.clock.advance(3 * HOUR);
    const second = await runCron(t);
    assert.equal(second.status, 200);
    assert.equal(second.json.digest, false);
    assert.equal(digests(t).length, 1);

    // Next day: one more request; the new count covers only it.
    t.clock.advance(DAY - 3 * HOUR - MIN);
    await addUserAged(t, 'nadia@example.com', MIN, 'pending');
    t.clock.advance(MIN);
    const third = await runCron(t);
    assert.equal(third.json.digest, true);
    assert.deepEqual(digests(t)[1].data, { count: 3, newCount: 1 });
  });

  it('retries the digest on the next run when the relay was down', async () => {
    const t = makeAuthApp();
    await addUserAged(t, 'omar@example.org', HOUR, 'pending');
    t.mail.fail = true;
    const res = await runCron(t);
    assert.equal(res.status, 200);
    assert.equal(res.json.ok, false);
    assert.equal(res.json.digest, false);
    t.mail.fail = false;
    t.clock.advance(HOUR);
    const again = await runCron(t);
    assert.equal(again.json.digest, true);
    assert.deepEqual(digests(t)[0].data, { count: 1, newCount: 1 });
  });

  it('removes pending requests older than 30 days and keeps the rest', async () => {
    const t = makeAuthApp();
    const old = await addUserAged(t, 'old@example.org', 31 * DAY, 'pending');
    const recent = await addUserAged(t, 'recent@example.org', 29 * DAY, 'pending');
    const oldActive = await addUserAged(t, 'active@example.org', 90 * DAY, 'active');
    await otp.issue(t.ctx, old.id, 'setup', newId(), t.clock.now() - 2 * HOUR);

    const res = await runCron(t);
    assert.equal(res.json.purged.pending, 1);
    assert.equal(await getUser(t.ctx, old.id), null);
    assert.equal(await emailIndex.lookup(t.ctx, 'old@example.org'), null);
    assert.equal(await exists(t, otp.otpPath(old.id)), false);
    const dir = await directory.get(t.ctx);
    assert.deepEqual(dir.users.map((e) => e.id).sort(), [recent.id, oldActive.id].sort());
    assert.ok(await getUser(t.ctx, recent.id));
    assert.equal(await emailIndex.lookup(t.ctx, 'recent@example.org'), recent.id);
    assert.ok(await getUser(t.ctx, oldActive.id));

    const purge = await audit.list(t.ctx, { action: 'system.purge' });
    assert.equal(purge.items.length, 1);
    assert.match(purge.items[0].detail, /1 pending requests/);
  });

  it('purges requests blocked before approval after 30 days, never blocked accounts', async () => {
    const t = makeAuthApp();
    const oldRequest = await addUserAged(t, 'spam@example.org', 31 * DAY, 'pending');
    const newRequest = await addUserAged(t, 'fresh@example.org', 10 * DAY, 'pending');
    const account = await addUserAged(t, 'layla@example.net', 90 * DAY, 'active');
    for (const u of [oldRequest, newRequest, account]) {
      await updateUser(t.ctx, u.id, (rec) => ({ ...rec, status: 'blocked' }));
      const found = await getUser(t.ctx, u.id);
      await directory.upsertEntry(t.ctx, directory.entryFromUser(found.user));
    }

    const res = await runCron(t);
    assert.equal(res.json.purged.pending, 1);
    assert.equal(await getUser(t.ctx, oldRequest.id), null);
    assert.equal(await emailIndex.lookup(t.ctx, 'spam@example.org'), null);
    assert.ok(await getUser(t.ctx, newRequest.id));
    assert.ok(await getUser(t.ctx, account.id));
    const dir = await directory.get(t.ctx);
    assert.deepEqual(dir.users.map((e) => e.id).sort(), [newRequest.id, account.id].sort());
  });

  it('deletes expired kept versions and clears prevUntil', async () => {
    const t = makeAuthApp();
    const user = await addUserAged(t, 'layla@example.net', 60 * DAY, 'active');
    const expired = await createTemplate(t.ctx, user.id, newTemplateBody('Home'));
    const kept = await createTemplate(t.ctx, user.id, newTemplateBody('Office'));
    const past = new Date(t.clock.now() - HOUR).toISOString();
    const future = new Date(t.clock.now() + 5 * DAY).toISOString();
    await keepPrevious(t.ctx, user.id, expired.id, expired, null, past);
    await keepPrevious(t.ctx, user.id, kept.id, kept, null, future);
    await t.ctx.secureStore.updateJson(indexPath(user.id), (index) => {
      for (const item of index.items) item.prevUntil = item.id === expired.id ? past : future;
      return index;
    });

    const res = await runCron(t);
    assert.equal(res.json.purged.prev, 1);
    assert.equal(await exists(t, prevPath(user.id, expired.id)), false);
    assert.equal(await exists(t, prevPath(user.id, kept.id)), true);
    const { index } = await getIndex(t.ctx, user.id);
    assert.equal(index.items.find((i) => i.id === expired.id).prevUntil, null);
    assert.equal(index.items.find((i) => i.id === kept.id).prevUntil, future);
    assert.equal(index.items.length, 2, 'the templates themselves stay');
  });

  it('deletes stale code records only', async () => {
    const t = makeAuthApp();
    const a = await addUserAged(t, 'a@example.org', 60 * DAY, 'active');
    const b = await addUserAged(t, 'b@example.org', 60 * DAY, 'active');
    const c = await addUserAged(t, 'c@example.org', 60 * DAY, 'active');
    const now = t.clock.now();
    // a: last code sent 25 hours ago and long expired.
    await otp.issue(t.ctx, a.id, 'signin', newId(), now - 25 * HOUR);
    // b: a code sent an hour ago still counts towards today's limits.
    await otp.issue(t.ctx, b.id, 'signin', newId(), now - HOUR);
    // c: a reset code sent 2 minutes ago is still outstanding.
    await otp.issue(t.ctx, c.id, 'reset', newId(), now - 2 * MIN);

    const res = await runCron(t);
    assert.equal(res.json.purged.otp, 1);
    assert.equal(await exists(t, otp.otpPath(a.id)), false);
    assert.equal(await exists(t, otp.otpPath(b.id)), true);
    assert.equal(await exists(t, otp.otpPath(c.id)), true);
  });

  it('decides staleness from the slots and both send lists', () => {
    const now = Date.UTC(2026, 11, 7, 8);
    const iso = (ms) => new Date(ms).toISOString();
    const slot = (expiresAt) => ({ mac: 'ab', purpose: 'signin', flowId: 'f', issuedAt: iso(now - DAY), expiresAt, attempts: 0 });
    assert.equal(otp.isStale(null, now), true);
    assert.equal(otp.isStale({ v: 2, current: { signin: null }, sends: [iso(now - 25 * HOUR)], sendsUnauth: [] }, now), true);
    assert.equal(otp.isStale({ v: 2, current: { signin: slot(iso(now + MIN)) }, sends: [], sendsUnauth: [] }, now), false);
    assert.equal(otp.isStale({ v: 2, current: { signin: slot(iso(now - MIN)) }, sends: [], sendsUnauth: [] }, now), true);
    assert.equal(otp.isStale({ v: 2, current: {}, sends: [], sendsUnauth: [iso(now - HOUR)] }, now), false);
    // Version 1 record with a single live code.
    assert.equal(otp.isStale({ v: 1, current: slot(iso(now + MIN)), sends: [] }, now), false);
  });

  it('deletes audit events older than 400 days by file name, without reading them', async () => {
    const t = makeAuthApp();
    t.clock.advance(-401 * DAY);
    const old = await audit.append(t.ctx, { action: 'user.approved', actor: 'admin', detail: 'Old' });
    t.clock.advance(2 * DAY);
    const young = await audit.append(t.ctx, { action: 'user.approved', actor: 'admin', detail: 'Kept' });
    t.clock.advance(399 * DAY);

    const reads = [];
    const read = t.store.read;
    t.store.read = (p) => {
      reads.push(p);
      return read(p);
    };
    const res = await runCron(t);
    t.store.read = read;
    assert.equal(res.json.purged.audit, 1);
    assert.equal(await exists(t, old.pathname), false);
    assert.equal(await exists(t, young.pathname), true);
    assert.deepEqual(reads.filter((p) => p === old.pathname || p === young.pathname), []);
  });

  it('reconciles the directory with the user files', async () => {
    const t = makeAuthApp();
    const listed = await addUserAged(t, 'listed@example.org', DAY, 'active');
    const missing = await addUserAged(t, 'missing@example.org', DAY, 'active');
    await createTemplate(t.ctx, missing.id, newTemplateBody('Home'));
    await directory.removeEntry(t.ctx, missing.id);
    const ghostId = newId();
    await directory.upsertEntry(t.ctx, { id: ghostId, email: 'ghost@example.org', name: 'Ghost', status: 'active' });

    const res = await runCron(t);
    assert.deepEqual(res.json.reconciled, { added: 1, removed: 1 });
    const dir = await directory.get(t.ctx);
    assert.deepEqual(dir.users.map((e) => e.id).sort(), [listed.id, missing.id].sort());
    const added = dir.users.find((e) => e.id === missing.id);
    assert.equal(added.email, 'missing@example.org');
    assert.equal(added.templates, 1);
    assert.equal(await exists(t, userPath(listed.id)), true);

    const again = await runCron(t);
    assert.deepEqual(again.json.reconciled, { added: 0, removed: 0 });
  });

  it('records the run in meta/cron.enc', async () => {
    const t = makeAuthApp();
    await addUserAged(t, 'omar@example.org', HOUR, 'pending');
    await runCron(t);
    const state = (await t.ctx.secureStore.getJson(CRON_PATH)).value;
    const nowIso = new Date(t.clock.now()).toISOString();
    // statsMonth: the month's analytics sweep ran (saved with the same write).
    assert.deepEqual(state, { v: 1, lastRunAt: nowIso, lastDigestAt: nowIso, statsMonth: nowIso.slice(0, 7) });
    t.clock.advance(HOUR);
    await runCron(t);
    const later = (await t.ctx.secureStore.getJson(CRON_PATH)).value;
    assert.equal(later.lastRunAt, new Date(t.clock.now()).toISOString());
    assert.equal(later.lastDigestAt, nowIso);
  });

  it('keeps going when one step fails', async () => {
    const t = makeAuthApp();
    await addUserAged(t, 'old@example.org', 31 * DAY, 'pending');
    const list = t.store.list;
    t.store.list = (prefix, opts) => (prefix === 'otp/' ? Promise.reject(new Error('boom')) : list(prefix, opts));
    const res = await runCron(t);
    t.store.list = list;
    assert.equal(res.status, 200);
    assert.equal(res.json.ok, false);
    assert.equal(res.json.purged.pending, 1);
    assert.equal(await exists(t, CRON_PATH), true);
  });
  it('sends one digest when two runs overlap', async () => {
    const t = makeAuthApp();
    await addUserAged(t, 'omar@example.org', HOUR, 'pending');
    const [a, b] = await Promise.all([runCron(t), runCron(t)]);
    assert.equal(a.status, 200);
    assert.equal(b.status, 200);
    assert.equal([a.json.digest, b.json.digest].filter(Boolean).length, 1);
    assert.equal(digests(t).length, 1);
  });

  it('sends no digest when the job state cannot be read', async () => {
    const t = makeAuthApp();
    await addUserAged(t, 'omar@example.org', HOUR, 'pending');
    await runCron(t);
    t.clock.advance(DAY);
    const read = t.store.read;
    t.store.read = (p) => (p === CRON_PATH ? Promise.reject(new Error('boom')) : read(p));
    const res = await runCron(t);
    t.store.read = read;
    assert.equal(res.json.ok, false);
    assert.equal(res.json.digest, false);
    assert.equal(digests(t).length, 1, 'no second digest');
  });

  it('gives the day back when the digest could not be sent', async () => {
    const t = makeAuthApp();
    await addUserAged(t, 'omar@example.org', HOUR, 'pending');
    await runCron(t);
    t.clock.advance(DAY);
    const before = (await t.ctx.secureStore.getJson(CRON_PATH)).value.lastDigestAt;
    t.mail.fail = true;
    await runCron(t);
    t.mail.fail = false;
    assert.equal((await t.ctx.secureStore.getJson(CRON_PATH)).value.lastDigestAt, before);
    t.clock.advance(HOUR);
    const again = await runCron(t);
    assert.equal(again.json.digest, true);
    assert.deepEqual(digests(t)[1].data, { count: 1, newCount: 0 });
  });

  it('stops starting new work when the time budget runs out and finishes on the next run', async () => {
    const t = makeAuthApp();
    t.clock.advance(-401 * DAY);
    const events = [];
    for (let i = 0; i < 25; i++) events.push(await audit.append(t.ctx, { action: 'user.approved', actor: 'admin', detail: 'Old' }));
    t.clock.advance(401 * DAY);
    const ghostId = newId();
    await directory.upsertEntry(t.ctx, { id: ghostId, email: 'ghost@example.org', name: 'Ghost', status: 'active' });

    // Time "runs out" once the first batch of audit deletes has gone through.
    let deleted = 0;
    const del = t.store.delete;
    t.store.delete = async (p, opts) => {
      await del(p, opts);
      if (p.startsWith('audit/')) deleted += 1;
    };
    const first = await runDaily(t.ctx, { budgetMs: 1000, elapsedMs: () => (deleted >= 10 ? 1e9 : 0) });
    t.store.delete = del;
    assert.equal(first.partial, true);
    assert.equal(first.ok, false);
    assert.equal(first.purged.audit, 10);
    assert.deepEqual(first.reconciled, { added: 0, removed: 0 }, 'reconcile not started');
    const state = (await t.ctx.secureStore.getJson(CRON_PATH)).value;
    assert.equal(state.lastRunAt, new Date(t.clock.now()).toISOString(), 'the run is still recorded');
    assert.ok(t.log.lines.some((line) => JSON.parse(line).event === 'cron_partial'));

    const second = await runCron(t);
    assert.equal(second.json.ok, true);
    assert.equal(second.json.partial, false);
    assert.equal(second.json.purged.audit, 15);
    assert.deepEqual(second.json.reconciled, { added: 0, removed: 1 });
    for (const e of events) assert.equal(await exists(t, e.pathname), false);
  });
});
