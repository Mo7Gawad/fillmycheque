/*
 * fillmycheque - tests for the analytics page helpers, the print counter and static checks of the analytics code
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  bucketDays, buildModel, compare, dailyRows, inactive, insights, isoWeek, isoWeekStart, niceTicks, projectMonth,
  splitPeriods, templatesHistogram, topUsers, totals
} from '../public/js/admin/analytics-model.js';
import { addPrint, createPrintReporter, pruneDays, queueKey, removeSent, SEND_AFTER_MS, takeBatch } from '../public/js/app/print-report.js';
import { LIMITS } from '../public/js/shared/limits.js';

const PUBLIC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const NOW = Date.UTC(2026, 11, 7, 12, 0, 0);
const DAY = 24 * 60 * 60 * 1000;

function sample() {
  return {
    generatedAt: new Date(NOW).toISOString(),
    today: '2026-12-07',
    since: '2026-11',
    limits: { emailDaily: 100, emailReserve: 10, blobWrites: 2000, blobReads: 10000, contentShare: 0.7, inactiveDays: 30 },
    months: [
      { month: '2026-11', writes: 300, reads: 900, mau: 3, days: { '29': { pr: 4, pt: 4, si: 1, ms: 2 }, '30': { pr: 1, au: 2, mr: 80 } } },
      { month: '2026-12', writes: 140, reads: 700, mau: 2, days: { '01': { pr: 6, pt: 2, ar: 1, ap: 1, ms: 42, mr: 50 }, '07': { pr: 2, au: 1, w: 20 } } }
    ],
    people: [
      { id: 'a', name: 'Amal', email: 'amal@example.com', status: 'active', lastSigninAt: '2026-12-06T10:00:00.000Z', templates: 2, prints: { real: 10, test: 2 }, lastPrintDay: '2026-12-07' },
      { id: 'b', name: 'Basil', email: 'basil@example.com', status: 'active', lastSigninAt: null, templates: 0, prints: { real: 0, test: 0 }, lastPrintDay: null },
      { id: 'c', name: 'Carla', email: 'carla@example.com', status: 'active', lastSigninAt: '2026-10-01T10:00:00.000Z', templates: 7, prints: { real: 3, test: 6 }, lastPrintDay: '2026-11-29' },
      { id: 'd', name: 'Dina', email: 'dina@example.com', status: 'pending', lastSigninAt: null, templates: 0, prints: { real: 0, test: 0 } }
    ],
    removed: { real: 0, test: 0, entries: 0 },
    activeUsers: { today: 1, last7: 1, last30: 3 },
    directory: { pending: 1, active: 3, blocked: 0, total: 4 }
  };
}

describe('analytics model', () => {
  it('builds one row per day up to today and buckets by day, ISO week and month', () => {
    const rows = dailyRows(sample());
    assert.equal(rows.length, 30 + 7);
    assert.equal(rows[0].day, '2026-11-01');
    assert.equal(rows.at(-1).day, '2026-12-07');
    const weeks = bucketDays(rows, 'week');
    // 30 Nov 2026 is a Monday; 1 Nov a Sunday.
    assert.equal(weeks[0].key, '2026-10-26');
    const week = weeks.find((w) => w.key === '2026-11-30');
    assert.equal(week.pr, 1 + 6);
    assert.equal(week.label, 'w/c 30 Nov');
    assert.equal(week.mr, 50);
    const months = bucketDays(rows, 'month');
    assert.deepEqual(months.map((m) => [m.key, m.pr, m.au]), [['2026-11', 5, 3], ['2026-12', 8, 2]]);
    assert.equal(bucketDays(rows, 'day').length, rows.length);
  });

  it('knows ISO weeks across a year edge', () => {
    assert.equal(isoWeekStart('2027-01-01'), '2026-12-28');
    assert.equal(isoWeek('2027-01-01'), '2026-W53');
    assert.equal(isoWeek('2027-01-04'), '2027-W01');
    assert.equal(isoWeek('2024-12-30'), '2025-W01');
  });

  it('splits periods, sums and compares', () => {
    const b = [1, 2, 3, 4, 5].map((v) => ({ pr: v }));
    const { current, previous } = splitPeriods(b, 2);
    assert.deepEqual(current.map((x) => x.pr), [4, 5]);
    assert.deepEqual(previous.map((x) => x.pr), [2, 3]);
    assert.equal(splitPeriods(b, 3).previous, null);
    assert.equal(totals(current).pr, 9);
    assert.deepEqual(compare(4, 5), { pct: 25, dir: 'up', text: '+25%' });
    assert.equal(compare(10, 5).text, '−50%');
    assert.equal(compare(0, 3).dir, 'new');
    assert.equal(compare(null, 3).dir, 'none');
  });

  it('lists inactive users, the templates histogram and the top users', () => {
    const people = sample().people;
    const idle = inactive(people, NOW, 30);
    assert.deepEqual(idle.map((i) => [i.person.id, i.never]), [['b', true], ['c', false]]);
    assert.ok(idle[1].daysAgo >= 30);
    assert.deepEqual(templatesHistogram(people).map((g) => g.value), [1, 0, 1, 0, 1, 0]);
    assert.deepEqual(topUsers(people).map((p) => p.id), ['a', 'c']);
  });

  it('picks round axis steps and projects the month', () => {
    assert.deepEqual(niceTicks(3), [0, 1, 2, 3]);
    assert.deepEqual(niceTicks(2000), [0, 500, 1000, 1500, 2000]);
    assert.deepEqual(niceTicks(0), [0, 1]);
    assert.equal(projectMonth(140, 7, 31), 620);
  });

  it('writes insights in plain words', () => {
    const data = sample();
    const model = buildModel(data, 'days', NOW);
    assert.equal(model.prints.real, 13);
    assert.equal(model.prints.test, 6);
    assert.equal(model.storage.projected, 620);
    const text = insights(model, data).join('\n');
    assert.match(text, /Test prints are 32% of all prints; users may need help with calibration\./);
    assert.match(text, /Storage writes on pace for 620 of 2,000 this month/);
    assert.match(text, /1 approved user has never signed in\./);
    assert.match(text, /1 user has not signed in for 30 days or more\./);
    assert.match(text, /1 access request is waiting/);
    assert.match(text, /Emails peaked at 42 on 1 Dec \(limit 100\)\./);
    assert.match(text, /1 active user has no template yet\./);
  });
});

function memoryStorage() {
  const map = new Map();
  return { map, getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
}

function fakeTarget() {
  const handlers = {};
  return {
    handlers,
    visibilityState: 'visible',
    addEventListener: (name, fn) => {
      (handlers[name] = handlers[name] || []).push(fn);
    },
    fire: (name) => (handlers[name] || []).forEach((fn) => fn()),
    timers: [],
    setTimeout(fn, ms) {
      this.timers.push({ fn, ms });
      return this.timers.length;
    },
    clearTimeout() {}
  };
}

describe('print counter', () => {
  it('adds, prunes, batches and removes sent counts', () => {
    let q = addPrint({}, 'real', NOW);
    q = addPrint(q, 'test', NOW);
    q = addPrint(q, 'real', NOW);
    assert.deepEqual(q, { '2026-12-07': { r: 2, t: 1 } });
    const old = { '2026-11-30': { r: 1, t: 0 }, '2026-12-01': { r: 1, t: 0 }, bad: { r: 1 } };
    assert.deepEqual(Object.keys(pruneDays(old, NOW)), ['2026-12-01']);
    const big = { '2026-12-07': { r: 25, t: 0 }, '2026-12-05': { r: 0, t: 1 } };
    const batch = takeBatch(big, NOW);
    assert.deepEqual(batch, [{ day: '2026-12-05', r: 0, t: 1 }, { day: '2026-12-07', r: LIMITS.printReportMax, t: 0 }]);
    assert.deepEqual(removeSent(big, batch, NOW), { '2026-12-07': { r: 5, t: 0 } });
    assert.equal(queueKey('0123456789abcdef'), 'fmc.0123456789abcdef.prints.v1');
  });

  it('counts only prints started from the buttons and sends counts after a pause', async () => {
    const storage = memoryStorage();
    const win = fakeTarget();
    const doc = fakeTarget();
    const sent = [];
    let now = NOW;
    const reporter = createPrintReporter({ storage, win, doc, now: () => now, send: async (days) => sent.push(days) });
    reporter.setTag('0123456789abcdef');
    // Ctrl+P from the browser menu: not counted.
    win.fire('afterprint');
    assert.equal(storage.map.size, 0);
    reporter.arm('real');
    win.fire('afterprint');
    reporter.arm('test');
    win.fire('afterprint');
    assert.deepEqual(JSON.parse(storage.map.get('fmc.0123456789abcdef.prints.v1')), { '2026-12-07': { r: 1, t: 1 } });
    assert.equal(win.timers.at(-1).ms, SEND_AFTER_MS);
    await win.timers.at(-1).fn();
    assert.deepEqual(sent, [[{ day: '2026-12-07', r: 1, t: 1 }]]);
    assert.equal(storage.map.size, 0);
    // A failed send keeps the counts; hiding the page sends them again.
    reporter.arm('real');
    win.fire('afterprint');
    let fail = true;
    const reporter2 = createPrintReporter({ storage, win: fakeTarget(), doc, now: () => now, send: async (days) => {
      if (fail) throw Object.assign(new Error('offline'), { status: 0 });
      sent.push(days);
    } });
    reporter2.setTag('0123456789abcdef');
    await new Promise((r) => setImmediate(r));
    assert.equal(storage.map.size, 1);
    fail = false;
    doc.visibilityState = 'hidden';
    doc.fire('visibilitychange');
    await new Promise((r) => setImmediate(r));
    assert.equal(storage.map.size, 0);
    // A started print that never completes is forgotten.
    reporter.arm('real');
    now += 31 * 60 * 1000;
    win.fire('afterprint');
    assert.equal(storage.map.size, 0);
    now += DAY;
  });
});

describe('analytics page static checks', () => {
  const html = readFileSync(path.join(PUBLIC, 'admin.html'), 'utf8');

  it('has the Analytics view and nav link', () => {
    assert.match(html, /<section id="view-analytics"/);
    assert.match(html, /<a href="#analytics" data-nav="analytics" data-i18n="admin\.nav\.analytics">Analytics<\/a>/);
  });

  it('builds charts with DOM and SVG APIs only: no innerHTML, style attributes or network code', () => {
    for (const file of ['analytics.js', 'analytics-model.js', 'charts.js']) {
      const code = readFileSync(path.join(PUBLIC, 'js', 'admin', file), 'utf8');
      assert.doesNotMatch(code, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|\.style\.|style=|setAttribute\('style'|\beval\(|fetch\(/, file);
    }
    const charts = readFileSync(path.join(PUBLIC, 'js', 'admin', 'charts.js'), 'utf8');
    assert.match(charts, /createElementNS/);
    assert.match(charts, /role: 'img'/);
    assert.match(charts, /Show as table/);
  });

  it('keeps charts readable and named: drawn size on small screens, a named focusable group, headings', () => {
    const charts = readFileSync(path.join(PUBLIC, 'js', 'admin', 'charts.js'), 'utf8');
    assert.match(charts, /chart__svg--fixed/);
    assert.match(charts, /role: 'group', 'aria-roledescription': 'chart'/);
    assert.match(charts, /h\('h2', \{ class: 'chart__title' \}/);
    const view = readFileSync(path.join(PUBLIC, 'js', 'admin', 'analytics.js'), 'utf8');
    // Redrawn only when the width changed; loading is announced.
    assert.match(view, /content\.clientWidth !== lastWidth/);
    assert.match(view, /'aria-busy', 'true'/);
    assert.doesNotMatch(view, /Declined/);
    const css = readFileSync(path.join(PUBLIC, 'css', 'admin.css'), 'utf8');
    assert.match(css, /\.chart__hit\.is-hover/);
  });

  it('the print counter sends counts only, through the shared API client', () => {
    const code = readFileSync(path.join(PUBLIC, 'js', 'app', 'print-report.js'), 'utf8');
    assert.doesNotMatch(code, /fetch\(|payee|amount|lastInput/);
    const main = readFileSync(path.join(PUBLIC, 'js', 'app', 'main.js'), 'utf8');
    assert.match(main, /api\('POST', paths\.prints, \{ days \}/);
  });
});
