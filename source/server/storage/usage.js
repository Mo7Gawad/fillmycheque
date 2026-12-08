/*
 * fillmycheque - approximate monthly storage operation counters
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { LIMITS } from '../../public/js/shared/limits.js';
import { contentWritesAllowed } from '../http/user-limit.js';
import { EVENT_CODES, dayBit, dayOf, emptyPending, hasPending, mergeStats } from './stats.js';

const FLUSH_INTERVAL_MS = 15 * 60 * 1000;
// Reads alone (no write in this instance) are flushed much less often, so
// read traffic never turns into a steady stream of writes.
const READ_FLUSH_INTERVAL_MS = 6 * 60 * 60 * 1000;
// Most per-account entries kept in the monthly file.
const MAX_ACCOUNTS = 500;
// 'ws' is the admin's own workspace (SPEC 9.8).
const PRINCIPAL_RE = /^(u:[A-Za-z0-9_-]{22}|admin|ws)$/;
// Keys print reports and activity are recorded under: users and the admin.
const PRINT_KEY_RE = /^(u:[A-Za-z0-9_-]{22}|admin)$/;
const DATE_RE = /^\d{4}-\d{2}-(0[1-9]|[12][0-9]|3[01])$/;
// Most accounts whose immediate report flushes are remembered (per instance).
const MAX_INSTANT_KEYS = 5000;

/**
 * Returns the usage file path for a month.
 * @param {string} month yyyy-mm
 * @returns {string}
 */
export function usagePath(month) {
  return 'meta/usage-' + month + '.enc';
}

/**
 * Returns the UTC month (yyyy-mm) for a time.
 * @param {number} ms
 * @returns {string}
 */
export function monthOf(ms) {
  return new Date(ms).toISOString().slice(0, 7);
}

/**
 * Seconds from `ms` to the start of the next UTC month.
 * @param {number} ms
 * @returns {number}
 */
export function secondsToMonthEnd(ms) {
  const d = new Date(ms);
  const next = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
  return Math.max(1, Math.ceil((next - ms) / 1000));
}

function hourAgo(list, now) {
  while (list.length && now - list[0] >= 60 * 60 * 1000) list.shift();
  return list.length;
}

