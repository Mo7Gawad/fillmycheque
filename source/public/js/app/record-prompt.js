/*
 * fillmycheque - after a real print: asks whether to save a record of the cheque in the account
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { api } from '../lib/api.js';
import { h } from '../lib/dom.js';
import { openFormDialog } from '../lib/form-dialog.js';
import { t } from '../lib/i18n.js';
import { describeError, markFieldError, showStatus } from '../lib/status.js';
import { normaliseAmount } from '../shared/cheques.js';
import { LIMITS } from '../shared/limits.js';
import { paths } from './endpoints.js';
import { amountWordsFor, parseAmount } from './words.js';

/** A print that never reports back (no afterprint) is forgotten after this, like the print counts. */
export const RECORD_TTL_MS = 30 * 60 * 1000;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const CHEQUE_NO_RE = /^[A-Za-z0-9-]*$/;
// Fields of the dialog, in the order a problem is reported.
const SERVER_FIELDS = { chequeDate: 'date', beneficiary: 'payee', amount: 'amount', chequeNo: 'no', note: 'note' };

/**
 * The message for a failed change, with the record-specific cases.
 * @param {{ error?: string, max?: number }} err
 * @returns {{ kind: string, parts: unknown[] }}
 */
export function errorMessage(err) {
  if (err && err.error === 'record_limit') return { kind: 'warn', parts: [t('app.cheques.recordLimit', { max: LIMITS.chequeRecordsMax })] };
  if (err && err.error === 'scheduled_limit') return { kind: 'warn', parts: [t('app.cheques.scheduledLimit', { max: LIMITS.chequeScheduledMax })] };
  if (err && err.error === 'conflict') return { kind: 'warn', parts: [t('app.cheques.conflict')] };
  if (err && err.status === 404) return { kind: 'warn', parts: [t('app.cheques.gone')] };
  if (err && err.error === 'invalid_input' && err.field === 'chequeNo') return { kind: 'error', parts: [t('app.cheques.badNo')] };
  if (err && err.error === 'invalid_input' && err.field === 'note') return { kind: 'error', parts: [t('app.record.badNote')] };
  return describeError(err, { flow: 'save' });
}

/**
 * The snapshot of an armed print, or null when nothing was armed or the
 * print started more than 30 minutes ago.
 * @param {{ snapshot: object, at: number }|null} armed
 * @param {number} now
 * @returns {object|null}
 */
export function takeArmed(armed, now) {
  if (!armed || !Number.isFinite(armed.at) || now < armed.at || now - armed.at > RECORD_TTL_MS) return null;
  return armed.snapshot;
}

/**
 * Builds the record to save from the dialog fields. The amount in words is
 * the one printed when the amount is unchanged, otherwise it is worded
 * again in the printed language. Returns `{ error: field }` for the first
 * field that is not valid.
 * @param {{ date: string, payee: string, amount: string, chequeNo?: string, note?: string }} values
 * @param {{ amount?: string, words?: string, wordsLang?: string, templateName?: string }} snapshot
 * @returns {{ body?: object, error?: string }}
 */
export function recordBody(values, snapshot = {}) {
  const chequeDate = String(values.date || '').trim();
  if (!DATE_RE.test(chequeDate)) return { error: 'date' };
  const beneficiary = String(values.payee || '').trim().replace(/\s+/g, ' ');
  if (!beneficiary || [...beneficiary].length > LIMITS.beneficiaryMax) return { error: 'payee' };
  const amount = normaliseAmount(String(values.amount || ''));
  if (!amount) return { error: 'amount' };
  const chequeNo = String(values.chequeNo || '').trim();
  if (chequeNo.length > LIMITS.chequeNoMax || !CHEQUE_NO_RE.test(chequeNo)) return { error: 'no' };
  const note = String(values.note || '').trim();
  if ([...note].length > LIMITS.chequeNoteMax) return { error: 'note' };
  const wordsLang = snapshot.wordsLang === 'ar' ? 'ar' : 'en';
  const printed = normaliseAmount(String(snapshot.amount || ''));
  const words = printed === amount && typeof snapshot.words === 'string' && snapshot.words
    ? snapshot.words
    : amountWordsFor(parseAmount(amount), wordsLang);
  const templateName = typeof snapshot.templateName === 'string' ? snapshot.templateName : '';
  return { body: { chequeDate, beneficiary, amount, words, wordsLang, templateName, chequeNo, note } };
}

/**
 * Watches for the end of a real print. `arm(snapshot)` is called by the
 * Print button just before window.print(); the next `afterprint` (within
 * 30 minutes) calls `ask(snapshot)` when `canAsk()` allows it (signed in
 * and online). A test print or a print from the browser menu never asks:
 * only arm() does, and `disarm()` forgets an armed print.
 * @param {{ ask: (snapshot: object) => void, canAsk?: () => boolean, win?: Window, now?: () => number }} deps
 * @returns {{ arm(snapshot: object): void, disarm(): void }}
 */
