/*
 * fillmycheque - admin Analytics view: prints, users, sign-ins, emails and storage over time
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { h, qs, qsa, replaceChildren } from '../lib/dom.js';
import { formatDate } from '../lib/format.js';
import { t } from '../lib/i18n.js';
import { RANGES, buildModel, dayLabel, formatCount, insights, monthLabel } from './analytics-model.js';
import { barList, columnChart } from './charts.js';
import { showAdminError } from './messages.js';
import { call } from './state.js';

const RANGE_ORDER = ['days', 'weeks', 'months', 'all'];
const RANGE_TEXT = { days: 'admin.an.seg.days', weeks: 'admin.an.seg.weeks', months: 'admin.an.seg.months', all: 'admin.an.seg.all' };

function pctText(part, whole) {
  return whole > 0 ? t('admin.an.pct', { n: Math.round((part / whole) * 100) }) : '–';
}

// "21 / 2,000" reads left to right in every language, like the other counters.
function counter(params) {
  return h('bdi', { dir: 'ltr' }, t('common.counter', params));
}

function tile(label, value, sub, delta) {
  return h('div', { class: 'stat-tile' },
    h('p', { class: 'stat-tile__label' }, label),
    h('p', { class: 'stat-tile__value' }, value),
    sub ? h('p', { class: 'stat-tile__sub' }, sub) : null,
    delta && delta.text ? h('p', { class: ['stat-tile__delta', 'stat-tile__delta--' + delta.dir] },
      h('span', { 'aria-hidden': 'true' }, delta.dir === 'up' ? '▲ ' : delta.dir === 'down' ? '▼ ' : ''), delta.text) : null);
}

// Each card is named by its own heading (a chart's title is an h2 too).
function section(...children) {
  return h('section', { class: 'card analytics-card' }, ...children);
}

function timeText(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return t('time.dateTime', { date: formatDate(d), time: String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') });
}

/**
 * Creates the Analytics view (SPEC 9.10, 12.2 #analytics). It reads
 * GET /api/admin/analytics for the chosen range and GET /api/admin/usage for
 * today's email count. Counts are approximate and never include cheque
 * contents.
 * @param {{ root: HTMLElement }} deps
 * @returns {{ show(): Promise<void> }}
 */
