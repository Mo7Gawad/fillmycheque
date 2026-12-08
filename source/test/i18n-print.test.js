/*
 * fillmycheque - print parity: the cheque prints the same in every interface language
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, describe, it } from 'node:test';
import { computeLayout, DEFAULT_FIELDS, SAMPLE } from '../public/js/app/cheque.js';
import { amountWords, parseAmount } from '../public/js/app/words.js';
import { useLang } from '../public/js/lib/i18n.js';
import { LANGS } from '../public/js/shared/langs.js';

const read = (rel) => readFileSync(new URL('../' + rel, import.meta.url), 'utf8');

// Width of text in mm without a canvas: fixed per character, the same for every language.
const measure = (text, pt) => [...String(text)].length * pt * 0.18;

function layoutOf(values, sample = false) {
  const fields = Object.fromEntries(Object.entries(DEFAULT_FIELDS).map(([k, f]) => [k, { x: f.x, y: f.y, pt: f.pt }]));
  return computeLayout({
    sample, fields, nudge: { x: 0.5, y: -1 }, values, measure,
    toggles: { date: true, payee: true, amount: true }
  });
}

after(() => useLang('en'));

describe('print parity', () => {
  it('lays out the cheque the same in every language', async () => {
    const cases = [
      [{ date: '2026-12-08', payee: 'Layla Noor', amount: '1500.50' }, false],
      [{ date: '2026-01-31', payee: 'شركة النور للتجارة', amount: '987654.05' }, false],
      [{ date: '', payee: '', amount: '' }, true]
    ];
    await useLang('en');
    const english = cases.map(([values, sample]) => JSON.stringify(layoutOf(values, sample)));
    for (const lang of LANGS) {
      await useLang(lang, Object.freeze({}));
      cases.forEach(([values, sample], i) => assert.equal(JSON.stringify(layoutOf(values, sample)), english[i], lang));
      assert.equal(amountWords(parseAmount('1500.50')), 'One Thousand Five Hundred Dirhams and Fifty Fils Only');
      assert.equal(SAMPLE.payee, 'SAMPLE BENEFICIARY NAME');
    }
  });

  it('the cheque engine and print styles do not depend on the language', () => {
    const cheque = read('public/js/app/cheque.js');
    assert.doesNotMatch(cheque, /i18n|getLang|isRtl|\bdir\b/);
    const print = read('public/css/print.css');
    assert.doesNotMatch(print, /\[dir|:dir\(|inline-start|inline-end|\brtl\b|\blang\b/);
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
