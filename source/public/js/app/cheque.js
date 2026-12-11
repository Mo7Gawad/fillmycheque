/*
 * fillmycheque - cheque layout and preview engine (same algorithm and constants as the offline tool)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { A4, DEFAULT_WIDTHS, ENBD_POSITIONS, LEGACY_PAGE, STANDARD_CHEQUE, chequeOnPage, fieldWidth } from '../shared/cheque-geometry.js';
import { amountWordsFor, parseAmount, wordsLang } from './words.js';

/*
 * Field anchors in mm from the scan's top-left corner, measured from the
 * scan (1111 x 559 px at 150 dpi = 188.1 x 94.7 mm). y is the text
 * baseline, w the room available. pt null = auto (11 pt, shrinks to fit).
 */
export const DEFAULT_FIELDS = Object.freeze(Object.fromEntries(
  ['date', 'payee', 'words1', 'words2', 'figures'].map((k) => [k, Object.freeze({
    x: ENBD_POSITIONS[k].x, y: ENBD_POSITIONS[k].y, w: DEFAULT_WIDTHS[k], pt: null
  })])
));

/** Field keys in display order. */
export const FIELD_KEYS = Object.freeze(['date', 'payee', 'words1', 'words2', 'figures']);

/** Where the 188.1 x 94.7 mm scan sits on the real 195 x 95 mm cheque. */
export const SCAN_DX = 3.45;
export const SCAN_DY = 0.15;
export const SCAN_W = 188.1;
export const SCAN_H = 94.7;

/**
 * Where the cheque's top-left corner landed on the A4 page before
 * placements existed (mm). Now the page offset comes from the template's
 * cheque (chequeOnPage); legacy templates carry the difference in their
 * shift, so they print on the same spot.
 */
export const CHEQUE_ON_PAGE_X = LEGACY_PAGE.x;
export const CHEQUE_ON_PAGE_Y = LEGACY_PAGE.y;

/** Auto text size in points, and one point in mm. */
export const PT = 11;
export const PT_MM = 25.4 / 72;

/** Sample values used by the test print when a field is empty. */
export const SAMPLE = Object.freeze({ payee: 'SAMPLE BENEFICIARY NAME', amount: Object.freeze({ dh: 12345, fils: 50 }), date: '31-12-2026' });

/** Sample beneficiary of the test print when the words are in Arabic (same amount and date). */
export const SAMPLE_PAYEE_AR = 'اسم المستفيد للتجربة';

/** Grey placeholders of the amount in words while positions are unlocked, per language of the words. */
export const GHOST_WORDS = Object.freeze({
  en: Object.freeze(['Twelve Thousand Three Hundred Dirhams Only', '(line 2, used only for long amounts)']),
  ar: Object.freeze(['فقط اثنا عشر ألفاً وثلاثمائة درهم لا غير', 'السطر الثاني للمبالغ الطويلة فقط'])
});

/** Fields printed right to left, anchored at their right edge (x + w), when the words are in Arabic. */
export const RTL_FIELDS = Object.freeze(['words1', 'words2']);

/**
 * Calibration crosses of the test print on the standard cheque: [x, y, label]
 * in mm from the cheque's edges. On any cheque A is 20 mm from the top-left
 * corner and B 20 mm from the bottom-right corner (see crossesFor).
 */
export const CROSSES = Object.freeze([[20, 20, 'A'], [175, 75, 'B']]);

/** Distance of the calibration crosses from the cheque's corners (mm). */
export const CROSS_INSET = 20;

/**
 * Calibration crosses for a cheque size: A near the top-left corner, B near
 * the bottom-right corner (195 x 95 gives CROSSES).
 * @param {{ w: number, h: number }} [cheque]
 * @returns {Array<{ x: number, y: number, label: string }>}
 */
export function crossesFor(cheque) {
  const w = cheque && Number.isFinite(cheque.w) ? cheque.w : STANDARD_CHEQUE.w;
  const h = cheque && Number.isFinite(cheque.h) ? cheque.h : STANDARD_CHEQUE.h;
  return [
    { x: CROSS_INSET, y: CROSS_INSET, label: 'A' },
    { x: w - CROSS_INSET, y: h - CROSS_INSET, label: 'B' }
  ];
}

/**
 * A fixed text size between 6 and 16 pt, or null for auto.
 * @param {unknown} v
 * @returns {number|null}
 */
export function validPt(v) {
  v = (v === null || v === undefined || v === '') ? NaN : +v;
  return (isFinite(v) && v >= 6 && v <= 16) ? v : null;
}