export function createAnalyticsView({ root }) {
  const narrow = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(max-width: 600px)').matches;
  let rangeKey = narrow ? 'weeks' : 'days';
  let includeAdmin = false;
  let built = false;
  let loading = false;
  const cache = new Map();
  let usage = null;
  let lastWidth = -1;

  const status = h('div', { class: 'status-region', id: 'analytics-status' });
  const since = h('p', { class: 'muted small analytics-since' });
  const content = h('div', { class: 'analytics-content' });
  const radios = RANGE_ORDER.map((key) => h('button', {
    type: 'button', role: 'radio', class: 'seg__btn', 'aria-checked': key === rangeKey ? 'true' : 'false',
    tabindex: key === rangeKey ? '0' : '-1', dataset: { range: key }, onClick: () => choose(key), i18n: RANGE_TEXT[key]
  }));
  const group = h('div', { class: 'seg', role: 'radiogroup', i18nAttr: { 'aria-label': 'admin.an.period' } }, radios);
  group.addEventListener('keydown', (e) => {
    const i = RANGE_ORDER.indexOf(rangeKey);
    let next = null;
    // Right to left pages step the other way with the side arrows.
    const rtl = document.documentElement.dir === 'rtl';
    const fwd = rtl ? 'ArrowLeft' : 'ArrowRight';
    const back = rtl ? 'ArrowRight' : 'ArrowLeft';
    if (e.key === fwd || e.key === 'ArrowDown') next = RANGE_ORDER[(i + 1) % RANGE_ORDER.length];
    else if (e.key === back || e.key === 'ArrowUp') next = RANGE_ORDER[(i + RANGE_ORDER.length - 1) % RANGE_ORDER.length];
    if (!next) return;
    e.preventDefault();
    // Focus follows the selection only when it changed (not while loading).
    if (choose(next)) qs('[data-range="' + next + '"]', group).focus();
  });
  const adminBox = h('input', { type: 'checkbox', id: 'analytics-admin', onChange: () => {
    includeAdmin = adminBox.checked;
    render();
  } });
  const refreshBtn = h('button', { type: 'button', class: 'btn btn-secondary btn-sm', onClick: () => load(true), i18n: 'admin.an.refresh' });

  function build() {
    replaceChildren(root,
      h('div', { class: 'card analytics-head' },
        h('h1', { id: 'analytics-title', tabindex: '-1', i18n: 'admin.an.title' }),
        h('p', { class: 'muted small', i18n: 'admin.an.lead' }),
        h('div', { class: 'analytics-controls' },
          group,
          h('label', { class: 'tick analytics-check', for: 'analytics-admin' }, adminBox, ' ', h('span', { i18n: 'admin.an.includeMine' })),
          refreshBtn),
        since,
        status),
      content);
    built = true;
  }

  function markRange(key) {
    for (const r of qsa('[data-range]', group)) {
      const on = r.dataset.range === key;
      r.setAttribute('aria-checked', on ? 'true' : 'false');
      r.tabIndex = on ? 0 : -1;
    }
  }

  /** Selects a range; false when nothing changed (same range or loading). */
  function choose(key) {
    if (key === rangeKey || loading) return false;
    const previous = rangeKey;
    rangeKey = key;
    markRange(key);
    load(false, previous);
    return true;
  }

  /**
   * Loads the chosen range. When it fails after a range change, the
   * previous range is selected again, so the page never shows one range's
   * data under another range's button.
   */
  async function load(force, previous = null) {
    const months = RANGES[rangeKey].months;
    const key = String(months);
    if (!force && cache.has(key)) {
      render();
      return;
    }
    loading = true;
    content.classList.add('is-loading');
    content.setAttribute('aria-busy', 'true');
    if (!content.firstChild) replaceChildren(content, h('p', { class: 'muted', i18n: 'admin.an.loading' }));
    refreshBtn.disabled = true;
    try {
      const [data, use] = await Promise.all([
        call('GET', '/api/admin/analytics?months=' + key),
        call('GET', '/api/admin/usage').catch((err) => {
          if (err && err.error === 'signed_out') throw err;
          return null;
        })
      ]);
      cache.set(key, data);
      usage = use;
      status.textContent = '';
      render();
    } catch (err) {
      if (previous !== null) {
        rangeKey = previous;
        markRange(previous);
      }
      if (!cache.has(String(RANGES[rangeKey].months))) replaceChildren(content);
      if (err && err.error === 'signed_out') return;
      showAdminError(status, err, { flow: 'load' });
    } finally {
      loading = false;
      content.classList.remove('is-loading');
      content.removeAttribute('aria-busy');
      refreshBtn.disabled = false;
    }
  }

  function render() {
    const data = cache.get(String(RANGES[rangeKey].months));
    if (!data) return;
    const model = buildModel(data, rangeKey, Date.parse(data.generatedAt) || Date.now());
    const limits = data.limits || {};
    since.textContent = t('admin.an.since', { month: monthLabel(data.since), range: t(model.range.label), time: timeText(data.generatedAt) });
    // The width the charts get, so their text is drawn at its real size.
    lastWidth = content.clientWidth;
    const full = Math.max(300, (content.clientWidth || 900) - 34);
    const wideScreen = typeof window === 'undefined' || !window.matchMedia || !window.matchMedia('(max-width: 900px)').matches;
    const half = wideScreen ? Math.max(300, (full - 12) / 2 - 2) : full;
    const labels = model.current.map((b) => b.label);
    const head = t(model.range.unit === 'day' ? 'admin.an.day' : model.range.unit === 'week' ? 'admin.an.week' : 'admin.an.monthHead');
    const vs = (text) => (model.range.prevLabel ? t('admin.an.vs', { change: text, period: t(model.range.prevLabel) }) : text);
    const prints = model.prints.real + model.prints.test;
    const c = formatCount;

    // ---------- Summary tiles ----------
    const emailsToday = usage && Number.isFinite(usage.emailsToday) ? usage.emailsToday : null;
    const tiles = h('div', { class: 'stat-tiles' },
      tile(t('admin.an.tile.prints'), c(prints), t('admin.an.tile.printsSub', { real: c(model.prints.real), test: c(model.prints.test) }),
        model.prints.change.text ? { dir: model.prints.change.dir, text: vs(model.prints.change.text) } : null),
      tile(t('admin.an.tile.activeToday'), c(model.activeUsers.today), t('admin.an.tile.activeSub', { count: c(model.activeUsers.last30) })),
      tile(t('admin.an.tile.newUsers'), c(model.newUsers.value), t('admin.an.tile.newUsersSub', { approved: c(model.totals.ap), invited: c(model.totals.iv) }),
        model.newUsers.change.text ? { dir: model.newUsers.change.dir, text: vs(model.newUsers.change.text) } : null),
      tile(t('admin.an.tile.waiting'), c(data.directory ? data.directory.pending : 0),
        t('admin.an.tile.waitingSub', { count: c(data.directory ? data.directory.active : 0) })),
      tile(t('admin.an.tile.inactive'), c(model.inactive.length), t('admin.an.tile.inactiveSub', { days: limits.inactiveDays || 30 })),
      tile(t('admin.an.tile.emails'), emailsToday === null ? t('admin.an.unknown') : counter({ n: c(emailsToday), max: c(limits.emailDaily) }),
        t('admin.an.tile.emailsSub', { count: c(limits.emailReserve) })),
      tile(t('admin.an.tile.writes'), counter({ n: c(model.storage.writes), max: c(limits.blobWrites) }),
        t('admin.an.tile.pace', { count: c(model.storage.projected) })),
      tile(t('admin.an.tile.reads'), counter({ n: c(model.storage.reads), max: c(limits.blobReads) }),
        t('admin.an.tile.pace', { count: c(model.storage.projectedReads) })));

    // ---------- Charts ----------
    const printSeries = [
      { name: t('admin.an.s.realPrints'), cls: 's-1', values: model.current.map((b) => b.pr) },
      { name: t('admin.an.s.testPrints'), cls: 's-2', values: model.current.map((b) => b.pt) }
    ];
    if (includeAdmin) printSeries.push({ name: t('admin.an.s.myPrints'), cls: 's-3', values: model.current.map((b) => b.ar + b.at) });
    const printsChart = columnChart({
      title: t('admin.an.c.prints'),
      summary: t(includeAdmin ? 'admin.an.c.printsSumMine' : 'admin.an.c.printsSum',
        { count: c(prints), range: t(model.range.inLabel), pct: pctText(model.prints.test, prints) }),
      labels, categoryHead: head, series: printSeries, stacked: true, width: full,
      note: includeAdmin ? t('admin.an.c.printsNote') : null
    });

    const activeName = t(model.range.unit === 'day' ? 'admin.an.s.active' : model.range.unit === 'week' ? 'admin.an.s.activeWeek' : 'admin.an.s.activeMonth');
    const activeChart = columnChart({
      title: t('admin.an.c.active'),
      summary: t('admin.an.c.activeSum', { today: c(model.activeUsers.today), last7: c(model.activeUsers.last7), last30: c(model.activeUsers.last30) }),
      labels, categoryHead: head, width: half,
      series: [{ name: activeName, cls: 's-1', values: model.current.map((b) => b.au) }]
    });

    const tot = model.totals;
    const funnel = barList({
      title: t('admin.an.c.funnel'),
      summary: t('admin.an.c.funnelSum', { requests: c(tot.rq), approved: c(tot.ap), invited: c(tot.iv), rejected: c(tot.rj), removed: c(tot.rm + tot.dl) }),
      items: [
        { label: t('admin.an.s.requests'), value: tot.rq },
        { label: t('admin.an.s.approved'), value: tot.ap },
        { label: t('admin.an.s.invited'), value: tot.iv },
        { label: t('admin.an.s.rejected'), value: tot.rj },
        { label: t('admin.an.s.removed'), value: tot.rm },
        { label: t('admin.an.s.deleted'), value: tot.dl }
      ],
      width: half
    });
    const funnelTime = columnChart({
      title: t('admin.an.c.newUsers'),
      summary: t('admin.an.c.newUsersSum', { accounts: c(tot.ap + tot.iv), requests: c(tot.rq) }),
      labels, categoryHead: head, width: half,
      series: [
        { name: t('admin.an.s.requests'), cls: 's-1', values: model.current.map((b) => b.rq) },
        { name: t('admin.an.s.newAccounts'), cls: 's-2', values: model.current.map((b) => b.ap + b.iv) }
      ]
    });

    const signins = columnChart({
      title: t('admin.an.c.signins'),
      summary: t('admin.an.c.signinsSum', { ok: c(tot.si), failed: c(tot.sf), pct: pctText(tot.sf, tot.si + tot.sf), locks: c(tot.sl) }),
      labels, categoryHead: head, stacked: true, width: half,
      series: [
        { name: t('admin.an.s.successful'), cls: 's-1', values: model.current.map((b) => b.si) },
        { name: t('admin.an.s.failed'), cls: 's-4', values: model.current.map((b) => b.sf) }
      ],
      lines: [{ name: t('admin.an.s.locked'), cls: 's-5', values: model.current.map((b) => b.sl) }],
      note: t('admin.an.c.signinsNote')
    });

    const daily = model.range.unit === 'day';
    const emails = columnChart({
      title: t('admin.an.c.emails'),
      summary: model.emailsPeak && model.emailsPeak.ms
        ? t('admin.an.c.emailsSumPeak', { count: c(tot.ms), day: model.emailsPeak.label, peak: c(model.emailsPeak.ms) })
        : t('admin.an.c.emailsSum', { count: c(tot.ms) }),
      labels, categoryHead: head, width: half,
      series: [{ name: t('admin.an.c.emails'), cls: 's-1', values: model.current.map((b) => b.ms) }],
      refs: daily ? [
        { name: t('admin.an.s.dailyLimit'), cls: 'ref-limit', value: limits.emailDaily },
        { name: t('admin.an.s.reserve'), cls: 'ref-soft', value: (limits.emailDaily || 0) - (limits.emailReserve || 0) }
      ] : [],
      note: daily ? null : t('admin.an.c.emailsNote', { limit: c(limits.emailDaily) })
    });

    const monthsShown = model.months.slice(-12);
    const writesChart = columnChart({
      title: t('admin.an.c.writes'),
      summary: t('admin.an.c.writesSum', { count: c(model.storage.writes), limit: c(limits.blobWrites), pause: pctText(limits.contentShare || 0.7, 1) }),
      labels: monthsShown.map((m) => m.label), categoryHead: t('admin.an.monthHead'), width: half,
      series: [{ name: t('admin.an.s.writes'), cls: 's-1', values: monthsShown.map((m) => m.writes) }],
      refs: [
        { name: t('admin.an.s.freeLimit'), cls: 'ref-limit', value: limits.blobWrites },
        { name: t('admin.an.s.pausesAt'), cls: 'ref-soft', value: Math.round((limits.blobWrites || 0) * (limits.contentShare || 0.7)) }
      ]
    });
    const readsChart = columnChart({
      title: t('admin.an.c.reads'),
      summary: t('admin.an.c.readsSum', { count: c(model.storage.reads), limit: c(limits.blobReads) }),
      labels: monthsShown.map((m) => m.label), categoryHead: t('admin.an.monthHead'), width: half,
      series: [{ name: t('admin.an.s.reads'), cls: 's-1', values: monthsShown.map((m) => m.reads) }],
      refs: [{ name: t('admin.an.s.freeLimit'), cls: 'ref-limit', value: limits.blobReads }]
    });
    const dim = model.storage.daysInMonth;
    const cumLabels = [];
    const cumValues = [];
    const projValues = [];
    const todayIndex = model.storage.cumulative.length - 1;
    const lastValue = todayIndex >= 0 ? model.storage.cumulative[todayIndex].value : 0;
    for (let d = 0; d < dim; d++) {
      const known = model.storage.cumulative[d];
      cumLabels.push(known ? known.label : dayLabel(data.today.slice(0, 8) + String(d + 1).padStart(2, '0')));
      cumValues.push(known ? known.value : null);
      projValues.push(d < todayIndex ? null : Math.round(lastValue + ((model.storage.projected - lastValue) * (d - todayIndex)) / Math.max(1, dim - 1 - todayIndex)));
    }
    const pace = columnChart({
      title: t('admin.an.c.pace'),
      summary: t('admin.an.c.paceSum', { count: c(lastValue), projected: c(model.storage.projected), limit: c(limits.blobWrites) }),
      labels: cumLabels, categoryHead: t('admin.an.day'), width: half,
      lines: [
        { name: t('admin.an.s.writesSoFar'), cls: 's-1', values: cumValues },
        { name: t('admin.an.s.onPace'), cls: 's-3 line-dashed', values: projValues }
      ],
      refs: [{ name: t('admin.an.s.freeLimit'), cls: 'ref-limit', value: limits.blobWrites }],
      hint: t('admin.an.c.paceHint')
    });

    // ---------- Tables ----------
    const top = model.top;
    const col = (key) => t('admin.an.col.' + key);
    const topTable = top.length
      ? h('div', { class: 'table-wrap' }, h('table', { class: 'data-table' },
        h('caption', { class: 'sr-only', i18n: 'admin.an.topTitle' }),
        h('thead', null, h('tr', null, ['name', 'email', 'real', 'test', 'share', 'lastPrint'].map((key, i) =>
          h('th', { scope: 'col', class: i >= 2 && i <= 4 ? 'num' : null }, col(key))))),
        h('tbody', null, top.map((p) => h('tr', null,
          h('th', { scope: 'row' }, h('bdi', null, p.name)),
          h('td', { dataset: { label: col('email') }, class: 'cell-email', dir: 'ltr' }, p.email),
          h('td', { class: 'num', dataset: { label: col('real') } }, c(p.prints.real)),
          h('td', { class: 'num', dataset: { label: col('test') } }, c(p.prints.test)),
          h('td', { class: 'num', dataset: { label: col('share') } }, pctText(p.prints.test, p.prints.real + p.prints.test)),
          h('td', { dataset: { label: col('lastPrint') } }, p.lastPrintDay ? dayLabel(p.lastPrintDay) : '–'))))))
      : h('p', { class: 'muted', i18n: 'admin.an.noTop' });
    const removed = data.removed || { real: 0, test: 0, entries: 0 };

    const inactiveTable = model.inactive.length
      ? h('div', { class: 'table-wrap' }, h('table', { class: 'data-table' },
        h('caption', { class: 'sr-only', i18n: 'admin.an.inactiveTitle' }),
        h('thead', null, h('tr', null, h('th', { scope: 'col' }, col('name')), h('th', { scope: 'col' }, col('email')),
          h('th', { scope: 'col' }, col('lastSignin')))),
        h('tbody', null, model.inactive.map((i) => h('tr', null,
          h('th', { scope: 'row' }, h('bdi', null, i.person.name)),
          h('td', { dataset: { label: col('email') }, class: 'cell-email', dir: 'ltr' }, i.person.email),
          h('td', { dataset: { label: col('lastSignin') } }, i.never ? t('admin.an.neverSignedIn') : t('admin.an.daysAgo', { count: i.daysAgo })))))))
      : h('p', { class: 'muted' }, t('admin.an.allActive', { days: limits.inactiveDays || 30 }));

    const histogram = barList({
      title: t('admin.an.c.hist'),
      summary: t('admin.an.c.histSum'),
      items: model.histogram.map((g) => ({
        label: g.max === Infinity ? t('admin.an.hist.more', { count: g.min }) : /^\d+$/.test(g.label)
          ? t('admin.an.hist.templates', { count: Number(g.label) }) : t('admin.an.hist.range', { range: g.label }),
        value: g.value
      })),
      categoryHead: t('admin.an.col.templates'), valueHead: t('admin.an.col.users'), cls: 's-1', width: full
    });

    const findings = insights(model, data);

    // Open tables and the focused chart survive a redraw (resize, toggle).
    const openTables = qsa('details.chart__table', content).map((d) => d.open);
    const plots = qsa('.chart__plot', content);
    const focused = plots.indexOf(document.activeElement);

    replaceChildren(content,
      tiles,
      section(h('h2', { i18n: 'admin.an.insights' }),
        findings.length ? h('ul', { class: 'insights' }, findings.map((f) => h('li', null, f))) : h('p', { class: 'muted', i18n: 'admin.an.nothing' })),
      h('div', { class: 'analytics-grid' },
        section(printsChart),
        section(activeChart),
        section(signins),
        section(funnel),
        section(funnelTime),
        section(emails),
        section(pace),
        section(writesChart),
        section(readsChart)),
      section(h('h2', { i18n: 'admin.an.topTitle' }),
        h('p', { class: 'muted small' }, t('admin.an.topSince', { month: monthLabel(data.since) }) +
          (removed.real + removed.test > 0 ? ' ' + t('admin.an.topRemoved', { real: c(removed.real), test: c(removed.test) }) : '')),
        topTable),
      section(h('h2', { i18n: 'admin.an.inactiveTitle' }), inactiveTable,
        model.inactive.length ? h('p', { class: 'muted small' }, h('a', { href: '#users', i18n: 'admin.an.manage' })) : null),
      section(histogram));

    const tables = qsa('details.chart__table', content);
    openTables.forEach((open, i) => {
      if (open && tables[i]) tables[i].open = true;
    });
    if (focused >= 0) {
      const plot = qsa('.chart__plot', content)[focused];
      if (plot && plot.tabIndex >= 0) plot.focus();
    }
  }

  // Charts are drawn for the space they have: redraw when the width really
  // changed (a phone's address bar showing or hiding changes only the height).
  let resizeTimer = null;
  if (typeof window !== 'undefined') {
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        if (!root.hidden && content.clientWidth !== lastWidth) render();
      }, 200);
    });
  }

  return {
    async show() {
      if (!built) build();
      await load(false);
    }
  };
}
