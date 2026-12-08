/*
 * fillmycheque - admin analytics: prints, activity, sign-ins, access requests, emails and storage over time (/api/admin/analytics)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { LIMITS } from '../../public/js/shared/limits.js';
import { invalidInput } from '../http/guards.js';
import { monthsBetween } from '../repo/analytics.js';
import * as directory from '../repo/directory.js';
import { cleanDays, cleanPeople, dayBit, lastPrintDay, mergeStats, popcount } from '../storage/stats.js';
import { monthOf, usagePath } from '../storage/usage.js';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Closed months are kept in memory this long (per instance). */
export const CLOSED_MONTH_CACHE_MS = 60 * 60 * 1000;
const DEFAULT_MONTHS = 12;
// Per store, so separate apps (tests) never share entries.
const caches = new WeakMap();

function count(value) {
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

/**
 * Reads the `months` query: a whole number from 1 to
 * LIMITS.analyticsMaxMonths, or 'all'.
 * @param {string|null} value
 * @returns {number|'all'}
 */
export function parseMonths(value) {
  if (value === null || value === '') return DEFAULT_MONTHS;
  if (value === 'all') return 'all';
  if (!/^\d{1,2}$/.test(value)) invalidInput('months');
  const n = Number(value);
  if (n < 1 || n > LIMITS.analyticsMaxMonths) invalidInput('months');
  return n;
}

/**
 * The months to show, oldest first, ending with the current one. 'all'
 * starts at the month the admin account was set up.
 * @param {number|'all'} months
 * @param {number} now
 * @param {string|null} createdAt admin account creation time
 * @returns {string[]}
 */
export function monthRange(months, now, createdAt) {
  const current = monthOf(now);
  const d = new Date(now);
  const back = (n) => monthOf(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - n, 1));
  const oldest = back(LIMITS.analyticsMaxMonths - 1);
  let first;
  if (months === 'all') {
    const created = Date.parse(createdAt);
    first = Number.isFinite(created) && created <= now ? monthOf(created) : current;
  } else {
    first = back(months - 1);
  }
  if (first < oldest) first = oldest;
  return monthsBetween(first, current);
}

async function readMonth(ctx, month, current) {
  let cache = caches.get(ctx.store);
  if (!cache) {
    cache = new Map();
    caches.set(ctx.store, cache);
  }
  const hit = cache.get(month);
  if (!current && hit && ctx.now - hit.at < CLOSED_MONTH_CACHE_MS) return hit.value;
  const record = await ctx.secureStore.getJson(usagePath(month));
  const value = record && record.value ? record.value : {};
  if (!current) cache.set(month, { at: ctx.now, value });
  return value;
}

/**
 * Builds one month of the answer from its stored value. People are kept
 * aside for the per-user table; each day gets `au` (users active that day,
 * the admin left out) and the month `mau`.
 */
function monthModel(month, value) {
  const days = cleanDays(value.days);
  const people = cleanPeople(value.people);
  const users = Object.entries(people).filter(([key]) => key !== 'admin');
  for (let d = 1; d <= 31; d++) {
    const dd = String(d).padStart(2, '0');
    const au = users.filter(([, p]) => p.a & dayBit(dd)).length;
    if (au) days[dd] = { ...(days[dd] || {}), au };
  }
  const admin = people.admin || { r: 0, t: 0 };
  return {
    out: {
      month,
      writes: count(value.writes),
      reads: count(value.reads),
      mau: users.filter(([, p]) => p.a).length,
      adminPrints: { r: admin.r, t: admin.t },
      days
    },
    people
  };
}

/**
 * Users active today and in the last 7 and 30 days (distinct keys; an
 * anonymised account counts once per month it appears in).
 */
function activeUsers(months, now) {
  const sets = { today: new Set(), last7: new Set(), last30: new Set() };
  for (const { out, people } of months) {
    for (const [key, p] of Object.entries(people)) {
      if (key === 'admin' || !p.a) continue;
      for (let d = 1; d <= 31; d++) {
        const dd = String(d).padStart(2, '0');
        if (!(p.a & dayBit(dd))) continue;
        const at = Date.parse(out.month + '-' + dd + 'T00:00:00Z');
        const age = Math.floor((now - at) / DAY_MS);
        if (age < 0) continue;
        if (age === 0) sets.today.add(key);
        if (age < 7) sets.last7.add(key);
        if (age < 30) sets.last30.add(key);
      }
    }
  }
  return { today: sets.today.size, last7: sets.last7.size, last30: sets.last30.size };
}