/**
 * Builds a width function in mm from a 2D canvas context, measuring bold
 * Arial exactly as the offline tool does.
 * @param {{ font: string, measureText: (t: string) => { width: number } }} ctx
 * @returns {(t: string, pt: number) => number}
 */
export function createMeasure(ctx) {
  return (t, pt) => {
    ctx.font = `700 ${pt}pt Arial`;
    return ctx.measureText(t).width * 25.4 / 96;
  };
}

let canvasMeasure = null;

/**
 * Width of a text in mm at a size in points (bold Arial, browser canvas).
 * @param {string} t
 * @param {number} pt
 * @returns {number}
 */
export function widthMM(t, pt) {
  if (!canvasMeasure) canvasMeasure = createMeasure(document.createElement('canvas').getContext('2d'));
  return canvasMeasure(t, pt);
}

/**
 * Largest size (from `start`, else 11 pt, down by 0.5 to 7) at which the
 * text fits the width.
 * @param {string} t
 * @param {number} w width in mm
 * @param {number|null} [start]
 * @param {(t: string, pt: number) => number} [measure]
 * @returns {number}
 */
export function fitPt(t, w, start, measure = widthMM) {
  let pt = start || PT;
  while (pt > 7 && measure(t, pt) > w) pt -= 0.5;
  return pt;
}

/**
 * Splits the words over two lines: as many words as fit line 1, the rest on line 2.
 * Words stay in reading order, so in right-to-left text line 1 also gets the first words.
 * @param {string} text
 * @param {number} pt
 * @param {(t: string, pt: number) => number} [measure]
 * @param {number} [width] room on line 1 in mm (the template's words1 width)
 * @returns {[string, string]}
 */
export function splitTwoLines(text, pt, measure = widthMM, width = DEFAULT_WIDTHS.words1) {
  const ws = text.split(' ');
  let l1 = '';
  while (ws.length && measure((l1 ? l1 + ' ' : '') + ws[0], pt) <= width) l1 = (l1 ? l1 + ' ' : '') + ws.shift();
  return [l1, ws.join(' ')];
}

/**
 * Amount in figures with stars: "**1,500.50**".
 * @param {{ dh: number, fils: number }} a
 * @returns {string}
 */
export function figures(a) {
  return '**' + a.dh.toLocaleString('en-US') + '.' + String(a.fils).padStart(2, '0') + '**';
}

/**
 * Date input value (YYYY-MM-DD) as printed: DD-MM-YYYY.
 * @param {string} v
 * @returns {string}
 */
export function ddmmyyyy(v) {
  if (!v) return '';
  const [y, m, d] = v.split('-');
  return `${d}-${m}-${y}`;
}

/**
 * Computes what goes on the cheque and where, without touching the page.
 * Same rules as the offline tool: grey placeholders while positions are
 * unlocked, auto size on one line shrinking by 0.25 down to 8 pt, else
 * wrapping at 11 pt stepping 0.5 down to 7; a fixed size wraps at that size;
 * line 2 always uses line 1's size.
 *
 * With `lang` Arabic the amount is in Arabic words, printed right to left:
 * the words items also carry `dir: 'rtl'`, `rightMm` (the field's x + w,
 * where the text ends) and `widthMm` (w), and line 1 holds the first words.
 * Any other language gives exactly the English layout.
 *
 * Each field's width is its stored `w` when valid, else the V1 width.
 * `cheque` ({ w, h }, default 195 x 95) only places the test print's crosses.
 * @param {{ sample?: boolean, fields: Record<string, { x: number, y: number, w?: number, pt: number|null }>,
 *   cheque?: { w: number, h: number },
 *   nudge: { x: number, y: number }, values: { date: string, payee: string, amount: string },
 *   toggles: { date: boolean, payee: boolean, amount: boolean }, editing?: boolean, lang?: string,
 *   wordsFor?: (a: { dh: number, fils: number }) => string, measure?: (t: string, pt: number) => number }} opts
 * @returns {{ items: Array<{ field: string, text: string, pt: number, leftMm: number, topMm: number, ghost: boolean,
 *   dir?: 'rtl', rightMm?: number, widthMm?: number }>,
 *   crosses: Array<{ x: number, y: number, label: string }>, usedPt: Record<string, number> }}
 */
