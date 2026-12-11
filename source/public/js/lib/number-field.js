/*
 * fillmycheque - text field for numbers that always shows Western digits
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { toWesternDigits } from '../shared/langs.js';

/**
 * Keeps only what a decimal number can hold, with Arabic-Indic digits and
 * the Arabic decimal mark turned into Western ones ("١٢٫٥" is "12.5").
 * @param {string} text
 * @returns {string}
 */
export function cleanNumberText(text) {
  return toWesternDigits(String(text ?? '')).replace(/[^0-9.-]/g, '');
}

/**
 * Makes an input a number field that shows Western digits in every
 * language. A browser number input shows the browser's own digits (٠-٩ in
 * an Arabic browser), so this is a text input with a decimal keypad:
 * typed digits are made Western before other input listeners run, and
 * ArrowUp / ArrowDown step by the `step` attribute within `min` / `max`.
 * Call it before adding other listeners.
 * @param {HTMLInputElement} input
 * @returns {HTMLInputElement} input
 */
export function numberField(input) {
  input.type = 'text';
  input.inputMode = 'decimal';
  input.setAttribute('dir', 'ltr');
  input.setAttribute('autocomplete', 'off');
  input.setAttribute('spellcheck', 'false');

  input.addEventListener('input', () => {
    const clean = cleanNumberText(input.value);
    if (clean === input.value) return;
    const caret = input.selectionStart;
    const removed = input.value.length - clean.length;
    input.value = clean;
    if (typeof caret === 'number') {
      const at = Math.max(0, caret - removed);
      input.setSelectionRange(at, at);
    }
  }, { capture: true });

  input.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    if (input.readOnly || input.disabled) return;
    event.preventDefault();
    stepNumber(input, event.key === 'ArrowUp' ? 1 : -1);
  });
  return input;
}

/**
 * Moves a number field one `step` up (dir 1) or down (dir -1), kept within
 * `min` / `max`, and fires input and change like typing would. An empty
 * field starts from its placeholder when that is a number (the size in use
 * for an automatic text size), otherwise from 0. Does nothing while the
 * field is read-only or disabled.
 * @param {HTMLInputElement} input
 * @param {1|-1} dir
 * @returns {boolean} true when the value was changed
 */
export function stepNumber(input, dir) {
  if (input.readOnly || input.disabled) return false;
  const step = Number(input.getAttribute('step')) || 1;
  const decimals = (String(step).split('.')[1] || '').length;
  const typed = input.value.trim();
  const start = typed !== '' ? Number(typed) : Number(input.placeholder);
  let value = (isFinite(start) ? start : 0) + dir * step;
  const min = input.getAttribute('min');
  const max = input.getAttribute('max');
  if (min !== null && min !== '' && value < Number(min)) value = Number(min);
  if (max !== null && max !== '' && value > Number(max)) value = Number(max);
  const next = String(Number(value.toFixed(decimals)));
  if (next === input.value) return false;
  input.value = next;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
}

const REPEAT_DELAY = 400;
const REPEAT_EVERY = 80;

/**
 * Puts a − button before and a + button after a number field, like the
 * arrows of a browser number input: a click moves one step, holding the
 * button keeps stepping. The buttons are left out of the tab order and
 * hidden from screen readers, since ArrowUp / ArrowDown in the field do
 * the same; they are disabled while the field is read-only or disabled.
 * A field already in the page is moved into the new wrapper in place.
 * @param {HTMLInputElement} input
 * @returns {HTMLSpanElement} the wrapper to put in the page
 */
export function withSpinButtons(input) {
  const doc = input.ownerDocument;
  const wrap = doc.createElement('span');
  wrap.className = 'num-spin';
  wrap.setAttribute('dir', 'ltr');
  const make = (dir, text) => {
    const b = doc.createElement('button');
    b.type = 'button';
    b.className = 'num-spin__btn';
    b.tabIndex = -1;
    b.setAttribute('aria-hidden', 'true');
    b.textContent = text;
    let timer = null;
    const stop = () => { clearTimeout(timer); clearInterval(timer); timer = null; };
    b.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      if (event.pointerType === 'mouse') input.focus();
      if (!stepNumber(input, dir)) return;
      stop();
      timer = setTimeout(() => {
        timer = setInterval(() => { if (!stepNumber(input, dir)) stop(); }, REPEAT_EVERY);
      }, REPEAT_DELAY);
    });
    for (const type of ['pointerup', 'pointerleave', 'pointercancel', 'blur']) b.addEventListener(type, stop);
    return b;
  };
  const minus = make(-1, '−');
  const plus = make(1, '+');
  const sync = () => { minus.disabled = plus.disabled = input.disabled || input.readOnly; };
  if (input.parentNode) input.parentNode.replaceChild(wrap, input);
  wrap.append(minus, input, plus);
  sync();
  if (typeof MutationObserver === 'function') {
    new MutationObserver(sync).observe(input, { attributes: true, attributeFilter: ['disabled', 'readonly'] });
  }
  return wrap;
}
