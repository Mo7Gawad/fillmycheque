/*
 * fillmycheque - one-time admin setup page: token and password, QR code, first code, recovery codes
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { groupKey } from '../admin/codes.js';
import { showAdminError } from '../admin/messages.js';
import { createRecoveryCodes } from '../admin/recovery-codes.js';
import { api } from '../lib/api.js';
import { holdButton, isHeld } from '../lib/countdown.js';
import { h, qs, showOnly } from '../lib/dom.js';
import { initPageLanguage } from '../lib/lang-switch.js';
import { createOtpInput } from '../lib/otp-input.js';
import { createPasswordField } from '../lib/password-field.js';
import { drawQr, qrMatrix } from '../lib/qr.js';
import { clearFieldError, clearStatus, markFieldError } from '../lib/status.js';
import { looksLikeEmail } from '../lib/validate.js';

await initPageLanguage();

const ADMIN_URL = '/admin';
const BLOCKING = new Set(['paused', 'locked', 'rate_limited']);

const steps = {
  loading: qs('#step-loading'),
  closed: qs('#step-closed'),
  start: qs('#step-start'),
  scan: qs('#step-scan'),
  confirm: qs('#step-confirm'),
  codes: qs('#step-codes')
};
const all = Object.values(steps);

function go(name, focusEl) {
  showOnly(steps[name], all);
  const target = focusEl || qs('h1', steps[name]);
  if (target) target.focus();
}

// ---------- Before step 1 ----------
const startForm = qs('#start-form');
const startStatus = qs('#start-status');
const startButton = qs('#start-submit');
const emailInput = qs('#setup-email');
const token = createPasswordField({ id: 'setup-token', label: 'adminSetup.token', autocomplete: 'off' });
qs('#token-slot').appendChild(token.element);
const password = createPasswordField({
  id: 'setup-password', label: 'adminSetup.newPassword', autocomplete: 'new-password', withRules: true,
  emailGetter: () => emailInput.value.trim()
});
qs('#password-slot').appendChild(password.element);
emailInput.addEventListener('input', () => {
  clearFieldError(emailInput);
  password.refresh();
});

function busy(button, on) {
  if (on) {
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
  } else {
    button.removeAttribute('aria-busy');
    if (!isHeld(button)) button.disabled = false;
  }
}

function showQr(answer) {
  const canvas = qs('#qr-canvas');
  try {
    drawQr(canvas, qrMatrix(answer.otpauthUri), { cell: 6 });
  } catch {
    // The manual key always works, even if drawing failed.
    setManual(true);
  }
  qs('#manual-secret').textContent = groupKey(answer.secret);
}

startForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (startButton.disabled) return;
  clearFieldError(emailInput);
  if (!token.value()) {
    markFieldError(token.input, showAdminError(startStatus, { error: 'invalid_input', field: 'token' }));
    token.focus();
    return;
  }
  const email = emailInput.value.trim();
  if (!looksLikeEmail(email)) {
    markFieldError(emailInput, showAdminError(startStatus, { error: 'invalid_input', field: 'email' }));
    emailInput.focus();
    return;
  }
  if (!password.state().ok) {
    password.setInvalid(true);
    showAdminError(startStatus, { error: 'weak_password' });
    password.focus();
    return;
  }
  busy(startButton, true);
  try {
    const answer = await api('POST', '/api/admin/setup/start', { token: token.value(), email, password: password.value() });
    clearStatus(startStatus);
    showQr(answer);
    token.reset();
    password.reset();
    go('scan');
  } catch (err) {
    if (err.error === 'setup_closed') {
      go('closed');
      return;
    }
    showAdminError(startStatus, err, { flow: 'setup' });
    if (err.error === 'weak_password') {
      if (err.rules) password.showServerRules(err.rules);
      password.focus();
    } else if (BLOCKING.has(err.error)) {
      holdButton(startButton, err.retryAfter || 60);
    } else if (err.error === 'bad_credentials') {
      token.focus();
    }
  } finally {
    busy(startButton, false);
  }
});

// ---------- Step 1: QR ----------
const manualToggle = qs('#manual-toggle');
const manual = qs('#manual-key');

function setManual(open) {
  manual.hidden = !open;
  manualToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
}
manualToggle.addEventListener('click', () => setManual(manual.hidden));

const otp = createOtpInput({ describedBy: 'confirm-lead', onComplete: () => confirmForm.requestSubmit() });
qs('#confirm-otp-slot').appendChild(otp.element);

qs('#scan-next').addEventListener('click', () => {
  otp.reset();
  clearStatus(confirmStatus);
  go('confirm');
  otp.focus();
});

// ---------- Step 2: confirm ----------
const confirmForm = qs('#confirm-form');
const confirmStatus = qs('#confirm-status');
const confirmButton = qs('#confirm-submit');
qs('#confirm-back').addEventListener('click', () => go('scan'));

confirmForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (confirmButton.disabled) return;
  const code = otp.value();
  if (!/^\d{6}$/.test(code)) {
    showAdminError(confirmStatus, { error: 'invalid_input', field: 'code' });
    otp.setError(true);
    otp.focus();
    return;
  }
  busy(confirmButton, true);
  try {
    const answer = await api('POST', '/api/admin/setup/confirm', { code });
    showCodes(answer.recoveryCodes);
  } catch (err) {
    if (err.error === 'flow_expired') {
      go('start');
      showAdminError(startStatus, err, { flow: 'setup' });
      return;
    }
    showAdminError(confirmStatus, err, { flow: 'setup' });
    if (BLOCKING.has(err.error)) holdButton(confirmButton, err.retryAfter || 60);
    otp.reset();
    otp.setError(true);
    otp.focus();
  } finally {
    busy(confirmButton, false);
  }
});

// ---------- Step 3: recovery codes ----------
const finish = qs('#codes-finish');
const recovery = createRecoveryCodes({
  idPrefix: 'codes',
  onSavedChange: (saved) => {
    finish.disabled = !saved;
  }
});
qs('#codes-slot').appendChild(recovery.element);

function showCodes(list) {
  recovery.setCodes(list);
  go('codes');
}

finish.addEventListener('click', () => {
  if (!recovery.isSaved()) return;
  recovery.clear();
  window.location.assign(ADMIN_URL);
});

// Leaving with codes on screen loses them for good: ask first.
window.addEventListener('beforeunload', (event) => {
  if (recovery.hasCodes() && !recovery.isSaved()) {
    event.preventDefault();
    event.returnValue = '';
  }
});

// ---------- Start ----------
(async function boot() {
  try {
    const status = await api('GET', '/api/admin/setup/status');
    if (status.open) go('start', qs('#start-title'));
    else go('closed');
  } catch (err) {
    go('closed');
    const lead = qs('#step-closed .auth-lead');
    const box = h('div', { class: 'status-region' });
    lead.after(box);
    showAdminError(box, err);
  }
})();