export function computeLayout(opts) {
  const measure = opts.measure || widthMM;
  const sample = !!opts.sample;
  const nudge = opts.nudge || { x: 0, y: 0 };
  const values = opts.values || { date: '', payee: '', amount: '' };
  const toggles = opts.toggles || { date: true, payee: true, amount: true };
  const lang = wordsLang(opts.lang);
  const rtl = lang === 'ar';
  const F = {};
  for (const k of FIELD_KEYS) {
    const f = opts.fields && opts.fields[k] ? opts.fields[k] : DEFAULT_FIELDS[k];
    F[k] = { x: +f.x, y: +f.y, w: fieldWidth(k, f.w), pt: validPt(f.pt) };
  }
  const items = [];
  const usedPt = {};

  function put(field, text, pt, ghost) {
    const f = F[field];
    pt = pt || fitPt(text, f.w, f.pt, measure);
    usedPt[field] = pt;
    const item = {
      field,
      text,
      pt,
      leftMm: f.x + SCAN_DX + +nudge.x,
      // Place the baseline on the line.
      topMm: f.y + SCAN_DY - pt * PT_MM * 0.78 + +nudge.y,
      ghost: !!ghost
    };
    if (rtl && RTL_FIELDS.includes(field)) {
      // Arabic words end at the right edge of the field box.
      item.dir = 'rtl';
      item.rightMm = item.leftMm + f.w;
      item.widthMm = f.w;
    }
    items.push(item);
  }

  const crosses = sample ? crossesFor(opts.cheque) : [];
  const payee = (values.payee || '').trim() || (sample ? (rtl ? SAMPLE_PAYEE_AR : SAMPLE.payee) : '');
  const a = parseAmount(values.amount) || (sample ? { ...SAMPLE.amount } : null);
  const date = ddmmyyyy(values.date) || (sample ? SAMPLE.date : '');

  const on = (key) => sample || !!toggles[key];
  // Grey placeholders while positions are unlocked; they never print.
  const editing = !sample && !!opts.editing;
  if (date && on('date')) put('date', date);
  else if (editing) put('date', '31-12-2026', 0, true);
  if (payee && on('payee')) put('payee', payee);
  else if (editing) put('payee', 'BENEFICIARY NAME', 0, true);
  if (!(a && on('amount')) && editing) {
    put('words1', GHOST_WORDS[lang][0], PT, true);
    put('words2', GHOST_WORDS[lang][1], PT, true);
    put('figures', '**12,345.50**', 0, true);
  }
  if (a && on('amount')) {
    const words = sample || !opts.wordsFor ? amountWordsFor(a, lang) : opts.wordsFor(a);
    let pt;
    let l1;
    let l2;
    const fixed = F.words1.pt;
    if (fixed) {
      // Fixed size: one line if it fits at that size, otherwise wrap (same size on both lines).
      pt = fixed;
      if (measure(words, pt) <= F.words1.w) {
        l1 = words;
        l2 = '';
      } else [l1, l2] = splitTwoLines(words, pt, measure, F.words1.w);
    } else {
      // Auto: prefer one line, shrinking down to 8 pt before wrapping onto the second line.
      pt = PT;
      while (pt > 8 && measure(words, pt) > F.words1.w) pt -= 0.25;
      if (measure(words, pt) <= F.words1.w) {
        l1 = words;
        l2 = '';
      } else {
        pt = PT;
        for (;;) {
          [l1, l2] = splitTwoLines(words, pt, measure, F.words1.w);
          if (measure(l2, pt) <= F.words2.w || pt <= 7) break;
          pt -= 0.5;
        }
      }
    }
    put('words1', l1, pt);
    if (l2) put('words2', l2, pt);
    else if (editing) put('words2', GHOST_WORDS[lang][1], pt, true);
    put('figures', figures(a));
  }
  return { items, crosses, usedPt };
}

/** Test page: the scale line is exactly this long (mm), centred on the A4 page. */
export const SCALE_MM = 100;
/** Test page: gap from the cheque's bottom edge to the scale line, and its lowest position (mm). */
export const SCALE_GAP = 25;
export const SCALE_MAX_Y = 270;

/**
 * Where everything on the test print sits, in mm from the A4 page's
 * top-left corner: the cheque outline at its placement, the "top edge" label
 * under the outline, the 10 cm scale line (11 ticks, 1 cm apart) with its
 * label above it, and the printed steps under it. Pure, for tests.
 * @param {{ w: number, h: number, place?: string }} [cheque]
 * @returns {{ outline: { x: number, y: number, w: number, h: number }, feed: { x: number, y: number },
 *   scale: { x1: number, x2: number, y: number, ticks: number[] }, label: { x: number, y: number },
 *   steps: { x: number, y: number, w: number } }}
 */
