/*
 * fillmycheque - sign-in page: password step, then the emailed code
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { api } from '../lib/api.js';
import { createCodeStep } from '../lib/code-step.js';
import { holdButton, isHeld, releaseButton } from '../lib/countdown.js';
import { h, qs } from '../lib/dom.js';
import { t } from '../lib/i18n.js';
import { initPageLanguage } from '../lib/lang-switch.js';
import { createPasswordField } from '../lib/password-field.js';
import { clearFieldError, clearStatus, markFieldError, showError, showStatus } from '../lib/status.js';
import { looksLikeEmail } from '../lib/validate.js';

const APP_URL = '/app';

await initPageLanguage();

const stepPassword = qs('#step-password');
const stepCode = qs('#step-code');
const signinForm = qs('#signin-form');
const signinStatus = qs('#signin-status');
const signinButton = qs('#signin-submit');
const emailInput = qs('#email');

const password = createPasswordField({
  id: 'password',
  label: 'auth.signin.password',
  autocomplete: 'current-password',
  labelExtra: h('a', { href: '/reset', class: 'only-wide', i18n: 'auth.signin.forgot' })
});
qs('#password-slot').appendChild(password.element);

let busy = false;

function showPasswordStep(focus) {
  stepCode.hidden = true;
  stepPassword.hidden = false;
  if (focus) focus.focus();
}

/** Pauses and locks show on step 1 with the wait on the Sign in button. */
function showBlocked(err) {
  showPasswordStep();
  showError(signinStatus, err, { flow: 'signin' });
  holdButton(signinButton, err.retryAfter || 900);
  qs('#signin-title').focus();
  return true;
}

const codeStep = createCodeStep({
  section: stepCode,
  flow: 'signin',
  verifyPath: '/api/auth/verify',
  describedBy: 'code-sent',
  onVerified: () => {
    window.location.assign(APP_URL);
  },
  onRestart: (err) => {
    password.reset();
    if (err) showError(signinStatus, err, { flow: 'signin' });
    else clearStatus(signinStatus);
    showPasswordStep(emailInput.value ? password.input : emailInput);
  },
  onBlocked: showBlocked
});

function validate() {
  const email = emailInput.value.trim();
  clearFieldError(emailInput);
  clearFieldError(password.input);
  if (!looksLikeEmail(email)) {
    markFieldError(emailInput, showError(signinStatus, { error: 'invalid_input', field: 'email' }));
    emailInput.focus();
    return null;
  }
  if (!password.value()) {
    markFieldError(password.input, showError(signinStatus, { error: 'invalid_input', field: 'password' }));
    password.focus();
    return null;
  }
  return { email, password: password.value() };
}

async function onSubmit(event) {
  event.preventDefault();
  if (busy || signinButton.disabled) return;
  const body = validate();
  if (!body) return;
  busy = true;
  signinButton.disabled = true;
  signinButton.setAttribute('aria-busy', 'true');
  try {
    const answer = await api('POST', '/api/auth/signin', body);
    clearStatus(signinStatus);
    qs('#code-email').textContent = answer.masked || '';
    stepPassword.hidden = true;
    stepCode.hidden = false;
    codeStep.start(answer);
    codeStep.focus();
  } catch (err) {
    // Email and password stay filled in so they can be checked with "Show".
    if (err.error === 'paused' || err.error === 'locked') {
      showBlocked(err);
    } else {
      showError(signinStatus, err, { flow: 'signin' });
      if (err.error === 'too_many_codes' || err.error === 'rate_limited' || err.error === 'resend_wait') {
        holdButton(signinButton, err.retryAfter || 60);
      }
      if (err.error === 'bad_credentials') password.focus();
    }
  } finally {
    busy = false;
    signinButton.removeAttribute('aria-busy');
    // Ready again for "Back to sign in", unless a wait is being shown on it.
    if (!isHeld(signinButton)) signinButton.disabled = false;
  }
}

signinForm.addEventListener('submit', onSubmit);
emailInput.addEventListener('input', () => {
  clearFieldError(emailInput);
  // A different email is a different account: a pause shown for the
  // previous one should not block it.
  releaseButton(signinButton);
});

// One-time notice left by the profile page (account deleted, logged out
// everywhere). Only known words are shown; the key is removed at once.
const NOTICES = {
  deleted: 'auth.signin.notice.deleted',
  logged_out_all: 'auth.signin.notice.loggedOutAll'
};
try {
  const notice = window.sessionStorage.getItem('fmc.notice');
  window.sessionStorage.removeItem('fmc.notice');
  if (notice && Object.hasOwn(NOTICES, notice)) showStatus(signinStatus, 'ok', t(NOTICES[notice]));
} catch {
  // Storage blocked: no notice.
}

// Someone already signed in goes straight to the app.
api('GET', '/api/me').then(() => window.location.replace(APP_URL), () => {});
