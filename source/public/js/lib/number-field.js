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
    const step = Number(input.getAttribute('step')) || 1;
    const decimals = (String(step).split('.')[1] || '').length;
    let value = (Number(input.value) || 0) + (event.key === 'ArrowUp' ? step : -step);
    const min = input.getAttribute('min');
    const max = input.getAttribute('max');
    if (min !== null && min !== '' && value < Number(min)) value = Number(min);
    if (max !== null && max !== '' && value > Number(max)) value = Number(max);
    input.value = String(Number(value.toFixed(decimals)));
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  return input;
}
