/*
 * fillmycheque - admin Analytics view: prints, users, sign-ins, emails and storage over time
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { h, qs, qsa, replaceChildren } from '../lib/dom.js';
import { formatDate } from '../lib/format.js';
import { RANGES, buildModel, dayLabel, formatCount, insights, monthLabel } from './analytics-model.js';
import { barList, columnChart } from './charts.js';
import { showAdminError } from './messages.js';
import { call } from './state.js';

const RANGE_ORDER = ['days', 'weeks', 'months', 'all'];
const RANGE_TEXT = { days: 'Days', weeks: 'Weeks', months: 'Months', all: 'All' };

function pctText(part, whole) {
  return whole > 0 ? Math.round((part / whole) * 100) + '%' : '–';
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
  return formatDate(d) + ', ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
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
    tabindex: key === rangeKey ? '0' : '-1', dataset: { range: key }, onClick: () => choose(key)
  }, RANGE_TEXT[key]));
  const group = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Period' }, radios);
  group.addEventListener('keydown', (e) => {
    const i = RANGE_ORDER.indexOf(rangeKey);
    let next = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = RANGE_ORDER[(i + 1) % RANGE_ORDER.length];
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = RANGE_ORDER[(i + RANGE_ORDER.length - 1) % RANGE_ORDER.length];
    if (!next) return;
    e.preventDefault();
    // Focus follows the selection only when it changed (not while loading).
    if (choose(next)) qs('[data-range="' + next + '"]', group).focus();
  });
  const adminBox = h('input', { type: 'checkbox', id: 'analytics-admin', onChange: () => {
    includeAdmin = adminBox.checked;
    render();
  } });
  const refreshBtn = h('button', { type: 'button', class: 'btn btn-secondary btn-sm', onClick: () => load(true) }, 'Refresh');

  function build() {
    replaceChildren(root,
      h('div', { class: 'card analytics-head' },
        h('h1', { id: 'analytics-title', tabindex: '-1' }, 'Analytics'),
        h('p', { class: 'muted small' }, 'How the service is used: prints, users, sign-ins, emails and storage. Counts only; ' +
          'nothing typed on a cheque is ever stored. A print is counted when the print dialog opened from Print or Test print completes ' +
          '(browsers cannot tell a printed page from a cancelled dialog).'),
        h('div', { class: 'analytics-controls' },
          group,
          h('label', { class: 'tick analytics-check', for: 'analytics-admin' }, adminBox, ' Include my own prints'),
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
    if (!content.firstChild) replaceChildren(content, h('p', { class: 'muted' }, 'Loading analytics…'));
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
    since.textContent = 'Data from ' + monthLabel(data.since) + ' · ' + model.range.label + ' · approx. · Updated ' +
      timeText(data.generatedAt) + '. Days are UTC days.';
    // The width the charts get, so their text is drawn at its real size.
    lastWidth = content.clientWidth;
    const full = Math.max(300, (content.clientWidth || 900) - 34);
    const wideScreen = typeof window === 'undefined' || !window.matchMedia || !window.matchMedia('(max-width: 900px)').matches;
    const half = wideScreen ? Math.max(300, (full - 12) / 2 - 2) : full;
    const labels = model.current.map((b) => b.label);
    const head = model.range.unit === 'day' ? 'Day' : model.range.unit === 'week' ? 'Week' : 'Month';
    const vs = model.range.prevLabel ? ' vs ' + model.range.prevLabel : '';
    const prints = model.prints.real + model.prints.test;

    // ---------- Summary tiles ----------
    const emailsToday = usage && Number.isFinite(usage.emailsToday) ? usage.emailsToday : null;
    const tiles = h('div', { class: 'stat-tiles' },
      tile('Prints', formatCount(prints), formatCount(model.prints.real) + ' real · ' + formatCount(model.prints.test) + ' test',
        model.prints.change.text ? { dir: model.prints.change.dir, text: model.prints.change.text + vs } : null),
      tile('Active users today', formatCount(model.activeUsers.today), formatCount(model.activeUsers.last30) + ' in the last 30 days'),
      tile('New users', formatCount(model.newUsers.value), formatCount(model.totals.ap) + ' approved · ' + formatCount(model.totals.iv) + ' invited',
        model.newUsers.change.text ? { dir: model.newUsers.change.dir, text: model.newUsers.change.text + vs } : null),
      tile('Waiting requests', formatCount(data.directory ? data.directory.pending : 0), formatCount(data.directory ? data.directory.active : 0) + ' active accounts'),
      tile('Inactive users', formatCount(model.inactive.length), 'No sign-in for ' + (limits.inactiveDays || 30) + '+ days, or never'),
      tile('Emails today', emailsToday === null ? 'unknown' : formatCount(emailsToday) + ' / ' + formatCount(limits.emailDaily),
        'Daily limit of the mail account; the last ' + formatCount(limits.emailReserve) + ' are kept for sign-in codes'),
      tile('Storage writes this month', formatCount(model.storage.writes) + ' / ' + formatCount(limits.blobWrites),
        'On pace for ' + formatCount(model.storage.projected) + ' (approx.)'),
      tile('Storage reads this month', formatCount(model.storage.reads) + ' / ' + formatCount(limits.blobReads),
        'On pace for ' + formatCount(model.storage.projectedReads) + ' (approx.)'));

    // ---------- Charts ----------
    const printSeries = [
      { name: 'Real prints', cls: 's-1', values: model.current.map((b) => b.pr) },
      { name: 'Test prints', cls: 's-2', values: model.current.map((b) => b.pt) }
    ];
    if (includeAdmin) printSeries.push({ name: 'My prints', cls: 's-3', values: model.current.map((b) => b.ar + b.at) });
    const printsChart = columnChart({
      title: 'Prints over time',
      summary: formatCount(prints) + ' prints by users in ' + model.range.label.toLowerCase() + ', ' + pctText(model.prints.test, prints) +
        ' of them test prints' + (includeAdmin ? '; your own prints are shown separately.' : '.'),
      labels, categoryHead: head, series: printSeries, stacked: true, width: full,
      note: includeAdmin ? 'Your own prints (from My cheques) are counted apart from users and shown as a separate part.' : null
    });

    const activeName = model.range.unit === 'day' ? 'Active users' : model.range.unit === 'week' ? 'Active users (busiest day)' : 'Active users in the month';
    const activeChart = columnChart({
      title: 'Active users',
      summary: 'Users who signed in or used the app: ' + formatCount(model.activeUsers.today) + ' today, ' +
        formatCount(model.activeUsers.last7) + ' in the last 7 days and ' + formatCount(model.activeUsers.last30) + ' in the last 30 days.',
      labels, categoryHead: head, width: half,
      series: [{ name: activeName, cls: 's-1', values: model.current.map((b) => b.au) }]
    });

    const t = model.totals;
    const funnel = barList({
      title: 'Access requests and accounts',
      summary: formatCount(t.rq) + ' access requests, ' + formatCount(t.ap) + ' approved, ' + formatCount(t.iv) + ' invited, ' +
        formatCount(t.rj) + ' rejected, ' + formatCount(t.rm + t.dl) + ' accounts removed in this period.',
      items: [
        { label: 'Access requests', value: t.rq },
        { label: 'Approved', value: t.ap },
        { label: 'Invited', value: t.iv },
        { label: 'Rejected', value: t.rj },
        { label: 'Removed by you', value: t.rm },
        { label: 'Deleted by owner', value: t.dl }
      ],
      width: half
    });
    const funnelTime = columnChart({
      title: 'New users over time',
      summary: formatCount(t.ap + t.iv) + ' new accounts (approved or invited) and ' + formatCount(t.rq) + ' requests in this period.',
      labels, categoryHead: head, width: half,
      series: [
        { name: 'Access requests', cls: 's-1', values: model.current.map((b) => b.rq) },
        { name: 'New accounts', cls: 's-2', values: model.current.map((b) => b.ap + b.iv) }
      ]
    });

    const signins = columnChart({
      title: 'Sign-ins',
      summary: formatCount(t.si) + ' successful sign-ins and ' + formatCount(t.sf) + ' failed attempts (' + pctText(t.sf, t.si + t.sf) +
        '), with ' + formatCount(t.sl) + ' pauses or locks.',
      labels, categoryHead: head, stacked: true, width: half,
      series: [
        { name: 'Successful', cls: 's-1', values: model.current.map((b) => b.si) },
        { name: 'Failed', cls: 's-4', values: model.current.map((b) => b.sf) }
      ],
      lines: [{ name: 'Paused or locked', cls: 's-5', values: model.current.map((b) => b.sl) }],
      note: 'Failed counts wrong passwords and codes, including attempts for unknown emails.'
    });

    const daily = model.range.unit === 'day';
    const emails = columnChart({
      title: 'Emails sent',
      summary: formatCount(t.ms) + ' emails sent by the app in this period' +
        (model.emailsPeak && model.emailsPeak.ms ? ', most on ' + model.emailsPeak.label + ' (' + formatCount(model.emailsPeak.ms) + ').' : '.'),
      labels, categoryHead: head, width: half,
      series: [{ name: 'Emails sent', cls: 's-1', values: model.current.map((b) => b.ms) }],
      refs: daily ? [
        { name: 'Daily limit', cls: 'ref-limit', value: limits.emailDaily },
        { name: 'Reserve for sign-in codes from', cls: 'ref-soft', value: (limits.emailDaily || 0) - (limits.emailReserve || 0) }
      ] : [],
      note: daily ? null : 'The limit is per day (' + formatCount(limits.emailDaily) + '); choose Days to compare each day with it.'
    });

    const monthsShown = model.months.slice(-12);
    const writesChart = columnChart({
      title: 'Storage writes per month',
      summary: formatCount(model.storage.writes) + ' writes so far this month of the ' + formatCount(limits.blobWrites) +
        ' free each month; saving templates pauses at ' + pctText(limits.contentShare || 0.7, 1) + '.',
      labels: monthsShown.map((m) => m.label), categoryHead: 'Month', width: half,
      series: [{ name: 'Writes', cls: 's-1', values: monthsShown.map((m) => m.writes) }],
      refs: [
        { name: 'Free limit', cls: 'ref-limit', value: limits.blobWrites },
        { name: 'Saving pauses at', cls: 'ref-soft', value: Math.round((limits.blobWrites || 0) * (limits.contentShare || 0.7)) }
      ]
    });
    const readsChart = columnChart({
      title: 'Storage reads per month',
      summary: formatCount(model.storage.reads) + ' reads so far this month of the ' + formatCount(limits.blobReads) + ' free each month.',
      labels: monthsShown.map((m) => m.label), categoryHead: 'Month', width: half,
      series: [{ name: 'Reads', cls: 's-1', values: monthsShown.map((m) => m.reads) }],
      refs: [{ name: 'Free limit', cls: 'ref-limit', value: limits.blobReads }]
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
      title: 'Storage writes this month',
      summary: 'Writes add up to ' + formatCount(lastValue) + ' so far and are on pace for ' + formatCount(model.storage.projected) +
        ' by the end of the month, against a free limit of ' + formatCount(limits.blobWrites) + '.',
      labels: cumLabels, categoryHead: 'Day', width: half,
      lines: [
        { name: 'Writes so far', cls: 's-1', values: cumValues },
        { name: 'On pace for', cls: 's-3 line-dashed', values: projValues }
      ],
      refs: [{ name: 'Free limit', cls: 'ref-limit', value: limits.blobWrites }],
      hint: 'Point at a day, or focus the chart and use the arrow keys, to read its values.'
    });

    // ---------- Tables ----------
    const top = model.top;
    const topTable = top.length
      ? h('div', { class: 'table-wrap' }, h('table', { class: 'data-table' },
        h('caption', { class: 'sr-only' }, 'Top users by prints'),
        h('thead', null, h('tr', null, ['Name', 'Email', 'Real', 'Test', 'Test share', 'Last print'].map((c, i) =>
          h('th', { scope: 'col', class: i >= 2 && i <= 4 ? 'num' : null }, c)))),
        h('tbody', null, top.map((p) => h('tr', null,
          h('th', { scope: 'row' }, p.name),
          h('td', { dataset: { label: 'Email' }, class: 'cell-email' }, p.email),
          h('td', { class: 'num', dataset: { label: 'Real' } }, formatCount(p.prints.real)),
          h('td', { class: 'num', dataset: { label: 'Test' } }, formatCount(p.prints.test)),
          h('td', { class: 'num', dataset: { label: 'Test share' } }, pctText(p.prints.test, p.prints.real + p.prints.test)),
          h('td', { dataset: { label: 'Last print' } }, p.lastPrintDay ? dayLabel(p.lastPrintDay) : '–'))))))
      : h('p', { class: 'muted' }, 'No prints counted for current users in the months shown.');
    const removed = data.removed || { real: 0, test: 0, entries: 0 };

    const inactiveTable = model.inactive.length
      ? h('div', { class: 'table-wrap' }, h('table', { class: 'data-table' },
        h('caption', { class: 'sr-only' }, 'Inactive users'),
        h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Name'), h('th', { scope: 'col' }, 'Email'),
          h('th', { scope: 'col' }, 'Last sign-in'))),
        h('tbody', null, model.inactive.map((i) => h('tr', null,
          h('th', { scope: 'row' }, i.person.name),
          h('td', { dataset: { label: 'Email' }, class: 'cell-email' }, i.person.email),
          h('td', { dataset: { label: 'Last sign-in' } }, i.never ? 'Never signed in' : i.daysAgo + ' days ago'))))))
      : h('p', { class: 'muted' }, 'Every active user signed in within the last ' + (limits.inactiveDays || 30) + ' days.');

    const histogram = barList({
      title: 'Templates per user',
      summary: 'How many active users have how many templates.',
      items: model.histogram.map((g) => ({ label: g.label + (g.label === '1' ? ' template' : ' templates'), value: g.value })),
      categoryHead: 'Templates', valueHead: 'Users', cls: 's-1', width: full
    });

    const findings = insights(model, data);

    // Open tables and the focused chart survive a redraw (resize, toggle).
    const openTables = qsa('details.chart__table', content).map((d) => d.open);
    const plots = qsa('.chart__plot', content);
    const focused = plots.indexOf(document.activeElement);

    replaceChildren(content,
      tiles,
      section(h('h2', null, 'Insights'),
        findings.length ? h('ul', { class: 'insights' }, findings.map((f) => h('li', null, f))) : h('p', { class: 'muted' }, 'Nothing stands out yet.')),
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
      section(h('h2', null, 'Top users by prints'),
        h('p', { class: 'muted small' }, 'Since ' + monthLabel(data.since) + '. ' +
          (removed.real + removed.test > 0 ? 'Removed accounts: ' + formatCount(removed.real) + ' real and ' + formatCount(removed.test) +
            ' test prints, kept in the totals without names.' : '')),
        topTable),
      section(h('h2', null, 'Inactive users'), inactiveTable,
        model.inactive.length ? h('p', { class: 'muted small' }, h('a', { href: '#users' }, 'Manage accounts in Users')) : null),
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
