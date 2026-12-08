/*
 * fillmycheque - amount in Arabic words (UAE dirhams and fils, formal Modern Standard Arabic)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

/*
 * Wording as on UAE cheques: "فقط ألف وخمسمائة درهم وخمسون فلساً لا غير".
 * Hundreds are written مائة (as UAE banks do), never مئة. درهم and فلس are
 * both masculine, so 3 to 10 take the feminine form of the number (ثلاثة
 * دراهم). The counted noun follows the last part of the number:
 *   1 and 2      درهم واحد, درهمان; after a larger part the count is named
 *                and the noun follows once, as UAE banks write it:
 *                مائة وواحد درهم, ألف واثنان درهم
 *   3 to 10      plural genitive: ثلاثة دراهم
 *   11 to 99     singular accusative: أحد عشر درهماً
 *   round 100s   singular genitive: مائة درهم, مائتا درهم
 * The same rules give ألف/ألفان/آلاف/ألفاً, مليون/مليونان/ملايين/مليوناً
 * and مليار/ملياران/مليارات/ملياراً. A dual or a number directly followed
 * by the noun it counts takes the construct form: ألفا درهم, مائتا ألف,
 * أحد عشر ألف درهم. Parts are joined with "و".
 */

/** Largest whole number of dirhams with correct words (as the English words). */
export const MAX_DIRHAMS = 999999999999;

// Forms of a counted noun.
const DIRHAM = Object.freeze({ one: 'درهم واحد', sing: 'درهم', dual: 'درهمان', dualC: 'درهمان', plural: 'دراهم', acc: 'درهماً' });
const FILS = Object.freeze({ one: 'فلس واحد', sing: 'فلس', dual: 'فلسان', dualC: 'فلسان', plural: 'فلوس', acc: 'فلساً' });
const SCALES = Object.freeze([
  [1e9, Object.freeze({ one: 'مليار', sing: 'مليار', dual: 'ملياران', dualC: 'مليارا', plural: 'مليارات', acc: 'ملياراً' })],
  [1e6, Object.freeze({ one: 'مليون', sing: 'مليون', dual: 'مليونان', dualC: 'مليونا', plural: 'ملايين', acc: 'مليوناً' })],
  [1e3, Object.freeze({ one: 'ألف', sing: 'ألف', dual: 'ألفان', dualC: 'ألفا', plural: 'آلاف', acc: 'ألفاً' })]
]);

// 3 to 10 in the form used with a masculine noun.
const UNITS = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة', 'عشرة'];
const TEENS = ['', 'أحد عشر', 'اثنا عشر', 'ثلاثة عشر', 'أربعة عشر', 'خمسة عشر', 'ستة عشر', 'سبعة عشر', 'ثمانية عشر', 'تسعة عشر'];
const TENS = ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
const HUNDREDS = ['', 'مائة', 'مائتان', 'ثلاثمائة', 'أربعمائة', 'خمسمائة', 'ستمائة', 'سبعمائة', 'ثمانمائة', 'تسعمائة'];

const AND = ' و';

/** 3 to 99 (never 1 or 2 on their own). */
function belowHundred(n) {
  if (n <= 10) return UNITS[n];
  if (n < 20) return TEENS[n - 10];
  const unit = n % 10;
  return unit ? UNITS[unit] + AND + TENS[Math.floor(n / 10)] : TENS[n / 10];
}

/**
 * The number words of n (n >= 3 and n % 100 not 1 or 2), without the noun.
 * `construct`: the last part is directly followed by the counted noun.
 */
function cardinal(n, construct) {
  const parts = [];
  for (const [value, scale] of SCALES) {
    // The largest scale takes the whole count (beyond the maximum: "ألف مليار").
    const count = value === SCALES[0][0] ? Math.floor(n / value) : Math.floor(n / value) % 1000;
    if (count) parts.push(counted(count, scale, construct && n % value === 0));
  }
  const rest = n % 1000;
  if (rest) {
    const h = Math.floor(rest / 100);
    const r = rest % 100;
    if (h) parts.push(h === 2 && construct && !r ? 'مائتا' : HUNDREDS[h]);
    if (r) parts.push(belowHundred(r));
  }
  return parts.join(AND);
}

/**
 * n of a counted noun, with the noun in the right form (n >= 1).
 * `construct`: the phrase is directly followed by another noun it counts
 * (only scale words are): ألفا درهم, أحد عشر ألف درهم.
 * @param {number} n
 * @param {{ one: string, sing: string, dual: string, dualC: string, plural: string, acc: string }} noun
 * @param {boolean} [construct]
 * @returns {string}
 */
function counted(n, noun, construct = false) {
  if (n === 1) return noun.one;
  if (n === 2) return construct ? noun.dualC : noun.dual;
  const r = n % 100;
  // 101, 1002 ...: "مائة وواحد درهم", "ألف واثنان درهم".
  if (r === 1 || r === 2) return cardinal(n - r, false) + AND + UNITS[r] + ' ' + noun.sing;
  if (r === 0) return cardinal(n, true) + ' ' + noun.sing;
  if (r <= 10) return cardinal(n, false) + ' ' + noun.plural;
  return cardinal(n, false) + ' ' + (construct ? noun.sing : noun.acc);
}

/**
 * The amount in Arabic words, e.g. { dh: 1500, fils: 50 } gives
 * "فقط ألف وخمسمائة درهم وخمسون فلساً لا غير". The fils part is left out
 * when it is zero; an amount under one dirham has the fils part only. One
 * dirham followed by fils is the bare noun ("درهم وخمسون فلساً"), so that
 * "واحد وخمسون" cannot be read as 51 fils. Zero gives an empty string.
 * @param {{ dh: number, fils: number }} a
 * @returns {string}
 */
export function amountWordsAr(a) {
  if (!a.dh && !a.fils) return '';
  const parts = [];
  if (a.dh === 1 && a.fils) parts.push(DIRHAM.sing);
  else if (a.dh) parts.push(counted(a.dh, DIRHAM));
  if (a.fils) parts.push(counted(a.fils, FILS));
  return 'فقط ' + parts.join(AND) + ' لا غير';
}
