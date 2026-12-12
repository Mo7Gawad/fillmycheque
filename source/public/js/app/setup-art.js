/*
 * fillmycheque - pictures of the cheque setup: the measured cheque, the A4 placement, the print window and the test page
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { h } from '../lib/dom.js';
import { bindAttr, bindText, t } from '../lib/i18n.js';
import { svg, svgText } from '../lib/svg.js';
import { A4, BOX_FIELDS, FIELD_KEYS, STANDARD_CHEQUE, chequeOnPage, formatCm } from '../shared/cheque-geometry.js';
import { PT_MM, computeLayout, testPageLayout } from './cheque.js';

// Pictures are physical: they are drawn in mm (viewBox) and never mirrored
// in a right-to-left page; only their labels are translated. Animations are
// CSS classes in app.css (.art-dim, .art-area--on, .art-ruler, .art-feed)
// and stop under prefers-reduced-motion.

/** Height drawn for a measured box (date, amount in figures), in mm. */
const BOX_H = 8;
/** Size of the measure labels in the cheque picture, in mm. */
const LABEL = 5;
/** Room around the cheque for the dimension lines and their labels, in mm. */
const PAD = Object.freeze({ top: 16, right: 6, bottom: 16, left: 16 });

/** Names of the place labels, by place. */
export const PLACE_KEYS = Object.freeze({ middle: 'app.place.middle', right: 'app.place.right', left: 'app.place.left' });

const fmt = (v) => Math.round(v * 100) / 100;

/**
 * The picture wrapper: never mirrored, role img with a translated label and
 * a <title>.
 * @param {SVGElement} root
 * @param {string} labelKey
 * @param {Record<string, unknown>} [params]
 * @param {string} [extraClass]
 * @returns {HTMLElement}
 */
function wrap(root, labelKey, params, extraClass) {
  root.setAttribute('role', 'img');
  root.setAttribute('focusable', 'false');
  bindAttr(root, 'aria-label', labelKey, params);
  // A filled-in text is set as plain text (bound placeholders would add HTML
  // <bdi> elements, which SVG does not draw); the owners redraw the pictures
  // after a language change.
  const title = svg('title');
  if (params) title.textContent = t(labelKey, params);
  else bindText(title, labelKey);
  root.insertBefore(title, root.firstChild);
  return h('div', { class: ['art', extraClass], dir: 'ltr' }, root);
}

/** A label in centimetres ("4.5 cm"), as plain text (redrawn after a language change). */
function cmLabel(attrs, mm) {
  return svgText(attrs, t('app.unit.cmValue', { n: formatCm(mm, 1) }));
}

/**
 * A dimension line with end ticks and its label. The line is drawn with
 * pathLength 100 so the CSS can animate it being drawn.
 */
function dimension(x1, y1, x2, y2, mm, labelAt) {
  const vertical = Math.abs(x2 - x1) < Math.abs(y2 - y1);
  const t = 2;
  const ticks = vertical
    ? [svg('line', { x1: fmt(x1 - t), y1: fmt(y1), x2: fmt(x1 + t), y2: fmt(y1) }), svg('line', { x1: fmt(x2 - t), y1: fmt(y2), x2: fmt(x2 + t), y2: fmt(y2) })]
    : [svg('line', { x1: fmt(x1), y1: fmt(y1 - t), x2: fmt(x1), y2: fmt(y1 + t) }), svg('line', { x1: fmt(x2), y1: fmt(y2 - t), x2: fmt(x2), y2: fmt(y2 + t) })];
  return svg('g', { class: 'art-dimension' },
    svg('line', { class: 'art-dim', pathLength: 100, x1: fmt(x1), y1: fmt(y1), x2: fmt(x2), y2: fmt(y2) }),
    svg('g', { class: 'art-dim-ticks' }, ticks),
    cmLabel({ class: 'art-label', 'font-size': LABEL, ...labelAt }, mm));
}

/** A ruler laid along a measure (cm and half-cm ticks); it slides in (CSS). */
function ruler(x, y, length, vertical) {
  const thick = 6;
  const marks = [];
  for (let mm = 0; mm <= length + 0.01; mm += 5) {
    const long = mm % 10 === 0 ? 3.5 : 2;
    marks.push(vertical
      ? svg('line', { x1: fmt(x + thick), y1: fmt(y + mm), x2: fmt(x + thick - long), y2: fmt(y + mm) })
      : svg('line', { x1: fmt(x + mm), y1: fmt(y), x2: fmt(x + mm), y2: fmt(y + long) }));
  }
  return svg('g', { class: 'art-ruler' + (vertical ? ' art-ruler--down' : '') },
    svg('rect', { class: 'art-ruler__body', x: fmt(x), y: fmt(y), width: fmt(vertical ? thick : length), height: fmt(vertical ? length : thick), rx: 1 }),
    svg('g', { class: 'art-ruler__marks' }, marks));
}

