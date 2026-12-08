/*
 * fillmycheque - accessible SVG charts for the admin analytics (bars, stacks, lines, reference lines)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { h } from '../lib/dom.js';
import { bindAttr, t } from '../lib/i18n.js';
import { formatCount, niceTicks } from './analytics-model.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const HEIGHT = 240;
const PAD = { top: 14, right: 14, bottom: 30, left: 48 };
const BAR_MAX = 24;
const GAP = 2;
const RADIUS = 4;
let uid = 0;

/**
 * Creates an SVG element with attributes (never `style` or inline handlers;
 * colours come from CSS classes).
 * @param {string} tag
 * @param {Record<string, string|number>} [attrs]
 * @param {...Node} children
 * @returns {SVGElement}
 */
export function svg(tag, attrs = {}, ...children) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attrs)) {
    if (value === null || value === undefined) continue;
    if (name === 'style' || /^on/i.test(name)) throw new TypeError('Attribute not allowed: ' + name);
    el.setAttribute(name, String(value));
  }
  for (const child of children) if (child) el.appendChild(child);
  return el;
}

function text(tag, attrs, value) {
  const el = svg(tag, attrs);
  el.textContent = value;
  return el;
}

/**
 * Path of a bar with 4 px rounded corners at its data end and a square end
 * at the baseline.
 * @param {number} x
 * @param {number} y top
 * @param {number} w
 * @param {number} hgt
 * @param {boolean} [round]
 * @returns {string}
 */
export function barPath(x, y, w, hgt, round = true) {
  const r = round ? Math.min(RADIUS, w / 2, hgt) : 0;
  const f = (v) => Math.round(v * 100) / 100;
  if (r <= 0) return 'M' + f(x) + ' ' + f(y) + 'h' + f(w) + 'v' + f(hgt) + 'h' + f(-w) + 'Z';
  return 'M' + f(x) + ' ' + f(y + hgt) + 'V' + f(y + r) + 'A' + f(r) + ' ' + f(r) + ' 0 0 1 ' + f(x + r) + ' ' + f(y) +
    'H' + f(x + w - r) + 'A' + f(r) + ' ' + f(r) + ' 0 0 1 ' + f(x + w) + ' ' + f(y + r) + 'V' + f(y + hgt) + 'Z';
}

/**
 * Sets the drawn size on an SVG that needs more room than it was given, so
 * it is shown at that size (its text keeps its size) and its box scrolls
 * sideways instead of shrinking it.
 */
function fixSize(root, width, height, space) {
  if (!(width > space)) return;
  root.setAttribute('width', String(width));
  root.setAttribute('height', String(height));
  root.classList.add('chart__svg--fixed');
}

function caption(id, title) {
  return h('figcaption', { id: id + '-cap' }, h('h2', { class: 'chart__title' }, title));
}

function valueOrDash(v) {
  return v === null || v === undefined ? '–' : formatCount(v);
}

/**
 * Builds the table view of a chart: one row per category, one column per
 * series, line and reference value.
 */
function tableView(opts, columns) {
  const head = h('tr', null, h('th', { scope: 'col' }, opts.categoryHead || t('admin.chart.period')),
    columns.map((c) => h('th', { scope: 'col', class: 'num' }, c.name)));
  const rows = opts.labels.map((label, i) => h('tr', null,
    h('th', { scope: 'row' }, label),
    columns.map((c) => h('td', { class: 'num', dataset: { label: c.name } }, valueOrDash(c.values[i])))));
  // "Show as table": the same numbers as the chart.
  return h('details', { class: 'chart__table' },
    h('summary', { i18n: 'admin.chart.showTable' }),
    h('div', { class: 'table-wrap' },
      h('table', { class: 'data-table' },
        h('caption', { class: 'sr-only' }, opts.title),
        h('thead', null, head),
        h('tbody', null, rows))));
}

function legend(items) {
  return h('ul', { class: 'chart__legend', i18nAttr: { 'aria-label': 'admin.chart.legend' } }, items.map((it) =>
    h('li', null, h('span', { class: ['chart__key', 'chart__key--' + it.kind, it.cls], 'aria-hidden': 'true' }), it.name)));
}

/**
 * A column chart over periods: bars (stacked or side by side), optional
 * lines on the same axis and horizontal reference lines (limits). Every
 * chart is a figure with a title, a one-sentence summary for screen
 * readers, a legend when there is more than one thing to tell apart, a
 * readout that shows the values of the bar under the pointer (or chosen
 * with the arrow keys) and a "Show as table" view with the same numbers.
 *
 * @param {{ title: string, summary: string, labels: string[], categoryHead?: string,
 *   series?: { name: string, cls: string, values: number[] }[], stacked?: boolean,
 *   lines?: { name: string, cls: string, values: (number|null)[] }[],
 *   refs?: { name: string, cls: string, value: number }[], note?: string, empty?: string, hint?: string,
 *   width?: number }} opts width: the space the chart has (px), so its text keeps its size
 * @returns {HTMLElement}
 */
