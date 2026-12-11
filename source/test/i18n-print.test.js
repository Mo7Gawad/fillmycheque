/*
 * fillmycheque - print by language: English prints as before, Arabic words print right to left
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, describe, it } from 'node:test';
import { computeLayout, createCheque, DEFAULT_FIELDS, GHOST_WORDS, SAMPLE, SAMPLE_PAYEE_AR, SCAN_DX } from '../public/js/app/cheque.js';
import { amountWordsAr } from '../public/js/app/words-ar.js';
import { amountWords, parseAmount } from '../public/js/app/words.js';
import { useLang } from '../public/js/lib/i18n.js';
import { LANGS } from '../public/js/shared/langs.js';

const read = (rel) => readFileSync(new URL('../' + rel, import.meta.url), 'utf8');

// Width of text in mm without a canvas: fixed per character, the same for every script.
const measure = (text, pt) => [...String(text)].length * pt * 0.18;
const NUDGE = { x: 0.5, y: -1 };

function fieldsOf(overrides = {}) {
  const fields = Object.fromEntries(Object.entries(DEFAULT_FIELDS).map(([k, f]) => [k, { x: f.x, y: f.y, pt: f.pt }]));
  for (const [k, v] of Object.entries(overrides)) fields[k] = { ...fields[k], ...v };
  return fields;
}

function layoutOf(values, sample = false, extra = {}) {
  return computeLayout({
    sample, fields: fieldsOf(extra.fields), nudge: NUDGE, values, measure,
    toggles: { date: true, payee: true, amount: true }, ...extra, ...(extra.fields ? { fields: fieldsOf(extra.fields) } : {})
  });
}

const byField = (layout) => Object.fromEntries(layout.items.map((item) => [item.field, item]));

const CASES = [
  [{ date: '2026-12-08', payee: 'Layla Noor', amount: '1500.50' }, false],
  [{ date: '2026-01-31', payee: 'شركة النور للتجارة', amount: '987654.05' }, false],
  [{ date: '', payee: '', amount: '' }, true]
];

after(() => useLang('en'));

describe('print in English', () => {
  // Captured from the engine before Arabic words existed: the English print must not change.
  const BEFORE = '{"items":[{"field":"date","text":"08-12-2026","pt":11,"leftMm":123.95,"topMm":22.223166666666668,"ghost":false},' +
    '{"field":"payee","text":"Layla Noor","pt":11,"leftMm":22.45,"topMm":31.723166666666664,"ghost":false},' +
    '{"field":"words1","text":"One Thousand Five Hundred Dirhams and Fifty Fils Only","pt":10,"leftMm":18.45,"topMm":41.998333333333335,"ghost":false},' +
    '{"field":"figures","text":"**1,500.50**","pt":11,"leftMm":140.45,"topMm":50.52316666666666,"ghost":false}],"crosses":[],' +
    '"usedPt":{"date":11,"payee":11,"words1":10,"figures":11}}';

  it('is byte for byte the layout from before, whatever dictionary is loaded', async () => {
    for (const lang of LANGS) {
      await useLang(lang, Object.freeze({}));
      assert.equal(JSON.stringify(layoutOf(CASES[0][0])), BEFORE, lang);
      assert.equal(JSON.stringify(layoutOf(CASES[0][0], false, { lang: 'en' })), BEFORE, lang);
    }
    await useLang('en');
  });

  it('gives the same layout with no language, en or an unknown code', () => {
    for (const [values, sample] of CASES) {
      const english = JSON.stringify(layoutOf(values, sample));
      for (const lang of ['en', undefined, null, 'fr', '']) {
        assert.equal(JSON.stringify(layoutOf(values, sample, { lang })), english, String(lang));
      }
      for (const item of layoutOf(values, sample).items) assert.equal('dir' in item || 'rightMm' in item || 'widthMm' in item, false);
    }
    assert.equal(amountWords(parseAmount('1500.50')), 'One Thousand Five Hundred Dirhams and Fifty Fils Only');
    assert.equal(SAMPLE.payee, 'SAMPLE BENEFICIARY NAME');
  });

  it('keeps the English sample and placeholders', () => {
    const sample = byField(layoutOf({ date: '', payee: '', amount: '' }, true, { lang: 'en' }));
    assert.equal(sample.payee.text, 'SAMPLE BENEFICIARY NAME');
    assert.equal(sample.words1.text + (sample.words2 ? ' ' + sample.words2.text : ''), amountWords(SAMPLE.amount));
    const ghosts = byField(layoutOf({ date: '', payee: '', amount: '' }, false, { lang: 'en', editing: true }));
    assert.equal(ghosts.words1.text, 'Twelve Thousand Three Hundred Dirhams Only');
    assert.equal(ghosts.words2.text, '(line 2, used only for long amounts)');
  });
});

describe('print in Arabic', () => {
  it('prints the amount in Arabic words, anchored at the right edge of the words box', () => {
    const layout = byField(layoutOf({ date: '2026-12-08', payee: 'Layla Noor', amount: '1500.50' }, false, { lang: 'ar' }));
    assert.equal(layout.words1.text, 'فقط ألف وخمسمائة درهم وخمسون فلساً لا غير');
    assert.equal(layout.words2, undefined);
    const f = DEFAULT_FIELDS.words1;
    assert.equal(layout.words1.dir, 'rtl');
    assert.equal(layout.words1.widthMm, f.w);
    assert.equal(layout.words1.leftMm, f.x + SCAN_DX + NUDGE.x);
    assert.ok(Math.abs(layout.words1.rightMm - (f.x + f.w + SCAN_DX + NUDGE.x)) < 1e-9);
  });

  it('leaves the date, payee and figures exactly as in English', () => {
    for (const [values, sample] of CASES.slice(0, 2)) {
      const en = byField(layoutOf(values, sample, { lang: 'en' }));
      const ar = byField(layoutOf(values, sample, { lang: 'ar' }));
      for (const k of ['date', 'payee', 'figures']) assert.deepEqual(ar[k], en[k], k);
      assert.equal(ar.figures.text, '**' + (values.amount === '1500.50' ? '1,500.50' : '987,654.05') + '**');
    }
  });

  it('reads an earlier Arabic code (ar-AE, ar-EG) as Arabic', () => {
    const ar = JSON.stringify(layoutOf(CASES[1][0], false, { lang: 'ar' }));
    for (const lang of ['ar-AE', 'ar-EG']) assert.equal(JSON.stringify(layoutOf(CASES[1][0], false, { lang })), ar);
  });

  it('splits long words over two lines in reading order, both anchored at the right', () => {
    const values = { date: '', payee: '', amount: '987654321.99' };
    const words = amountWordsAr(parseAmount(values.amount));
    const layout = byField(layoutOf(values, false, { lang: 'ar' }));
    assert.ok(layout.words2, 'two lines');
    // Line 1 holds the first words; together they are the whole wording.
    assert.equal(layout.words1.text + ' ' + layout.words2.text, words);
    assert.ok(words.startsWith(layout.words1.text + ' '));
    assert.match(layout.words1.text, /^فقط /);
    assert.match(layout.words2.text, / لا غير$/);
    assert.equal(layout.words1.pt, layout.words2.pt);
    assert.ok(measure(layout.words1.text, layout.words1.pt) <= DEFAULT_FIELDS.words1.w);
    for (const k of ['words1', 'words2']) {
      const f = DEFAULT_FIELDS[k];
      assert.equal(layout[k].dir, 'rtl', k);
      assert.ok(Math.abs(layout[k].rightMm - (f.x + f.w + SCAN_DX + NUDGE.x)) < 1e-9, k);
      assert.equal(layout[k].widthMm, f.w, k);
    }
  });

  it('fits the size by measuring the Arabic text itself', () => {
    const seen = [];
    const spy = (text, pt) => {
      seen.push(text);
      return measure(text, pt);
    };
    computeLayout({ fields: fieldsOf(), nudge: NUDGE, values: { date: '', payee: '', amount: '45678.25' }, measure: spy,
      toggles: { date: true, payee: true, amount: true }, lang: 'ar' });
    assert.ok(seen.includes(amountWordsAr({ dh: 45678, fils: 25 })));
    assert.ok(seen.every((text) => !/[A-Za-z]/.test(text)));
  });

  it('uses a fixed size on both lines and keeps the right anchor', () => {
    const values = { date: '', payee: '', amount: '777777777.77' };
    const layout = byField(layoutOf(values, false, { lang: 'ar', fields: { words1: { pt: 10 } } }));
    assert.equal(layout.words1.pt, 10);
    assert.equal(layout.words2.pt, 10);
    assert.equal(layout.words1.dir, 'rtl');
    assert.equal(layout.words2.dir, 'rtl');
  });

  it('prints an edited Arabic wording right to left too', () => {
    const layout = byField(layoutOf({ date: '', payee: '', amount: '20' }, false, { lang: 'ar', wordsFor: () => 'فقط عشرون درهماً فقط' }));
    assert.equal(layout.words1.text, 'فقط عشرون درهماً فقط');
    assert.equal(layout.words1.dir, 'rtl');
  });

  it('uses Arabic sample text on the test print and Arabic placeholders while editing', () => {
    const sample = byField(layoutOf({ date: '', payee: '', amount: '' }, true, { lang: 'ar' }));
    assert.equal(sample.payee.text, SAMPLE_PAYEE_AR);
    assert.equal(sample.payee.dir, undefined);
    assert.equal(sample.date.text, SAMPLE.date);
    assert.equal(sample.figures.text, '**12,345.50**');
    assert.equal(sample.words1.text + (sample.words2 ? ' ' + sample.words2.text : ''),
      'فقط اثنا عشر ألفاً وثلاثمائة وخمسة وأربعون درهماً وخمسون فلساً لا غير');
    assert.equal(sample.words1.dir, 'rtl');
    const ghosts = byField(layoutOf({ date: '', payee: '', amount: '' }, false, { lang: 'ar', editing: true }));
    assert.equal(ghosts.words1.text, GHOST_WORDS.ar[0]);
    assert.equal(ghosts.words2.text, GHOST_WORDS.ar[1]);
    assert.equal(ghosts.words1.ghost && ghosts.words2.ghost, true);
    assert.equal(ghosts.words2.dir, 'rtl');
    assert.equal(ghosts.payee.text, 'BENEFICIARY NAME');
  });
});

describe('field widths stored per template', () => {
  const longAmount = { date: '', payee: '', amount: '987654321.99' };

  it('a narrower stored width changes the fit and the split; the V1 width gives the old layout', () => {
    const v1 = byField(layoutOf(longAmount, false, { fields: { words1: { w: 96 }, words2: { w: 113 } } }));
    assert.deepEqual(v1, byField(layoutOf(longAmount)));
    const narrow = byField(layoutOf(longAmount, false, { fields: { words1: { w: 70 }, words2: { w: 80 } } }));
    assert.ok(narrow.words1.text.length < v1.words1.text.length, 'fewer words on line 1');
    assert.ok(measure(narrow.words1.text, narrow.words1.pt) <= 70);
    assert.equal(narrow.words1.text + ' ' + narrow.words2.text, v1.words1.text + ' ' + v1.words2.text);
    // A short payee box shrinks the text.
    const payee = { date: '', payee: 'Mohammed Abdullah Al Mansoori', amount: '' };
    assert.equal(byField(layoutOf(payee)).payee.pt, 11);
    assert.ok(byField(layoutOf(payee, false, { fields: { payee: { w: 40 } } })).payee.pt < 11);
  });

  it('ignores an invalid stored width (V1 width instead)', () => {
    for (const w of [0, 4.99, 210.01, NaN, '96', null]) {
      assert.deepEqual(byField(layoutOf(longAmount, false, { fields: { words1: { w } } })), byField(layoutOf(longAmount)), String(w));
    }
  });

  it('anchors Arabic words at x + the stored width', () => {
    const layout = byField(layoutOf(longAmount, false, { lang: 'ar', fields: { words1: { w: 80 }, words2: { w: 90 } } }));
    for (const [k, w] of [['words1', 80], ['words2', 90]]) {
      const f = DEFAULT_FIELDS[k];
      assert.equal(layout[k].widthMm, w, k);
      assert.ok(Math.abs(layout[k].rightMm - (f.x + w + SCAN_DX + NUDGE.x)) < 1e-9, k);
    }
    assert.ok(measure(layout.words1.text, layout.words1.pt) <= 80);
  });
});

describe('drawing the Arabic words', () => {
  // Just enough of the DOM for createCheque().
  function fakeDocument() {
    const make = (tag) => ({
      tag, children: [], style: { setProperty() {}, removeProperty() {} }, dataset: {}, classList: { add() {}, remove() {} },
      appendChild(child) {
        this.children.push(child);
        return child;
      },
      append(...kids) {
        this.children.push(...kids);
      },
      removeChild(child) {
        this.children.splice(this.children.indexOf(child), 1);
      },
      get firstChild() {
        return this.children[0] || null;
      }
    });
    return { make, documentElement: make('html'), createElement: make };
  }

  it('gives the words box the field width, right-to-left direction and right alignment', () => {
    const saved = globalThis.document;
    globalThis.document = fakeDocument();
    try {
      const sheetEl = document.createElement('div');
      const chequeEl = document.createElement('div');
      const cheque = createCheque({ sheetEl, chequeEl, root: document.documentElement });
      const opts = { fields: fieldsOf(), nudge: NUDGE, values: { date: '2026-12-08', payee: 'Layla', amount: '1500.50' }, measure,
        toggles: { date: true, payee: true, amount: true } };
      cheque.render({ ...opts, lang: 'ar' });
      const words1 = chequeEl.children.find((d) => d.dataset.field === 'words1');
      assert.equal(words1.dir, 'rtl');
      assert.equal(words1.lang, 'ar');
      assert.equal(words1.style.textAlign, 'right');
      assert.equal(words1.style.width, DEFAULT_FIELDS.words1.w + 'mm');
      assert.equal(words1.style.left, (DEFAULT_FIELDS.words1.x + SCAN_DX + NUDGE.x) + 'mm');
      assert.equal(words1.textContent, 'فقط ألف وخمسمائة درهم وخمسون فلساً لا غير');
      const payee = chequeEl.children.find((d) => d.dataset.field === 'payee');
      assert.equal(payee.dir, undefined);
      assert.equal(payee.style.width, undefined);
      cheque.render({ ...opts, lang: 'en' });
      for (const d of chequeEl.children) {
        assert.equal(d.dir, undefined);
        assert.equal(d.style.width, undefined);
        assert.equal(d.style.textAlign, undefined);
      }
    } finally {
      globalThis.document = saved;
    }
  });
});

describe('print sources', () => {
  it('the cheque engine takes the language as an option and never reads the page language', () => {
    const cheque = read('public/js/app/cheque.js');
    assert.doesNotMatch(cheque, /i18n|getLang|innerHTML|setAttribute\('style'/);
    // The print styles stay the same: direction and width are set on the Arabic words only.
    const print = read('public/css/print.css');
    assert.doesNotMatch(print, /\[dir|:dir\(|inline-start|inline-end|\brtl\b|\blang\b/);
    // The cheque sits and is sized by its template: page offset and size variables.
    for (const v of ['--cx', '--cy', '--cw', '--ch']) assert.ok(print.includes('var(' + v + ')'), v);
  });

  it('the cheque keeps physical positions and left-to-right text on screen', () => {
    const app = read('public/css/app.css');
    assert.match(app, /#cheque \{\s*position: absolute;\s*left: 0;/);
    assert.match(app, /\.cal \.cal__h \{\s*left: 0;/);
    const base = read('public/css/base.css');
    assert.match(base, /\.preview,\s*#sheet,\s*#cheque \{\s*direction: ltr;/);
    assert.match(read('public/app.html'), /<div class="preview" id="preview" dir="ltr">/);
  });
});
