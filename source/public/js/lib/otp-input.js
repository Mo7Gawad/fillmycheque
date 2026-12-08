/*
 * fillmycheque - six-box code input that behaves like one field
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { bindAttr, bindText } from './i18n.js';
import { toWesternDigits } from '../shared/langs.js';

const LENGTH = 6;
let instances = 0;

/**
 * Reads a code from pasted or autofilled text. Accepts "481902",
 * "481 902", "481-902" and text that contains such a code
 * ("Your code is 481 902"). Returns only the digits, at most `length`.
 * @param {string} text
 * @param {number} [length]
 * @returns {string} digits, or '' when the text holds no usable code
 */
export function parseOtpPaste(text, length = LENGTH) {
  const raw = toWesternDigits(String(text || ''));
  const compact = raw.replace(/[\s -]+/g, '');
  if (/^\d+$/.test(compact)) return compact.slice(0, length);
  const half = Math.floor(length / 2);
  const re = new RegExp('(?:^|\\D)(\\d{' + half + '})[\\s\\u00a0-]?(\\d{' + (length - half) + '})(?!\\d)');
  const m = re.exec(raw);
  return m ? m[1] + m[2] : '';
}

/**
 * Creates the 6-digit code input: six boxes inside a labelled group that act
 * as one field. Typing moves forward, Backspace moves back, arrow keys,
 * Home and End move between boxes, and pasting or autofilling a whole code
 * fills every box. `onComplete` runs once each time all six boxes hold a new
 * code.
 * `label` is the dictionary key of the label (default "6-digit code").
 * The boxes stay left to right in every language.
 * @param {{ label?: string, onComplete?: (code: string) => void, onChange?: (value: string) => void, describedBy?: string }} [options]
 * @returns {{ element: HTMLElement, value: () => string, setValue: (code: string) => void, reset: () => void, focus: () => void,
 *   setError: (on: boolean) => void, setDisabled: (on: boolean) => void }}
 */
