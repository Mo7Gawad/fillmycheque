/*
 * fillmycheque - per-account email code sending limits (pure functions)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { LIMITS } from '../../public/js/shared/limits.js';

const WINDOW_15 = 15 * 60 * 1000;
const DAY = 24 * 60 * 60 * 1000;

function times(sends) {
  if (!Array.isArray(sends)) return [];
  return sends.map((s) => (typeof s === 'number' ? s : Date.parse(s))).filter(Number.isFinite).sort((a, b) => a - b);
}

/**
 * Keeps only send times from the last 24 hours, oldest first, as ISO strings.
 * @param {Array<string|number>|undefined} sends
 * @param {number} now
 * @returns {string[]}
 */
export function pruneSends(sends, now) {
  return times(sends).filter((t) => now - t < DAY && t <= now).map((t) => new Date(t).toISOString());
}

/**
 * Decides whether another code may be sent: at least 60 seconds since the
 * last one, at most 3 in 15 minutes and `perDay` (default 10) in 24 hours.
 * @param {Array<string|number>|undefined} sends
 * @param {number} now
 * @param {number} [perDay] daily cap (setup and reset codes use a smaller one)
 * @returns {{ ok: true } | { ok: false, error: 'resend_wait'|'too_many_codes', retryAfter: number }}
 */
export function canSend(sends, now, perDay = LIMITS.codesPerDay) {
  const list = times(sends).filter((t) => now - t < DAY && t <= now);
  const secs = (until) => Math.max(1, Math.ceil((until - now) / 1000));
  if (list.length) {
    const last = list[list.length - 1];
    if (now - last < LIMITS.resendWait) return { ok: false, error: 'resend_wait', retryAfter: secs(last + LIMITS.resendWait) };
  }
  const recent = list.filter((t) => now - t < WINDOW_15);
  if (recent.length >= LIMITS.codesPer15Min) {
    // Wait until enough of the window has passed for one more code.
    const oldest = recent[recent.length - LIMITS.codesPer15Min];
    return { ok: false, error: 'too_many_codes', retryAfter: secs(oldest + WINDOW_15) };
  }
  if (list.length >= perDay) {
    const oldest = list[list.length - perDay];
    return { ok: false, error: 'too_many_codes', retryAfter: secs(oldest + DAY) };
  }
  return { ok: true };
}

/** Code purposes that can be started with only an email address. */
export const UNAUTH_PURPOSES = Object.freeze(['setup', 'reset']);

/**
 * Tells whether a code purpose can be started without a password.
 * @param {string} purpose
 * @returns {boolean}
 */
export function isUnauthPurpose(purpose) {
  return UNAUTH_PURPOSES.includes(purpose);
}

/**
 * Returns the per-account daily cap for a code purpose.
 * @param {string} purpose
 * @returns {number}
 */
export function perDayFor(purpose) {
  return isUnauthPurpose(purpose) ? LIMITS.unauthCodesPerDay : LIMITS.codesPerDay;
}
