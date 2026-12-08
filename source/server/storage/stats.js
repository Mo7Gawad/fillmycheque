/*
 * fillmycheque - analytics counters kept in the monthly usage file: day totals and per-account counts
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

/**
 * Day counters (SPEC 6.2): prints (pr/pt users real/test, ar/at the admin's
 * own workspace), sign-ins (si successes, sf failures, sl pauses and locks),
 * the access funnel (rq requests, ap approvals, iv invites, rj rejections,
 * rm admin removals, dl self-deletions), emails (ms sent, mr lowest relay
 * "remaining" seen) and storage operations (w writes, r reads).
 */
export const DAY_FIELDS = Object.freeze(['pr', 'pt', 'ar', 'at', 'si', 'sf', 'sl', 'rq', 'ap', 'iv', 'rj', 'rm', 'dl', 'ms', 'mr', 'w', 'r']);
/** Codes recordEvent accepts (passive counters). */
export const EVENT_CODES = Object.freeze(['si', 'sf', 'sl', 'rq', 'ap', 'iv', 'rj', 'rm', 'dl']);
/** Per-account keys: users, the admin's own prints, anonymised entries. */
export const PERSON_RE = /^(u:[A-Za-z0-9_-]{22}|admin|x:[A-Za-z0-9]{6})$/;
/** The one entry per month that holds the prints of removed accounts. */
export const REMOVED_KEY = 'x:merged';
const DAY_RE = /^(0[1-9]|[12][0-9]|3[01])$/;
const MASK_MAX = 0x7fffffff;

