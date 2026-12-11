/*
 * fillmycheque - tests: placement on A4, legacy templates print on exactly the same spot, and the test print page
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import {
  CHEQUE_ON_PAGE_X, CHEQUE_ON_PAGE_Y, DEFAULT_FIELDS, FIELD_KEYS, SCALE_MM, computeLayout, createCheque, testPageLayout
} from '../public/js/app/cheque.js';
import { A4, LEGACY_PAGE, PLACES, STANDARD_CHEQUE, chequeOnPage, normaliseLayout } from '../public/js/shared/cheque-geometry.js';
import { LIMITS } from '../public/js/shared/limits.js';

// Width of text in mm without a canvas: fixed per character, the same for every script.
const measure = (text, pt) => [...String(text)].length * pt * 0.18;
const NUDGES = [-20, -0.37, 0, 0.5, 19.99, 20];
const VALUES = [
  { date: '2026-12-08', payee: 'Layla Noor', amount: '1500.50' },
  { date: '2026-01-31', payee: 'Mohammed Abdullah Al Mansoori Trading LLC', amount: '987654321.99' }
];

/** A template stored before cheque setup: positions without widths, no cheque. */
function legacyTemplate(nudge, moved = false) {
  const fields = {};
  for (const k of FIELD_KEYS) fields[k] = { x: DEFAULT_FIELDS[k].x, y: DEFAULT_FIELDS[k].y, pt: null };
  if (moved) {
    fields.date = { x: 118.25, y: 25.5, pt: 12 };
    fields.words2 = { x: 2, y: 56.1, pt: null };
  }
  return { fields, nudge };
}

const toggles = { date: true, payee: true, amount: true };

describe('legacy templates print on exactly the same spot (plan 4.6)', () => {
  it('for every field, nudge, language and moved positions, in x and y (and the Arabic right edge)', () => {
    let checked = 0;
    for (const nx of NUDGES) {
      for (const ny of NUDGES) {
        for (const moved of [false, true]) {
          const t = legacyTemplate({ x: nx, y: ny }, moved);
          const norm = normaliseLayout(t);
          assert.equal(norm.legacy, true);
          assert.deepEqual(norm.cheque, { ...STANDARD_CHEQUE });
          const page = chequeOnPage(norm.cheque);
          for (const values of VALUES) {
            for (const lang of ['en', 'ar']) {
              const old = computeLayout({ fields: t.fields, nudge: t.nudge, values, toggles, measure, lang });
              const now = computeLayout({ fields: norm.fields, nudge: norm.nudge, cheque: norm.cheque, values, toggles, measure, lang });
              assert.equal(now.items.length, old.items.length);
              now.items.forEach((item, i) => {
                const was = old.items[i];
                const where = `${item.field} ${lang} nudge ${nx},${ny}`;
                assert.equal(item.field, was.field, where);
                assert.equal(item.text, was.text, where);
                assert.equal(item.pt, was.pt, where);
                assert.ok(Math.abs((page.x + item.leftMm) - (LEGACY_PAGE.x + was.leftMm)) < 1e-9, where + ' x');
                assert.ok(Math.abs((page.y + item.topMm) - (LEGACY_PAGE.y + was.topMm)) < 1e-9, where + ' y');
                if (was.rightMm !== undefined) {
                  assert.ok(Math.abs((page.x + item.rightMm) - (LEGACY_PAGE.x + was.rightMm)) < 1e-9, where + ' right');
                  assert.equal(item.widthMm, was.widthMm, where);
                }
                checked++;
              });
            }
          }
        }
      }
    }
    assert.ok(checked > 500);
  });

  it('keeps the normalised shift inside the shift limit, for any legacy shift', () => {
    for (const n of [-LIMITS.nudgeMax + 5, -20, 20]) {
      const norm = normaliseLayout(legacyTemplate({ x: n, y: n }));
      assert.ok(Math.abs(norm.nudge.x) <= LIMITS.nudgeMax);
      assert.ok(Math.abs(norm.nudge.y) <= LIMITS.nudgeMax);
    }
    assert.equal(CHEQUE_ON_PAGE_X, LEGACY_PAGE.x);
    assert.equal(CHEQUE_ON_PAGE_Y, LEGACY_PAGE.y);
  });
});