export function testPageLayout(cheque) {
  const c = cheque && Number.isFinite(cheque.w) && Number.isFinite(cheque.h) ? cheque : STANDARD_CHEQUE;
  const pos = chequeOnPage(c);
  const x1 = (A4.w - SCALE_MM) / 2;
  const x2 = x1 + SCALE_MM;
  const y = Math.min(pos.y + c.h + SCALE_GAP, SCALE_MAX_Y);
  const ticks = [];
  for (let i = 0; i <= SCALE_MM / 10; i++) ticks.push(x1 + i * 10);
  return {
    outline: { x: pos.x, y: pos.y, w: c.w, h: c.h },
    // Centre of the label, 4 mm under the cheque's bottom edge.
    feed: { x: pos.x + c.w / 2, y: pos.y + c.h + 4 },
    scale: { x1, x2, y, ticks },
    // Centre of the label, its top 9 mm above the line (clear of the 5 mm end ticks).
    label: { x: A4.w / 2, y: y - 9 },
    steps: { x: 30, y: y + 10, w: A4.w - 60 }
  };
}

/** Sets left / top / width in mm through CSSOM (never a style attribute). */
function at(el, x, y, w) {
  el.style.left = x + 'mm';
  el.style.top = y + 'mm';
  if (w !== undefined) el.style.width = w + 'mm';
  return el;
}