export function columnChart(opts) {
  const id = 'chart-' + (++uid);
  const series = opts.series || [];
  const lines = opts.lines || [];
  const refs = (opts.refs || []).filter((r) => Number.isFinite(r.value) && r.value > 0);
  const count = opts.labels.length;
  const grouped = !opts.stacked && series.length > 1;
  // Narrowest space per period before the chart scrolls sideways.
  const per = grouped ? Math.max(13, series.length * 6 + 4) : 13;
  const space = Math.max(300, opts.width || 640);
  const width = Math.round(Math.max(space, count * per + PAD.left + PAD.right));
  const plotW = width - PAD.left - PAD.right;
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const band = count ? plotW / count : plotW;

  const stackTotal = (i) => series.reduce((s, se) => s + (se.values[i] || 0), 0);
  let max = 0;
  for (let i = 0; i < count; i++) {
    max = Math.max(max, opts.stacked ? stackTotal(i) : Math.max(0, ...series.map((s) => s.values[i] || 0)));
    for (const l of lines) if (Number.isFinite(l.values[i])) max = Math.max(max, l.values[i]);
  }
  for (const r of refs) max = Math.max(max, r.value);
  const ticks = niceTicks(max);
  const top = ticks[ticks.length - 1];
  const y = (v) => PAD.top + plotH - (v / top) * plotH;

  const titleId = id + '-title';
  const descId = id + '-desc';
  const root = svg('svg', {
    viewBox: '0 0 ' + width + ' ' + HEIGHT, role: 'img', 'aria-labelledby': titleId + ' ' + descId,
    class: 'chart__svg', preserveAspectRatio: 'xMinYMin meet', focusable: 'false'
  });
  root.appendChild(text('title', { id: titleId }, opts.title));
  root.appendChild(text('desc', { id: descId }, opts.summary));
  fixSize(root, width, HEIGHT, opts.width || 640);

  // Grid and y axis (recessive hairlines).
  const grid = svg('g', { class: 'chart__grid', 'aria-hidden': 'true' });
  for (const t of ticks) {
    grid.appendChild(svg('line', { x1: PAD.left, x2: width - PAD.right, y1: y(t), y2: y(t) }));
    grid.appendChild(text('text', { x: PAD.left - 8, y: y(t) + 4, class: 'chart__tick', 'text-anchor': 'end' }, formatCount(t)));
  }
  root.appendChild(grid);

  // X labels, thinned so they never collide.
  const every = Math.max(1, Math.ceil(count / Math.max(1, Math.floor(plotW / 64))));
  const xAxis = svg('g', { class: 'chart__xaxis', 'aria-hidden': 'true' });
  for (let i = 0; i < count; i += every) {
    xAxis.appendChild(text('text', { x: PAD.left + band * i + band / 2, y: HEIGHT - 10, class: 'chart__tick', 'text-anchor': 'middle' }, opts.labels[i]));
  }
  root.appendChild(xAxis);

  // Bars.
  const marks = svg('g', { class: 'chart__marks', 'aria-hidden': 'true' });
  const groups = [];
  for (let i = 0; i < count; i++) {
    const g = svg('g', { class: 'chart__group' });
    if (opts.stacked) {
      const w = Math.min(BAR_MAX, band - GAP * 2);
      const x = PAD.left + band * i + (band - w) / 2;
      const values = series.map((s) => s.values[i] || 0);
      const topIndex = values.map((v, k) => (v > 0 ? k : -1)).reduce((a, b) => Math.max(a, b), -1);
      let base = 0;
      values.forEach((v, k) => {
        if (v <= 0) return;
        const y0 = y(base);
        const y1 = y(base + v);
        // 2 px surface gap above the segment below.
        const gap = base > 0 ? GAP : 0;
        const hgt = Math.max(0.5, y0 - y1 - gap);
        g.appendChild(svg('path', { d: barPath(x, y1, w, hgt, k === topIndex), class: ['chart__bar', series[k].cls].join(' ') }));
        base += v;
      });
    } else if (series.length) {
      const m = series.length;
      const groupW = Math.min(band - GAP * 2, m * BAR_MAX + (m - 1) * GAP);
      const w = Math.max(1, (groupW - (m - 1) * GAP) / m);
      const x0 = PAD.left + band * i + (band - groupW) / 2;
      series.forEach((s, k) => {
        const v = s.values[i] || 0;
        if (v <= 0) return;
        const yy = y(v);
        g.appendChild(svg('path', { d: barPath(x0 + k * (w + GAP), yy, w, Math.max(0.5, y(0) - yy)), class: ['chart__bar', s.cls].join(' ') }));
      });
    }
    marks.appendChild(g);
    groups.push(g);
  }
  root.appendChild(marks);

  // Lines on the same axis (2 px, round joins) with an end dot.
  for (const l of lines) {
    let d = '';
    let last = null;
    l.values.forEach((v, i) => {
      if (!Number.isFinite(v)) return;
      const px = PAD.left + band * i + band / 2;
      d += (d && last === i - 1 ? 'L' : 'M') + px.toFixed(1) + ' ' + y(v).toFixed(1);
      last = i;
    });
    if (!d) continue;
    root.appendChild(svg('path', { d, class: ['chart__line', l.cls].join(' '), 'aria-hidden': 'true' }));
    if (last !== null) {
      root.appendChild(svg('circle', {
        cx: PAD.left + band * last + band / 2, cy: y(l.values[last]), r: 4, class: ['chart__dot', l.cls].join(' '), 'aria-hidden': 'true'
      }));
    }
  }

  // Reference lines (limits) with their name at the right end.
  for (const r of refs) {
    const ry = y(r.value);
    root.appendChild(svg('line', { x1: PAD.left, x2: width - PAD.right, y1: ry, y2: ry, class: ['chart__ref', r.cls].join(' '), 'aria-hidden': 'true' }));
    root.appendChild(text('text', { x: width - PAD.right, y: ry - 5, class: 'chart__ref-label', 'text-anchor': 'end', 'aria-hidden': 'true' },
      r.name + ' ' + formatCount(r.value)));
  }

  // Hover targets: the whole band of each period, bigger than its marks.
  const empty = !count || max === 0;
  const hint = opts.hint || t('admin.chart.hint');
  const readout = empty ? null : h('p', { class: 'chart__readout', 'aria-live': 'polite' }, hint);
  const hitRects = [];
  let selected = -1;
  const describe = (i) => {
    const parts = [opts.labels[i]];
    for (const s of series) parts.push(s.name + ' ' + formatCount(s.values[i] || 0));
    if (opts.stacked && series.length > 1) parts.push(t('admin.chart.total', { n: formatCount(stackTotal(i)) }));
    for (const l of lines) if (Number.isFinite(l.values[i])) parts.push(l.name + ' ' + formatCount(l.values[i]));
    return parts.join(' · ');
  };
  const select = (i) => {
    if (selected >= 0) {
      if (groups[selected]) groups[selected].classList.remove('is-hover');
      if (hitRects[selected]) hitRects[selected].classList.remove('is-hover');
    }
    selected = i;
    if (!readout) return;
    if (i < 0) {
      // Nothing chosen: the hint again, so old values never look current.
      readout.textContent = hint;
      return;
    }
    if (groups[i]) groups[i].classList.add('is-hover');
    if (hitRects[i]) hitRects[i].classList.add('is-hover');
    readout.textContent = describe(i);
  };
  const hits = svg('g', { class: 'chart__hits' });
  for (let i = 0; i < count; i++) {
    const hit = svg('rect', { x: PAD.left + band * i, y: PAD.top, width: Math.max(1, band), height: plotH, class: 'chart__hit' });
    hit.appendChild(text('title', {}, describe(i)));
    hit.addEventListener('pointerenter', () => select(i));
    hitRects.push(hit);
    hits.appendChild(hit);
  }
  root.appendChild(hits);

  // Focusable only when there is something to read.
  const plot = h('div', empty ? { class: 'chart__plot' } : {
    class: 'chart__plot', tabindex: '0', role: 'group', 'aria-roledescription': 'chart',
    'aria-label': t('admin.chart.plotLabel', { title: opts.title })
  }, root);
  if (!empty) bindAttr(plot, 'aria-roledescription', 'admin.chart.role');
  plot.addEventListener('keydown', (e) => {
    if (empty) return;
    let next = selected;
    if (e.key === 'ArrowRight') next = Math.min(count - 1, selected + 1);
    else if (e.key === 'ArrowLeft') next = selected <= 0 ? 0 : selected - 1;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = count - 1;
    else return;
    e.preventDefault();
    select(next);
  });
  plot.addEventListener('pointerleave', () => select(-1));

  const keys = [
    ...series.map((s) => ({ name: s.name, cls: s.cls, kind: 'bar' })),
    ...lines.map((l) => ({ name: l.name, cls: l.cls, kind: 'line' })),
    ...refs.map((r) => ({ name: r.name + ' (' + formatCount(r.value) + ')', cls: r.cls, kind: 'ref' }))
  ];
  const columns = [
    ...series.map((s) => ({ name: s.name, values: s.values })),
    ...lines.map((l) => ({ name: l.name, values: l.values }))
  ];
  return h('figure', { class: 'chart', 'aria-labelledby': id + '-cap' },
    caption(id, opts.title),
    opts.note ? h('p', { class: 'chart__note muted small' }, opts.note) : null,
    keys.length > 1 ? legend(keys) : null,
    empty ? h('p', { class: 'chart__empty muted' }, opts.empty || t('admin.chart.empty')) : null,
    readout,
    // The chart reads left to right in every language, like its table.
    h('div', { class: 'chart__scroll', dir: 'ltr' }, plot),
    tableView(opts, columns));
}

