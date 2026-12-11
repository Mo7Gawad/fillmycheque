/*
 * fillmycheque - browser print settings: the card before the first print, the reminder line and the Ctrl+Enter shortcut
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { openDialog } from '../lib/dialog.js';
import { h, replaceChildren } from '../lib/dom.js';
import { t } from '../lib/i18n.js';
import { PRINT_SETTINGS, printSettingsArt } from './setup-art.js';

/**
 * localStorage key that says the print settings card was seen on this
 * device by this account (device only, never sent).
 * @param {string} tag see userTag in device-data.js
 * @returns {string}
 */
export function printHelpKey(tag) {
  return 'fmc.' + (tag || 'x') + '.printHelp.v1';
}

/**
 * True when a key press is the print shortcut: Ctrl+Enter (Cmd+Enter on a
 * Mac), not held down, on the print view with no dialog open.
 * @param {{ key: string, ctrlKey?: boolean, metaKey?: boolean, altKey?: boolean, shiftKey?: boolean, repeat?: boolean,
 *   isComposing?: boolean }} event
 * @param {{ view: string, dialogOpen: boolean }} state
 * @returns {boolean}
 */
export function isPrintShortcut(event, state) {
  if (!event || event.key !== 'Enter' || event.repeat || event.isComposing) return false;
  if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return false;
  return !!state && state.view === 'main' && !state.dialogOpen;
}

/**
 * The settings to check, as a list (Paper A4, Scale 100%, Margins None,
 * Headers and footers off).
 * @returns {HTMLElement}
 */
export function settingsList() {
  return h('ul', { class: 'print-settings' }, PRINT_SETTINGS.map((key) => h('li', { i18n: key })));
}

/**
 * Print help for the app page.
 * @param {{ storage: Storage, tag: () => string, reminder?: HTMLDetailsElement|null, reminderBody?: HTMLElement|null }} deps
 * @returns {{ beforePrint: (run: () => void) => Promise<boolean>, seen: () => boolean, refresh: () => void }}
 */
export function createPrintHelp(deps) {
  const { storage } = deps;
  const key = () => printHelpKey(deps.tag());

  function seen() {
    try {
      return storage.getItem(key()) === '1';
    } catch {
      return false;
    }
  }

  /** Shows the one-line reminder once the card was seen. */
  function refresh() {
    if (!deps.reminder) return;
    deps.reminder.hidden = !seen();
    if (deps.reminderBody && !deps.reminderBody.firstChild) {
      replaceChildren(deps.reminderBody, printSettingsArt(), settingsList(), h('p', { class: 'muted small', i18n: 'app.printHelp.note' }));
    }
  }

  /**
   * Runs a print. The first time on this device and account the print
   * settings card comes first; "Open the print window" prints, Cancel
   * prints nothing. The browser's print window always opens.
   * @param {() => void} run
   * @returns {Promise<boolean>} true when `run` was called
   */
  async function beforePrint(run) {
    if (seen()) {
      run();
      return true;
    }
    const answer = await openDialog({
      title: t('app.printHelp.title'),
      body: [
        h('p', { i18n: 'app.printHelp.intro' }),
        printSettingsArt(),
        settingsList(),
        h('p', { class: 'muted small', i18n: 'app.printHelp.note' })
      ],
      actions: [
        { label: t('common.cancel'), value: 'cancel', kind: 'secondary' },
        { label: t('app.printHelp.open'), value: 'open', kind: 'primary', autofocus: true }
      ]
    });
    if (answer !== 'open') return false;
    try {
      storage.setItem(key(), '1');
    } catch {
      // Without device storage the card simply shows again next time.
    }
    refresh();
    run();
    return true;
  }

  return { beforePrint, seen, refresh };
}
