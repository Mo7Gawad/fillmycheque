/*
 * fillmycheque - admin analytics: pure calculations (periods, totals, comparisons, insights)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { t } from '../lib/i18n.js';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Day counters summed over a period (mr, the lowest relay quota, is kept apart). */
export const SUM_FIELDS = Object.freeze(['pr', 'pt', 'ar', 'at', 'si', 'sf', 'sl', 'rq', 'ap', 'iv', 'rj', 'rm', 'dl', 'ms', 'w', 'r']);

/**
 * The range choices of the page: the period unit, how many periods are
 * shown, and how many months the server is asked for (enough to compare
 * with the period before where it is cheap). Labels are dictionary keys:
 * `label` as a heading, `inLabel` inside a sentence, `prevLabel` for the
 * period compared with.
 */
export const RANGES = Object.freeze({
  days: Object.freeze({ unit: 'day', count: 30, months: 3, label: 'admin.an.range.days', inLabel: 'admin.an.rangeIn.days', prevLabel: 'admin.an.prev.days' }),
  weeks: Object.freeze({ unit: 'week', count: 12, months: 7, label: 'admin.an.range.weeks', inLabel: 'admin.an.rangeIn.weeks', prevLabel: 'admin.an.prev.weeks' }),
  months: Object.freeze({ unit: 'month', count: 12, months: 12, label: 'admin.an.range.months', inLabel: 'admin.an.rangeIn.months', prevLabel: null }),
  all: Object.freeze({ unit: 'month', count: Infinity, months: 'all', label: 'admin.an.range.all', inLabel: 'admin.an.rangeIn.all', prevLabel: null })
});