/**
 * A horizontal bar chart of a few named values (one series, one colour),
 * each bar labelled with its value at the tip. Used for the access funnel
 * and the templates histogram. It is drawn for the width it has (at most
 * 720, at least 280), so its text keeps its size on phones.
 * @param {{ title: string, summary: string, items: { label: string, value: number }[], cls?: string,
 *   categoryHead?: string, valueHead?: string, note?: string, width?: number }} opts
 * @returns {HTMLElement}
 */
export function barList(opts) {
  const id = 'chart-' + (++uid);
  const rowH = 30;
  const space = opts.width || 560;
  const width = Math.round(Math.min(720, Math.max(280, space)));
  const labelW = Math.round(Math.min(170, Math.max(110, width * 0.4)));
  const height = opts.items.length * rowH + 8;
  const max = Math.max(1, ...opts.items.map((i) => i.value));
  const plotW = width - labelW - 60;
  const root = svg('svg', {
    viewBox: '0 0 ' + width + ' ' + height, role: 'img', 'aria-labelledby': id + '-title ' + id + '-desc',
    class: 'chart__svg chart__svg--list', preserveAspectRatio: 'xMinYMin meet', focusable: 'false'
  });
  root.appendChild(text('title', { id: id + '-title' }, opts.title));
  root.appendChild(text('desc', { id: id + '-desc' }, opts.summary));
  // Always shown at its drawn size (never stretched or shrunk).
  fixSize(root, width, height, 0);
  opts.items.forEach((item, i) => {
    const cy = 4 + i * rowH + rowH / 2;
    root.appendChild(text('text', { x: labelW - 10, y: cy + 4, class: 'chart__label', 'text-anchor': 'end', 'aria-hidden': 'true' }, item.label));
    const w = (item.value / max) * plotW;
    if (item.value > 0) {
      // Horizontal bar: rounded at the data end (right), square at the baseline.
      const bh = Math.min(BAR_MAX, rowH - 8);
      const x = labelW;
      const yTop = cy - bh / 2;
      const r = Math.min(RADIUS, w, bh / 2);
      const d = 'M' + x + ' ' + yTop.toFixed(1) + 'H' + (x + w - r).toFixed(1) + 'A' + r + ' ' + r + ' 0 0 1 ' + (x + w).toFixed(1) + ' ' +
        (yTop + r).toFixed(1) + 'V' + (yTop + bh - r).toFixed(1) + 'A' + r + ' ' + r + ' 0 0 1 ' + (x + w - r).toFixed(1) + ' ' +
        (yTop + bh).toFixed(1) + 'H' + x + 'Z';
      const bar = svg('path', { d, class: ['chart__bar', opts.cls || 's-1'].join(' '), 'aria-hidden': 'true' });
      bar.appendChild(text('title', {}, item.label + ': ' + formatCount(item.value)));
      root.appendChild(bar);
    }
    root.appendChild(text('text', { x: labelW + w + 6, y: cy + 4, class: 'chart__value', 'aria-hidden': 'true' }, formatCount(item.value)));
  });
  const table = h('details', { class: 'chart__table' },
    h('summary', { i18n: 'admin.chart.showTable' }),
    h('div', { class: 'table-wrap' },
      h('table', { class: 'data-table' },
        h('caption', { class: 'sr-only' }, opts.title),
        h('thead', null, h('tr', null, h('th', { scope: 'col' }, opts.categoryHead || t('admin.chart.step')), h('th', { scope: 'col', class: 'num' }, opts.valueHead || t('admin.chart.count')))),
        h('tbody', null, opts.items.map((item) => h('tr', null, h('th', { scope: 'row' }, item.label), h('td', { class: 'num', dataset: { label: opts.valueHead || t('admin.chart.count') } }, formatCount(item.value))))))));
  return h('figure', { class: 'chart', 'aria-labelledby': id + '-cap' },
    caption(id, opts.title),
    opts.note ? h('p', { class: 'chart__note muted small' }, opts.note) : null,
    h('div', { class: 'chart__scroll', dir: 'ltr' }, h('div', { class: 'chart__plot chart__plot--list' }, root)),
    table);
}