function div(className, text) {
  const el = document.createElement('div');
  el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

/**
 * Builds the test print's page elements (shown on paper only, see print.css).
 * Texts come from the caller in the page language; positions stay physical.
 * @param {ReturnType<typeof testPageLayout>} L
 * @param {{ lang?: string, dir?: string, feed?: string, measure?: string, zero?: string, end?: string,
 *   steps?: string[], scaled?: string }} text
 * @returns {HTMLElement}
 */
function testPageElement(L, text) {
  const tx = text || {};
  const page = div('testpage');
  const label = (cls, value, cx, y, w) => {
    const el = at(div(cls, value || ''), cx - w / 2, y, w);
    if (tx.lang) el.lang = tx.lang;
    if (tx.dir) el.dir = tx.dir;
    return el;
  };
  page.appendChild(label('testpage__feed', tx.feed, L.feed.x, L.feed.y, Math.max(L.outline.w, 120)));
  page.appendChild(label('testpage__label', tx.measure, L.label.x, L.label.y, 160));
  page.appendChild(at(div('testpage__line'), L.scale.x1, L.scale.y, L.scale.x2 - L.scale.x1));
  L.scale.ticks.forEach((x, i) => {
    const end = i === 0 || i === L.scale.ticks.length - 1;
    const tick = at(div('testpage__tick' + (end ? ' testpage__tick--end' : '')), x, L.scale.y - (end ? 5 : 3));
    page.appendChild(tick);
  });
  page.appendChild(label('testpage__end', tx.zero || '0', L.scale.x1, L.scale.y + 1.5, 20));
  page.appendChild(label('testpage__end', tx.end, L.scale.x2, L.scale.y + 1.5, 20));
  const steps = at(div('testpage__steps'), L.steps.x, L.steps.y, L.steps.w);
  if (tx.lang) steps.lang = tx.lang;
  if (tx.dir) steps.dir = tx.dir;
  for (const line of [...(tx.steps || []), tx.scaled]) {
    if (!line) continue;
    const p = document.createElement('p');
    p.textContent = line;
    steps.appendChild(p);
  }
  page.appendChild(steps);
  return page;
}

function crossElement(c) {
  const el = document.createElement('div');
  el.className = 'cal';
  el.style.left = (c.x - 4) + 'mm';
  el.style.top = (c.y - 4) + 'mm';
  const hLine = document.createElement('i');
  hLine.className = 'cal__h';
  const vLine = document.createElement('i');
  vLine.className = 'cal__v';
  const label = document.createElement('span');
  label.className = 'cal__label';
  label.textContent = c.label;
  el.append(hLine, vLine, label);
  return el;
}

function addCornerMarks(sheetEl) {
  // Guide corner marks outside the scan area, 1.5 mm away (hidden, as in the offline tool).
  const X = 0;
  const Y = 0;
  const g = 1.5;
  const marks = [
    [X - 6 - g, Y - 6 - g, 'mark--tl'], [X + SCAN_W + g, Y - 6 - g, 'mark--tr'],
    [X - 6 - g, Y + SCAN_H + g, 'mark--bl'], [X + SCAN_W + g, Y + SCAN_H + g, 'mark--br']
  ];
  for (const [x, y, cls] of marks) {
    const m = document.createElement('div');
    m.className = 'mark ' + cls;
    m.style.left = x + 'mm';
    m.style.top = y + 'mm';
    sheetEl.appendChild(m);
  }
}

/**
 * Binds the engine to the preview: #sheet (the A4 page when printing) and
 * #cheque (the cheque on it). Sets the cheque's page offset and size as CSS
 * variables (--cx, --cy, --cw, --ch), for the standard cheque until
 * setGeometry is called.
 * @param {{ sheetEl: HTMLElement, chequeEl: HTMLElement, root?: HTMLElement }} els
 * @returns {{ render: (opts: object) => Record<string, number>, setPhoto: (url: string|null) => void,
 *   setGeometry: (cheque: { bank?: string, w: number, h: number, place: string }) => void }}
 */
export function createCheque({ sheetEl, chequeEl, root }) {
  const docEl = root || document.documentElement;
  addCornerMarks(sheetEl);
  let current = STANDARD_CHEQUE;
  let testPage = null;

  /**
   * Puts the cheque on the page where its placement says (--cx, --cy), at its
   * size (--cw, --ch). A cheque of another bank is a plain card on screen
   * (no Emirates NBD image); a photo still covers it.
   * @param {{ bank?: string, w: number, h: number, place: string }} cheque
   */
  function setGeometry(cheque) {
    const c = cheque && Number.isFinite(cheque.w) && Number.isFinite(cheque.h) ? cheque : STANDARD_CHEQUE;
    const pos = chequeOnPage(c);
    docEl.style.setProperty('--cx', pos.x + 'mm');
    docEl.style.setProperty('--cy', pos.y + 'mm');
    docEl.style.setProperty('--cw', c.w + 'mm');
    docEl.style.setProperty('--ch', c.h + 'mm');
    if (c.bank === 'other') chequeEl.classList.add('is-plain');
    else chequeEl.classList.remove('is-plain');
    current = c;
  }
  setGeometry(STANDARD_CHEQUE);

  function removeTestPage() {
    if (testPage && testPage.parentNode) testPage.parentNode.removeChild(testPage);
    testPage = null;
  }

  return {
    setGeometry,
    /**
     * Redraws the cheque. Returns the size used for each text. With `sample`
     * (the test print) it also adds the test page (outline label, 10 cm scale
     * line and steps, worded by `testText`); a normal render removes it.
     * @param {{ sample?: boolean, fields: object, nudge: object, values: object, toggles: object, editing?: boolean,
     *   hlField?: string|null, lang?: string, wordsFor?: Function, cheque?: { w: number, h: number },
     *   testText?: object }} opts
     */
    render(opts) {
      const layout = computeLayout({ ...opts, cheque: opts.cheque || current });
      removeTestPage();
      if (opts.sample) {
        testPage = testPageElement(testPageLayout(opts.cheque || current), opts.testText);
        sheetEl.appendChild(testPage);
      }
      while (chequeEl.firstChild) chequeEl.removeChild(chequeEl.firstChild);
      for (const c of layout.crosses) chequeEl.appendChild(crossElement(c));
      for (const item of layout.items) {
        const d = document.createElement('div');
        d.className = 'f' + (item.ghost ? ' ghost' : '') + (item.field === opts.hlField ? ' hl' : '');
        d.dataset.field = item.field;
        d.textContent = item.text;
        d.style.fontSize = item.pt + 'pt';
        d.style.left = item.leftMm + 'mm';
        d.style.top = item.topMm + 'mm';
        if (item.dir === 'rtl') {
          // The box spans the field; right-to-left text starts at its right
          // edge, and a line too long for it overflows to the left.
          d.dir = 'rtl';
          d.lang = 'ar';
          d.style.width = item.widthMm + 'mm';
          d.style.textAlign = 'right';
        }
        chequeEl.appendChild(d);
      }
      return layout.usedPt;
    },
    /**
     * Shows a photo of the user's cheque behind the text (never printed),
     * or the standard image when url is null.
     * @param {string|null} url an object URL (blob:)
     */
    setPhoto(url) {
      if (url) {
        chequeEl.style.setProperty('--photo', 'url("' + url + '")');
        chequeEl.classList.add('has-photo');
      } else {
        chequeEl.classList.remove('has-photo');
        chequeEl.style.removeProperty('--photo');
      }
    }
  };
}
