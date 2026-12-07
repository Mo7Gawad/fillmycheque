/*
 * fillmycheque - tests for write limits, body-after-session and email release
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { LIMITS } from '../public/js/shared/limits.js';
import { createClock } from '../server/clock.js';
import { contentWritesAllowed, createUserLimiter } from '../server/http/user-limit.js';
import * as emailIndex from '../server/repo/email-index.js';
import { deleteUserData } from '../server/repo/user-data.js';
import { getUser, updateUser } from '../server/repo/users.js';
import { monthOf, usagePath } from '../server/storage/usage.js';
import { CookieJar } from './helpers/http.js';
import { api } from './helpers/auth.js';
import { addSecondUser, createViaApi, fakeJpeg, newTemplateBody, sampleFields, setupUser } from './helpers/templates.js';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

function moved(i) {
  const fields = sampleFields();
  fields.date.x = 100 + (i % 50);
  return fields;
}

describe('per-account write limit', () => {
  it('answers 429 after the per-minute number of template writes, per account only', async () => {
    const t = await setupUser();
    const tpl = await createViaApi(t, 'Home');
    let rev = tpl.rev;
    // The create above was the first write of this minute.
    for (let i = 1; i < LIMITS.userWritesPerMinute; i++) {
      const res = await api(t.app, 'PUT', '/api/templates/' + tpl.id, { baseRev: rev, fields: moved(i), nudge: { x: 0, y: 0 } }, t.jar);
      assert.equal(res.status, 200, 'save ' + i);
      rev = res.json.template.rev;
    }
    const writesBefore = t.store.writes;
    const limited = await api(t.app, 'PUT', '/api/templates/' + tpl.id, { baseRev: rev, fields: moved(99), nudge: { x: 0, y: 0 } }, t.jar);
    assert.equal(limited.status, 429);
    assert.equal(limited.json.error, 'rate_limited');
    assert.ok(limited.json.retryAfter >= 1 && limited.json.retryAfter <= 60);
    assert.equal(t.store.writes, writesBefore);

    // Photo writes share the same budget.
    const photo = await api(t.app, 'PUT', '/api/templates/' + tpl.id + '/photo', { data: fakeJpeg().toString('base64') }, t.jar);
    assert.equal(photo.status, 429);
    // Reads are not limited.
    assert.equal((await api(t.app, 'GET', '/api/templates', undefined, t.jar)).status, 200);

    // Another account is not affected.
    const other = await addSecondUser(t);
    assert.equal((await api(t.app, 'POST', '/api/templates', newTemplateBody('Omar'), other.jar)).status, 201);

    t.clock.advance(MINUTE);
    const again = await api(t.app, 'PUT', '/api/templates/' + tpl.id, { baseRev: rev, fields: moved(99), nudge: { x: 0, y: 0 } }, t.jar);
    assert.equal(again.status, 200);
  });

  it('applies the daily cap as well as the per-minute one', () => {
    const clock = createClock(0);
    const limiter = createUserLimiter({ clock });
    let allowed = 0;
    for (let i = 0; i < LIMITS.userWritesPerDay + 5; i++) {
      // Slow enough never to reach the per-minute limit.
      clock.advance(10_000);
      if (limiter.check('u:a', 'writes').ok) allowed++;
    }
    assert.equal(allowed, LIMITS.userWritesPerDay);
    const out = limiter.check('u:a', 'writes');
    assert.equal(out.ok, false);
    assert.ok(out.retryAfter > 60);
    assert.ok(limiter.check('u:b', 'writes').ok);
    clock.advance(DAY);
    assert.ok(limiter.check('u:a', 'writes').ok);
  });
});

describe('content share of the monthly write budget', () => {
  it('pauses template and photo writes above the share, keeping reads and sign-in', async () => {
    const t = await setupUser();
    const tpl = await createViaApi(t, 'Home');
    assert.equal(contentWritesAllowed(LIMITS.blobWriteLimit * LIMITS.contentWriteBudgetShare - 1), true);
    assert.equal(contentWritesAllowed(LIMITS.blobWriteLimit * LIMITS.contentWriteBudgetShare), false);

    const month = monthOf(t.clock.now());
    await t.ctx.secureStore.putJson(usagePath(month), { v: 1, writes: LIMITS.blobWriteLimit * LIMITS.contentWriteBudgetShare });
    const writesBefore = t.store.writes;
    let res = await api(t.app, 'POST', '/api/templates', newTemplateBody('Office'), t.jar);
    assert.equal(res.status, 503);
    assert.equal(res.json.error, 'service_paused');
    res = await api(t.app, 'PUT', '/api/templates/' + tpl.id + '/photo', { data: fakeJpeg().toString('base64') }, t.jar);
    assert.equal(res.status, 503);
    res = await api(t.app, 'DELETE', '/api/templates/' + tpl.id, undefined, t.jar);
    assert.equal(res.status, 503);
    assert.equal(t.store.writes, writesBefore);
    assert.equal((await api(t.app, 'GET', '/api/templates/' + tpl.id, undefined, t.jar)).status, 200);
  });
});

describe('saves without changes', () => {
  it('writes nothing and keeps the revision', async () => {
    const t = await setupUser();
    const tpl = await createViaApi(t, 'Home');
    const before = { writes: t.store.writes, deletes: t.store.deletes };
    for (let i = 0; i < 3; i++) {
      const res = await api(t.app, 'PUT', '/api/templates/' + tpl.id, { baseRev: 1, name: 'Home', fields: tpl.fields, nudge: tpl.nudge }, t.jar);
      assert.equal(res.status, 200);
      assert.equal(res.json.template.rev, 1);
      assert.equal(res.json.template.updatedAt, tpl.updatedAt);
    }
    assert.deepEqual({ writes: t.store.writes, deletes: t.store.deletes }, before);
    // A rename that only changes case is a real change.
    const res = await api(t.app, 'PUT', '/api/templates/' + tpl.id, { baseRev: 1, name: 'HOME', fields: tpl.fields, nudge: tpl.nudge }, t.jar);
    assert.equal(res.json.template.rev, 2);
  });
});

describe('session is checked before the body is read', () => {
  it('answers 401 to a large photo upload without a session, without parsing it', async () => {
    const t = await setupUser();
    const tpl = await createViaApi(t, 'Home');
    const path = '/api/templates/' + tpl.id + '/photo';
    // Not JSON at all: parsing it would answer 400, reading past the limit 413.
    const junk = 'x'.repeat(LIMITS.photoBodyLimit - 10);
    for (const rawBody of [junk, junk + 'y'.repeat(200 * 1024)]) {
      const res = await api(t.app, 'PUT', path, undefined, new CookieJar(), {
        rawBody, headers: { 'content-type': 'application/json' }
      });
      assert.equal(res.status, 401);
      assert.equal(res.json.error, 'signed_out');
    }
    // With a session the same body is read and refused as bad JSON.
    const res = await api(t.app, 'PUT', path, undefined, t.jar, { rawBody: junk, headers: { 'content-type': 'application/json' } });
    assert.equal(res.status, 400);
  });
});

describe('email index release', () => {
  it('removes an entry only while it points to the given account', async () => {
    const t = await setupUser();
    const other = await addSecondUser(t);
    assert.equal(await emailIndex.release(t.ctx, 'layla@example.net', other.user.id), false);
    assert.equal(await emailIndex.lookup(t.ctx, 'layla@example.net'), t.user.id);
    assert.equal(await emailIndex.release(t.ctx, 'nobody@example.net', t.user.id), false);
    assert.equal(await emailIndex.release(t.ctx, 'layla@example.net', t.user.id), true);
    assert.equal(await emailIndex.lookup(t.ctx, 'layla@example.net'), null);
  });

  it('account deletion releases the current email and leaves entries of others alone', async () => {
    const t = await setupUser();
    const stale = (await getUser(t.ctx, t.user.id)).user;
    // The admin changed the address after this request read the user, and
    // someone else has since registered the old address.
    assert.ok(await emailIndex.claim(t.ctx, 'layla.new@example.net', t.user.id));
    await updateUser(t.ctx, t.user.id, (u) => ({ ...u, email: 'layla.new@example.net' }));
    assert.ok(await emailIndex.release(t.ctx, 'layla@example.net', t.user.id));
    const other = await addSecondUser(t);
    assert.ok(await emailIndex.claim(t.ctx, 'layla@example.net', other.user.id));

    await deleteUserData(t.ctx, stale);
    assert.equal(await emailIndex.lookup(t.ctx, 'layla.new@example.net'), null);
    assert.equal(await emailIndex.lookup(t.ctx, 'layla@example.net'), other.user.id);
    assert.equal(await getUser(t.ctx, t.user.id), null);
  });
});