function count(value) {
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

/**
 * Two-digit UTC day of the month of a time ("07").
 * @param {number} ms
 * @returns {string}
 */
export function dayOf(ms) {
  return new Date(ms).toISOString().slice(8, 10);
}

/**
 * Bit of a day ("07") in an activity mask.
 * @param {string} dd
 * @returns {number}
 */
export function dayBit(dd) {
  return 1 << (Number(dd) - 1);
}

/**
 * Number of set bits (active days) in a mask.
 * @param {number} mask
 * @returns {number}
 */
export function popcount(mask) {
  let n = 0;
  let m = mask >>> 0;
  while (m) {
    m &= m - 1;
    n++;
  }
  return n;
}

function cleanDay(value) {
  const out = {};
  if (!value || typeof value !== 'object') return out;
  for (const field of DAY_FIELDS) {
    if (field === 'mr') {
      if (Number.isInteger(value.mr) && value.mr >= 0) out.mr = value.mr;
    } else if (count(value[field]) > 0) {
      out[field] = count(value[field]);
    }
  }
  return out;
}

/**
 * Keeps valid day entries only.
 * @param {unknown} value
 * @returns {Record<string, object>}
 */
export function cleanDays(value) {
  const out = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return out;
  for (const [dd, day] of Object.entries(value)) {
    if (!DAY_RE.test(dd)) continue;
    const clean = cleanDay(day);
    if (Object.keys(clean).length) out[dd] = clean;
  }
  return out;
}

function cleanPerson(value) {
  const v = value && typeof value === 'object' ? value : {};
  const n = {};
  if (v.n && typeof v.n === 'object' && !Array.isArray(v.n)) {
    for (const [dd, c] of Object.entries(v.n)) if (DAY_RE.test(dd) && count(c) > 0) n[dd] = count(c);
  }
  const a = Number.isInteger(v.a) && v.a > 0 && v.a <= MASK_MAX ? v.a : 0;
  return { r: count(v.r), t: count(v.t), a, n };
}

/**
 * Keeps valid per-account entries only. Each holds counts and an activity
 * mask, never cheque contents: { r, t, a, n: { dd: prints counted that day } }.
 * @param {unknown} value
 * @returns {Record<string, { r: number, t: number, a: number, n: Record<string, number> }>}
 */
export function cleanPeople(value) {
  const out = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return out;
  for (const [key, person] of Object.entries(value)) {
    if (PERSON_RE.test(key)) out[key] = cleanPerson(person);
  }
  return out;
}

/**
 * Last day with counted prints ("07"), or null.
 * @param {{ n: Record<string, number> }} person
 * @returns {string|null}
 */
export function lastPrintDay(person) {
  const days = Object.keys(person.n || {}).sort();
  return days.length ? days[days.length - 1] : null;
}

function bump(days, dd, field, n) {
  if (!(n > 0)) return;
  days[dd] = days[dd] || {};
  days[dd][field] = (days[dd][field] || 0) + n;
}

/**
 * Creates an empty pending buffer for one month.
 * @returns {{ days: Record<string, object>, active: Record<string, number>, prints: Record<string, Record<string, { r: number, t: number }>> }}
 */
export function emptyPending() {
  return { days: {}, active: {}, prints: {} };
}

/**
 * True when a pending buffer holds anything to store.
 * @param {ReturnType<typeof emptyPending>} p
 * @returns {boolean}
 */
export function hasPending(p) {
  return Boolean(p) && (Object.keys(p.days).length > 0 || Object.keys(p.active).length > 0 || Object.keys(p.prints).length > 0);
}

/**
 * Adds a pending buffer to the stored sections of one month. Day counters
 * are added; the lowest mail "remaining" is kept. Prints are added per
 * account and day up to `cap` prints a day (on the stored count, so the cap
 * holds across instances), and only the counted prints go into the day
 * totals: users into pr/pt, the admin's own workspace into ar/at.
 * @param {{ days?: unknown, people?: unknown }} stored
 * @param {ReturnType<typeof emptyPending>} pending
 * @param {{ cap: number, maxPeople?: number }} opts
 * @returns {{ days: Record<string, object>, people: Record<string, object> }}
 */
export function mergeStats(stored, pending, opts) {
  const days = cleanDays(stored && stored.days);
  const people = cleanPeople(stored && stored.people);
  for (const [dd, day] of Object.entries(pending.days)) {
    if (!DAY_RE.test(dd)) continue;
    for (const [field, n] of Object.entries(day)) {
      if (field === 'mr') {
        const before = days[dd] && Number.isInteger(days[dd].mr) ? days[dd].mr : null;
        days[dd] = days[dd] || {};
        days[dd].mr = before === null ? n : Math.min(before, n);
      } else if (DAY_FIELDS.includes(field)) {
        bump(days, dd, field, count(n));
      }
    }
  }
  for (const [key, mask] of Object.entries(pending.active)) {
    if (!PERSON_RE.test(key)) continue;
    const person = people[key] || cleanPerson(null);
    person.a = (person.a | mask) & MASK_MAX;
    people[key] = person;
  }
  for (const [key, byDay] of Object.entries(pending.prints)) {
    if (!PERSON_RE.test(key)) continue;
    const person = people[key] || cleanPerson(null);
    const admin = key === 'admin';
    for (const [dd, add] of Object.entries(byDay)) {
      if (!DAY_RE.test(dd)) continue;
      const room = Math.max(0, opts.cap - (person.n[dd] || 0));
      const real = Math.min(count(add.r), room);
      const test = Math.min(count(add.t), room - real);
      if (real + test === 0) continue;
      person.r += real;
      person.t += test;
      person.n[dd] = (person.n[dd] || 0) + real + test;
      if (!admin) person.a = (person.a | dayBit(dd)) & MASK_MAX;
      bump(days, dd, admin ? 'ar' : 'pr', real);
      bump(days, dd, admin ? 'at' : 'pt', test);
    }
    people[key] = person;
  }
  return { days, people: trimPeople(people, opts.maxPeople || 500) };
}

/**
 * Keeps the busiest entries when there are too many.
 * @param {Record<string, object>} people
 * @param {number} max
 * @returns {Record<string, object>}
 */
export function trimPeople(people, max) {
  const entries = Object.entries(people);
  if (entries.length <= max) return people;
  const weight = ([, p]) => p.r + p.t + popcount(p.a);
  return Object.fromEntries(entries.sort((a, b) => weight(b) - weight(a)).slice(0, max));
}

/**
 * Removes one account's entry from a stored month: its real and test print
 * counts are added to the month's shared REMOVED_KEY entry, and its
 * activity mask, per-day counts and write count are dropped, so nothing
 * left can be matched back to the person by an activity pattern. Day totals
 * stay as they are; removed accounts no longer count as active users.
 * Returns undefined when the month holds nothing of the account (no write
 * needed).
 * @param {object|null} current stored month value
 * @param {string} key 'u:<id>'
 * @returns {object|undefined}
 */
export function anonymiseIn(current, key) {
  if (!current || typeof current !== 'object') return undefined;
  const people = cleanPeople(current.people);
  const accounts = current.accounts && typeof current.accounts === 'object' ? { ...current.accounts } : {};
  const inPeople = Object.prototype.hasOwnProperty.call(people, key);
  const inAccounts = Object.prototype.hasOwnProperty.call(accounts, key);
  if (!inPeople && !inAccounts) return undefined;
  if (inPeople) {
    // Only the print counts are kept, merged with other removed accounts.
    const merged = people[REMOVED_KEY] || cleanPerson(null);
    people[REMOVED_KEY] = { r: merged.r + people[key].r, t: merged.t + people[key].t, a: 0, n: {} };
    delete people[key];
  }
  delete accounts[key];
  return { ...current, people, accounts };
}
