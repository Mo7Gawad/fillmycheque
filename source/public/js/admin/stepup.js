/*
 * fillmycheque - "Confirm it's you" step-up: a fresh authenticator code before sensitive admin actions
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { h } from '../lib/dom.js';
import { createOtpInput } from '../lib/otp-input.js';
import { showStatus } from '../lib/status.js';
import { openFormDialog } from './form-dialog.js';
import { formatMinutes } from '../lib/format.js';
import { t } from '../lib/i18n.js';
import { describeAdminError, showAdminError } from './messages.js';
import { call, markCode, sessionTimes } from './state.js';

/** Dictionary key of what each action is called in the step-up sentence. */
export const STEP_UP_VERBS = Object.freeze({
  approve: 'admin.stepup.action.approve',
  invite: 'admin.stepup.action.invite',
  block: 'admin.stepup.action.block',
  unblock: 'admin.stepup.action.unblock',
  remove: 'admin.stepup.action.remove',
  email: 'admin.stepup.action.email',
  support: 'admin.stepup.action.support',
  sender: 'admin.stepup.action.sender'
});

/**
 * Sentence shown in the step-up dialog, e.g. "Approving needs a fresh code
 * from Microsoft Authenticator (last one was 23 min ago)."
 * @param {string} action a key of STEP_UP_VERBS or a verb phrase
 * @param {number|null} minutesAgo age of the last accepted code
 * @returns {string}
 */
export function stepUpText(action, minutesAgo) {
  const verb = Object.hasOwn(STEP_UP_VERBS, action || '') ? t(STEP_UP_VERBS[action]) : action || t('admin.stepup.action.other');
  if (!Number.isFinite(minutesAgo)) return t('admin.stepup.text', { action: verb });
  if (minutesAgo < 1) return t('admin.stepup.textUnderMinute', { action: verb });
  return t('admin.stepup.textAge', { action: verb, min: formatMinutes(minutesAgo) });
}

let pending = null;

/**
 * Asks for a fresh authenticator code and sends it to /api/admin/stepup.
 * Resolves true when the code was accepted, false when the dialog was
 * cancelled. Two actions asking at once share one dialog.
 * @param {string} action a key of STEP_UP_VERBS
 * @returns {Promise<boolean>}
 */
export function askStepUp(action) {
  if (pending) return pending;
  let otp = null;
  let pendingSubmit = null;
  pending = openFormDialog({
    title: t('admin.stepup.title'),
    submitLabel: t('adminSetup.confirm'),
    // After a pause or lock there is nothing to confirm until it ends.
    canSubmit: () => !(pendingSubmit && pendingSubmit.dataset.blocked),
    body: [
      h('p', null, stepUpText(action, sessionTimes().codeAgeMinutes)),
      h('div', { class: 'stepup__otp' })
    ],
    onOpen(ui) {
      pendingSubmit = ui.submit;
      otp = createOtpInput({
        label: 'admin.codeFromApp',
        onComplete: () => ui.dialog.querySelector('form').requestSubmit()
      });
      ui.dialog.querySelector('.stepup__otp').appendChild(otp.element);
      otp.focus();
    },
    async onSubmit(ui) {
      const code = otp.value();
      if (!/^\d{6}$/.test(code)) {
        showAdminError(ui.status, { error: 'invalid_input', field: 'code' });
        otp.setError(true);
        otp.focus();
        return false;
      }
      try {
        await call('POST', '/api/admin/stepup', { code });
        markCode();
        return true;
      } catch (err) {
        if (err.error === 'signed_out') return null;
        otp.reset();
        otp.setError(true);
        if (err.error === 'paused' || err.error === 'locked') {
          const { kind, parts } = describeAdminError(err, { flow: 'stepup' });
          showStatus(ui.status, kind, [...parts, ' ' + t('admin.stepup.tryLater')]);
          otp.setDisabled(true);
          ui.submit.dataset.blocked = '1';
        } else {
          showAdminError(ui.status, err, { flow: 'stepup' });
          otp.focus();
        }
        return false;
      }
    }
  }).then((value) => value === true).finally(() => {
    pending = null;
  });
  return pending;
}

/**
 * Runs an admin action; when the server answers 403 stepup_required it asks
 * for a fresh authenticator code and runs the action once more. Other
 * errors (and a cancelled dialog, as `stepup_cancelled`) are thrown.
 * @template T
 * @param {() => Promise<T>} fn
 * @param {string} [action] a key of STEP_UP_VERBS, used in the dialog text
 * @returns {Promise<T>}
 */
export async function withStepUp(fn, action) {
  try {
    return await fn();
  } catch (err) {
    if (!err || err.status !== 403 || err.error !== 'stepup_required') throw err;
    const ok = await askStepUp(action);
    if (!ok) {
      const cancelled = new Error('stepup_cancelled');
      cancelled.error = 'stepup_cancelled';
      throw cancelled;
    }
    return fn();
  }
}
