/*
 * fillmycheque - modal form dialog that stays open to show server errors (user and admin pages)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { h } from '../lib/dom.js';
import { t } from '../lib/i18n.js';
import { clearStatus } from '../lib/status.js';

let instances = 0;

function focusables(root) {
  return Array.from(root.querySelectorAll(
    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
  )).filter((el) => !el.hidden && el.getClientRects().length > 0);
}

/**
 * Opens a modal form. Unlike openDialog in lib/dialog.js, the submit
 * button does not close it by itself: `onSubmit` runs and the dialog closes
 * only when it returns something other than false/undefined, so errors can
 * be shown inside the dialog and the person can correct their input.
 * Esc and Cancel close it with null. Focus is trapped inside while it is
 * open and returns to the element that had it before. `canSubmit` keeps the
 * submit button disabled until it returns true (call `ui.refresh()` after
 * input to re-check it). `cancelLabel: null` leaves out the Cancel button and
 * `canCancel` can refuse Esc and Cancel (for example while one-time codes are
 * shown and not yet saved); the dialog then stays open even on a repeated Esc.
 * @param {{ title: string, body?: unknown, submitLabel: string, submitKind?: 'primary'|'danger'|'success',
 *   cancelLabel?: string|null, canCancel?: () => boolean, initialFocus?: HTMLElement, canSubmit?: () => boolean,
 *   onSubmit: (ui: { status: HTMLElement, submit: HTMLButtonElement, dialog: HTMLDialogElement }) => Promise<unknown>|unknown,
 *   onOpen?: (ui: { status: HTMLElement, submit: HTMLButtonElement, dialog: HTMLDialogElement, refresh: () => void, close: (value: unknown) => void }) => void }} options
 * @returns {Promise<unknown>} what onSubmit returned, or null when cancelled
 */
export function openFormDialog(options) {
  const id = 'fdlg' + ++instances;
  const previous = document.activeElement;

  return new Promise((resolve) => {
    let result = null;
    let busy = false;
    // Set when the page itself closes the dialog (submit, Cancel, ui.close).
    let explicit = false;
    const status = h('div', { class: 'status-region', id: id + '-status' });
    const submitClass = options.submitKind === 'danger' ? 'btn-danger' : options.submitKind === 'success' ? 'btn-success' : 'btn-primary';
    const submit = h('button', { type: 'submit', class: ['btn', submitClass] }, options.submitLabel);
    const cancel = options.cancelLabel === null
      ? null
      : h('button', { type: 'button', class: 'btn btn-secondary', onClick: () => {
        if (!refusesCancel()) close(null);
      } }, options.cancelLabel || t('common.cancel'));
    const body = options.body === undefined ? null : h('div', { class: 'dialog__text', id: id + '-desc' }, options.body);
    const form = h('form', { class: 'dialog__body', method: 'dialog', novalidate: true },
      h('h2', { class: 'dialog__title', id: id + '-title' }, options.title),
      body,
      status,
      h('div', { class: 'dialog__actions' }, cancel, submit));
    const dialog = h('dialog', {
      class: 'dialog dialog--form',
      'aria-labelledby': id + '-title',
      'aria-describedby': body ? id + '-desc' : null
    }, form);

    const refresh = () => {
      if (!busy) submit.disabled = options.canSubmit ? !options.canSubmit() : false;
    };
    const ui = { status, submit, dialog, refresh };

    function close(value) {
      result = value;
      explicit = true;
      if (dialog.open) dialog.close();
    }

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (busy || submit.disabled) return;
      busy = true;
      submit.setAttribute('aria-busy', 'true');
      submit.disabled = true;
      clearStatus(status);
      try {
        const value = await options.onSubmit(ui);
        if (value !== false && value !== undefined) close(value);
      } finally {
        busy = false;
        submit.removeAttribute('aria-busy');
        if (dialog.open) submit.disabled = options.canSubmit ? !options.canSubmit() : false;
      }
    });
    const refusesCancel = () => !!options.canCancel && !options.canCancel();
    dialog.addEventListener('cancel', (event) => {
      if (refusesCancel()) {
        event.preventDefault();
        return;
      }
      result = null;
    });
    dialog.addEventListener('keydown', (event) => {
      // Chrome lets a page refuse the cancel event only once per user
      // activation, so a second Esc would close the dialog anyway. Stopping
      // the key itself keeps a dialog that must stay open (unsaved one-time
      // codes) open however often Esc is pressed.
      if (event.key === 'Escape' && refusesCancel()) {
        event.preventDefault();
        return;
      }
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
      // Last line of defence: if the browser closed the dialog without a
      // cancel event we could refuse, open it again instead of losing it.
      if (!explicit && result === null && refusesCancel()) {
        dialog.showModal();
        (options.initialFocus || focusables(form)[0] || submit).focus();
        return;
      }
      dialog.remove();
      if (previous && typeof previous.focus === 'function' && document.contains(previous)) previous.focus();
      resolve(result);
    });

    document.body.appendChild(dialog);
    dialog.showModal();
    refresh();
    if (options.onOpen) options.onOpen({ ...ui, close });
    (options.initialFocus || focusables(form)[0] || submit).focus();
  });
}
