/*
 * fillmycheque - shared steps of "set up your password" and "forgot password"
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { api } from '../lib/api.js';
import { createCodeStep } from '../lib/code-step.js';
import { holdButton, isHeld } from '../lib/countdown.js';
import { qs } from '../lib/dom.js';
import { t } from '../lib/i18n.js';
import { createPasswordField } from '../lib/password-field.js';
import { clearFieldError, clearStatus, markFieldError, showError, showStatus } from '../lib/status.js';
import { looksLikeEmail } from '../lib/validate.js';

/**
 * Wires the email, code and new-password steps of the setup or reset page.
 * Every answer of the start step is the same, whatever the email, so the
 * page never shows whether an account exists.
 * @param {{ flow: 'setup'|'reset', startPath: string, verifyPath: string, completePath: string,
 *   onDone: () => void }} options
 */
export function runPasswordFlow(options) {
  const { flow } = options;
  const context = { flow };

  const stepEmail = qs('#step-email');
  const stepCode = qs('#step-code');
  const stepPassword = qs('#step-password');
  const steps = [stepEmail, stepCode, stepPassword];

  const emailForm = qs('#email-form');
  const emailInput = qs('#email');
  const emailStatus = qs('#email-status');
  const emailButton = qs('#email-submit');

  const passwordForm = qs('#password-form');
  const passwordStatus = qs('#password-status');
  const passwordButton = qs('#password-submit');

  let email = '';
  let busy = false;

  const newPassword = createPasswordField({
    id: 'new-password',
    label: 'auth.newPassword',
    autocomplete: 'new-password',
    withRules: true,
    emailGetter: () => email,
    onInput: () => updateSaveState()
  });
  const confirmPassword = createPasswordField({
    id: 'confirm-password',
    label: 'auth.confirmPassword',
    autocomplete: 'new-password',
    matchWith: { value: () => newPassword.value() },
    onInput: () => updateSaveState()
  });
  qs('#new-password-slot').appendChild(newPassword.element);
  qs('#confirm-password-slot').appendChild(confirmPassword.element);
  newPassword.input.addEventListener('input', () => confirmPassword.refresh());

  function show(step, focusTarget) {
    for (const s of steps) s.hidden = s !== step;
    if (focusTarget) focusTarget.focus();
  }

  function updateSaveState() {
    // A message about the previous attempt no longer applies once the
    // person edits the passwords; the checklist shows the live state.
    if (passwordStatus.firstChild && !busy) clearStatus(passwordStatus);
    const ready = newPassword.state().ok && confirmPassword.matches();
    // Still focusable and clickable, so a click explains what is missing.
    passwordButton.setAttribute('aria-disabled', ready ? 'false' : 'true');
  }

  const codeStep = createCodeStep({
    section: stepCode,
    flow,
    verifyPath: options.verifyPath,
    describedBy: 'code-sent',
    onVerified: () => {
      qs('#password-username').value = email;
      newPassword.reset();
      confirmPassword.reset();
      clearStatus(passwordStatus);
      updateSaveState();
      show(stepPassword, newPassword.input);
    },
    onRestart: (err) => restart(err)
  });

  function restart(err) {
    codeStep.stop();
    if (err) showError(emailStatus, err, context);
    else clearStatus(emailStatus);
    show(stepEmail, emailInput);
  }

  emailForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (busy || emailButton.disabled) return;
    const typed = emailInput.value.trim();
    if (!looksLikeEmail(typed)) {
      markFieldError(emailInput, showError(emailStatus, { error: 'invalid_input', field: 'email' }));
      emailInput.focus();
      return;
    }
    busy = true;
    emailButton.disabled = true;
    emailButton.setAttribute('aria-busy', 'true');
    try {
      const answer = await api('POST', options.startPath, { email: typed });
      email = typed.toLowerCase();
      // Echo back what was typed (never anything from the server) so a
      // mistyped address is easy to spot.
      const sentTo = stepCode.querySelector('[data-role="sent-to"]');
      // The typed address replaces the "this email" stand-in for good.
      sentTo.removeAttribute('data-i18n');
      sentTo.textContent = typed;
      clearStatus(emailStatus);
      show(stepCode);
      codeStep.start(answer);
      codeStep.focus();
    } catch (err) {
      showError(emailStatus, err, context);
      if (err.error === 'rate_limited') holdButton(emailButton, err.retryAfter || 60);
    } finally {
      busy = false;
      emailButton.removeAttribute('aria-busy');
      // Ready again for "Use a different email", unless a wait is shown on it.
      if (!isHeld(emailButton)) emailButton.disabled = false;
    }
  });
  emailInput.addEventListener('input', () => clearFieldError(emailInput));

  passwordForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (busy) return;
    const state = newPassword.state();
    clearFieldError(newPassword.input);
    clearFieldError(confirmPassword.input);
    if (!state.ok) {
      markFieldError(newPassword.input, showError(passwordStatus, 'weak_password', context));
      newPassword.focus();
      return;
    }
    if (!confirmPassword.matches()) {
      markFieldError(confirmPassword.input,
        showStatus(passwordStatus, 'error', t('auth.passwordsDiffer')));
      confirmPassword.focus();
      return;
    }
    busy = true;
    passwordButton.setAttribute('aria-busy', 'true');
    passwordButton.disabled = true;
    try {
      await api('POST', options.completePath, { password: newPassword.value() });
      clearStatus(passwordStatus);
      options.onDone();
    } catch (err) {
      if (err.error === 'flow_expired') {
        restart(err);
      } else {
        const msg = showError(passwordStatus, err, context);
        if (err.error === 'weak_password' && err.rules) {
          newPassword.showServerRules(err.rules);
          markFieldError(newPassword.input, msg);
          newPassword.focus();
        } else if (err.error === 'rate_limited') {
          holdButton(passwordButton, err.retryAfter || 60);
        }
      }
    } finally {
      busy = false;
      passwordButton.removeAttribute('aria-busy');
      if (!isHeld(passwordButton)) passwordButton.disabled = false;
    }
  });

  updateSaveState();
}
