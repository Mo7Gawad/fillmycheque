/*
 * fillmycheque - admin sign-in: password, then Microsoft Authenticator or a recovery code; forgot password
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { api } from '../lib/api.js';
import { t } from '../lib/i18n.js';
import { holdButton, isHeld, releaseButton } from '../lib/countdown.js';
import { h, qs, showOnly } from '../lib/dom.js';
import { createOtpInput } from '../lib/otp-input.js';
import { createPasswordField } from '../lib/password-field.js';
import { clearFieldError, clearStatus, markFieldError, showStatus } from '../lib/status.js';
import { looksLikeEmail } from '../lib/validate.js';
import { formatRecoveryTyping, normaliseRecoveryInput } from './codes.js';
import { describeAdminError, showAdminError } from './messages.js';

const BLOCKING = new Set(['paused', 'locked', 'rate_limited']);

/**
 * Wires the sign-in sections of admin.html.
 * @param {{ onSignedIn: (info: { recoveryLeft?: number, usedRecovery?: boolean, passwordReset?: boolean }) => void }} options
 * @returns {{ show: (notice?: object|string) => void }}
 */
export function createSignin(options) {
  const area = qs('#signin-area');
  const footer = qs('#signin-footer');
  const steps = {
    password: qs('#step-password', area),
    code: qs('#step-code', area),
    recovery: qs('#step-recovery', area),
    forgot: qs('#step-forgot', area),
    newpw: qs('#step-newpw', area)
  };
  const all = Object.values(steps);

  // ---------- Step 1: email and password ----------
  const pwForm = qs('#admin-signin-form', area);
  const pwStatus = qs('#admin-signin-status', area);
  const pwButton = qs('#admin-signin-submit', area);
  const emailInput = qs('#admin-email', area);
  const forgotLink = h('button', { type: 'button', class: 'btn-link', onClick: () => go('forgot'), i18n: 'auth.signin.forgot' });
  const password = createPasswordField({ id: 'admin-password', label: 'auth.signin.password', autocomplete: 'current-password', labelExtra: forgotLink });
  qs('#admin-password-slot', area).appendChild(password.element);

  // ---------- Step 2: authenticator code ----------
  const codeForm = qs('#admin-code-form', area);
  const codeStatus = qs('#admin-code-status', area);
  const codeButton = qs('#admin-code-submit', area);
  const otp = createOtpInput({ describedBy: 'admin-code-lead', onComplete: () => codeForm.requestSubmit() });
  qs('#admin-otp-slot', area).appendChild(otp.element);

  // ---------- Step 2 (alternative): recovery code ----------
  const recForm = qs('#admin-recovery-form', area);
  const recStatus = qs('#admin-recovery-status', area);
  const recButton = qs('#admin-recovery-submit', area);
  const recInput = qs('#admin-recovery', area);

  // ---------- Forgot password ----------
  const fgForm = qs('#admin-forgot-form', area);
  const fgStatus = qs('#admin-forgot-status', area);
  const fgButton = qs('#admin-forgot-submit', area);
  const fgEmail = qs('#forgot-email', area);
  const fgRecovery = qs('#forgot-recovery', area);
  const fgOtp = createOtpInput({ label: 'admin.forgot.codeLabel', onComplete: () => fgRecovery.focus() });
  qs('#forgot-otp-slot', area).appendChild(fgOtp.element);

  // ---------- New password ----------
  const npForm = qs('#admin-newpw-form', area);
  const npStatus = qs('#admin-newpw-status', area);
  const npButton = qs('#admin-newpw-submit', area);
  const newPw = createPasswordField({ id: 'admin-new-password', label: 'auth.newPassword', autocomplete: 'new-password', withRules: true,
    emailGetter: () => fgEmail.value.trim() });
  const confirmPw = createPasswordField({ id: 'admin-new-password2', label: 'admin.confirmNewPassword', autocomplete: 'new-password',
    matchWith: { value: () => newPw.value() } });
  qs('#admin-newpw-slot', area).append(newPw.element, confirmPw.element);
  newPw.input.addEventListener('input', () => confirmPw.refresh());

  function go(name, focusEl) {
    showOnly(steps[name], all);
    const target = focusEl || qs('h1', steps[name]);
    if (target) target.focus();
  }

  function busy(button, on) {
    if (on) {
      button.disabled = true;
      button.setAttribute('aria-busy', 'true');
    } else {
      button.removeAttribute('aria-busy');
      if (!isHeld(button)) button.disabled = false;
    }
  }

  /** Pause, lock or rate limit: back to step 1 with the wait on its button. */
  function blocked(err, statusEl = pwStatus, button = pwButton, step = 'password') {
    go(step);
    showAdminError(statusEl, err, { flow: step === 'forgot' ? 'forgot' : 'signin' });
    holdButton(button, err.retryAfter || (err.error === 'locked' ? 3600 : err.error === 'paused' ? 900 : 60));
  }

  function wrongCode(statusEl, err) {
    return showAdminError(statusEl, err, { flow: 'signin' });
  }

  // ---------- Handlers ----------
  pwForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (pwButton.disabled) return;
    clearFieldError(emailInput);
    const email = emailInput.value.trim();
    if (!looksLikeEmail(email)) {
      markFieldError(emailInput, showAdminError(pwStatus, { error: 'invalid_input', field: 'email' }));
      emailInput.focus();
      return;
    }
    if (!password.value()) {
      markFieldError(password.input, showAdminError(pwStatus, { error: 'invalid_input', field: 'password' }));
      password.focus();
      return;
    }
    busy(pwButton, true);
    try {
      await api('POST', '/api/admin/signin', { email, password: password.value() });
      clearStatus(pwStatus);
      otp.reset();
      clearStatus(codeStatus);
      go('code');
      otp.focus();
    } catch (err) {
      if (BLOCKING.has(err.error)) blocked(err);
      else {
        showAdminError(pwStatus, err, { flow: 'signin' });
        if (err.error === 'bad_credentials') password.focus();
      }
    } finally {
      busy(pwButton, false);
    }
  });
  emailInput.addEventListener('input', () => releaseButton(pwButton));

  async function verify(body, statusEl, button, onWrong) {
    busy(button, true);
    try {
      const answer = await api('POST', '/api/admin/verify', body);
      password.reset();
      options.onSignedIn({ recoveryLeft: answer.recoveryLeft, usedRecovery: Boolean(body.recoveryCode) });
    } catch (err) {
      if (BLOCKING.has(err.error)) blocked(err);
      else if (err.error === 'flow_expired') {
        password.reset();
        go('password', password.input);
        showAdminError(pwStatus, err, { flow: 'signin' });
      } else {
        wrongCode(statusEl, err);
        onWrong();
      }
    } finally {
      busy(button, false);
    }
  }

  codeForm.addEventListener('submit', (event) => {
    event.preventDefault();
    if (codeButton.disabled) return;
    const code = otp.value();
    if (!/^\d{6}$/.test(code)) {
      showAdminError(codeStatus, { error: 'invalid_input', field: 'code' });
      otp.setError(true);
      otp.focus();
      return;
    }
    verify({ code }, codeStatus, codeButton, () => {
      otp.reset();
      otp.setError(true);
      otp.focus();
    });
  });

  recInput.addEventListener('input', () => {
    const tidy = formatRecoveryTyping(recInput.value);
    if (tidy !== recInput.value) recInput.value = tidy;
    clearFieldError(recInput);
  });
  fgRecovery.addEventListener('input', () => {
    const tidy = formatRecoveryTyping(fgRecovery.value);
    if (tidy !== fgRecovery.value) fgRecovery.value = tidy;
    clearFieldError(fgRecovery);
  });

  recForm.addEventListener('submit', (event) => {
    event.preventDefault();
    if (recButton.disabled) return;
    const code = normaliseRecoveryInput(recInput.value);
    if (!code) {
      markFieldError(recInput, showAdminError(recStatus, { error: 'invalid_input', field: 'recoveryCode' }));
      recInput.focus();
      return;
    }
    verify({ recoveryCode: code }, recStatus, recButton, () => {
      recInput.select();
      recInput.focus();
    });
  });

  qs('#use-recovery', area).addEventListener('click', () => {
    clearStatus(recStatus);
    recInput.value = '';
    go('recovery', recInput);
  });
  qs('#use-code', area).addEventListener('click', () => {
    clearStatus(codeStatus);
    otp.reset();
    go('code');
    otp.focus();
  });
  for (const btn of area.querySelectorAll('[data-action="back"]')) {
    btn.addEventListener('click', () => {
      clearStatus(pwStatus);
      go('password', emailInput.value ? password.input : emailInput);
    });
  }

  fgForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (fgButton.disabled) return;
    clearFieldError(fgEmail);
    clearFieldError(fgRecovery);
    const email = fgEmail.value.trim();
    const code = fgOtp.value();
    const recoveryCode = normaliseRecoveryInput(fgRecovery.value);
    if (!looksLikeEmail(email)) {
      markFieldError(fgEmail, showAdminError(fgStatus, { error: 'invalid_input', field: 'email' }));
      fgEmail.focus();
      return;
    }
    if (!/^\d{6}$/.test(code)) {
      showAdminError(fgStatus, { error: 'invalid_input', field: 'code' });
      fgOtp.setError(true);
      fgOtp.focus();
      return;
    }
    if (!recoveryCode) {
      markFieldError(fgRecovery, showAdminError(fgStatus, { error: 'invalid_input', field: 'recoveryCode' }));
      fgRecovery.focus();
      return;
    }
    busy(fgButton, true);
    try {
      await api('POST', '/api/admin/forgot', { email, code, recoveryCode });
      clearStatus(fgStatus);
      fgOtp.reset();
      fgRecovery.value = '';
      newPw.reset();
      confirmPw.reset();
      clearStatus(npStatus);
      go('newpw', newPw.input);
    } catch (err) {
      if (BLOCKING.has(err.error)) blocked(err, fgStatus, fgButton, 'forgot');
      else {
        showAdminError(fgStatus, err, { flow: 'forgot' });
        fgOtp.reset();
        fgOtp.focus();
      }
    } finally {
      busy(fgButton, false);
    }
  });

  npForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (npButton.disabled) return;
    const st = newPw.state();
    if (!st.ok) {
      newPw.setInvalid(true);
      showAdminError(npStatus, { error: 'weak_password' });
      newPw.focus();
      return;
    }
    if (!confirmPw.matches()) {
      confirmPw.setInvalid(true);
      showStatus(npStatus, 'error', t('admin.passwordsDiffer'));
      confirmPw.focus();
      return;
    }
    busy(npButton, true);
    try {
      await api('POST', '/api/admin/forgot/complete', { password: newPw.value() });
      newPw.reset();
      confirmPw.reset();
      options.onSignedIn({ passwordReset: true });
    } catch (err) {
      if (err.error === 'weak_password') {
        if (err.rules) newPw.showServerRules(err.rules);
        showAdminError(npStatus, err);
        newPw.focus();
      } else if (err.error === 'flow_expired') {
        go('forgot', fgEmail);
        showAdminError(fgStatus, err, { flow: 'forgot' });
      } else if (BLOCKING.has(err.error)) {
        showAdminError(npStatus, err);
        holdButton(npButton, err.retryAfter || 60);
      } else {
        showAdminError(npStatus, err);
      }
    } finally {
      busy(npButton, false);
    }
  });

  return {
    /**
     * Shows step 1, optionally with a notice (an error code or object).
     * @param {object|string} [notice]
     */
    show(notice) {
      area.hidden = false;
      footer.hidden = false;
      if (notice) {
        const { kind, parts } = describeAdminError(notice);
        showStatus(pwStatus, kind, parts);
      } else {
        clearStatus(pwStatus);
      }
      go('password', emailInput.value ? password.input : emailInput);
    },
    hide() {
      area.hidden = true;
      footer.hidden = true;
    }
  };
}