export function createRecordPrompt({ ask, canAsk = () => true, win = window, now = () => Date.now() }) {
  let armed = null;
  win.addEventListener('afterprint', () => {
    const snapshot = takeArmed(armed, now());
    armed = null;
    if (!snapshot || !canAsk()) return;
    // After the print dialog has fully closed.
    win.setTimeout(() => ask(snapshot), 0);
  });
  return {
    arm(snapshot) {
      armed = { snapshot: { ...snapshot }, at: now() };
    },
    disarm() {
      armed = null;
    }
  };
}

function field(id, labelKey, input, hint) {
  return h('div', { class: 'field' }, h('label', { class: 'label', for: id, i18n: labelKey }), input, hint || null);
}

/**
 * Opens the "Save a record of this cheque?" dialog with the printed details
 * filled in (they can be corrected), an optional cheque number and note.
 * Only "Save record" sends anything: the record goes to the account's
 * records. A failure keeps the dialog open with the reason and "Try again".
 * @param {{ date: string, payee: string, amount: string, words?: string, wordsLang?: string, templateName?: string }} snapshot
 * @param {{ onSaved?: (item: object) => void }} [opts]
 * @returns {Promise<object|null>} the saved record, or null for "Not now"
 */
export function askToSaveRecord(snapshot, opts = {}) {
  const inputs = {
    date: h('input', { class: 'input', id: 'rec-date', type: 'date', dir: 'ltr', value: snapshot.date || '' }),
    payee: h('input', { class: 'input', id: 'rec-payee', dir: 'auto', autocomplete: 'off', maxlength: String(LIMITS.beneficiaryMax),
      value: snapshot.payee || '' }),
    amount: h('input', { class: 'input', id: 'rec-amount', dir: 'ltr', inputmode: 'decimal', autocomplete: 'off', maxlength: '20',
      value: snapshot.amount || '' }),
    no: h('input', { class: 'input', id: 'rec-no', dir: 'ltr', autocomplete: 'off', maxlength: String(LIMITS.chequeNoMax) }),
    note: h('input', { class: 'input', id: 'rec-note', dir: 'auto', autocomplete: 'off', maxlength: String(LIMITS.chequeNoteMax) })
  };
  const problems = {
    date: 'app.record.badDate', payee: 'app.record.badPayee', amount: 'app.record.badAmount', no: 'app.cheques.badNo', note: 'app.record.badNote'
  };
  return openFormDialog({
    title: t('app.record.title'),
    body: [
      h('p', { i18n: 'app.record.intro' }),
      h('div', { class: 'record-fields' },
        field('rec-date', 'app.record.date', inputs.date),
        field('rec-payee', 'app.record.payee', inputs.payee),
        field('rec-amount', 'app.record.amount', inputs.amount),
        field('rec-no', 'app.record.no', inputs.no, h('p', { class: 'hint', i18n: 'app.cheques.noHint' })),
        field('rec-note', 'app.record.note', inputs.note)),
      h('p', { class: 'muted small record-privacy' }, '🔒 ', h('span', { i18n: 'app.record.privacy' }))
    ],
    submitLabel: t('app.record.save'),
    cancelLabel: t('app.record.notNow'),
    initialFocus: inputs.payee,
    async onSubmit(ui) {
      const values = { date: inputs.date.value, payee: inputs.payee.value, amount: inputs.amount.value,
        chequeNo: inputs.no.value, note: inputs.note.value };
      const built = recordBody(values, snapshot);
      if (built.error) {
        const msg = showStatus(ui.status, 'error', t(problems[built.error]));
        markFieldError(inputs[built.error], msg);
        inputs[built.error].focus();
        return false;
      }
      try {
        const out = await saveRecord(built.body);
        if (opts.onSaved) opts.onSaved(out.item);
        return out.item;
      } catch (err) {
        const local = err && err.error === 'invalid_input' ? SERVER_FIELDS[err.field] : null;
        const msg = local
          ? showStatus(ui.status, 'error', t(problems[local]))
          : showStatus(ui.status, errorMessage(err).kind, errorMessage(err).parts);
        if (local) markFieldError(inputs[local], msg);
        ui.submit.textContent = t('common.tryAgain');
        return false;
      }
    }
  });
}

/**
 * Sends a confirmed record to the account (the only place the page sends
 * cheque details, and only after "Save record").
 * @param {object} body see recordBody
 * @returns {Promise<{ item: object }>}
 */
function saveRecord(body) {
  return api('POST', paths.cheques(), body);
}
