/*
 * fillmycheque - admin recovery codes panel: shown once, with Copy, Download .txt, Print and "I've saved them"
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { h, replaceChildren } from '../lib/dom.js';
import { showStatus } from '../lib/status.js';
import { recoveryFileText } from './codes.js';

/** File name of the downloaded recovery codes. */
export const RECOVERY_FILE_NAME = 'fillmycheque-recovery-codes.txt';

// Body class that limits printing to the codes (see admin.css).
const PRINT_CLASS = 'is-printing-codes';

let afterPrintWired = false;

/**
 * Builds the recovery codes panel used by the one-time setup page and the
 * admin profile. The codes are kept only in this panel; `clear()` forgets
 * them. `onSavedChange` runs when the "I've saved them" box changes.
 * @param {{ idPrefix: string, intro?: string, onSavedChange?: (saved: boolean) => void }} options
 * @returns {{ element: HTMLElement, setCodes: (codes: string[]) => void, clear: () => void, isSaved: () => boolean,
 *   hasCodes: () => boolean, savedBox: HTMLInputElement }}
 */
export function createRecoveryCodes(options) {
  const prefix = options.idPrefix;
  let codes = [];

  const grid = h('ol', { class: 'recovery-grid', id: prefix + '-grid', 'aria-label': 'Recovery codes' });
  const status = h('div', { class: 'status-region', id: prefix + '-status' });
  const savedBox = h('input', { type: 'checkbox', id: prefix + '-saved' });
  const copy = h('button', { class: 'btn btn-sm', type: 'button', id: prefix + '-copy' }, 'Copy');
  const download = h('button', { class: 'btn btn-sm', type: 'button', id: prefix + '-download' }, 'Download .txt');
  const print = h('button', { class: 'btn btn-sm', type: 'button', id: prefix + '-print' }, 'Print');

  const element = h('div', { class: 'recovery-panel' },
    h('div', { class: 'status status--warn', role: 'note' },
      h('span', { class: 'status__icon', 'aria-hidden': 'true' }, '⚠'),
      h('span', { class: 'status__text' }, h('strong', null, 'Shown only once.'), ' Each works one time.' + (options.intro ? ' ' + options.intro : ''))),
    h('div', { class: 'print-area' },
      h('p', { class: 'print-only' }, 'fillmycheque - admin recovery codes. Each code works one time. Keep this page somewhere safe.'),
      grid),
    h('div', { class: 'row recovery-tools' }, copy, download, print),
    status,
    h('label', { class: 'tick saved-tick', for: prefix + '-saved' }, savedBox, " I've saved them somewhere safe"));

  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(codes.join('\n'));
      showStatus(status, 'ok', 'Copied. Paste them into your password manager.');
    } catch {
      showStatus(status, 'error', "Couldn't copy here. Use Download .txt or Print instead.");
    }
  });

  download.addEventListener('click', () => {
    const blob = new Blob([recoveryFileText(codes)], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = h('a', { href: url, download: RECOVERY_FILE_NAME, class: 'sr-only' }, 'Download');
    // Inside an open modal dialog the link must sit in the dialog to be clickable.
    (element.isConnected ? element : document.body).appendChild(link);
    link.click();
    link.remove();
    // Give the browser a moment to start the download before letting go.
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    showStatus(status, 'ok', ['Downloaded ', { strong: RECOVERY_FILE_NAME }, '. Move it somewhere safe.']);
  });

  print.addEventListener('click', () => {
    if (!afterPrintWired) {
      afterPrintWired = true;
      window.addEventListener('afterprint', () => document.body.classList.remove(PRINT_CLASS));
    }
    document.body.classList.add(PRINT_CLASS);
    window.print();
  });

  savedBox.addEventListener('change', () => {
    if (options.onSavedChange) options.onSavedChange(savedBox.checked);
  });

  return {
    element,
    savedBox,
    setCodes(list) {
      codes = Array.isArray(list) ? list.slice() : [];
      replaceChildren(grid, codes.map((c) => h('li', null, h('code', null, c))));
      savedBox.checked = false;
      if (options.onSavedChange) options.onSavedChange(false);
    },
    clear() {
      codes = [];
      replaceChildren(grid);
    },
    isSaved: () => savedBox.checked,
    hasCodes: () => codes.length > 0
  };
}