export function createOtpInput(options = {}) {
  const label = options.label || 'auth.code.label';
  const id = 'otp' + ++instances;
  let lastCompleted = '';
  let wasFull = false;

  const element = document.createElement('div');
  element.className = 'otp-field';

  const labelEl = document.createElement('label');
  labelEl.className = 'label';
  labelEl.id = id + '-label';
  labelEl.htmlFor = id + '-1';
  bindText(labelEl, label);

  const group = document.createElement('div');
  group.className = 'otp';
  group.setAttribute('role', 'group');
  // The digits of a code are read left to right, also in Arabic.
  group.setAttribute('dir', 'ltr');
  group.setAttribute('aria-labelledby', id + '-label');
  if (options.describedBy) group.setAttribute('aria-describedby', options.describedBy);

  const boxes = [];
  for (let i = 0; i < LENGTH; i++) {
    const box = document.createElement('input');
    box.className = 'otp__box';
    box.id = id + '-' + (i + 1);
    box.type = 'text';
    box.inputMode = 'numeric';
    box.setAttribute('pattern', '[0-9]*');
    box.setAttribute('autocomplete', i === 0 ? 'one-time-code' : 'off');
    if (i === 0) bindAttr(box, 'aria-label', 'auth.code.firstDigit', { label: { key: label }, total: LENGTH });
    else bindAttr(box, 'aria-label', 'auth.code.digit', { n: i + 1, total: LENGTH });
    box.spellcheck = false;
    box.dataset.index = String(i);
    boxes.push(box);
    group.appendChild(box);
  }
  element.append(labelEl, group);

  function setErrorState(on) {
    group.classList.toggle('otp--error', on);
    for (const b of boxes) b.setAttribute('aria-invalid', on ? 'true' : 'false');
  }

  const value = () => boxes.map((b) => b.value).join('');

  // Auto-submit when the code becomes complete, or when the last box is
  // typed into. Correcting one digit of a full (wrong) code does not submit
  // by itself; the person presses Verify or types through to the end.
  function changed(lastBoxTyped = false) {
    const code = value();
    const full = /^\d{6}$/.test(code);
    const becameFull = full && !wasFull;
    wasFull = full;
    if (group.classList.contains('otp--error')) setErrorState(false);
    if (options.onChange) options.onChange(code);
    if (full && (becameFull || lastBoxTyped) && code !== lastCompleted) {
      lastCompleted = code;
      if (options.onComplete) options.onComplete(code);
    }
    if (!full) lastCompleted = '';
  }

  function fillFrom(start, digits) {
    let i = start;
    for (const d of digits) {
      if (i >= LENGTH) break;
      boxes[i].value = d;
      i++;
    }
    boxes[Math.min(i, LENGTH - 1)].focus();
    changed(true);
  }

  function onInput(event) {
    const box = event.target;
    const i = Number(box.dataset.index);
    // Arabic keypads type ٠-٩: they count as the same digits.
    const western = toWesternDigits(box.value);
    const digits = western.replace(/\D/g, '');
    const typed = typeof event.data === 'string' ? toWesternDigits(event.data) : '';
    if (!digits) {
      box.value = '';
      changed();
      return;
    }
    // One non-digit key on a filled box (keyboards that skip keydown, such
    // as Android's): keep the digit that was there and stay put.
    if (digits.length === 1 && typed.length === 1 && !/\d/.test(typed)) {
      box.value = digits;
      return;
    }
    if (digits.length === 2 && !(typed.length > 1)) {
      // One digit typed into a box that already held one (the selection was
      // lost): the new digit replaces the old one instead of spilling into
      // the next box.
      const fresh = /^\d$/.test(typed) ? typed : western[(box.selectionStart || 1) - 1];
      setDigit(i, /^\d$/.test(fresh || '') ? fresh : digits[digits.length - 1]);
      return;
    }
    if (digits.length === 1) {
      setDigit(i, digits);
      return;
    }
    // Autofill or a paste put several digits in one box: a full code fills
    // from the start, anything shorter continues from this box.
    if (digits.length >= LENGTH) fillFrom(0, digits.slice(0, LENGTH));
    else fillFrom(i, digits);
  }

  /** Puts one digit in box i and moves on to the next box. */
  function setDigit(i, digit) {
    boxes[i].value = digit;
    if (i < LENGTH - 1) boxes[i + 1].focus();
    changed(i === LENGTH - 1);
  }

  function onKeyDown(event) {
    const box = event.target;
    const i = Number(box.dataset.index);
    switch (event.key) {
      case 'Backspace':
        if (!box.value && i > 0) {
          event.preventDefault();
          boxes[i - 1].value = '';
          boxes[i - 1].focus();
          changed();
        }
        break;
      case 'Delete':
        if (box.value) {
          event.preventDefault();
          box.value = '';
          changed();
        }
        break;
      case 'ArrowLeft':
        if (i > 0) {
          event.preventDefault();
          boxes[i - 1].focus();
        }
        break;
      case 'ArrowRight':
        if (i < LENGTH - 1) {
          event.preventDefault();
          boxes[i + 1].focus();
        }
        break;
      case 'Home':
        event.preventDefault();
        boxes[0].focus();
        break;
      case 'End':
        event.preventDefault();
        boxes[LENGTH - 1].focus();
        break;
      default:
        // Single characters are handled here so a digit always replaces the
        // box content, wherever the caret is, and other characters do nothing.
        // Shortcuts (Ctrl/Cmd+V ...) and IME composition keep their default.
        if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey && !event.isComposing) {
          event.preventDefault();
          const key = toWesternDigits(event.key);
          if (/^\d$/.test(key)) setDigit(i, key);
        }
        break;
    }
  }

  function onPaste(event) {
    const text = event.clipboardData ? event.clipboardData.getData('text') : '';
    event.preventDefault();
    const digits = parseOtpPaste(text);
    if (!digits) return;
    const i = Number(event.target.dataset.index);
    fillFrom(digits.length >= LENGTH ? 0 : i, digits);
  }

  // A click or tap fires mouseup after focus, which would collapse the
  // selection made on focus. Keep it for the mouseup of that same click.
  let focusedByPointer = null;

  function onFocus(event) {
    event.target.select();
  }

  function onMouseDown(event) {
    focusedByPointer = document.activeElement === event.target ? null : event.target;
  }

  function onMouseUp(event) {
    if (focusedByPointer === event.target) event.preventDefault();
    focusedByPointer = null;
  }

  for (const box of boxes) {
    box.addEventListener('input', onInput);
    box.addEventListener('keydown', onKeyDown);
    box.addEventListener('paste', onPaste);
    box.addEventListener('focus', onFocus);
    box.addEventListener('mousedown', onMouseDown);
    box.addEventListener('mouseup', onMouseUp);
  }

  return {
    element,
    value,
    setValue(code) {
      const digits = parseOtpPaste(code);
      boxes.forEach((b, i) => { b.value = digits[i] || ''; });
      changed(true);
    },
    reset() {
      for (const b of boxes) b.value = '';
      lastCompleted = '';
      wasFull = false;
      this.setError(false);
    },
    focus() {
      const empty = boxes.find((b) => !b.value);
      (empty || boxes[0]).focus();
    },
    setError(on) {
      setErrorState(Boolean(on));
    },
    setDisabled(on) {
      for (const b of boxes) b.disabled = Boolean(on);
    }
  };
}
