/*
 * fillmycheque - amount to words (English as the offline tool, or Arabic) and the "Edit amount in words" control
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { t } from '../lib/i18n.js';
import { isRtl } from '../shared/langs.js';
import { amountWordsAr } from './words-ar.js';

/** localStorage key of the edited wording for the current amount. */
export const CUSTOM_WORDS_KEY = 'fmc.customWords.v1';

export const ONES = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve',
  'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
export const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

/**
 * Words for 1 to 999 ("One Hundred and Five", "Forty-Two").
 * @param {number} n integer in [0, 999]
 * @returns {string}
 */
export function under1000(n) {
  const out = [];
  if (n >= 100) {
    out.push(ONES[Math.floor(n / 100)] + ' Hundred');
    n %= 100;
    if (n) out.push('and');
  }
  if (n >= 20) out.push(TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : ''));
  else if (n > 0) out.push(ONES[n]);
  return out.join(' ');
}

/**
 * Words for a whole number (billions, millions, thousands, and the rest).
 * @param {number} n non-negative integer
 * @returns {string}
 */
export function toWords(n) {
  if (n === 0) return 'Zero';
  const parts = [];
  for (const [v, name] of [[1e9, 'Billion'], [1e6, 'Million'], [1e3, 'Thousand']]) {
    if (n >= v) {
      parts.push(under1000(Math.floor(n / v)) + ' ' + name);
      n %= v;
    }
  }
  if (n > 0) {
    if (parts.length && n < 100) parts.push('and');
    parts.push(under1000(n));
  }
  return parts.join(' ');
}

/**
 * Reads an amount such as "1,500.50". Commas are ignored; at most two
 * decimals; zero is refused.
 * @param {string} s
 * @returns {{ dh: number, fils: number }|null}
 */
export function parseAmount(s) {
  s = (s || '').replace(/,/g, '').trim();
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const [d, f = ''] = s.split('.');
  const a = { dh: parseInt(d, 10), fils: parseInt((f + '00').slice(0, 2), 10) };
  return (a.dh === 0 && a.fils === 0) ? null : a;
}

/**
 * The amount in words: "One Thousand Five Hundred Dirhams and Fifty Fils Only".
 * @param {{ dh: number, fils: number }} a
 * @returns {string}
 */
export function amountWords(a) {
  let w = a.dh ? toWords(a.dh) + (a.dh === 1 ? ' Dirham' : ' Dirhams') : '';
  if (a.fils) w += (w ? ' and ' : '') + toWords(a.fils) + ' Fils';
  return w + ' Only';
}

/**
 * The language the amount is written in on the cheque: Arabic words when
 * the page is in Arabic, otherwise English.
 * @param {string} [lang] interface language
 * @returns {'en'|'ar'}
 */
export function wordsLang(lang) {
  return isRtl(lang) ? 'ar' : 'en';
}

/**
 * The amount in words in the language of the page (English unless Arabic).
 * @param {{ dh: number, fils: number }} a
 * @param {string} [lang] interface language
 * @returns {string}
 */
export function amountWordsFor(a, lang) {
  return wordsLang(lang) === 'ar' ? amountWordsAr(a) : amountWords(a);
}

/**
 * The key an edited wording is tied to: the amount text without commas.
 * @param {string} amountText
 * @returns {string}
 */
export function amountKey(amountText) {
  return (amountText || '').replace(/,/g, '').trim();
}

/**
 * True when an edited wording applies to the amount typed now, in the
 * language of the page. A wording saved without a language (before Arabic
 * words existed) is English.
 * @param {{ amount: string, text: string, lang?: string }|null} custom
 * @param {string} amountText
 * @param {string} [lang] interface language
 * @returns {boolean}
 */
export function customActive(custom, amountText, lang) {
  const key = amountKey(amountText);
  return !!(custom && custom.text && custom.amount === key && parseAmount(key) &&
    wordsLang(custom.lang) === wordsLang(lang));
}

/**
 * The wording that goes on the cheque: the edited one while it applies,
 * otherwise the automatic words in the language of the page.
 * @param {{ amount: string, text: string, lang?: string }|null} custom
 * @param {string} amountText
 * @param {{ dh: number, fils: number }} a
 * @param {string} [lang] interface language
 * @returns {string}
 */
export function effectiveWords(custom, amountText, a, lang) {
  return customActive(custom, amountText, lang) ? custom.text : amountWordsFor(a, lang);
}

function readCustom(storage) {
  try {
    const value = JSON.parse(storage.getItem(CUSTOM_WORDS_KEY) || 'null');
    if (!value || typeof value.text !== 'string' || typeof value.amount !== 'string') return null;
    return { amount: value.amount, text: value.text, lang: wordsLang(value.lang) };
  } catch {
    return null;
  }
}