function count(value) {
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

function cleanAccounts(value) {
  const out = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return out;
  for (const [key, n] of Object.entries(value)) {
    if (PRINCIPAL_RE.test(key) && count(n) > 0) out[key] = count(n);
  }
  return out;
}

/**
 * Creates the usage counters. Storage operations are counted per process
 * and flushed into meta/usage-<yyyy-mm>.enc: writes (put, delete and list,
 * the operations Vercel Blob bills as advanced) at most once every 15
 * minutes after a request that wrote something, reads at most every 6
 * hours on their own. Writes are also counted per signed-in account, so a
 * single account's share of the month can be limited across instances and
 * cold starts. Totals are approximate (instances do not share their
 * unflushed counts, and a lost flush is not retried); failures are ignored.
 *
 * The same file holds the analytics counters (SPEC 9.10, server/storage/stats.js):
 * day totals and per-account print counts and activity. Passive events
 * (sign-ins, requests, emails, activity) never cause a write of their own;
 * they ride the next flush. A print report (recordPrints) given a `charge`
 * principal is flushed at once when the last flush is at least
 * LIMITS.printFlushGap old, fewer than LIMITS.printFlushesPerHour report
 * flushes ran this hour, that principal had fewer than
 * LIMITS.printInstantFlushesPerDay immediate flushes today and the month's
 * writes are below the content share of the budget. The flush write is
 * charged to that principal's monthly allowance. Otherwise the report waits
 * for the next normal flush.
 *
 * @param {{ secureStore: object, clock: { now(): number }, log?: object }} deps
 *   secureStore must be a store whose operations are NOT counted (no hooks)
 * @returns {{ recordWrite(): void, recordRead(): void, recordAccountWrites(principal: string, n: number): void,
 *   afterRequest(): Promise<void>, flush(): Promise<void>, getApproxWrites(month: string): Promise<number>,
 *   getApproxReads(month: string): Promise<number>, getAccountWrites(month: string, principal: string): Promise<number>,
 *   pending(): number, recordEvent(code: string, n?: number): void, markActive(principal: string): void,
 *   recordPrints(principal: string, days: { day: string, r: number, t: number }[], charge?: string|null): void,
 *   canFlushReport(principal: string): boolean,
 *   recordMail(remaining: number|null): void, forgetAccount(principal: string): void,
 *   peek(month: string): { writes: number, reads: number, pending: object } }}
 */
export function createUsageTracker({ secureStore, clock, log }) {
  let pending = 0;
  // Analytics of the current month (days, activity) and print reports by month.
  let pendingStats = emptyPending();
  let pendingPrints = {};
  let reportWaiting = false;
  // Principal charged for the waiting immediate flush.
  let reportCharge = null;
  const reportFlushes = [];
  // Immediate report flushes per principal today: principal -> { day, n }.
  const instant = new Map();
  // Writes of the month as last seen by a flush (null: not known yet).
  let knownWrites = null;
  let pendingReads = 0;
  let pendingAccounts = {};
  let pendingMonth = null;
  let lastFlushAt = -Infinity;
  // Reads on their own wait a full interval from the start of the instance.
  let lastReadFlushAt = clock.now();

  function sameMonth() {
    const month = monthOf(clock.now());
    if (pendingMonth && pendingMonth !== month) {
      // Month changed: older counts are dropped rather than misfiled.
      pending = 0;
      pendingReads = 0;
      pendingAccounts = {};
      pendingStats = emptyPending();
      knownWrites = null;
    }
    pendingMonth = month;
  }

  async function readStored(month) {
    try {
      const current = await secureStore.getJson(usagePath(month));
      const value = current && current.value ? current.value : {};
      return { writes: count(value.writes), reads: count(value.reads), accounts: cleanAccounts(value.accounts) };
    } catch {
      return { writes: 0, reads: 0, accounts: {} };
    }
  }

  function isoDay(ms) {
    return new Date(ms).toISOString().slice(0, 10);
  }

  function instantAllowed(principal, now) {
    const entry = instant.get(principal);
    return !entry || entry.day !== isoDay(now) || entry.n < LIMITS.printInstantFlushesPerDay;
  }

  function useInstant(principal, now) {
    const day = isoDay(now);
    const entry = instant.get(principal);
    if (entry && entry.day === day) entry.n += 1;
    else instant.set(principal, { day, n: 1 });
    if (instant.size > MAX_INSTANT_KEYS) {
      for (const [key, e] of instant) if (e.day !== day) instant.delete(key);
    }
  }

  function hasPrints() {
    return Object.keys(pendingPrints).length > 0;
  }

  async function flush() {
    if (pending === 0 && pendingReads === 0 && !hasPending(pendingStats) && !hasPrints()) return;
    const writes = pending;
    const reads = pendingReads;
    const accounts = pendingAccounts;
    const month = pendingMonth || monthOf(clock.now());
    const stats = pendingStats;
    const prints = pendingPrints;
    pending = 0;
    pendingReads = 0;
    pendingAccounts = {};
    pendingMonth = null;
    pendingStats = emptyPending();
    pendingPrints = {};
    reportWaiting = false;
    reportCharge = null;
    lastFlushAt = clock.now();
    lastReadFlushAt = lastFlushAt;
    const today = dayOf(clock.now());
    // Print reports of an earlier month (a report sent just after the month
    // changed) go into that month's file with a write of their own.
    const others = Object.keys(prints).filter((m) => m !== month);
    stats.prints = prints[month] || {};
    const opts = { cap: LIMITS.printsCountedPerDay, maxPeople: MAX_ACCOUNTS };
    try {
      const saved = await secureStore.updateJson(usagePath(month), (current) => {
        const merged = cleanAccounts(current && current.accounts);
        for (const [key, n] of Object.entries(accounts)) merged[key] = (merged[key] || 0) + n;
        // Keep the largest entries when there are too many.
        const kept = Object.fromEntries(Object.entries(merged).sort((a, b) => b[1] - a[1]).slice(0, MAX_ACCOUNTS));
        // +1 counts the flush write itself (and one per other month).
        const flushWrites = writes + 1 + others.length;
        const day = { days: { ...stats.days, [today]: { ...(stats.days[today] || {}) } } };
        day.days[today].w = (day.days[today].w || 0) + flushWrites;
        day.days[today].r = (day.days[today].r || 0) + reads;
        const { days, people } = mergeStats(current, { ...stats, days: day.days }, opts);
        return {
          v: 1,
          writes: count(current && current.writes) + flushWrites,
          reads: count(current && current.reads) + reads,
          accounts: kept,
          days,
          people,
          updatedAt: new Date(clock.now()).toISOString()
        };
      }, { retries: 1 });
      if (saved && saved.value) knownWrites = { month, writes: saved.value.writes };
    } catch (err) {
      if (log) log.warn('usage_flush_failed', { error: err && err.name ? String(err.name) : 'Error' });
    }
    for (const other of others) {
      try {
        await secureStore.updateJson(usagePath(other), (current) => {
          const { days, people } = mergeStats(current, { ...emptyPending(), prints: prints[other] }, opts);
          return { ...(current || { v: 1, writes: 0, reads: 0, accounts: {} }), days, people };
        }, { retries: 1 });
      } catch (err) {
        if (log) log.warn('usage_flush_failed', { error: err && err.name ? String(err.name) : 'Error' });
      }
    }
  }

  /** True when the month's writes are still below the content share of the budget. */
  async function budgetAllowsReport(month) {
    let writes;
    if (knownWrites && knownWrites.month === month) writes = knownWrites.writes;
    else writes = (await readStored(month)).writes;
    return contentWritesAllowed(writes + (pendingMonth === month ? pending : 0));
  }

  return {
    recordWrite() {
      sameMonth();
      pending += 1;
    },

    recordRead() {
      sameMonth();
      pendingReads += 1;
    },

    /**
     * Charges storage writes made by one request to its account.
     * @param {string} principal 'u:<userId>', 'admin' or 'ws'
     * @param {number} n
     */
    recordAccountWrites(principal, n) {
      if (!PRINCIPAL_RE.test(String(principal)) || !(n > 0)) return;
      sameMonth();
      pendingAccounts[principal] = (pendingAccounts[principal] || 0) + n;
    },

    async afterRequest() {
      const now = clock.now();
      if (reportWaiting && now - lastFlushAt >= LIMITS.printFlushGap && hourAgo(reportFlushes, now) < LIMITS.printFlushesPerHour) {
        const charge = reportCharge;
        if (charge && instantAllowed(charge, now) && await budgetAllowsReport(monthOf(now))) {
          reportFlushes.push(now);
          useInstant(charge, now);
          // The flush write counts toward the reporting account's allowance.
          sameMonth();
          pendingAccounts[charge] = (pendingAccounts[charge] || 0) + 1;
          await flush();
          return;
        }
        // Over a limit: the report waits for the next normal flush.
        reportWaiting = false;
        reportCharge = null;
      }
      if (pending > 0 && now - lastFlushAt >= FLUSH_INTERVAL_MS) await flush();
      else if ((pendingReads > 0 || hasPrints()) && now - lastReadFlushAt >= READ_FLUSH_INTERVAL_MS) await flush();
    },

    flush,

    async getApproxWrites(month) {
      const stored = await readStored(month);
      return stored.writes + (pendingMonth === month ? pending : 0);
    },

    async getApproxReads(month) {
      const stored = await readStored(month);
      return stored.reads + (pendingMonth === month ? pendingReads : 0);
    },

    async getAccountWrites(month, principal) {
      const stored = await readStored(month);
      const local = pendingMonth === month ? pendingAccounts[principal] || 0 : 0;
      return (stored.accounts[principal] || 0) + local;
    },

    pending: () => pending,

    /**
     * Adds one to a day counter of today (passive: never flushes on its own).
     * @param {string} code one of EVENT_CODES
     * @param {number} [n]
     */
    recordEvent(code, n = 1) {
      if (!EVENT_CODES.includes(code) || !(n > 0)) return;
      sameMonth();
      const dd = dayOf(clock.now());
      const day = pendingStats.days[dd] || (pendingStats.days[dd] = {});
      day[code] = (day[code] || 0) + Math.floor(n);
    },

    /**
     * Marks a user as active today (passive).
     * @param {string} principal 'u:<userId>'
     */
    markActive(principal) {
      if (!/^u:[A-Za-z0-9_-]{22}$/.test(String(principal))) return;
      sameMonth();
      pendingStats.active[principal] = (pendingStats.active[principal] || 0) | dayBit(dayOf(clock.now()));
    },

    /**
     * Records a print report: completed print dialogs per UTC day. The
     * per-day cap is applied when the counts are merged into the stored file.
     * With `charge` (the limiter principal, checked by canFlushReport and
     * the caller's allowance check) the report may be flushed at once and
     * the flush write is charged to it; without, it waits for the next
     * normal flush.
     * @param {string} principal 'u:<userId>' or 'admin' (the admin's own workspace)
     * @param {{ day: string, r: number, t: number }[]} days day is yyyy-mm-dd
     * @param {string|null} [charge] 'u:<userId>' or 'ws'
     */
    recordPrints(principal, days, charge = null) {
      if (!PRINT_KEY_RE.test(String(principal)) || !Array.isArray(days)) return;
      sameMonth();
      for (const entry of days) {
        if (!entry || !DATE_RE.test(String(entry.day))) continue;
        const r = Math.min(count(entry.r), LIMITS.printsCountedPerDay);
        const t = Math.min(count(entry.t), LIMITS.printsCountedPerDay);
        if (r + t === 0) continue;
        const month = entry.day.slice(0, 7);
        const dd = entry.day.slice(8, 10);
        const byKey = pendingPrints[month] || (pendingPrints[month] = {});
        const byDay = byKey[principal] || (byKey[principal] = {});
        const slot = byDay[dd] || (byDay[dd] = { r: 0, t: 0 });
        slot.r = Math.min(slot.r + r, LIMITS.printsCountedPerDay);
        slot.t = Math.min(slot.t + t, LIMITS.printsCountedPerDay);
        if (charge && PRINCIPAL_RE.test(String(charge))) {
          reportWaiting = true;
          reportCharge = charge;
        }
      }
    },

    /**
     * True when a principal may still have a report flushed at once today
     * (LIMITS.printInstantFlushesPerDay per instance).
     * @param {string} principal 'u:<userId>' or 'ws'
     * @returns {boolean}
     */
    canFlushReport(principal) {
      return PRINCIPAL_RE.test(String(principal)) && instantAllowed(principal, clock.now());
    },

    /**
     * Counts one email sent by the app and the relay's remaining quota.
     * @param {number|null} remaining
     */
    recordMail(remaining) {
      sameMonth();
      const dd = dayOf(clock.now());
      const day = pendingStats.days[dd] || (pendingStats.days[dd] = {});
      day.ms = (day.ms || 0) + 1;
      if (Number.isInteger(remaining) && remaining >= 0) day.mr = Number.isInteger(day.mr) ? Math.min(day.mr, remaining) : remaining;
    },

    /**
     * Drops an account's unflushed counts (its account was deleted).
     * @param {string} principal 'u:<userId>'
     */
    forgetAccount(principal) {
      delete pendingAccounts[principal];
      delete pendingStats.active[principal];
      for (const byKey of Object.values(pendingPrints)) delete byKey[principal];
    },

    /**
     * This instance's unflushed counts for a month, for the analytics page.
     * @param {string} month yyyy-mm
     * @returns {{ writes: number, reads: number, pending: ReturnType<typeof emptyPending> }}
     */
    peek(month) {
      const current = pendingMonth === month;
      const stats = current ? structuredClone(pendingStats) : emptyPending();
      stats.prints = structuredClone(pendingPrints[month] || {});
      return { writes: current ? pending : 0, reads: current ? pendingReads : 0, pending: stats };
    }
  };
}
