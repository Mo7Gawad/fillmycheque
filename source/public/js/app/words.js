/*
 * fillmycheque - amount to words (as the offline tool) and the "Edit amount in words" control
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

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
 * The key an edited wording is tied to: the amount text without commas.
 * @param {string} amountText
 * @returns {string}
 */
export function amountKey(amountText) {
  return (amountText || '').replace(/,/g, '').trim();
}

/**
 * True when an edited wording applies to the amount typed now.
 * @param {{ amount: string, text: string }|null} custom
 * @param {string} amountText
 * @returns {boolean}
 */
export function customActive(custom, amountText) {
  const key = amountKey(amountText);
  return !!(custom && custom.text && custom.amount === key && parseAmount(key));
}

/**
 * The wording that goes on the cheque: the edited one while it applies,
 * otherwise the automatic words.
 * @param {{ amount: string, text: string }|null} custom
 * @param {string} amountText
 * @param {{ dh: number, fils: number }} a
 * @returns {string}
 */
export function effectiveWords(custom, amountText, a) {
  return customActive(custom, amountText) ? custom.text : amountWords(a);
}

function readCustom(storage) {
  try {
    const value = JSON.parse(storage.getItem(CUSTOM_WORDS_KEY) || 'null');
    return value && typeof value.text === 'string' && typeof value.amount === 'string' ? value : null;
  } catch {
    return null;
  }
}

/**
 * Wires the "Edit amount in words" tick, text box, ✓ button and note, with
 * the offline tool's behaviour: the edited wording is kept only while the
 * amount stays the same, Enter applies, unsaved edits are highlighted.
 * @param {{ amountInput: HTMLInputElement, tick: HTMLInputElement, box: HTMLElement, input: HTMLInputElement,
 *   ok: HTMLButtonElement, note: HTMLElement, onChange: () => void, storage?: Storage }} els
 * @returns {{ words: (a: object) => string, isActive: () => boolean, isDirty: () => boolean,
 *   amountChanged: () => void, sync: (note?: string) => void, clear: () => void }}
 */
export function createWordsEditor(els) {
  const storage = els.storage || window.localStorage;
  let custom = readCustom(storage);

  const active = () => customActive(custom, els.amountInput.value);
  const current = (a) => effectiveWords(custom, els.amountInput.value, a);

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

  function sync(note) {
    const a = parseAmount(els.amountInput.value);
    const on = els.tick.checked;
    els.box.hidden = !on;
    if (on) {
      els.input.value = a ? current(a) : '';
      els.input.disabled = !a;
    }
    dirty();
    els.note.className = 'wnote' + (note ? ' warn' : '');
    els.note.textContent = note || (on
      ? (a ? 'Type your wording, then click ✓ (or press Enter) to put it on the cheque.' : 'Enter a valid amount first.')
      : '');
  }

  function apply() {
    const a = parseAmount(els.amountInput.value);
    const text = els.input.value.replace(/\s+/g, ' ').trim();
    if (!a) return;
    // The ✓ button disables itself once applied; keep keyboard focus nearby.
    const fromOk = typeof document !== 'undefined' && document.activeElement === els.ok;
    if (!text || text === amountWords(a)) forget();
    else {
      custom = { amount: amountKey(els.amountInput.value), text };
      storage.setItem(CUSTOM_WORDS_KEY, JSON.stringify(custom));
    }
    els.onChange();
    sync(active() ? 'Applied – the cheque now uses your wording.' : 'Back to the automatic wording.');
    els.note.className = 'wnote';
    if (fromOk) els.input.focus();
  }

  els.input.addEventListener('input', dirty);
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

  // A wording saved for another amount is dropped on load (as the offline tool).
  if (active()) els.tick.checked = true;
  else {
    els.tick.checked = false;
    forget();
  }

  return {
    words: current,
    isActive: active,
    isDirty: dirty,
    /** Call on every amount input, after the cheque was redrawn. */
    amountChanged() {
      if (custom && custom.amount !== amountKey(els.amountInput.value)) {
        forget();
        els.onChange();
        if (els.tick.checked) {
          sync('Amount changed – the words went back to automatic. Edit again if needed.');
          return;
        }
      }
      if (els.tick.checked && !dirty()) sync();
    },
    sync,
    /** Forgets the edited wording (used on log out). */
    clear() {
      forget();
    }
  };
}