/**
 * GET /api/admin/analytics?months=1..36|all (SPEC 9.10). Counts only: no
 * cheque contents are ever stored. Reads the directory and one usage file
 * per month (closed months are cached for an hour); the current month adds
 * this instance's unflushed counts. Users are listed from the directory, so
 * removed accounts (anonymised or not yet) appear only in `removed`, and the
 * admin's own workspace never appears as a user.
 */
async function analytics(ctx) {
  const months = parseMonths(ctx.query.get('months'));
  const now = ctx.now;
  const current = monthOf(now);
  const range = monthRange(months, now, ctx.auth.account.createdAt);
  const dir = await directory.get(ctx);
  const loaded = await Promise.all(range.map(async (month) => {
    let value = await readMonth(ctx, month, month === current);
    if (ctx.usage && typeof ctx.usage.peek === 'function') {
      const local = ctx.usage.peek(month);
      const merged = mergeStats(value, local.pending, { cap: LIMITS.printsCountedPerDay });
      value = { ...value, ...merged, writes: count(value.writes) + local.writes, reads: count(value.reads) + local.reads };
    }
    return monthModel(month, value);
  }));

  const known = new Map(dir.users.map((e) => [e.id, e]));
  const totals = new Map();
  const removed = { real: 0, test: 0, entries: 0 };
  const removedKeys = new Set();
  for (const { out, people } of loaded) {
    for (const [key, p] of Object.entries(people)) {
      if (key === 'admin') continue;
      const id = key.startsWith('u:') ? key.slice(2) : null;
      if (!id || !known.has(id)) {
        removed.real += p.r;
        removed.test += p.t;
        if (!removedKeys.has(key)) removedKeys.add(key);
        continue;
      }
      const sum = totals.get(id) || { real: 0, test: 0, activeDays: 0, lastPrintDay: null };
      sum.real += p.r;
      sum.test += p.t;
      sum.activeDays += popcount(p.a);
      const last = lastPrintDay(p);
      if (last) sum.lastPrintDay = out.month + '-' + last;
      totals.set(id, sum);
    }
  }
  removed.entries = removedKeys.size;

  const people = dir.users.map((e) => {
    const sum = totals.get(e.id) || { real: 0, test: 0, activeDays: 0, lastPrintDay: null };
    return {
      id: e.id,
      name: e.name,
      email: e.email,
      status: e.status,
      approved: e.approved,
      createdAt: e.createdAt,
      lastSigninAt: e.lastSigninAt,
      templates: e.templates,
      prints: { real: sum.real, test: sum.test },
      lastPrintDay: sum.lastPrintDay,
      activeDays: sum.activeDays
    };
  });

  return {
    generatedAt: new Date(now).toISOString(),
    today: new Date(now).toISOString().slice(0, 10),
    since: range[0],
    limits: {
      emailDaily: ctx.config.gmailDailyLimit,
      emailReserve: LIMITS.gmailReserve,
      blobWrites: LIMITS.blobWriteLimit,
      blobReads: LIMITS.blobReadLimit,
      contentShare: LIMITS.contentWriteBudgetShare,
      maxUsers: ctx.config.maxUsers,
      printsCountedPerDay: LIMITS.printsCountedPerDay,
      inactiveDays: LIMITS.inactiveDays
    },
    months: loaded.map((m) => m.out),
    people,
    removed,
    activeUsers: activeUsers(loaded, now),
    directory: await directory.counts(ctx, dir)
  };
}

/**
 * Registers the analytics route. It needs an admin session (no step-up:
 * it only reads counts) and uses the per-account 'reads' limit.
 * @param {{ add: Function }} router
 */
export function registerRoutes(router) {
  router.add('GET', '/admin/analytics', analytics, { auth: 'admin', userRateGroup: 'reads' });
}
