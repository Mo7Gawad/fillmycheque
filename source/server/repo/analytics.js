/*
 * fillmycheque - analytics helpers: passive event counts and anonymising a removed account
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { anonymiseIn } from '../storage/stats.js';
import { monthOf, usagePath } from '../storage/usage.js';
import { getUser } from './users.js';

// Monthly files updated in parallel when an account is anonymised.
const BATCH = 6;

/**
 * Counts one passive analytics event (SPEC 9.10). It is buffered by the
 * usage meter and never causes a storage write of its own; a missing meter
 * is ignored.
 * @param {{ usage?: object }} ctx
 * @param {string} code see EVENT_CODES in server/storage/stats.js
 */
export function countEvent(ctx, code) {
  if (ctx && ctx.usage && typeof ctx.usage.recordEvent === 'function') ctx.usage.recordEvent(code);
}

/**
 * Marks a user active today (passive, like countEvent).
 * @param {{ usage?: object }} ctx
 * @param {string} userId
 */
export function markActive(ctx, userId) {
  if (ctx && ctx.usage && typeof ctx.usage.markActive === 'function') ctx.usage.markActive('u:' + userId);
}

/**
 * Every month (yyyy-mm) from `fromMonth` to `toMonth`, oldest first.
 * @param {string} fromMonth
 * @param {string} toMonth
 * @returns {string[]}
 */
export function monthsBetween(fromMonth, toMonth) {
  const out = [];
  let [y, m] = fromMonth.split('-').map(Number);
  const [ty, tm] = toMonth.split('-').map(Number);
  if (!Number.isInteger(y) || !Number.isInteger(ty)) return out;
  while (y < ty || (y === ty && m <= tm)) {
    out.push(y + '-' + String(m).padStart(2, '0'));
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return out;
}

/**
 * Anonymises a removed account in the analytics (SPEC 9.10): in every
 * monthly usage file from the account's creation to now, its print counts
 * are merged into the month's shared entry of removed accounts and its
 * activity, per-day counts and write count are dropped. Day totals stay. A month that
 * holds nothing of the account is not written. Best effort: failures are
 * logged with ids only, and the daily job's monthly sweep catches the rest.
 * @param {{ secureStore: object, usage?: object, clock: { now(): number }, log: object }} ctx
 * @param {string} userId
 * @param {string|null} createdAt ISO time the account was created
 * @returns {Promise<number>} months changed
 */
export async function anonymiseAccount(ctx, userId, createdAt) {
  const key = 'u:' + userId;
  if (ctx.usage && typeof ctx.usage.forgetAccount === 'function') ctx.usage.forgetAccount(key);
  const now = ctx.clock.now();
  const created = Date.parse(createdAt);
  const from = Number.isFinite(created) && created <= now ? monthOf(created) : monthOf(now);
  const months = monthsBetween(from, monthOf(now));
  let changed = 0;
  for (let i = 0; i < months.length; i += BATCH) {
    await Promise.all(months.slice(i, i + BATCH).map(async (month) => {
      try {
        const out = await ctx.secureStore.updateJson(usagePath(month), (current) => anonymiseIn(current, key));
        if (out.changed) changed += 1;
      } catch (err) {
        ctx.log.warn('analytics_anonymise_failed', { uid: userId, error: err && err.name ? err.name : 'Error' });
      }
    }));
  }
  return changed;
}

function userKeys(value) {
  const keys = new Set([...Object.keys((value && value.people) || {}), ...Object.keys((value && value.accounts) || {})]);
  return [...keys].filter((key) => key.startsWith('u:'));
}

/**
 * Anonymises, in one month, every user entry whose account no longer
 * exists. Ids missing from `known` are checked once more with their user
 * file, so an account created after `known` was listed is never touched;
 * only ids confirmed gone are anonymised. One read of the month, one read
 * per unknown id, and one write only when something changed.
 * @param {{ secureStore: object }} ctx
 * @param {string} month yyyy-mm
 * @param {Set<string>} known user ids in the directory or with a user file
 * @returns {Promise<number>} entries anonymised
 */
export async function sweepMonth(ctx, month, known) {
  const record = await ctx.secureStore.getJson(usagePath(month));
  if (!record || !record.value) return 0;
  const gone = new Set();
  for (const key of userKeys(record.value)) {
    const id = key.slice(2);
    if (known.has(id)) continue;
    if (!(await getUser(ctx, id))) gone.add(key);
  }
  if (!gone.size) return 0;
  let swept = 0;
  await ctx.secureStore.updateJson(usagePath(month), (current) => {
    if (!current) return undefined;
    let value = current;
    swept = 0;
    for (const key of userKeys(current)) {
      if (!gone.has(key)) continue;
      const next = anonymiseIn(value, key);
      if (next) {
        value = next;
        swept += 1;
      }
    }
    return swept ? value : undefined;
  });
  return swept;
}
