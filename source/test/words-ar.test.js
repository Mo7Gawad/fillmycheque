/*
 * fillmycheque - tests: amount in Arabic words (dirhams and fils, formal Arabic number grammar)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { MAX_DIRHAMS, amountWordsAr } from '../public/js/app/words-ar.js';
import { amountWords, amountWordsFor, parseAmount, wordsLang } from '../public/js/app/words.js';

// Amount as typed -> the words between "فقط" and "لا غير".
const EXPECTED = {
  // Fils only
  '0.01': 'فلس واحد',
  '0.02': 'فلسان',
  '0.03': 'ثلاثة فلوس',
  '0.10': 'عشرة فلوس',
  '0.11': 'أحد عشر فلساً',
  '0.5': 'خمسون فلساً',
  '0.99': 'تسعة وتسعون فلساً',
  // One and two: the noun alone (درهم واحد, درهمان)
  1: 'درهم واحد',
  2: 'درهمان',
  // 3 to 10: plural genitive, the number in the form used with a masculine noun
  3: 'ثلاثة دراهم',
  4: 'أربعة دراهم',
  5: 'خمسة دراهم',
  8: 'ثمانية دراهم',
  10: 'عشرة دراهم',
  // 11 to 99: singular accusative
  11: 'أحد عشر درهماً',
  12: 'اثنا عشر درهماً',
  13: 'ثلاثة عشر درهماً',
  19: 'تسعة عشر درهماً',
  20: 'عشرون درهماً',
  21: 'واحد وعشرون درهماً',
  22: 'اثنان وعشرون درهماً',
  35: 'خمسة وثلاثون درهماً',
  99: 'تسعة وتسعون درهماً',
  // Hundreds: singular genitive after a round hundred
  100: 'مائة درهم',
  101: 'مائة وواحد درهم',
  102: 'مائة واثنان درهم',
  103: 'مائة وثلاثة دراهم',
  110: 'مائة وعشرة دراهم',
  111: 'مائة وأحد عشر درهماً',
  200: 'مائتا درهم',
  201: 'مائتان وواحد درهم',
  302: 'ثلاثمائة واثنان درهم',
  250: 'مائتان وخمسون درهماً',
  300: 'ثلاثمائة درهم',
  600: 'ستمائة درهم',
  800: 'ثمانمائة درهم',
  999: 'تسعمائة وتسعة وتسعون درهماً',
  // Thousands: ألف, ألفان (ألفا before the noun), آلاف, ألفاً
  1000: 'ألف درهم',
  1001: 'ألف وواحد درهم',
  1002: 'ألف واثنان درهم',
  1101: 'ألف ومائة وواحد درهم',
  1010: 'ألف وعشرة دراهم',
  1100: 'ألف ومائة درهم',
  1500: 'ألف وخمسمائة درهم',
  2000: 'ألفا درهم',
  2001: 'ألفان وواحد درهم',
  2500: 'ألفان وخمسمائة درهم',
  3000: 'ثلاثة آلاف درهم',
  3001: 'ثلاثة آلاف وواحد درهم',
  3500: 'ثلاثة آلاف وخمسمائة درهم',
  10000: 'عشرة آلاف درهم',
  11000: 'أحد عشر ألف درهم',
  11500: 'أحد عشر ألفاً وخمسمائة درهم',
  12002: 'اثنا عشر ألفاً واثنان درهم',
  12345: 'اثنا عشر ألفاً وثلاثمائة وخمسة وأربعون درهماً',
  20000: 'عشرون ألف درهم',
  99999: 'تسعة وتسعون ألفاً وتسعمائة وتسعة وتسعون درهماً',
  100000: 'مائة ألف درهم',
  101000: 'مائة وواحد ألف درهم',
  102000: 'مائة واثنان ألف درهم',
  200000: 'مائتا ألف درهم',
  250000: 'مائتان وخمسون ألف درهم',
  300000: 'ثلاثمائة ألف درهم',
  302000: 'ثلاثمائة واثنان ألف درهم',
  999000: 'تسعمائة وتسعة وتسعون ألف درهم',
  // Millions: مليون, مليونان (مليونا before the noun), ملايين, مليوناً
  1000000: 'مليون درهم',
  1000001: 'مليون وواحد درهم',
  1001000: 'مليون وألف درهم',
  1002000: 'مليون وألفا درهم',
  1200000: 'مليون ومائتا ألف درهم',
  2000000: 'مليونا درهم',
  2000002: 'مليونان واثنان درهم',
  2500000: 'مليونان وخمسمائة ألف درهم',
  3000000: 'ثلاثة ملايين درهم',
  15000000: 'خمسة عشر مليون درهم',
  15000020: 'خمسة عشر مليوناً وعشرون درهماً',
  101000000: 'مائة وواحد مليون درهم',
  3000101: 'ثلاثة ملايين ومائة وواحد درهم',
  // Billions: مليار, ملياران, مليارات, ملياراً
  1000000000: 'مليار درهم',
  2000000000: 'مليارا درهم',
  7000000000: 'سبعة مليارات درهم',
  101000000000: 'مائة وواحد مليار درهم',
  // Dirhams and fils, joined with و
  // One dirham with fils is the bare noun, so "واحد وخمسون" is never read as 51 fils
  '1.01': 'درهم وفلس واحد',
  '1.02': 'درهم وفلسان',
  '1.21': 'درهم وواحد وعشرون فلساً',
  '1.50': 'درهم وخمسون فلساً',
  '2.02': 'درهمان وفلسان',
  '3.03': 'ثلاثة دراهم وثلاثة فلوس',
  '11.11': 'أحد عشر درهماً وأحد عشر فلساً',
  '101.50': 'مائة وواحد درهم وخمسون فلساً',
  '1001.01': 'ألف وواحد درهم وفلس واحد',
  '100.50': 'مائة درهم وخمسون فلساً',
  '1500.50': 'ألف وخمسمائة درهم وخمسون فلساً',
  '2500.75': 'ألفان وخمسمائة درهم وخمسة وسبعون فلساً',
  '1000000.99': 'مليون درهم وتسعة وتسعون فلساً',
  '1,234,567.89': 'مليون ومائتان وأربعة وثلاثون ألفاً وخمسمائة وسبعة وستون درهماً وتسعة وثمانون فلساً',
  '999999999999.99': 'تسعمائة وتسعة وتسعون ملياراً وتسعمائة وتسعة وتسعون مليوناً وتسعمائة وتسعة وتسعون ألفاً ' +
    'وتسعمائة وتسعة وتسعون درهماً وتسعة وتسعون فلساً'
};

const words = (amount) => {
  const a = parseAmount(String(amount));
  assert.ok(a, String(amount));
  return amountWordsAr(a);
};

describe('amount in Arabic words', () => {
  it('has at least 60 checked amounts', () => {
    assert.ok(Object.keys(EXPECTED).length >= 60);
  });

  for (const [amount, expected] of Object.entries(EXPECTED)) {
    it(amount, () => {
      assert.equal(words(amount), 'فقط ' + expected + ' لا غير');
    });
  }

  it('reads the standard cheque wording', () => {
    assert.equal(words('1500.50'), 'فقط ألف وخمسمائة درهم وخمسون فلساً لا غير');
  });

  it('supports the same largest amount as the English words', () => {
    assert.equal(MAX_DIRHAMS, 999999999999);
    const a = { dh: MAX_DIRHAMS, fils: 99 };
    assert.match(amountWords(a), /^Nine Hundred and Ninety-Nine Billion /);
    assert.match(amountWordsAr(a), /^فقط تسعمائة وتسعة وتسعون ملياراً /);
  });

  it('is well formed for every amount up to 3000 and a spread of large ones', () => {
    const amounts = [];
    for (let dh = 0; dh <= 3000; dh++) amounts.push({ dh, fils: dh % 100 });
    for (let dh = 3001; dh < MAX_DIRHAMS; dh = Math.floor(dh * 1.37) + 11) amounts.push({ dh, fils: (dh * 7) % 100 });
    for (const a of amounts) {
      if (!a.dh && !a.fils) continue;
      const text = amountWordsAr(a);
      const where = a.dh + '.' + a.fils;
      assert.match(text, /^فقط \S/, where);
      assert.match(text, /\S لا غير$/, where);
      // Arabic letters, spaces and tanween only: no digits, no Latin, no undefined part.
      assert.match(text, /^[ء-ً ]+$/, where);
      assert.doesNotMatch(text, /undefined|  |و و| و$|مئة/, where);
      assert.equal(text.includes('فلس') || text.includes('فلوس') || text.includes('فلسان'), a.fils > 0, where);
      assert.equal(/درهم|دراهم/.test(text), a.dh > 0, where);
    }
  });

  it('names the count before a single noun when an amount ends in 1 or 2 after a larger part', () => {
    for (const dh of [101, 102, 1001, 1002, 2001, 1000001, 101000, 102000000]) {
      const text = amountWordsAr({ dh, fils: 0 });
      assert.match(text, / و(واحد|اثنان) /, String(dh));
      assert.equal(text.match(/درهم/g).length, 1, String(dh));
    }
  });

  it('gives no words for zero', () => {
    assert.equal(amountWordsAr({ dh: 0, fils: 0 }), '');
  });

  it('writes the hundreds as مائة everywhere', () => {
    for (let h = 1; h <= 9; h++) assert.match(amountWordsAr({ dh: h * 100, fils: 0 }), /مائ/);
  });
});

describe('words in the language of the page', () => {
  it('uses Arabic words for Arabic (and earlier Arabic codes) and English otherwise', () => {
    const a = parseAmount('1500.50');
    assert.equal(amountWordsFor(a, 'ar'), 'فقط ألف وخمسمائة درهم وخمسون فلساً لا غير');
    assert.equal(amountWordsFor(a, 'ar-AE'), amountWordsFor(a, 'ar'));
    for (const lang of ['en', undefined, null, 'fr']) {
      assert.equal(amountWordsFor(a, lang), 'One Thousand Five Hundred Dirhams and Fifty Fils Only');
    }
    assert.equal(wordsLang('ar-EG'), 'ar');
    assert.equal(wordsLang(undefined), 'en');
  });
});
