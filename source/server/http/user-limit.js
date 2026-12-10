/*
 * fillmycheque - best-effort per-account write limiter (per function instance)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { LIMITS } from '../../public/js/shared/limits.js';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const MAX_KEYS = 5000;

/** Window rules per group: every rule must pass for a request to go through. */
export const DEFAULT_USER_LIMITS = Object.freeze({
  writes: Object.freeze([
    Object.freeze({ windowMs: MINUTE, limit: LIMITS.userWritesPerMinute }),
    Object.freeze({ windowMs: DAY, limit: LIMITS.userWritesPerDay })
  ]),
  reads: Object.freeze([
    Object.freeze({ windowMs: MINUTE, limit: LIMITS.userReadsPerMinute }),
    Object.freeze({ windowMs: DAY, limit: LIMITS.userReadsPerDay })
  ]),
  // Print reports (SPEC 9.9): one per print session is enough.
  reports: Object.freeze([
    Object.freeze({ windowMs: 60 * MINUTE, limit: LIMITS.printReportsPerHour }),
    Object.freeze({ windowMs: DAY, limit: LIMITS.printReportsPerDay })
  ]),
  // Set-up steps of the own email sender (SPEC 9.12): each one may call the
  // account's own Apps Script web app.
  sender: Object.freeze([
    Object.freeze({ windowMs: 60 * MINUTE, limit: LIMITS.senderStepsPerHour }),
    Object.freeze({ windowMs: DAY, limit: LIMITS.senderStepsPerDay })
  ])
});

/**
 * The most storage writes one account may cause in a month: the content
 * share of the monthly budget divided between `contentShareAccounts`
 * accounts (or fewer when MAX_USERS is smaller).
 * @param {number} maxUsers
 * @param {number} [limit] monthly write budget
 * @returns {number}
 */
export function accountWriteAllowance(maxUsers, limit = LIMITS.blobWriteLimit) {
  const share = Math.max(1, Math.min(Number.isInteger(maxUsers) ? maxUsers : 1, LIMITS.contentShareAccounts));
  return Math.floor((limit * LIMITS.contentWriteBudgetShare) / share);
}

/**
 * The most storage writes the admin's support-mode work may cause in a
 * month: its own share of the content budget (LIMITS.adminContentShare),
 * separate from the users' shares. All writes together still stop at the
 * content share of the monthly budget (contentWritesAllowed).
 * @param {number} [limit] monthly write budget
 * @returns {number}
 */
export function adminWriteAllowance(limit = LIMITS.blobWriteLimit) {
  return Math.floor(limit * LIMITS.contentWriteBudgetShare * LIMITS.adminContentShare);
}

/**
 * The monthly allowance of one limiter principal ('admin', 'ws' or
 * 'u:<id>'). The admin's own workspace ('ws') gets the same share as one
 * user.
 * @param {string} principal
 * @param {number} maxUsers
 * @returns {number}
 */
export function writeAllowanceFor(principal, maxUsers) {
  return principal === 'admin' ? adminWriteAllowance() : accountWriteAllowance(maxUsers);
}

/**
 * Creates a sliding-window limiter keyed by account id and group. It caps
 * how often one signed-in account can call routes that write to storage, so
 * a script or a looping client cannot use up the monthly write budget.
 * Counts live in memory per instance, which is enough to bound the damage.
 * @param {{ clock: { now(): number }, limits?: Record<string, { windowMs: number, limit: number }[]>, maxKeys?: number }} options
 * @returns {{ check(principal: string, group: string): { ok: true } | { ok: false, retryAfter: number }, size(): number }}
 */
export function createUserLimiter({ clock, limits = DEFAULT_USER_LIMITS, maxKeys = MAX_KEYS }) {
  const hits = new Map();

  function longest(rules) {
    return rules.reduce((max, r) => Math.max(max, r.windowMs), 0);
  }

  function prune(now) {
    for (const [key, entry] of hits) {
      const list = entry.list;
      if (!list.length || now - list[list.length - 1] >= entry.keepMs) hits.delete(key);
    }
    while (hits.size >= maxKeys) hits.delete(hits.keys().next().value);
  }

  return {
    check(principal, group) {
      const rules = limits[group];
      if (!rules || !rules.length) throw new TypeError('Unknown limiter group ' + group);
      const now = clock.now();
      const key = group + '|' + principal;
      const keepMs = longest(rules);
      let entry = hits.get(key);
      if (!entry) {
        if (hits.size >= maxKeys) prune(now);
        entry = { list: [], keepMs };
        hits.set(key, entry);
      }
      const list = entry.list;
      while (list.length && now - list[0] >= keepMs) list.shift();

      let retryAfter = 0;
      for (const rule of rules) {
        // Timestamps are sorted, so the hits inside this window are a tail.
        let first = list.length;
        while (first > 0 && now - list[first - 1] < rule.windowMs) first--;
        if (list.length - first >= rule.limit) {
          const oldest = list[list.length - rule.limit];
          retryAfter = Math.max(retryAfter, Math.ceil((oldest + rule.windowMs - now) / 1000));
        }
      }
      if (retryAfter > 0) return { ok: false, retryAfter: Math.max(1, retryAfter) };
      list.push(now);
      return { ok: true };
    },
    size: () => hits.size
  };
}

/**
 * Tells whether template and photo writes may still go ahead. Above
 * `contentWriteBudgetShare` of the monthly write budget they answer 503, so
 * the rest stays available for sign-in and session writes.
 * @param {number} approxWrites writes so far this month (usage tracker)
 * @param {number} [limit] monthly write budget
 * @returns {boolean}
 */
export function contentWritesAllowed(approxWrites, limit = LIMITS.blobWriteLimit) {
  if (!Number.isFinite(approxWrites)) return true;
  return approxWrites < limit * LIMITS.contentWriteBudgetShare;
}
