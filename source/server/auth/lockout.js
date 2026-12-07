/*
 * fillmycheque - account lockout rules (pure functions)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { LIMITS } from '../../public/js/shared/limits.js';

function ms(value) {
  if (value === null || value === undefined) return null;
  const t = typeof value === 'number' ? value : Date.parse(value);
  return Number.isFinite(t) ? t : null;
}

function iso(t) {
  return t === null ? null : new Date(t).toISOString();
}

/**
 * Returns a fresh lock state for a new account.
 * @returns {object}
 */
export function newLock() {
  return { fails: 0, windowStart: null, pausedUntil: null, dayFails: 0, dayStart: null, lockedUntil: null, warnedAt: null };
}

/**
 * Tells whether an account is currently paused (5 failures in 15 minutes) or
 * locked (15 failures in a day). Requests are refused before any password
 * check and without a write while this reports a block.
 * @param {object|null|undefined} lock
 * @param {number} now
 * @returns {{ blocked: 'paused'|'locked'|null, retryAfter: number }}
 */
export function checkLock(lock, now) {
  const l = lock || {};
  const locked = ms(l.lockedUntil);
  if (locked !== null && locked > now) return { blocked: 'locked', retryAfter: Math.ceil((locked - now) / 1000) };
  const paused = ms(l.pausedUntil);
  if (paused !== null && paused > now) return { blocked: 'paused', retryAfter: Math.ceil((paused - now) / 1000) };
  return { blocked: null, retryAfter: 0 };
}

/**
 * Records one failure (wrong password or wrong code).
 * - 5 failures within 15 minutes pause the account for 15 minutes;
 * - 15 failures within 24 hours lock it until that 24-hour window ends
 *   (at least 1 hour). Locking for the rest of the window, rather than
 *   renewing 1 hour per failure, caps lock writes at about 15 per account
 *   per day, which protects the shared Blob write budget. `warn` is true at
 *   most once per 24 hours so a single warning email is sent.
 * @param {object|null|undefined} lock
 * @param {number} now
 * @returns {{ lock: object, event: 'paused'|'locked'|null, warn: boolean }}
 */
export function recordFailure(lock, now) {
  const l = { ...newLock(), ...(lock || {}) };
  let windowStart = ms(l.windowStart);
  let dayStart = ms(l.dayStart);
  let fails = Number(l.fails) || 0;
  let dayFails = Number(l.dayFails) || 0;

  if (windowStart === null || now - windowStart >= LIMITS.lockWindow) {
    windowStart = now;
    fails = 0;
  }
  if (dayStart === null || now - dayStart >= LIMITS.lockDay) {
    dayStart = now;
    dayFails = 0;
  }
  fails += 1;
  dayFails += 1;

  let event = null;
  let warn = false;
  const next = { ...l, fails, dayFails, windowStart: iso(windowStart), dayStart: iso(dayStart) };

  if (dayFails >= LIMITS.lockDayFails) {
    event = 'locked';
    next.lockedUntil = iso(Math.max(now + LIMITS.lockFor, dayStart + LIMITS.lockDay));
    const warned = ms(l.warnedAt);
    if (warned === null || now - warned >= LIMITS.lockWarnEvery) {
      warn = true;
      next.warnedAt = iso(now);
    }
  } else if (fails >= LIMITS.lockWindowFails) {
    event = 'paused';
    next.pausedUntil = iso(now + LIMITS.pauseFor);
    // The pause covers this window; counting starts again after it.
    next.fails = 0;
    next.windowStart = null;
  }
  return { lock: next, event, warn };
}

/**
 * Records a successful sign-in: clears the short window counter. The day
 * count is kept so repeated guessing across windows still leads to a lock.
 * @param {object|null|undefined} lock
 * @returns {object}
 */
export function recordSuccess(lock) {
  return { ...newLock(), ...(lock || {}), fails: 0, windowStart: null };
}

/**
 * Tells whether lockout state may still be written. Once the approximate
 * Blob writes for the month pass `lockWriteBudgetShare` of the limit, auth
 * routes stop persisting failures so a slow guessing campaign cannot use up
 * the write budget and pause the service for everyone. The per-IP limiter,
 * the email code (users) or TOTP (admin) and the Firewall rule still apply.
 * @param {number} approxWrites writes so far this month (usage tracker)
 * @param {number} [limit] monthly write budget
 * @returns {boolean}
 */
export function lockWritesAllowed(approxWrites, limit = LIMITS.blobWriteLimit) {
  if (!Number.isFinite(approxWrites)) return true;
  return approxWrites < limit * LIMITS.lockWriteBudgetShare;
}
