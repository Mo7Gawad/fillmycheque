/*
 * fillmycheque - print counts: completed print dialogs per day, reported to the server as counts only
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { LIMITS } from '../shared/limits.js';

const DAY_MS = 24 * 60 * 60 * 1000;
/** A report is sent this long after the last print (or when the page is hidden). */
export const SEND_AFTER_MS = 5 * 60 * 1000;
// A started print that never reports back (no afterprint) is forgotten after this.
const ARM_TTL_MS = 30 * 60 * 1000;

/**
 * localStorage key of one account's unsent print counts.
 * @param {string} tag see userTag in device-data.js
 * @returns {string}
 */
export function queueKey(tag) {
  return 'fmc.' + (tag || 'x') + '.prints.v1';
}

/**
 * UTC day (yyyy-mm-dd) of a time.
 * @param {number} ms
 * @returns {string}
 */
export function utcDay(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

function count(value) {
  return Number.isInteger(value) && value > 0 ? value : 0;
}

/**
 * Keeps only the days the server still accepts (today and the 6 days
 * before, UTC) and only well-formed counts. Older counts are dropped.
 * @param {unknown} queue { 'yyyy-mm-dd': { r, t } }
 * @param {number} now
 * @returns {Record<string, { r: number, t: number }>}
 */
export function pruneDays(queue, now) {
  const allowed = new Set();
  for (let i = 0; i < LIMITS.printReportDays; i++) allowed.add(utcDay(now - i * DAY_MS));
  const out = {};
  if (!queue || typeof queue !== 'object' || Array.isArray(queue)) return out;
  for (const [day, v] of Object.entries(queue)) {
    if (!allowed.has(day) || !v || typeof v !== 'object') continue;
    const r = count(v.r);
    const t = count(v.t);
    if (r + t > 0) out[day] = { r, t };
  }
  return out;
}

/**
 * Adds one completed print of a kind to today's counts.
 * @param {unknown} queue
 * @param {'real'|'test'} kind
 * @param {number} now
 * @returns {Record<string, { r: number, t: number }>}
 */
export function addPrint(queue, kind, now) {
  const out = pruneDays(queue, now);
  const day = utcDay(now);
  const entry = out[day] || { r: 0, t: 0 };
  if (kind === 'test') entry.t += 1;
  else entry.r += 1;
  out[day] = entry;
  return out;
}

/**
 * The report to send: one entry per day, each count at most
 * LIMITS.printReportMax (the rest waits for the next report).
 * @param {unknown} queue
 * @param {number} now
 * @returns {{ day: string, r: number, t: number }[]}
 */
export function takeBatch(queue, now) {
  return Object.entries(pruneDays(queue, now))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, v]) => ({ day, r: Math.min(v.r, LIMITS.printReportMax), t: Math.min(v.t, LIMITS.printReportMax) }));
}

/**
 * Takes a sent report off the queue (prints added meanwhile stay).
 * @param {unknown} queue
 * @param {{ day: string, r: number, t: number }[]} sent
 * @param {number} now
 * @returns {Record<string, { r: number, t: number }>}
 */
export function removeSent(queue, sent, now) {
  const out = pruneDays(queue, now);
  for (const s of sent) {
    const v = out[s.day];
    if (!v) continue;
    v.r = Math.max(0, v.r - s.r);
    v.t = Math.max(0, v.t - s.t);
    if (v.r + v.t === 0) delete out[s.day];
  }
  return out;
}

/**
 * Counts completed print dialogs started by the Print and Test print
 * buttons and reports them as counts per UTC day (SPEC 9.9). `arm(kind)`
 * is called just before window.print(); the next `afterprint` adds one to
 * the queue kept in localStorage. A print from the browser menu (Ctrl+P)
 * is not counted. Browsers also fire afterprint when the dialog is
 * cancelled, so a count means "print dialog completed". The queue is sent
 * five minutes after the last print, when the page is hidden or closed,
 * and at start when something is left over; it is cleared only when the
 * server accepted it. Only numbers are sent, never cheque details.
 * @param {{ storage: Pick<Storage, 'getItem'|'setItem'|'removeItem'>, send: (days: object[]) => Promise<unknown>,
 *   win?: Window, doc?: Document, now?: () => number }} deps
 * @returns {{ setTag(tag: string): void, arm(kind: 'real'|'test'): void, flush(): Promise<void> }}
 */
export function createPrintReporter({ storage, send, win = window, doc = document, now = () => Date.now() }) {
  let tag = null;
  let armed = null;
  let timer = null;
  let sending = false;

  function read() {
    if (!tag) return {};
    try {
      return pruneDays(JSON.parse(storage.getItem(queueKey(tag)) || '{}'), now());
    } catch {
      return {};
    }
  }

  function write(queue) {
    if (!tag) return;
    try {
      if (Object.keys(queue).length) storage.setItem(queueKey(tag), JSON.stringify(queue));
      else storage.removeItem(queueKey(tag));
    } catch {
      // Storage full or blocked: the count is lost, printing is not affected.
    }
  }

  async function flush() {
    if (timer) {
      win.clearTimeout(timer);
      timer = null;
    }
    if (sending || !tag) return;
    const batch = takeBatch(read(), now());
    if (!batch.length) return;
    sending = true;
    const sentFor = tag;
    try {
      await send(batch);
      if (sentFor === tag) write(removeSent(read(), batch, now()));
    } catch (err) {
      // A refused report would be refused again: drop it. Anything else
      // (offline, signed out, rate limited) is kept and sent later.
      if (err && err.status === 400 && sentFor === tag) write(removeSent(read(), batch, now()));
    } finally {
      sending = false;
    }
  }

  function schedule() {
    if (timer) win.clearTimeout(timer);
    timer = win.setTimeout(() => {
      timer = null;
      flush();
    }, SEND_AFTER_MS);
  }

  win.addEventListener('afterprint', () => {
    if (!armed || now() - armed.at > ARM_TTL_MS) {
      armed = null;
      return;
    }
    const kind = armed.kind;
    armed = null;
    write(addPrint(read(), kind, now()));
    schedule();
  });
  const leave = () => {
    if (Object.keys(read()).length) flush();
  };
  doc.addEventListener('visibilitychange', () => {
    if (doc.visibilityState === 'hidden') leave();
  });
  win.addEventListener('pagehide', leave);

  return {
    setTag(next) {
      tag = typeof next === 'string' && /^[0-9a-f]{16}$/.test(next) ? next : null;
      if (tag && Object.keys(read()).length) flush();
    },
    arm(kind) {
      armed = { kind: kind === 'test' ? 'test' : 'real', at: now() };
    },
    flush
  };
}