const finite = (...values) => values.every((v) => typeof v === 'number' && Number.isFinite(v));

/** The drawn area of one measured field (box or line). */
function area(key, v, on) {
  const cls = 'art-area' + (on ? ' art-area--on' : '');
  if (BOX_FIELDS.includes(key)) {
    if (!finite(v.left, v.bottom, v.width)) return null;
    return svg('rect', { class: cls, x: fmt(v.left), y: fmt(v.bottom - BOX_H), width: fmt(Math.max(v.width, 0)), height: BOX_H, rx: 1 });
  }
  if (!finite(v.left, v.line, v.length)) return null;
  return svg('g', { class: cls },
    svg('rect', { class: 'art-area__band', x: fmt(v.left), y: fmt(v.line - BOX_H), width: fmt(Math.max(v.length, 0)), height: BOX_H }),
    svg('line', { class: 'art-area__line', x1: fmt(v.left), y1: fmt(v.line), x2: fmt(v.left + Math.max(v.length, 0)), y2: fmt(v.line) }));
}

/** Dimension lines (and the ruler) of the measure being asked. */
function focusMarks(focus, cheque, m) {
  const { w, h: ht } = cheque;
  if (focus === 'size') {
    return [
      ruler(0, 0, w, false),
      dimension(0, -7, w, -7, w, { x: fmt(w / 2), y: -10, 'text-anchor': 'middle' }),
      dimension(-7, 0, -7, ht, ht, { x: -10, y: fmt(ht / 2), 'text-anchor': 'middle', transform: 'rotate(' + [-90, -10, fmt(ht / 2)].join(' ') + ')' })
    ];
  }
  const v = m && m[focus];
  if (!v) return [];
  const box = BOX_FIELDS.includes(focus);
  const down = box ? v.bottom : v.line;
  const len = box ? v.width : v.length;
  if (!finite(v.left, down, len)) return [];
  const midY = down - BOX_H / 2;
  const downX = Math.min(v.left + Math.max(len, 0) + 4, w - 2);
  const labelRight = downX < w - 28;
  return [
    ruler(downX - 3, 0, Math.max(down, 0), true),
    dimension(0, midY, v.left, midY, v.left, { x: fmt(v.left / 2), y: fmt(midY - 2), 'text-anchor': 'middle' }),
    dimension(downX, 0, downX, down, down,
      { x: fmt(labelRight ? downX + 5 : downX - 5), y: fmt(Math.max(down / 2, LABEL)), 'text-anchor': labelRight ? 'start' : 'end' }),
    dimension(v.left, down + 4, v.left + len, down + 4, len,
      { x: fmt(v.left + len / 2), y: fmt(Math.min(down + 4 + LABEL + 1.5, ht + PAD.bottom - 2)), 'text-anchor': 'middle' })
  ];
}

/**
 * The sample text as it would print, drawn as SVG text: bold Arial at the
 * printed size, the baseline where the engine puts it; Arabic words end at
 * the right edge of their field.
 */
function sampleText(cheque, fields, nudge, lang, measure) {
  let layout;
  try {
    layout = computeLayout({ sample: true, fields, nudge: nudge || { x: 0, y: 0 }, cheque, lang, measure });
  } catch {
    return null;
  }
  const out = [];
  for (const item of layout.items) {
    const size = item.pt * PT_MM;
    const base = item.topMm + size * 0.78;
    if (!finite(item.leftMm, base, size)) continue;
    const rtl = item.dir === 'rtl';
    out.push(svgText({
      class: 'art-sample',
      x: fmt(rtl ? item.rightMm : item.leftMm),
      y: fmt(base),
      'font-size': fmt(size),
      // With direction rtl the start of the text is its right end.
      'text-anchor': rtl ? 'start' : null,
      direction: rtl ? 'rtl' : null
    }, item.text));
  }
  return svg('g', { class: 'art-samples' }, out);
}

