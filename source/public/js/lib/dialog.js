/*
 * fillmycheque - accessible modal dialogs built on <dialog>
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { h } from './dom.js';
import { t } from './i18n.js';

let instances = 0;

function focusables(root) {
  return Array.from(root.querySelectorAll(
    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
  )).filter((el) => !el.hidden && el.getClientRects().length > 0);
}

/**
 * Opens a modal dialog and resolves with the value of the action that closed
 * it, or null when it was dismissed (Esc or a cancel action). Focus moves
 * into the dialog (to the action marked `autofocus`, else the first
 * control), stays inside it while open, and returns to the element that had
 * it before.
 * @param {{ title: string, body?: unknown, actions?: Array<{ label: string, value: string, kind?: 'primary'|'secondary'|'danger', autofocus?: boolean }>,
 *   onOpen?: (dialog: HTMLDialogElement) => void, dismissible?: boolean }} options
 *   body: text, a node or an array of them (built safely with dom.js)
 * @returns {Promise<string|null>}
 */
export function openDialog(options) {
  const id = 'dlg' + ++instances;
  const previous = document.activeElement;
  const dismissible = options.dismissible !== false;
  const actions = options.actions && options.actions.length
    ? options.actions
    : [{ label: t('common.ok'), value: 'ok', kind: 'primary', autofocus: true }];

  return new Promise((resolve) => {
    let result = null;
    const buttons = actions.map((a) => h('button', {
      type: 'button',
      class: ['btn', a.kind === 'primary' ? 'btn-primary' : a.kind === 'danger' ? 'btn-danger' : 'btn-secondary'],
      'data-value': a.value,
      onClick: () => {
        result = a.value;
        dialog.close();
      }
    }, a.label));

    const body = options.body === undefined ? null : h('div', { class: 'dialog__text', id: id + '-desc' }, options.body);
    const dialog = h('dialog', {
      class: 'dialog',
      'aria-labelledby': id + '-title',
      'aria-describedby': body ? id + '-desc' : null
    }, h('div', { class: 'dialog__body' },
      h('h2', { class: 'dialog__title', id: id + '-title' }, options.title),
      body,
      h('div', { class: 'dialog__actions' }, buttons)));

    dialog.addEventListener('cancel', (event) => {
      // Esc: close as "dismissed" unless the dialog must be answered.
      if (!dismissible) event.preventDefault();
      else result = null;
    });
    dialog.addEventListener('keydown', (event) => {
      if (event.key !== 'Tab') return;
      const items = focusables(dialog);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    });
    dialog.addEventListener('close', () => {
      dialog.remove();
      if (previous && typeof previous.focus === 'function' && document.contains(previous)) previous.focus();
      resolve(result);
    });

    document.body.appendChild(dialog);
    dialog.showModal();
    if (options.onOpen) options.onOpen(dialog);
    const preferred = actions.findIndex((a) => a.autofocus);
    (preferred >= 0 ? buttons[preferred] : focusables(dialog)[0] || buttons[0]).focus();
  });
}

/**
 * Asks a yes/no question. Resolves true only when the confirm action is chosen.
 * @param {{ title: string, body?: unknown, confirmLabel?: string, cancelLabel?: string, danger?: boolean }} options
 * @returns {Promise<boolean>}
 */
export async function confirmDialog(options) {
  const value = await openDialog({
    title: options.title,
    body: options.body,
    actions: [
      { label: options.cancelLabel || t('common.cancel'), value: 'cancel', kind: 'secondary', autofocus: true },
      { label: options.confirmLabel || t('common.ok'), value: 'confirm', kind: options.danger ? 'danger' : 'primary' }
    ]
  });
  return value === 'confirm';
}