/**
 * Wires the "Edit amount in words" tick, text box, ✓ button and note, with
 * the offline tool's behaviour: the edited wording is kept only while the
 * amount stays the same and applies only in its own language, Enter
 * applies, unsaved edits are highlighted. The text box reads right to left
 * for Arabic words.
 * @param {{ amountInput: HTMLInputElement, tick: HTMLInputElement, box: HTMLElement, input: HTMLInputElement,
 *   ok: HTMLButtonElement, note: HTMLElement, onChange: () => void, storage?: Storage, getLang?: () => string }} els
 * @returns {{ words: (a: object) => string, lang: () => string, isActive: () => boolean, isDirty: () => boolean,
 *   amountChanged: () => void, langChanged: () => void, sync: (note?: string) => void, clear: () => void }}
 */
export function createWordsEditor(els) {
  const storage = els.storage || window.localStorage;
  const lang = () => wordsLang(els.getLang ? els.getLang() : 'en');
  let custom = readCustom(storage);
  // Typed in the text box since the last sync or apply.
  let typed = false;

  const active = () => customActive(custom, els.amountInput.value, lang());
  const current = (a) => effectiveWords(custom, els.amountInput.value, a, lang());

  function forget() {
    custom = null;
    storage.removeItem(CUSTOM_WORDS_KEY);
  }

  function dirty() {
    const a = parseAmount(els.amountInput.value);
    const isDirty = els.tick.checked && !!a && els.input.value.trim() !== current(a);
    els.input.classList.toggle('dirty', isDirty);
    els.ok.disabled = !isDirty;
    return isDirty;
  }

  function direction() {
    els.input.lang = lang();
    els.input.dir = lang() === 'ar' ? 'rtl' : 'ltr';
  }

  function sync(note) {
    const a = parseAmount(els.amountInput.value);
    const on = els.tick.checked;
    els.box.hidden = !on;
    direction();
    typed = false;
    if (on) {
      els.input.value = a ? current(a) : '';
      els.input.disabled = !a;
    }
    dirty();
    els.note.className = 'wnote' + (note ? ' warn' : '');
    els.note.textContent = note || (on
      ? (a ? t('app.words.typeHint') : t('app.words.needAmount'))
      : '');
  }

  function apply() {
    const a = parseAmount(els.amountInput.value);
    const text = els.input.value.replace(/\s+/g, ' ').trim();
    if (!a) return;
    // The ✓ button disables itself once applied; keep keyboard focus nearby.
    const fromOk = typeof document !== 'undefined' && document.activeElement === els.ok;
    if (!text || text === amountWordsFor(a, lang())) forget();
    else {
      custom = { amount: amountKey(els.amountInput.value), text, lang: lang() };
      storage.setItem(CUSTOM_WORDS_KEY, JSON.stringify(custom));
    }
    els.onChange();
    sync(active() ? t('app.words.applied') : t('app.words.automatic'));
    els.note.className = 'wnote';
    if (fromOk) els.input.focus();
  }

  els.input.addEventListener('input', () => {
    typed = true;
    dirty();
  });
  els.input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      if (dirty()) apply();
    }
  });
  els.ok.addEventListener('click', apply);
  els.tick.addEventListener('change', () => {
    if (!els.tick.checked && custom) {
      forget();
      els.onChange();
    }
    sync();
  });

  // A wording saved for another amount is dropped on load (as the offline
  // tool); one for the same amount in the other language is kept for it.
  els.tick.checked = active();
  if (custom && custom.amount !== amountKey(els.amountInput.value)) forget();

  return {
    words: current,
    /** Language of the words on the cheque: 'en' or 'ar'. */
    lang,
    isActive: active,
    isDirty: dirty,
    /** Call on every amount input, after the cheque was redrawn. */
    amountChanged() {
      if (custom && custom.amount !== amountKey(els.amountInput.value)) {
        forget();
        els.onChange();
        if (els.tick.checked) {
          sync(t('app.words.reset'));
          return;
        }
      }
      if (els.tick.checked && !dirty()) sync();
    },
    /**
     * Call after the page language changed. An edited wording applies only
     * in its own language and stays saved for it; unsaved typing is kept.
     */
    langChanged() {
      if (custom) {
        if (active()) els.tick.checked = true;
        els.onChange();
      }
      if (!els.tick.checked) return;
      if (typed) {
        direction();
        dirty();
        els.note.className = 'wnote warn';
        els.note.textContent = t('app.words.langKept');
        return;
      }
      sync(custom && custom.amount === amountKey(els.amountInput.value) && !active() ? t('app.words.langReset') : undefined);
    },
    sync,
    /** Forgets the edited wording (used on log out). */
    clear() {
      forget();
    }
  };
}
