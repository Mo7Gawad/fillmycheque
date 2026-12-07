/*
 * fillmycheque - shared daily cap on setup and reset codes (meta/unauth-codes.enc)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { LIMITS } from '../../public/js/shared/limits.js';

/** Storage path of the daily counter. */
export const CODE_QUOTA_PATH = 'meta/unauth-codes.enc';

function dayOf(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

function countFor(value, day) {
  return value && value.day === day && Number.isInteger(value.count) && value.count > 0 ? value.count : 0;
}

/**
 * Tells whether another setup or reset code may be sent today (UTC day).
 * Setup and reset can be started with only an email address, so all of
 * them together are capped; this keeps the mail relay's daily quota for
 * sign-in codes even if someone requests resets for many addresses.
 * @param {{ secureStore: object }} ctx
 * @param {number} now ms
 * @returns {Promise<boolean>}
 */
export async function hasRoom(ctx, now) {
  const record = await ctx.secureStore.getJson(CODE_QUOTA_PATH);
  return countFor(record && record.value, dayOf(now)) < LIMITS.unauthCodesGlobalPerDay;
}

/**
 * Reserves one of today's setup and reset codes before it is sent: one
 * conditional write that refuses once the cap is reached, so parallel
 * requests can never send more codes than the cap. A failed write (for
 * example too many requests at once) also gives false: nothing is sent.
 * @param {{ secureStore: object }} ctx
 * @param {number} now ms
 * @returns {Promise<boolean>} true when a slot was reserved
 */
export async function reserve(ctx, now) {
  const day = dayOf(now);
  let reserved = false;
  try {
    await ctx.secureStore.updateJson(CODE_QUOTA_PATH, (value) => {
      const count = countFor(value, day);
      reserved = count < LIMITS.unauthCodesGlobalPerDay;
      return reserved ? { v: 1, day, count: count + 1 } : undefined;
    }, { retries: 5 });
  } catch (err) {
    if (ctx.log) ctx.log.warn('code_quota_write_failed', { error: err && err.name ? err.name : 'Error' });
    return false;
  }
  return reserved;
}

/**
 * Gives back a reserved slot when the code was not sent after all (limits
 * or a mail failure). Best effort: a lost release only tightens the cap.
 * @param {{ secureStore: object }} ctx
 * @param {number} now ms
 * @returns {Promise<void>}
 */
export async function release(ctx, now) {
  const day = dayOf(now);
  try {
    await ctx.secureStore.updateJson(CODE_QUOTA_PATH, (value) => {
      const count = countFor(value, day);
      return count > 0 ? { v: 1, day, count: count - 1 } : undefined;
    });
  } catch (err) {
    if (ctx.log) ctx.log.warn('code_quota_write_failed', { error: err && err.name ? err.name : 'Error' });
  }
}

/**
 * Counts one setup or reset code sent today without checking the cap.
 * Kept for tools and tests; sending uses reserve().
 * @param {{ secureStore: object }} ctx
 * @param {number} now ms
 * @returns {Promise<number>} the new count for today
 */
export async function record(ctx, now) {
  const day = dayOf(now);
  let count = 0;
  await ctx.secureStore.updateJson(CODE_QUOTA_PATH, (value) => {
    count = countFor(value, day) + 1;
    return { v: 1, day, count };
  });
  return count;
}