describe('placement on A4', () => {
  it('puts the cheque in the middle, against the right or the left edge, top edge at the page top', () => {
    const cases = [[195, 7.5, 15, 0], [210, 0, 0, 0], [100, 55, 110, 0], [180, 15, 30, 0]];
    for (const [w, middle, right, left] of cases) {
      assert.deepEqual(chequeOnPage({ w, place: 'middle' }), { x: middle, y: 0 });
      assert.deepEqual(chequeOnPage({ w, place: 'right' }), { x: right, y: 0 });
      assert.deepEqual(chequeOnPage({ w, place: 'left' }), { x: left, y: 0 });
    }
  });
});

// Just enough of the DOM for createCheque(), with parents for removal.
function fakeDocument() {
  const make = (tag) => {
    const classes = new Set();
    const props = {};
    const el = {
      tag, children: [], parentNode: null, dataset: {},
      style: {
        setProperty(k, v) {
          props[k] = v;
        },
        removeProperty(k) {
          delete props[k];
        },
        props
      },
      classList: {
        add: (c) => classes.add(c),
        remove: (c) => classes.delete(c),
        contains: (c) => classes.has(c)
      },
      set className(v) {
        classes.clear();
        for (const c of String(v).split(' ').filter(Boolean)) classes.add(c);
      },
      get className() {
        return [...classes].join(' ');
      },
      appendChild(child) {
        child.parentNode = this;
        this.children.push(child);
        return child;
      },
      append(...kids) {
        for (const k of kids) this.appendChild(k);
      },
      removeChild(child) {
        this.children.splice(this.children.indexOf(child), 1);
        child.parentNode = null;
        return child;
      },
      get firstChild() {
        return this.children[0] || null;
      }
    };
    return el;
  };
  return { make, documentElement: make('html'), createElement: make };
}

function withDocument(fn) {
  const saved = globalThis.document;
  globalThis.document = fakeDocument();
  try {
    return fn(globalThis.document);
  } finally {
    globalThis.document = saved;
  }
}

describe('cheque geometry in the page', () => {
  it('sets the page offset and size variables for each placement and marks another bank plain', () => {
    withDocument((doc) => {
      const root = doc.createElement('div');
      const sheetEl = doc.createElement('div');
      const chequeEl = doc.createElement('div');
      const cheque = createCheque({ sheetEl, chequeEl, root });
      // The standard cheque until a template is applied: true Middle.
      assert.deepEqual({ ...root.style.props }, { '--cx': '7.5mm', '--cy': '0mm', '--cw': '195mm', '--ch': '95mm' });
      assert.equal(chequeEl.classList.contains('is-plain'), false);
      for (const place of PLACES) {
        cheque.setGeometry({ bank: 'other', w: 180, h: 85, place });
        const x = { middle: 15, right: 30, left: 0 }[place];
        assert.deepEqual({ ...root.style.props }, { '--cx': x + 'mm', '--cy': '0mm', '--cw': '180mm', '--ch': '85mm' });
        assert.equal(chequeEl.classList.contains('is-plain'), true);
      }
      cheque.setGeometry({ bank: 'enbd', w: 195, h: 95, place: 'right' });
      assert.equal(root.style.props['--cx'], '15mm');
      assert.equal(chequeEl.classList.contains('is-plain'), false);
    });
  });

  it('adds the test page on a sample render (worded, with direction) and removes it on a normal render', () => {
    withDocument((doc) => {
      const sheetEl = doc.createElement('div');
      const chequeEl = doc.createElement('div');
      const cheque = createCheque({ sheetEl, chequeEl, root: doc.createElement('div') });
      cheque.setGeometry({ bank: 'other', w: 150, h: 70, place: 'left' });
      const base = { fields: DEFAULT_FIELDS, nudge: { x: 0, y: 0 }, values: {}, toggles, measure };
      const marks = sheetEl.children.length;
      const testText = { lang: 'ar', dir: 'rtl', feed: 'feed', measure: 'measure me', zero: '0', end: '10 cm', steps: ['s1', 's2', 's3'], scaled: 'scaled' };
      cheque.render({ ...base, sample: true, testText });
      assert.equal(sheetEl.children.length, marks + 1);
      const page = sheetEl.children[marks];
      assert.equal(page.className, 'testpage');
      const L = testPageLayout({ w: 150, h: 70, place: 'left' });
      const line = page.children.find((c) => c.className === 'testpage__line');
      assert.equal(line.style.left, L.scale.x1 + 'mm');
      assert.equal(line.style.width, SCALE_MM + 'mm');
      assert.equal(line.style.top, L.scale.y + 'mm');
      assert.equal(page.children.filter((c) => c.className.startsWith('testpage__tick')).length, 11);
      const steps = page.children.find((c) => c.className === 'testpage__steps');
      assert.equal(steps.dir, 'rtl');
      assert.equal(steps.lang, 'ar');
      assert.deepEqual(steps.children.map((p) => p.textContent), ['s1', 's2', 's3', 'scaled']);
      const label = page.children.find((c) => c.className === 'testpage__label');
      assert.equal(label.textContent, 'measure me');
      // Crosses follow the cheque size: B 20 mm from the bottom-right corner.
      const crosses = chequeEl.children.filter((c) => c.className === 'cal');
      assert.equal(crosses[1].style.left, (150 - 20 - 4) + 'mm');
      assert.equal(crosses[1].style.top, (70 - 20 - 4) + 'mm');
      // A second sample render replaces it; a normal render removes it.
      cheque.render({ ...base, sample: true, testText });
      assert.equal(sheetEl.children.length, marks + 1);
      cheque.render(base);
      assert.equal(sheetEl.children.length, marks);
    });
  });
});