/**
 * The cheque with the measured areas, the distance asked highlighted (an
 * animated dimension line and ruler) and, when `fields` are given, the
 * sample text where it prints.
 * @param {{ cheque: { w: number, h: number }, m?: Record<string, object>|null, focus?: string|null,
 *   fields?: object|null, nudge?: { x: number, y: number }, lang?: string, measure?: Function }} opts
 *   focus: 'size' or a field key
 * @returns {HTMLElement}
 */
export function chequeArt(opts) {
  const cheque = opts.cheque && finite(opts.cheque.w, opts.cheque.h) ? opts.cheque : STANDARD_CHEQUE;
  const { w, h: ht } = cheque;
  const areas = [];
  if (opts.m) {
    for (const k of FIELD_KEYS) if (opts.m[k]) areas.push(area(k, opts.m[k], opts.focus === k));
  }
  const root = svg('svg', {
    class: 'art__svg art-chequepic' + (opts.focus ? ' art-chequepic--measure' : ''),
    viewBox: [-PAD.left, -PAD.top, fmt(w + PAD.left + PAD.right), fmt(ht + PAD.top + PAD.bottom)].join(' ')
  },
  svg('rect', { class: 'art-cheque', x: 0, y: 0, width: fmt(w), height: fmt(ht), rx: 1.5 }),
  svg('g', { class: 'art-areas' }, areas),
  opts.fields ? sampleText(cheque, opts.fields, opts.nudge, opts.lang, opts.measure) : null,
  opts.focus ? svg('g', { class: 'art-focus' }, focusMarks(opts.focus, cheque, opts.m)) : null);
  return wrap(root, opts.focus ? 'app.art.chequeAria' : 'app.wiz.preview', opts.focus ? { w: formatCm(w, 1), h: formatCm(ht, 1) } : undefined, 'art--cheque');
}

/** An arrow pointing up (the paper's feed direction). */
function feedArrow(x, yTop, length) {
  const head = 9;
  return svg('g', { class: 'art-feed' },
    svg('line', { class: 'art-feed__shaft', x1: fmt(x), y1: fmt(yTop + length), x2: fmt(x), y2: fmt(yTop + head - 1) }),
    svg('path', { class: 'art-feed__head', d: 'M' + fmt(x - 7) + ' ' + fmt(yTop + head) + 'L' + fmt(x) + ' ' + fmt(yTop) + 'L' + fmt(x + 7) + ' ' + fmt(yTop + head) + 'Z' }));
}

/**
 * The A4 page with the cheque at a placement, top edge first, and the feed
 * arrow above it. Left is always the paper's left, in every language.
 * @param {{ cheque?: { w: number, h: number }, place: string, size?: 'sm'|'lg' }} opts
 * @returns {HTMLElement}
 */
export function a4Art(opts) {
  const base = opts.cheque && finite(opts.cheque.w, opts.cheque.h) ? opts.cheque : STANDARD_CHEQUE;
  const place = PLACE_KEYS[opts.place] ? opts.place : 'middle';
  const cheque = { w: base.w, h: base.h, place };
  const pos = chequeOnPage(cheque);
  const large = opts.size === 'lg';
  const arrowX = pos.x + cheque.w / 2;
  const labelStart = arrowX <= A4.w / 2;
  const root = svg('svg', { class: 'art__svg art-a4pic', viewBox: '-14 -62 238 370' },
    svg('rect', { class: 'art-page', x: 0, y: 0, width: A4.w, height: A4.h, rx: 2 }),
    svg('rect', { class: 'art-cheque art-cheque--page', x: fmt(pos.x), y: fmt(pos.y), width: fmt(cheque.w), height: fmt(cheque.h), rx: 1.5 }),
    large ? bindText(svgText({ class: 'art-label art-label--in', x: fmt(arrowX), y: fmt(pos.y + cheque.h / 2 + 5), 'text-anchor': 'middle', 'font-size': 16 }, ''), 'app.art.cheque') : null,
    // The small pictures leave the words out: drawn that small they cannot
    // be read, and the caption and the picture's title already say them.
    large ? bindText(svgText({ class: 'art-label art-label--muted', x: A4.w / 2, y: A4.h - 14, 'text-anchor': 'middle', 'font-size': 16 }, ''), 'app.art.a4') : null,
    feedArrow(arrowX, -50, 42),
    large ? bindText(svgText({ class: 'art-label', x: fmt(labelStart ? arrowX + 12 : arrowX - 12), y: -24, 'text-anchor': labelStart ? 'start' : 'end', 'font-size': 17 }, ''), 'app.art.feed') : null);
  return wrap(root, 'app.art.a4Aria', { at: { key: 'app.place.at.' + place } }, large ? 'art--a4 art--lg' : 'art--a4');
}