function n(value) {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

function utcDate(day) {
  return Date.parse(day + 'T00:00:00Z');
}

/**
 * "7 Dec" for a yyyy-mm-dd day.
 * @param {string} day
 * @returns {string}
 */
export function dayLabel(day) {
  const d = new Date(utcDate(day));
  return t('fmt.date.short', { day: d.getUTCDate(), month: t('fmt.month.' + d.getUTCMonth()) });
}

/**
 * "Dec 2026" for a yyyy-mm month.
 * @param {string} month
 * @returns {string}
 */
export function monthLabel(month) {
  const [y, m] = month.split('-').map(Number);
  return t('admin.an.month', { month: t('fmt.month.' + (m - 1)), year: y });
}

/**
 * Formats a whole number with thousands separators ("2,000").
 * @param {number} value
 * @returns {string}
 */
export function formatCount(value) {
  return Math.round(Number(value) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/**
 * Monday (yyyy-mm-dd) of the ISO week a day belongs to.
 * @param {string} day yyyy-mm-dd
 * @returns {string}
 */
export function isoWeekStart(day) {
  const ms = utcDate(day);
  const weekday = (new Date(ms).getUTCDay() + 6) % 7;
  return new Date(ms - weekday * DAY_MS).toISOString().slice(0, 10);
}

/**
 * ISO week number and its year ("2026-W50") of a day.
 * @param {string} day yyyy-mm-dd
 * @returns {string}
 */
export function isoWeek(day) {
  const monday = utcDate(isoWeekStart(day));
  // The Thursday of the week decides the year.
  const thursday = new Date(monday + 3 * DAY_MS);
  const year = thursday.getUTCFullYear();
  const jan4 = Date.UTC(year, 0, 4);
  const week1 = jan4 - ((new Date(jan4).getUTCDay() + 6) % 7) * DAY_MS;
  const week = Math.round((monday - week1) / (7 * DAY_MS)) + 1;
  return year + '-W' + String(week).padStart(2, '0');
}

/**
 * One row per day, oldest first, from the first month of the answer to
 * `today`, with every counter (missing days are zero). `au` is the users
 * active that day; `mau` the users active in that day's month.
 * @param {{ months: object[], today: string }} data GET /api/admin/analytics
 * @returns {object[]}
 */
export function dailyRows(data) {
  const rows = [];
  for (const m of data.months || []) {
    const [y, mo] = m.month.split('-').map(Number);
    const last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
    for (let d = 1; d <= last; d++) {
      const dd = String(d).padStart(2, '0');
      const day = m.month + '-' + dd;
      if (day > data.today) break;
      const src = (m.days && m.days[dd]) || {};
      const row = { day, month: m.month, au: n(src.au), mau: n(m.mau), mr: Number.isInteger(src.mr) ? src.mr : null };
      for (const f of SUM_FIELDS) row[f] = n(src[f]);
      rows.push(row);
    }
  }
  return rows;
}

/**
 * Groups daily rows into periods: 'day', 'week' (ISO weeks, from Monday)
 * or 'month'. Counters are summed; `au` is the busiest day of the period
 * (for months, the users active in the month); `mr` the lowest quota seen.
 * @param {object[]} rows from dailyRows
 * @param {'day'|'week'|'month'} unit
 * @returns {{ key: string, label: string, start: string, end: string, days: number, au: number, mr: number|null }[]}
 */
export function bucketDays(rows, unit) {
  const out = [];
  let current = null;
  for (const row of rows) {
    let key;
    if (unit === 'week') key = isoWeekStart(row.day);
    else if (unit === 'month') key = row.month;
    else key = row.day;
    if (!current || current.key !== key) {
      let label;
      if (unit === 'week') label = t('admin.an.weekOf', { day: dayLabel(key) });
      else if (unit === 'month') label = monthLabel(key);
      else label = dayLabel(key);
      current = { key, label, start: row.day, end: row.day, days: 0, au: 0, mr: null };
      for (const f of SUM_FIELDS) current[f] = 0;
      out.push(current);
    }
    current.end = row.day;
    current.days += 1;
    for (const f of SUM_FIELDS) current[f] += row[f];
    current.au = unit === 'month' ? Math.max(current.au, row.mau) : Math.max(current.au, row.au);
    if (row.mr !== null) current.mr = current.mr === null ? row.mr : Math.min(current.mr, row.mr);
  }
  return out;
}

/**
 * The periods shown for a range and the same number of periods before
 * them (null when the data does not reach back that far).
 * @param {object[]} buckets from bucketDays
 * @param {number} count
 * @returns {{ current: object[], previous: object[]|null }}
 */
export function splitPeriods(buckets, count) {
  if (!Number.isFinite(count) || buckets.length <= count) return { current: buckets.slice(), previous: null };
  const current = buckets.slice(-count);
  const previous = buckets.slice(-2 * count, -count);
  return { current, previous: previous.length === count ? previous : null };
}

/**
 * Sums counters over periods.
 * @param {object[]} buckets
 * @returns {Record<string, number>}
 */
export function totals(buckets) {
  const out = {};
  for (const f of SUM_FIELDS) out[f] = 0;
  for (const b of buckets || []) for (const f of SUM_FIELDS) out[f] += n(b[f]);
  return out;
}

/**
 * Change from a previous value to a current one.
 * @param {number|null|undefined} prev
 * @param {number} cur
 * @returns {{ pct: number|null, dir: 'up'|'down'|'same'|'new'|'none', text: string }}
 */
export function compare(prev, cur) {
  if (prev === null || prev === undefined) return { pct: null, dir: 'none', text: '' };
  if (prev === 0) {
    return cur === 0 ? { pct: 0, dir: 'same', text: t('admin.an.noChange') } : { pct: null, dir: 'new', text: t('admin.an.upFromZero') };
  }
  const pct = Math.round(((cur - prev) / prev) * 100);
  if (pct === 0) return { pct, dir: 'same', text: t('admin.an.noChange') };
  return { pct, dir: pct > 0 ? 'up' : 'down', text: (pct > 0 ? '+' : '−') + Math.abs(pct) + '%' };
}

/**
 * Active accounts without a sign-in for `days` days, and approved accounts
 * that never signed in. Oldest first.
 * @param {object[]} people analytics people
 * @param {number} now ms
 * @param {number} days
 * @returns {{ person: object, never: boolean, daysAgo: number|null }[]}
 */
export function inactive(people, now, days) {
  const out = [];
  for (const p of people || []) {
    if (p.status !== 'active') continue;
    const last = Date.parse(p.lastSigninAt);
    if (!Number.isFinite(last)) {
      out.push({ person: p, never: true, daysAgo: null });
      continue;
    }
    const ago = Math.floor((now - last) / DAY_MS);
    if (ago >= days) out.push({ person: p, never: false, daysAgo: ago });
  }
  return out.sort((a, b) => (b.never - a.never) || (b.daysAgo || 0) - (a.daysAgo || 0));
}

/** Template count groups of the histogram. */
export const TEMPLATE_GROUPS = Object.freeze([
  { label: '0', min: 0, max: 0 },
  { label: '1', min: 1, max: 1 },
  { label: '2', min: 2, max: 2 },
  { label: '3–5', min: 3, max: 5 },
  { label: '6–10', min: 6, max: 10 },
  { label: '11+', min: 11, max: Infinity }
]);

/**
 * How many active accounts have how many templates.
 * @param {object[]} people
 * @returns {{ label: string, min: number, max: number, value: number }[]}
 */
export function templatesHistogram(people) {
  const active = (people || []).filter((p) => p.status === 'active');
  return TEMPLATE_GROUPS.map((g) => ({
    label: g.label,
    min: g.min,
    max: g.max,
    value: active.filter((p) => n(p.templates) >= g.min && n(p.templates) <= g.max).length
  }));
}

/**
 * Accounts with the most real and test prints, busiest first (ties by name).
 * @param {object[]} people
 * @param {number} [limit]
 * @returns {object[]}
 */
export function topUsers(people, limit = 10) {
  return (people || [])
    .filter((p) => p.prints && p.prints.real + p.prints.test > 0)
    .sort((a, b) => (b.prints.real + b.prints.test) - (a.prints.real + a.prints.test) || String(a.name).localeCompare(String(b.name)))
    .slice(0, limit);
}

/**
 * Round axis steps from 0 to at least `max` (about `count` steps).
 * @param {number} max
 * @param {number} [count]
 * @returns {number[]}
 */
export function niceTicks(max, count = 4) {
  if (!(max > 0)) return [0, 1];
  const raw = max / count;
  const power = Math.pow(10, Math.floor(Math.log10(raw)));
  // Counts are whole numbers, so a step is never below 1.
  const step = Math.max(1, [1, 2, 5, 10].map((f) => f * power).find((s) => s >= raw));
  const ticks = [0];
  while (ticks[ticks.length - 1] < max) ticks.push(ticks[ticks.length - 1] + step);
  return ticks;
}

/**
 * Writes expected by the end of the month at the pace so far.
 * @param {number} writes so far this month
 * @param {number} dayOfMonth today (1-31)
 * @param {number} daysInMonth
 * @returns {number}
 */
export function projectMonth(writes, dayOfMonth, daysInMonth) {
  if (!(dayOfMonth > 0) || !(daysInMonth > 0)) return n(writes);
  return Math.round((n(writes) / dayOfMonth) * daysInMonth);
}

/**
 * Days in the month of a yyyy-mm-dd day.
 * @param {string} day
 * @returns {number}
 */
export function daysInMonth(day) {
  const [y, m] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/**
 * Builds everything the page shows for a range from the API answer.
 * @param {object} data GET /api/admin/analytics
 * @param {keyof RANGES} rangeKey
 * @param {number} now ms
 * @returns {object}
 */
export function buildModel(data, rangeKey, now) {
  const range = RANGES[rangeKey] || RANGES.days;
  const rows = dailyRows(data);
  const buckets = bucketDays(rows, range.unit);
  const { current, previous } = splitPeriods(buckets, range.count);
  const cur = totals(current);
  const prev = previous ? totals(previous) : null;
  const today = data.today;
  const thisMonth = (data.months || []).find((m) => m.month === today.slice(0, 7)) || { writes: 0, reads: 0 };
  const dom = Number(today.slice(8, 10));
  const dim = daysInMonth(today);
  const monthRows = rows.filter((r) => r.month === today.slice(0, 7));
  let running = 0;
  const cumulative = monthRows.map((r) => {
    running += r.w;
    return { day: r.day, label: dayLabel(r.day), value: running };
  });
  const newUsers = cur.ap + cur.iv;
  return {
    range,
    rangeKey,
    current,
    previous,
    totals: cur,
    prevTotals: prev,
    prints: { real: cur.pr, test: cur.pt, adminReal: cur.ar, adminTest: cur.at, change: compare(prev ? prev.pr + prev.pt : null, cur.pr + cur.pt) },
    newUsers: { value: newUsers, change: compare(prev ? prev.ap + prev.iv : null, newUsers) },
    activeUsers: data.activeUsers || { today: 0, last7: 0, last30: 0 },
    inactive: inactive(data.people, now, (data.limits && data.limits.inactiveDays) || 30),
    histogram: templatesHistogram(data.people),
    top: topUsers(data.people),
    storage: {
      writes: n(thisMonth.writes),
      reads: n(thisMonth.reads),
      projected: projectMonth(thisMonth.writes, dom, dim),
      projectedReads: projectMonth(thisMonth.reads, dom, dim),
      cumulative,
      daysInMonth: dim
    },
    emailsPeak: current.reduce((best, b) => (b.ms > (best ? best.ms : 0) ? b : best), null),
    months: (data.months || []).map((m) => ({ key: m.month, label: monthLabel(m.month), writes: n(m.writes), reads: n(m.reads) }))
  };
}

function pct(part, whole) {
  return whole > 0 ? Math.round((part / whole) * 100) : 0;
}

/**
 * Plain-word findings for the insights list, most useful first.
 * @param {ReturnType<typeof buildModel>} model
 * @param {{ limits: object, directory?: object }} data
 * @returns {string[]}
 */
export function insights(model, data) {
  const out = [];
  const limits = data.limits || {};
  const prints = model.prints.real + model.prints.test;
  const period = model.range.prevLabel ? t(model.range.prevLabel) : null;
  const change = model.prints.change;
  if (period && (change.dir === 'up' || change.dir === 'down')) {
    out.push(t(change.dir === 'up' ? 'admin.an.i.printsUp' : 'admin.an.i.printsDown',
      { pct: Math.abs(change.pct), period, count: formatCount(prints) }));
  } else if (period && change.dir === 'new' && prints > 0) {
    out.push(t('admin.an.i.printsStarted', { count: formatCount(prints), period }));
  }
  if (prints >= 5) {
    const share = pct(model.prints.test, prints);
    out.push(t(share >= 30 ? 'admin.an.i.testShareHigh' : 'admin.an.i.testShare', { pct: share }));
  } else if (prints === 0) {
    out.push(t('admin.an.i.noPrints'));
  }
  const blobWrites = limits.blobWrites || 2000;
  const projected = model.storage.projected;
  if (projected > 0) {
    const args = { count: formatCount(projected), limit: formatCount(blobWrites), pct: pct(projected, blobWrites) };
    if (projected >= blobWrites * (limits.contentShare || 0.7)) {
      out.push(t('admin.an.i.writesPause', { ...args, pause: pct(limits.contentShare || 0.7, 1) }));
    } else {
      out.push(t('admin.an.i.writes', args));
    }
  }
  const blobReads = limits.blobReads || 10000;
  if (model.storage.projectedReads >= blobReads * 0.8) {
    out.push(t('admin.an.i.reads', { count: formatCount(model.storage.projectedReads), limit: formatCount(blobReads) }));
  }
  const never = model.inactive.filter((i) => i.never).length;
  if (never > 0) out.push(t('admin.an.i.neverSignedIn', { count: never }));
  const idle = model.inactive.length - never;
  if (idle > 0) out.push(t('admin.an.i.idle', { count: idle, days: limits.inactiveDays || 30 }));
  const pending = data.directory ? data.directory.pending : 0;
  if (pending > 0) out.push(t('admin.an.i.pending', { count: pending }));
  if (model.emailsPeak && model.emailsPeak.ms > 0) {
    const peak = model.emailsPeak;
    const daily = limits.emailDaily || 100;
    const args = { count: formatCount(peak.ms), day: peak.label, limit: formatCount(daily) };
    if (model.range.unit !== 'day') out.push(t('admin.an.i.emailsPeakPerDay', args));
    else if (peak.ms >= daily * 0.8) out.push(t('admin.an.i.emailsPeakClose', args));
    else out.push(t('admin.an.i.emailsPeak', args));
  }
  const tot = model.totals;
  const attempts = tot.si + tot.sf;
  if (attempts >= 5 && pct(tot.sf, attempts) >= 30) {
    out.push(tot.sl ? t('admin.an.i.failedLocks', { pct: pct(tot.sf, attempts), locks: formatCount(tot.sl) })
      : t('admin.an.i.failed', { pct: pct(tot.sf, attempts) }));
  }
  const zeroTemplates = model.histogram[0] ? model.histogram[0].value : 0;
  if (zeroTemplates > 0) out.push(t('admin.an.i.noTemplate', { count: zeroTemplates }));
  const top = model.top[0];
  if (top && prints >= 10) {
    const share = pct(top.prints.real + top.prints.test, model.top.reduce((s, p) => s + p.prints.real + p.prints.test, 0));
    if (share >= 50) out.push(t('admin.an.i.oneUser', { pct: share, name: top.name }));
  }
  return out;
}
