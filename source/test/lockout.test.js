/*
 * fillmycheque - tests for account lockout and email code limits
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { checkLock, lockWritesAllowed, newLock, recordFailure, recordSuccess } from '../server/auth/lockout.js';
import { canSend, pruneSends } from '../server/auth/otp-limits.js';

const MIN = 60_000;
const T = Date.UTC(2026, 11, 7, 8);

function fail(lock, now, times = 1) {
  let state = { lock, event: null, warn: false };
  for (let i = 0; i < times; i++) state = recordFailure(state.lock, now);
  return state;
}

describe('lockout', () => {
  it('starts unblocked', () => {
    assert.deepEqual(checkLock(newLock(), T), { blocked: null, retryAfter: 0 });
    assert.deepEqual(checkLock(undefined, T), { blocked: null, retryAfter: 0 });
  });

  it('pauses for 15 minutes after 5 failures in the window', () => {
    let s = fail(newLock(), T, 4);
    assert.equal(s.event, null);
    assert.equal(checkLock(s.lock, T).blocked, null);
    s = fail(s.lock, T + MIN);
    assert.equal(s.event, 'paused');
    assert.equal(s.warn, false);
    assert.deepEqual(checkLock(s.lock, T + MIN), { blocked: 'paused', retryAfter: 900 });
    assert.equal(checkLock(s.lock, T + 16 * MIN).blocked, null);
  });

  it('forgets failures older than the 15-minute window', () => {
    let s = fail(newLock(), T, 4);
    s = fail(s.lock, T + 15 * MIN);
    assert.equal(s.event, null);
    assert.equal(s.lock.fails, 1);
    assert.equal(s.lock.dayFails, 5);
  });

  it('locks until the 24-hour window ends after 15 failures, warns once', () => {
    let s = { lock: newLock() };
    let now = T;
    let writes = 0;
    const events = [];
    for (let i = 0; i < 15; i++) {
      // Respect each pause like a real client must.
      while (checkLock(s.lock, now).blocked) now += MIN;
      s = recordFailure(s.lock, now);
      writes++;
      events.push(s.event);
    }
    assert.deepEqual(events.filter(Boolean), ['paused', 'paused', 'locked']);
    assert.equal(s.warn, true);
    const dayEnd = Date.parse(s.lock.dayStart) + 24 * 60 * MIN;
    assert.equal(s.lock.lockedUntil, new Date(dayEnd).toISOString());
    const locked = checkLock(s.lock, now);
    assert.equal(locked.blocked, 'locked');
    assert.equal(locked.retryAfter, Math.ceil((dayEnd - now) / 1000));

    // An attacker who keeps trying is refused without writes all day.
    for (let t = now; t < dayEnd; t += 10 * MIN) assert.equal(checkLock(s.lock, t).blocked, 'locked');
    assert.ok(writes <= 15, 'at most 15 lock writes per account per day');

    now = dayEnd;
    assert.equal(checkLock(s.lock, now).blocked, null);
    s = recordFailure(s.lock, now);
    assert.equal(s.event, null, 'day counter resets after 24 hours');
    assert.equal(s.lock.dayFails, 1);
  });

  it('locks for at least 1 hour near the end of the window', () => {
    const dayStart = T - 24 * 60 * MIN + 5 * MIN;
    const lock = { ...newLock(), dayFails: 14, dayStart: new Date(dayStart).toISOString() };
    const s = recordFailure(lock, T);
    assert.equal(s.event, 'locked');
    assert.equal(checkLock(s.lock, T).retryAfter, 3600);
  });

  it('stops lockout writes near the monthly Blob write budget', () => {
    assert.equal(lockWritesAllowed(0), true);
    assert.equal(lockWritesAllowed(1599), true);
    assert.equal(lockWritesAllowed(1600), false);
    assert.equal(lockWritesAllowed(5000, 10000), true);
    assert.equal(lockWritesAllowed(NaN), true);
  });

  it('warns again after 24 hours', () => {
    const lock = { ...newLock(), dayFails: 14, dayStart: new Date(T).toISOString(), warnedAt: new Date(T - 25 * 60 * MIN).toISOString() };
    const s = recordFailure(lock, T + MIN);
    assert.equal(s.event, 'locked');
    assert.equal(s.warn, true);
  });

  it('success resets the window but not the day count', () => {
    const s = fail(newLock(), T, 3);
    const after = recordSuccess(s.lock);
    assert.equal(after.fails, 0);
    assert.equal(after.windowStart, null);
    assert.equal(after.dayFails, 3);
    const next = fail(after, T + MIN, 4);
    assert.equal(next.event, null);
  });
});

describe('email code limits', () => {
  const iso = (t) => new Date(t).toISOString();

  it('allows the first code', () => {
    assert.deepEqual(canSend([], T), { ok: true });
    assert.deepEqual(canSend(undefined, T), { ok: true });
  });

  it('needs 60 seconds between codes', () => {
    const r = canSend([iso(T)], T + 20_000);
    assert.deepEqual(r, { ok: false, error: 'resend_wait', retryAfter: 40 });
    assert.deepEqual(canSend([iso(T)], T + 60_000), { ok: true });
  });

  it('allows 3 codes per 15 minutes', () => {
    const sends = [iso(T), iso(T + MIN), iso(T + 2 * MIN)];
    const r = canSend(sends, T + 3 * MIN);
    assert.equal(r.ok, false);
    assert.equal(r.error, 'too_many_codes');
    assert.equal(r.retryAfter, 12 * 60);
    assert.deepEqual(canSend(sends, T + 15 * MIN), { ok: true });
  });

  it('allows 10 codes per 24 hours', () => {
    const sends = [];
    for (let i = 0; i < 10; i++) sends.push(iso(T + i * 20 * MIN));
    const now = T + 10 * 20 * MIN;
    const r = canSend(sends, now);
    assert.equal(r.error, 'too_many_codes');
    assert.equal(r.retryAfter, Math.ceil((T + 24 * 60 * MIN - now) / 1000));
    assert.deepEqual(canSend(sends, T + 24 * 60 * MIN), { ok: true });
  });

  it('prunes sends older than 24 hours', () => {
    const sends = [iso(T - 25 * 60 * MIN), iso(T - MIN), 'garbage', iso(T - 2 * MIN)];
    assert.deepEqual(pruneSends(sends, T), [iso(T - 2 * MIN), iso(T - MIN)]);
  });
});