/** Rows of the print window picture, highlighted, in the order the settings are checked. */
export const PRINT_SETTINGS = Object.freeze(['app.printHelp.paper', 'app.printHelp.scale', 'app.printHelp.margins', 'app.printHelp.headers']);

/**
 * A simplified browser print window with the four settings to check
 * highlighted (Paper A4, Scale 100%, Margins None, Headers and footers off).
 * @returns {HTMLElement}
 */
export function printSettingsArt() {
  const rows = PRINT_SETTINGS.map((key, i) => {
    const y = 28 + i * 28;
    return svg('g', { class: 'art-row art-row--on' },
      svg('rect', { class: 'art-row__box', x: 104, y, width: 188, height: 22, rx: 3 }),
      svg('path', { class: 'art-row__tick', d: 'M110 ' + (y + 11) + 'l4 4l7 -8' }),
      bindText(svgText({ class: 'art-label', x: 126, y: y + 14.5, 'font-size': 7.5 }, ''), key));
  });
  const root = svg('svg', { class: 'art__svg art-printpic', viewBox: '0 0 300 150' },
    svg('rect', { class: 'art-window', x: 1, y: 1, width: 298, height: 148, rx: 6 }),
    svg('rect', { class: 'art-window__bar', x: 1, y: 1, width: 298, height: 14, rx: 6 }),
    svg('circle', { class: 'art-window__dot', cx: 10, cy: 8, r: 2.5 }),
    svg('circle', { class: 'art-window__dot', cx: 18, cy: 8, r: 2.5 }),
    svg('rect', { class: 'art-page', x: 14, y: 24, width: 76, height: 108, rx: 1 }),
    svg('rect', { class: 'art-cheque art-cheque--page', x: 16.7, y: 24, width: 70.6, height: 34.4, rx: 0.8 }),
    svg('g', { class: 'art-rows' }, rows));
  return wrap(root, 'app.printHelp.artAria', undefined, 'art--print');
}

/**
 * The test page on plain A4: the dashed cheque outline, the "top edge"
 * label, the 10 cm line to measure with its label.
 * @returns {HTMLElement}
 */
export function testPageArt() {
  const L = testPageLayout(STANDARD_CHEQUE);
  const o = L.outline;
  const ticks = L.scale.ticks.map((x, i) => {
    const end = i === 0 || i === L.scale.ticks.length - 1;
    return svg('line', { x1: fmt(x), y1: fmt(L.scale.y), x2: fmt(x), y2: fmt(L.scale.y - (end ? 5 : 3)) });
  });
  const lines = [[26, 70], [34, 150], [44, 100], [54, 80]].map(([y, len]) =>
    svg('line', { class: 'art-sample-line', x1: o.x + 20, y1: o.y + y, x2: o.x + 20 + len, y2: o.y + y }));
  const root = svg('svg', { class: 'art__svg art-testpic', viewBox: '-8 -8 226 250' },
    svg('rect', { class: 'art-page', x: 0, y: 0, width: A4.w, height: 240, rx: 2 }),
    svg('rect', { class: 'art-outline', x: fmt(o.x), y: fmt(o.y), width: fmt(o.w), height: fmt(o.h) }),
    svg('g', { class: 'art-samples' }, lines),
    bindText(svgText({ class: 'art-label', x: fmt(L.feed.x), y: fmt(L.feed.y + 6), 'text-anchor': 'middle', 'font-size': 7 }, ''), 'app.testPage.feed'),
    bindText(svgText({ class: 'art-label art-label--strong', x: fmt(L.label.x), y: fmt(L.label.y + 2), 'text-anchor': 'middle', 'font-size': 8 }, ''), 'app.testPage.measure'),
    svg('g', { class: 'art-scale' },
      svg('line', { class: 'art-dim', pathLength: 100, x1: fmt(L.scale.x1), y1: fmt(L.scale.y), x2: fmt(L.scale.x2), y2: fmt(L.scale.y) }),
      ticks),
    svgText({ class: 'art-label', x: fmt(L.scale.x1), y: fmt(L.scale.y + 8), 'text-anchor': 'middle', 'font-size': 7 }, '0'),
    bindText(svgText({ class: 'art-label', x: fmt(L.scale.x2), y: fmt(L.scale.y + 8), 'text-anchor': 'middle', 'font-size': 7 }, ''), 'app.testPage.end'));
  return wrap(root, 'app.test.title', undefined, 'art--test');
}
