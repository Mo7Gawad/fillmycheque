/*
 * fillmycheque - interface languages (used by the browser and the server)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

/** Every supported language, in the order the switcher lists them. */
export const LANGS = Object.freeze(['en', 'ar']);

/**
 * Codes of earlier versions that are still read (stored in accounts, the
 * browser or the language cookie) and mean the language they map to.
 */
export const LEGACY_LANGS = Object.freeze({ 'ar-AE': 'ar', 'ar-EG': 'ar' });

/** The language used when nothing else is known. */
export const DEFAULT_LANG = 'en';

/** Name of each language in its own language (never translated). */
export const NATIVE_NAMES = Object.freeze({
  en: 'English',
  ar: 'العربية'
});

/** Plural categories each language must provide for counted texts. */
export const PLURAL_CATEGORIES = Object.freeze({
  en: Object.freeze(['one', 'other']),
  ar: Object.freeze(['zero', 'one', 'two', 'few', 'many', 'other'])
});

/**
 * Whether a value is one of the supported language codes (exact match).
 * @param {unknown} value
 * @returns {boolean}
 */
export function isLang(value) {
  return typeof value === 'string' && LANGS.includes(value);
}

/**
 * A stored or received language as a supported code: supported codes as
 * they are, codes of earlier versions (ar-AE, ar-EG) as the language they
 * map to, anything else null.
 * @param {unknown} value
 * @returns {string|null}
 */
export function normaliseLang(value) {
  if (isLang(value)) return value;
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(LEGACY_LANGS, value) ? LEGACY_LANGS[value] : null;
}

/**
 * Whether a language is written right to left.
 * @param {string} lang
 * @returns {boolean}
 */
export function isRtl(lang) {
  return typeof lang === 'string' && /^ar(-|$)/.test(lang);
}

/**
 * Picks the best supported language for a list of browser languages, in
 * the browser's order: any Arabic (ar, ar-AE, ar-EG, ...) as ar, any
 * English as en. The first match wins; no match gives English.
 * @param {readonly string[]|string|null|undefined} list e.g. navigator.languages
 * @returns {string}
 */
export function bestMatch(list) {
  const items = Array.isArray(list) ? list : typeof list === 'string' ? [list] : [];
  for (const item of items) {
    const tag = String(item || '').trim().toLowerCase().replace(/_/g, '-');
    if (tag === 'ar' || tag.startsWith('ar-')) return 'ar';
    if (tag === 'en' || tag.startsWith('en-')) return 'en';
  }
  return DEFAULT_LANG;
}

/**
 * Plural category of a count, with the built-in rules when present and a
 * fixed fallback otherwise (same results for these languages).
 * @param {string} lang
 * @param {number} count
 * @returns {string}
 */
export function pluralCategory(lang, count) {
  const n = Math.abs(Number(count));
  try {
    return new Intl.PluralRules(isLang(lang) ? lang : DEFAULT_LANG).select(n);
  } catch {
    if (!isRtl(lang)) return n === 1 ? 'one' : 'other';
    if (!Number.isInteger(n)) return 'other';
    const mod = n % 100;
    if (n === 0) return 'zero';
    if (n === 1) return 'one';
    if (n === 2) return 'two';
    if (mod >= 3 && mod <= 10) return 'few';
    if (mod >= 11 && mod <= 99) return 'many';
    return 'other';
  }
}

/**
 * Turns Arabic-Indic and Eastern Arabic-Indic digits (and the Arabic
 * decimal and thousands marks) into Western ones, so a number typed on an
 * Arabic keyboard reads the same as one typed in English.
 * @param {string} text
 * @returns {string}
 */
export function toWesternDigits(text) {
  return String(text)
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0))
    .replace(/\u066B/g, '.')
    .replace(/\u066C/g, ',');
}
