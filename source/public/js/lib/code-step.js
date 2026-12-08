/*
 * fillmycheque - the "enter the emailed code" step shared by sign-in, setup and reset
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { api } from './api.js';
import { holdButton, releaseButton, startCountdown } from './countdown.js';
import { h } from './dom.js';
import { formatCountdown } from './format.js';
import { t } from './i18n.js';
import { createOtpInput } from './otp-input.js';
import { clearStatus, showError, showStatus } from './status.js';

const BLOCKING = new Set(['paused', 'locked', 'rate_limited']);

function role(section, name) {
  const el = section.querySelector('[data-role="' + name + '"]');
  if (!el) throw new Error('Missing element: ' + name);
  return el;
}

/**
 * Wires a code step. The section holds elements marked with data-role:
 * `form`, `status`, `otp` (slot for the six boxes), `timer`, `verify`
 * (submit button), `resend`, `newcode` and `restart`.
 *
 * The code expiry countdown and the resend wait mirror the server; the
 * server enforces both. Wrong, cancelled and expired codes, pauses, locks
 * and code limits each get their own message and next action.
 *
 * @param {{ section: HTMLElement, flow: 'signin'|'setup'|'reset', verifyPath: string, describedBy?: string,
 *   onVerified: (answer: object) => void|Promise<void>, onRestart: (err?: object) => void,
 *   onBlocked?: (err: object) => boolean }} options
 *   onBlocked: return true when the page handled a pause or lock itself.
 * @returns {{ start: (timing: { expiresIn?: number, resendIn?: number }) => void, stop: () => void, focus: () => void }}
 */
export function createCodeStep(options) {
  const { section, flow, verifyPath } = options;
  const form = role(section, 'form');
  const statusEl = role(section, 'status');
  const timerEl = role(section, 'timer');
  const verifyBtn = role(section, 'verify');
  const resendBtn = role(section, 'resend');
  const newCodeBtn = role(section, 'newcode');
  const restartBtn = role(section, 'restart');
  const context = { flow };

  let busy = false;
  let expiry = null;
  let resendWait = null;

  const otp = createOtpInput({
    describedBy: options.describedBy,
    onComplete: () => submit()
  });
  role(section, 'otp').appendChild(otp.element);

  function stopTimers() {
    if (expiry) expiry.stop();
    if (resendWait) resendWait.stop();
    expiry = null;
    resendWait = null;
    releaseButton(verifyBtn);
    releaseButton(resendBtn);
    releaseButton(newCodeBtn);
  }

  let lastLeft = 0;
  function setTimerText(left) {
    lastLeft = left;
    timerEl.classList.remove('is-expired');
    timerEl.replaceChildren(h('span', { 'aria-hidden': 'true' }, '⏱ '),
      h('span', { i18n: 'auth.code.expiresIn' }, h('b', { 'data-slot': 'time', dir: 'ltr' }, formatCountdown(left))));
  }

  /** The code can no longer be used: offer the next action instead of Verify. */
  function endCode(kind) {
    if (expiry) expiry.stop();
    expiry = null;
    otp.setDisabled(true);
    verifyBtn.hidden = true;
    // One clear next action: "Send a new code" or "Back to sign in".
    resendBtn.hidden = true;
    timerEl.classList.add('is-expired');
    timerEl.replaceChildren(h('span', { i18n: kind === 'expired' ? 'auth.code.expired' : 'auth.code.cancelled' }));
    if (kind === 'cancelled' && flow === 'signin') {
      // Sign-in needs the password again for a new code (design 11.3).
      newCodeBtn.hidden = true;
      restartBtn.classList.add('btn', 'btn-primary', 'btn-block');
      restartBtn.classList.remove('btn-link');
      restartBtn.focus();
    } else {
      newCodeBtn.hidden = false;
      newCodeBtn.focus();
    }
  }

  function startResendWait(seconds) {
    if (resendWait) resendWait.stop();
    releaseButton(resendBtn);
    resendWait = startCountdown(seconds, (left) => {
      resendBtn.disabled = left > 0;
      resendBtn.textContent = left > 0 ? t('auth.code.resendIn', { time: formatCountdown(left) }) : t('auth.code.resend');
    });
  }

  function start(timing = {}) {
    stopTimers();
    busy = false;
    otp.reset();
    otp.setDisabled(false);
    verifyBtn.hidden = false;
    verifyBtn.disabled = false;
    resendBtn.hidden = false;
    newCodeBtn.hidden = true;
    restartBtn.classList.remove('btn', 'btn-primary', 'btn-block');
    restartBtn.classList.add('btn-link');
    expiry = startCountdown(timing.expiresIn || 300, setTimerText, () => {
      showError(statusEl, 'code_expired', context);
      endCode('expired');
    });
    startResendWait(timing.resendIn === undefined ? 60 : timing.resendIn);
  }

  function setBusy(button, on) {
    busy = on;
    if (on) {
      button.setAttribute('aria-busy', 'true');
      button.disabled = true;
    } else {
      button.removeAttribute('aria-busy');
    }
  }

  async function submit() {
    if (busy || verifyBtn.hidden || verifyBtn.disabled) return;
    const code = otp.value();
    if (!/^\d{6}$/.test(code)) {
      showError(statusEl, { error: 'invalid_input', field: 'code' }, context);
      otp.setError(true);
      otp.focus();
      return;
    }
    setBusy(verifyBtn, true);
    try {
      const answer = await api('POST', verifyPath, { code });
      stopTimers();
      clearStatus(statusEl);
      await options.onVerified(answer);
    } catch (err) {
      setBusy(verifyBtn, false);
      verifyBtn.disabled = false;
      handleError(err, 'verify');
      return;
    }
    setBusy(verifyBtn, false);
  }

  async function resend(button) {
    if (busy) return;
    setBusy(button, true);
    let answer;
    try {
      answer = await api('POST', '/api/auth/resend', {});
    } catch (err) {
      setBusy(button, false);
      button.disabled = false;
      handleError(err, 'resend', button);
      return;
    }
    setBusy(button, false);
    newCodeBtn.disabled = false;
    // start() sets the resend button to its new waiting state.
    start(answer);
    showStatus(statusEl, 'ok', t('auth.code.newSent'));
    otp.focus();
  }

  function handleError(err, action, button) {
    const code = err && err.error;
    if (code === 'flow_expired') {
      stopTimers();
      options.onRestart(err);
      return;
    }
    if ((code === 'paused' || code === 'locked') && options.onBlocked && options.onBlocked(err)) {
      stopTimers();
      return;
    }
    showError(statusEl, err, context);
    if (code === 'bad_code') {
      otp.setError(true);
      otp.focus();
    } else if (code === 'code_cancelled') {
      otp.setError(true);
      endCode('cancelled');
    } else if (code === 'code_expired') {
      endCode('expired');
    } else if (BLOCKING.has(code) || code === 'too_many_codes' || code === 'resend_wait') {
      const wait = err.retryAfter || 60;
      if (action === 'verify') holdButton(verifyBtn, wait);
      else {
        if (resendWait) resendWait.stop();
        resendWait = null;
        resendBtn.textContent = t('auth.code.resend');
        holdButton(button || resendBtn, wait);
      }
    }
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    submit();
  });
  resendBtn.addEventListener('click', () => resend(resendBtn));
  newCodeBtn.addEventListener('click', () => resend(newCodeBtn));
  restartBtn.addEventListener('click', () => {
    stopTimers();
    options.onRestart();
  });

  return {
    start,
    stop: stopTimers,
    focus: () => otp.focus()
  };
}
