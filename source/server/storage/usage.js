/*
 * fillmycheque - approximate monthly storage operation counters
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

const FLUSH_INTERVAL_MS = 15 * 60 * 1000;
// Reads alone (no write in this instance) are flushed much less often, so
// read traffic never turns into a steady stream of writes.
const READ_FLUSH_INTERVAL_MS = 6 * 60 * 60 * 1000;
// Most per-account entries kept in the monthly file.
const MAX_ACCOUNTS = 500;
const PRINCIPAL_RE = /^(u:[A-Za-z0-9_-]{22}|admin)$/;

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
 * @param {{ secureStore: object, clock: { now(): number }, log?: object }} deps
 *   secureStore must be a store whose operations are NOT counted (no hooks)
 * @returns {{ recordWrite(): void, recordRead(): void, recordAccountWrites(principal: string, n: number): void,
 *   afterRequest(): Promise<void>, flush(): Promise<void>, getApproxWrites(month: string): Promise<number>,
 *   getApproxReads(month: string): Promise<number>, getAccountWrites(month: string, principal: string): Promise<number>,
 *   pending(): number }}
 */
export function createUsageTracker({ secureStore, clock, log }) {
  let pending = 0;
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

  async function flush() {
    if (pending === 0 && pendingReads === 0) return;
    const writes = pending;
    const reads = pendingReads;
    const accounts = pendingAccounts;
    const month = pendingMonth || monthOf(clock.now());
    pending = 0;
    pendingReads = 0;
    pendingAccounts = {};
    pendingMonth = null;
    lastFlushAt = clock.now();
    lastReadFlushAt = lastFlushAt;
    try {
      await secureStore.updateJson(usagePath(month), (current) => {
        const merged = cleanAccounts(current && current.accounts);
        for (const [key, n] of Object.entries(accounts)) merged[key] = (merged[key] || 0) + n;
        // Keep the largest entries when there are too many.
        const kept = Object.fromEntries(Object.entries(merged).sort((a, b) => b[1] - a[1]).slice(0, MAX_ACCOUNTS));
        return {
          v: 1,
          // +1 counts the flush write itself.
          writes: count(current && current.writes) + writes + 1,
          reads: count(current && current.reads) + reads,
          accounts: kept,
          updatedAt: new Date(clock.now()).toISOString()
        };
      }, { retries: 1 });
    } catch (err) {
      if (log) log.warn('usage_flush_failed', { error: err && err.name ? String(err.name) : 'Error' });
    }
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
     * @param {string} principal 'u:<userId>' or 'admin'
     * @param {number} n
     */
    recordAccountWrites(principal, n) {
      if (!PRINCIPAL_RE.test(String(principal)) || !(n > 0)) return;
      sameMonth();
      pendingAccounts[principal] = (pendingAccounts[principal] || 0) + n;
    },

    async afterRequest() {
      const now = clock.now();
      if (pending > 0 && now - lastFlushAt >= FLUSH_INTERVAL_MS) await flush();
      else if (pendingReads > 0 && now - lastReadFlushAt >= READ_FLUSH_INTERVAL_MS) await flush();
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

    pending: () => pending
  };
}