describe('test print page layout', () => {
  it('draws a scale line of exactly 10 cm with 11 ticks 1 cm apart, centred on the page', () => {
    const L = testPageLayout(STANDARD_CHEQUE);
    assert.equal(L.scale.x2 - L.scale.x1, 100);
    assert.equal(L.scale.x1 + L.scale.x2, A4.w);
    assert.equal(L.scale.ticks.length, 11);
    L.scale.ticks.forEach((x, i) => assert.equal(x, L.scale.x1 + i * 10));
    assert.equal(L.scale.y, 95 + 25);
  });

  it('puts the outline at the placement and keeps every label on the page, for small and tall cheques', () => {
    for (const w of [100, 152.4, 195, 210]) {
      for (const h of [50, 95, 120]) {
        for (const place of PLACES) {
          const cheque = { bank: 'other', w, h, place };
          const L = testPageLayout(cheque);
          const at = chequeOnPage(cheque);
          assert.deepEqual(L.outline, { x: at.x, y: at.y, w, h });
          assert.equal(L.feed.x, at.x + w / 2);
          assert.ok(L.feed.y > at.y + h, 'feed label under the outline');
          assert.ok(L.label.y > at.y + h + 4, 'scale label below the feed label');
          assert.ok(L.label.y < L.scale.y);
          assert.ok(L.scale.y <= 270);
          assert.ok(L.steps.y > L.scale.y);
          assert.ok(L.steps.y + 30 < A4.h, 'steps fit on the page');
          assert.ok(L.steps.x >= 0 && L.steps.x + L.steps.w <= A4.w);
        }
      }
    }
  });

  it('falls back to the standard cheque for a missing or broken cheque', () => {
    assert.deepEqual(testPageLayout(), testPageLayout(STANDARD_CHEQUE));
    assert.deepEqual(testPageLayout({ w: NaN, h: 3 }), testPageLayout(STANDARD_CHEQUE));
  });
});

describe('print styles', () => {
  const read = (rel) => readFileSync(new URL('../' + rel, import.meta.url), 'utf8');

  it('size the cheque and the screen preview from the template (variables) and keep the A4 page', () => {
    const print = read('public/css/print.css');
    for (const v of ['--cx', '--cy', '--cw', '--ch']) assert.ok(print.includes('var(' + v + ')'), v);
    assert.match(print, /@page \{\s*size: A4 portrait;\s*margin: 0;/);
    assert.match(print, /body\.guide \.testpage \{\s*display: block;/);
    const app = read('public/css/app.css');
    assert.match(app, /#sheet \{[^}]*width: var\(--cw, 195mm\);[^}]*height: var\(--ch, 95mm\);/);
    assert.match(app, /\.testpage \{\s*display: none;/);
    assert.match(app, /#cheque\.is-plain \{/);
    assert.match(app, /background: var\(--photo\) no-repeat 0 0 \/ var\(--cw, 195mm\) var\(--ch, 95mm\);/);
  });
});
