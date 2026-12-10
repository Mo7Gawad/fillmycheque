/*
 * fillmycheque - admin profile page (#profile): name, password, authenticator, recovery codes, sign-ins
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { holdButton } from '../lib/countdown.js';
import { confirmDialog } from '../lib/dialog.js';
import { h, replaceChildren } from '../lib/dom.js';
import { formatDate } from '../lib/format.js';
import { onLangChange, t, tNodes } from '../lib/i18n.js';
import { openFormDialog } from '../lib/form-dialog.js';
import { createOtpInput } from '../lib/otp-input.js';
import { createPasswordField } from '../lib/password-field.js';
import { createNameForm, passwordChangedText, sessionsList } from '../lib/profile-common.js';
import { drawQr, qrMatrix } from '../lib/qr.js';
import { clearFieldError, clearStatus, markFieldError, showStatus } from '../lib/status.js';
import { formatRecoveryTyping, groupKey, normaliseRecoveryInput, RECOVERY_TOTAL, recoveryLeftText } from './codes.js';
import { describeAdminError, showAdminError } from './messages.js';
import { createRecoveryCodes } from './recovery-codes.js';
import { adminPanelOptions } from './sender.js';
import { createMailSenderPanel } from '../lib/mail-sender.js';
import { call } from './state.js';

/** At or below this many recovery codes left the count is shown as a warning. */
export const RECOVERY_WARN_AT = 3;

const BLOCKING = new Set(['paused', 'locked', 'rate_limited']);

/**
 * How the recovery code count is shown: "9 of 10 left", amber with ⚠ at
 * three or fewer.
 * @param {number} left
 * @returns {{ left: number, text: string, warn: boolean }}
 */
export function recoveryCountState(left) {
  const n = Number.isFinite(left) && left > 0 ? Math.floor(left) : 0;
  return { left: n, text: t('admin.profile.codesLeft', { n, total: RECOVERY_TOTAL }), warn: n <= RECOVERY_WARN_AT };
}

/**
 * Status line of the authenticator card.
 * @param {string|null|undefined} since when the current authenticator was set up
 * @param {number} [now]
 * @returns {string} e.g. " · set up 7 Dec" ('' when unknown)
 */
export function totpSinceText(since, now = Date.now()) {
  const day = since ? formatDate(since, now) : '';
  return day ? ' · ' + t('admin.profile.setUp', { date: day }) : '';
}

const page = { deps: null, me: null, els: {} };

// `title` is a dictionary key.
function card(id, title, ...children) {
  return h('section', { class: 'card pf-card', id, 'aria-labelledby': id + '-title' },
    h('h2', { class: 'pf-card__title', id: id + '-title', tabindex: '-1' }, h('span', { i18n: title })),
    children);
}

/** Shows a code error and, after a pause or lock, keeps the dialog from submitting. */
function codeFailed(ui, otp, err, state, context) {
  otp.reset();
  otp.setError(true);
  if (err.error === 'paused' || err.error === 'locked') {
    const { kind, parts } = describeAdminError(err, context);
    showStatus(ui.status, kind, [...parts, ' ', t('admin.stepup.tryLater')]);
    otp.setDisabled(true);
    state.blocked = true;
    ui.refresh();
  } else {
    showAdminError(ui.status, err, context);
    otp.focus();
  }
}

function needCode(ui, otp) {
  showAdminError(ui.status, { error: 'invalid_input', field: 'code' });
  otp.setError(true);
  otp.focus();
}

async function refresh() {
  try {
    const me = await page.deps.refreshMe();
    page.me = me;
    paintFacts();
  } catch {
    // The page keeps what it shows; a signed-out answer leaves the console.
  }
}

// ---------- Profile ----------

function profileCard(me) {
  const name = createNameForm({
    id: 'pa-name',
    value: me.name,
    save: async (value) => {
      const answer = await call('PATCH', '/api/admin/me', { name: value });
      return typeof answer.name === 'string' ? answer.name : value;
    },
    showErr: (where, err) => showAdminError(where, err)
  });
  return card('pa-profile', 'admin.profile.title',
    name.element,
    h('div', { class: 'field pf-ro' },
      h('label', { class: 'label', for: 'pa-email', i18n: 'admin.profile.email' }),
      h('div', { class: 'pf-ro__box' },
        h('span', { class: 'pf-ro__lock', 'aria-hidden': 'true' }, '🔒'),
        h('input', { class: 'input pf-ro__input', id: 'pa-email', type: 'email', dir: 'ltr', readOnly: true, value: me.email, 'aria-describedby': 'pa-email-hint' })),
      h('p', { class: 'hint', id: 'pa-email-hint', i18n: 'admin.profile.emailHint' })));
}

// ---------- Password ----------

function passwordCard(me) {
  const status = h('div', { class: 'status-region', id: 'pa-pw-status' });
  const current = createPasswordField({ id: 'pa-current', label: 'admin.profile.currentPassword', autocomplete: 'current-password' });
  const next = createPasswordField({
    id: 'pa-new', label: 'auth.newPassword', autocomplete: 'new-password', withRules: true,
    emailGetter: () => (page.me ? page.me.email : '')
  });
  const submit = h('button', { class: 'btn btn-primary', type: 'submit', i18n: 'admin.profile.changePassword' });
  const otp = createOtpInput({
    label: 'admin.profile.confirmWithCode',
    // The code is usually typed last: send the form once everything is there.
    onComplete: () => {
      if (current.value() && next.value()) form.requestSubmit();
    }
  });
  const username = h('input', { type: 'email', autocomplete: 'username', value: me.email, hidden: true, readOnly: true, tabindex: '-1' });
  const form = h('form', { class: 'pf-pw', novalidate: true },
    username, current.element, next.element, h('div', { class: 'field pa-otp' }, otp.element), status,
    h('div', { class: 'pf-actions' }, submit));
  const changed = h('span', { class: 'muted pf-card__note' });
  const section = card('pa-password', 'auth.signin.password', form);
  section.querySelector('.pf-card__title').append(changed);
  page.els.pwChanged = changed;

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    clearFieldError(current.input);
    clearFieldError(next.input);
    if (!current.value()) {
      markFieldError(current.input, showAdminError(status, { error: 'invalid_input', field: 'password' }));
      current.focus();
      return;
    }
    if (!next.state().ok) {
      next.setInvalid(true);
      markFieldError(next.input, showAdminError(status, { error: 'weak_password' }));
      next.focus();
      return;
    }
    if (next.value() === current.value()) {
      markFieldError(next.input, showStatus(status, 'error', t('admin.profile.samePassword')));
      next.focus();
      return;
    }
    const code = otp.value();
    if (!/^\d{6}$/.test(code)) {
      showAdminError(status, { error: 'invalid_input', field: 'code' });
      otp.setError(true);
      otp.focus();
      return;
    }
    submit.disabled = true;
    submit.setAttribute('aria-busy', 'true');
    const body = { currentPassword: current.value(), newPassword: next.value(), code };
    try {
      await call('POST', '/api/admin/password', body);
    } catch (err) {
      submit.removeAttribute('aria-busy');
      submit.disabled = false;
      if (err.error === 'signed_out') return;
      const msg = showAdminError(status, err);
      if (err.error === 'bad_password') {
        otp.reset();
        markFieldError(current.input, msg);
        current.focus();
      } else if (err.error === 'weak_password') {
        if (err.rules) next.showServerRules(err.rules);
        markFieldError(next.input, msg);
        next.focus();
      } else if (err.error === 'bad_code') {
        otp.reset();
        otp.setError(true);
        otp.focus();
      } else if (BLOCKING.has(err.error)) {
        otp.reset();
        holdButton(submit, err.retryAfter || 60);
      }
      return;
    }
    submit.removeAttribute('aria-busy');
    submit.disabled = false;
    current.reset();
    next.reset();
    otp.reset();
    const msg = showStatus(status, 'ok', t('admin.profile.passwordChanged'));
    msg.tabIndex = -1;
    msg.focus();
    refresh();
  });
  return section;
}

// ---------- Authenticator and recovery codes ----------

function authenticatorCard() {
  const status = h('div', { class: 'status-region', id: 'pa-auth-status' });
  const since = h('span');
  const count = h('span', { class: 'pa-count' });
  const generate = h('button', { class: 'btn btn-sm', type: 'button', 'aria-describedby': 'pa-codes-note', onClick: () => regenerate(status),
    i18n: 'admin.profile.generate' });
  const replace = h('button', { class: 'btn btn-sm', type: 'button', 'aria-describedby': 'pa-replace-note', onClick: () => replaceAuthenticator(status),
    i18n: 'admin.profile.replaceButton' });
  page.els.since = since;
  page.els.count = count;
  return card('pa-auth', 'admin.profile.authTitle',
    h('div', { class: 'status status--ok pa-connected', role: 'status' },
      h('span', { class: 'status__icon', 'aria-hidden': 'true' }, '✓'),
      h('span', { class: 'status__text' }, h('b', { i18n: 'admin.profile.connected' }), since)),
    h('ul', { class: 'pf-list pa-auth-list' },
      h('li', { class: 'pf-list__item' },
        h('span', { class: 'pf-list__main' }, h('b', { i18n: 'admin.profile.codesLabel' }), ' ', count,
          h('span', { class: 'muted small pf-list__sub', id: 'pa-codes-note', i18n: 'admin.profile.codesNote' })),
        generate),
      h('li', { class: 'pf-list__item' },
        h('span', { class: 'pf-list__main' }, h('b', { i18n: 'admin.profile.replaceTitle' }), ' ', h('span', { i18n: 'admin.profile.newPhone' }),
          h('span', { class: 'muted small pf-list__sub', id: 'pa-replace-note', i18n: 'admin.profile.replaceNote' })),
        replace)),
    status);
}

function paintFacts() {
  const me = page.me;
  if (!me) return;
  if (page.els.since) page.els.since.textContent = totpSinceText(me.totpSince);
  if (page.els.count) {
    const state = recoveryCountState(me.recoveryLeft);
    page.els.count.className = 'pa-count' + (state.warn ? ' pa-count--warn' : '');
    replaceChildren(page.els.count, state.warn ? h('span', { 'aria-hidden': 'true' }, '⚠ ') : null, state.text,
      state.warn ? h('span', { class: 'sr-only' }, ' ', t('admin.profile.runningLow')) : null);
  }
  if (page.els.pwChanged) {
    const text = passwordChangedText(me.passwordChangedAt);
    page.els.pwChanged.textContent = text ? ' · ' + text : '';
  }
  if (page.els.signins) replaceChildren(page.els.signins, sessionsList(me.sessions, { withTime: true }));
}

/** Asks for an authenticator code, then shows the new set of recovery codes once. */
async function regenerate(status) {
  clearStatus(status);
  let otp = null;
  const state = { blocked: false };
  const codes = await openFormDialog({
    title: t('admin.profile.regenTitle'),
    body: [
      h('p', { i18n: 'admin.profile.regenText' }),
      h('div', { class: 'stepup__otp' })
    ],
    submitLabel: t('admin.profile.generate'),
    canSubmit: () => !state.blocked,
    onOpen(ui) {
      otp = createOtpInput({ label: 'admin.codeFromApp', onComplete: () => ui.dialog.querySelector('form').requestSubmit() });
      ui.dialog.querySelector('.stepup__otp').appendChild(otp.element);
      otp.focus();
    },
    async onSubmit(ui) {
      const code = otp.value();
      if (!/^\d{6}$/.test(code)) return needCode(ui, otp) || false;
      try {
        const answer = await call('POST', '/api/admin/recovery-codes', { code });
        return Array.isArray(answer.recoveryCodes) ? answer.recoveryCodes : [];
      } catch (err) {
        if (err.error === 'signed_out') return 'signed_out';
        codeFailed(ui, otp, err, state, { flow: 'stepup' });
        return false;
      }
    }
  });
  if (!Array.isArray(codes)) return;
  const saved = await showNewCodes(codes);
  if (saved) showStatus(status, 'ok', t('admin.profile.codesReady'));
  else showStatus(status, 'warn', t('admin.profile.codesNotSaved'));
  refresh();
}

/**
 * Shows a new set of recovery codes in a dialog that can only be closed
 * once "I've saved them" is ticked (the codes are never shown again).
 * @param {string[]} codes
 * @returns {Promise<boolean>} true when the codes were confirmed as saved
 */
async function showNewCodes(codes) {
  let refreshDialog = () => {};
  const panel = createRecoveryCodes({
    idPrefix: 'pa-codes',
    intro: 'admin.codes.oldGone',
    onSavedChange: () => refreshDialog()
  });
  const guard = (event) => {
    if (!panel.isSaved()) {
      event.preventDefault();
      event.returnValue = '';
    }
  };
  window.addEventListener('beforeunload', guard);
  panel.setCodes(codes);
  let saved = false;
  try {
    const done = await openFormDialog({
      title: t('admin.profile.newCodesTitle'),
      body: panel.element,
      submitLabel: t('common.done'),
      cancelLabel: null,
      canCancel: () => panel.isSaved(),
      canSubmit: () => panel.isSaved(),
      initialFocus: panel.savedBox,
      onOpen(ui) {
        refreshDialog = ui.refresh;
        ui.dialog.classList.add('dialog--wide');
      },
      onSubmit: () => true
    });
    saved = done === true && panel.isSaved();
  } finally {
    window.removeEventListener('beforeunload', guard);
    panel.clear();
  }
  return saved;
}

/**
 * Replaces the authenticator: confirm with the current code (or a recovery
 * code), scan the new QR code, then confirm a code from the new entry.
 */
async function replaceAuthenticator(status) {
  clearStatus(status);
  let otp = null;
  let useRecovery = false;
  const state = { blocked: false };
  const otpSlot = h('div', { class: 'stepup__otp' });
  const recoveryInput = h('input', {
    class: 'input input-code', id: 'pa-replace-recovery', type: 'text', dir: 'ltr', autocomplete: 'off', autocapitalize: 'characters',
    spellcheck: 'false', maxlength: '12', placeholder: 'XXXX-XXXX'
  });
  const recoveryField = h('div', { class: 'field', hidden: true },
    h('label', { class: 'label', for: 'pa-replace-recovery', i18n: 'admin.profile.recoveryCode' }), recoveryInput,
    h('p', { class: 'hint', i18n: 'admin.profile.usesUp' }));
  const toggle = h('button', { class: 'btn-link', type: 'button', i18n: 'admin.profile.useRecovery' });
  recoveryInput.addEventListener('input', () => {
    recoveryInput.value = formatRecoveryTyping(recoveryInput.value);
    recoveryInput.removeAttribute('aria-invalid');
  });

  const answer = await openFormDialog({
    title: t('admin.profile.replaceTitle'),
    body: [
      h('p', { i18n: 'admin.profile.replaceText' }),
      otpSlot, recoveryField, h('p', { class: 'pa-toggle-row' }, toggle)
    ],
    submitLabel: t('common.continue'),
    canSubmit: () => !state.blocked,
    onOpen(ui) {
      otp = createOtpInput({ label: 'admin.codeFromApp', onComplete: () => ui.dialog.querySelector('form').requestSubmit() });
      otpSlot.appendChild(otp.element);
      toggle.addEventListener('click', () => {
        useRecovery = !useRecovery;
        otpSlot.hidden = useRecovery;
        recoveryField.hidden = !useRecovery;
        const key = useRecovery ? 'admin.profile.useCode' : 'admin.profile.useRecovery';
        toggle.setAttribute('data-i18n', key);
        toggle.textContent = t(key);
        clearStatus(ui.status);
        if (useRecovery) recoveryInput.focus();
        else otp.focus();
      });
      otp.focus();
    },
    async onSubmit(ui) {
      let body;
      if (useRecovery) {
        const code = normaliseRecoveryInput(recoveryInput.value);
        if (!code) {
          recoveryInput.setAttribute('aria-invalid', 'true');
          showAdminError(ui.status, { error: 'invalid_input', field: 'recoveryCode' });
          recoveryInput.focus();
          return false;
        }
        body = { recoveryCode: code };
      } else {
        const code = otp.value();
        if (!/^\d{6}$/.test(code)) return needCode(ui, otp) || false;
        body = { code };
      }
      try {
        const started = await call('POST', '/api/admin/totp/replace/start', body);
        return { ...started, usedRecovery: useRecovery };
      } catch (err) {
        if (err.error === 'signed_out') return 'signed_out';
        if (useRecovery) {
          recoveryInput.setAttribute('aria-invalid', 'true');
          if (err.error === 'paused' || err.error === 'locked') {
            state.blocked = true;
            recoveryInput.disabled = true;
            ui.refresh();
          }
          showAdminError(ui.status, err, { flow: 'stepup' });
          return false;
        }
        codeFailed(ui, otp, err, state, { flow: 'stepup' });
        return false;
      }
    }
  });
  if (!answer || typeof answer !== 'object') return;
  if (answer.usedRecovery) refresh();
  const result = await scanNewPhone(answer);
  if (result === true) {
    const parts = [t('admin.profile.replaced')];
    if (answer.usedRecovery && page.me) parts.push(' ' + recoveryLeftText(Math.max(0, page.me.recoveryLeft)));
    showStatus(status, 'ok', parts);
    refresh();
  } else if (result === 'expired') {
    showStatus(status, 'warn', t('admin.profile.timedOut'));
  } else if (result !== 'signed_out') {
    if (answer.usedRecovery) {
      // A recovery code was spent in step 1, so "Nothing changed" would be
      // wrong: "The authenticator was not replaced. " and the codes left.
      const left = page.me ? recoveryLeftText(Math.max(0, page.me.recoveryLeft)) : t('admin.profile.oneCodeUsed');
      showStatus(status, 'info', t('admin.profile.notReplaced') + ' ' + left);
    } else {
      showStatus(status, 'info', t('admin.profile.nothingChanged'));
    }
  }
}

/**
 * Second step of the replacement: QR code (and the key for manual entry),
 * then a code from the new entry. Resolves true when it is connected.
 * @param {{ otpauthUri: string, secret: string }} answer
 * @returns {Promise<true|'expired'|'signed_out'|null>}
 */
function scanNewPhone(answer) {
  let otp = null;
  const canvas = h('canvas', { class: 'qr__canvas', role: 'img', i18nAttr: { 'aria-label': 'admin.profile.qrLabel' } });
  const manual = h('dl', { class: 'manual', id: 'pa-manual-key', hidden: true },
    h('dt', { i18n: 'adminSetup.account' }), h('dd', { dir: 'ltr' }, 'fillmycheque · admin'),
    h('dt', { i18n: 'adminSetup.key' }), h('dd', { dir: 'ltr' }, h('code', { class: 'manual__key' }, groupKey(answer.secret))),
    h('dt', { i18n: 'adminSetup.type' }), h('dd', { i18n: 'adminSetup.timeBased' }));
  const manualToggle = h('button', { class: 'btn-link', type: 'button', 'aria-expanded': 'false', 'aria-controls': 'pa-manual-key',
    i18n: 'adminSetup.manualToggle' });
  manualToggle.addEventListener('click', () => {
    manual.hidden = !manual.hidden;
    manualToggle.setAttribute('aria-expanded', manual.hidden ? 'false' : 'true');
  });
  try {
    drawQr(canvas, qrMatrix(answer.otpauthUri), { cell: 5 });
  } catch {
    // The manual key always works, even if drawing failed.
    canvas.hidden = true;
    manual.hidden = false;
    manualToggle.setAttribute('aria-expanded', 'true');
  }
  const otpSlot = h('div', { class: 'stepup__otp' });
  return openFormDialog({
    title: t('admin.profile.addPhoneTitle'),
    body: [
      h('ol', { class: 'setup-steps' },
        h('li', null, tNodes('admin.profile.scan1', { app: { strong: 'Microsoft Authenticator' } })),
        h('li', null, tNodes('adminSetup.scan2', { plus: { strong: '+' }, other: { strong: t('adminSetup.scanOther') } })),
        h('li', { i18n: 'adminSetup.scan3' })),
      h('div', { class: 'qr' }, canvas),
      manualToggle, manual,
      h('p', { class: 'pa-scan-lead', id: 'pa-scan-lead', i18n: 'admin.profile.scanLead' }),
      otpSlot,
      h('p', { class: 'muted small', i18n: 'adminSetup.wrongTip' })
    ],
    submitLabel: t('admin.profile.confirmPhone'),
    onOpen(ui) {
      ui.dialog.classList.add('dialog--wide');
      otp = createOtpInput({ label: 'admin.profile.newEntryCode', describedBy: 'pa-scan-lead', onComplete: () => ui.dialog.querySelector('form').requestSubmit() });
      otpSlot.appendChild(otp.element);
    },
    async onSubmit(ui) {
      const code = otp.value();
      if (!/^\d{6}$/.test(code)) return needCode(ui, otp) || false;
      try {
        await call('POST', '/api/admin/totp/replace/confirm', { code });
        return true;
      } catch (err) {
        if (err.error === 'signed_out') return 'signed_out';
        if (err.error === 'flow_expired') return 'expired';
        otp.reset();
        otp.setError(true);
        showAdminError(ui.status, err, { flow: 'setup' });
        otp.focus();
        return false;
      }
    }
  });
}

// ---------- Recent sign-ins ----------

function signinsCard(me) {
  const status = h('div', { class: 'status-region', id: 'pa-signins-status' });
  const slot = h('div', { class: 'pf-list-slot' }, sessionsList(me.sessions, { withTime: true }));
  page.els.signins = slot;
  const button = h('button', { class: 'btn', type: 'button', 'aria-describedby': 'pa-logoutall-note', onClick: async () => {
    const ok = await confirmDialog({
      title: t('admin.profile.logoutAllTitle'),
      body: t('admin.profile.logoutAllText'),
      confirmLabel: t('admin.profile.logoutAll')
    });
    if (!ok) return;
    try {
      await call('POST', '/api/admin/logout-all', {});
    } catch (err) {
      if (err.error !== 'signed_out') showAdminError(status, err);
      return;
    }
    page.deps.onLoggedOutAll();
  }, i18n: 'admin.profile.logoutAll' });
  return card('pa-signins', 'admin.profile.signins', slot, status,
    h('div', { class: 'pf-actions' }, button, h('span', { class: 'muted small', id: 'pa-logoutall-note', i18n: 'admin.profile.logoutAllNote' })));
}

// ---------- Email sender ----------

let senderPanel = null;

function senderCard() {
  const slot = h('div', { class: 'pf-sender' });
  if (senderPanel) senderPanel.destroy();
  senderPanel = createMailSenderPanel({ root: slot, ...adminPanelOptions('/api/admin/me/mail-sender', 'self') });
  return card('pa-sender', 'sender.title', h('p', { class: 'muted small', i18n: 'admin.sender.ownLead' }), slot);
}

/**
 * Renders the admin profile page into `root` with fresh account details.
 * @param {{ root: HTMLElement, refreshMe: () => Promise<object>, onLoggedOutAll: () => void }} deps
 * @returns {Promise<void>}
 */
export async function showAdminProfile(deps) {
  page.deps = deps;
  page.els = {};
  let me;
  try {
    me = await deps.refreshMe();
  } catch (err) {
    if (err && err.error === 'signed_out') return;
    const status = h('div', { class: 'status-region' });
    replaceChildren(deps.root, h('div', { class: 'card' }, h('h1', { id: 'profile-title', tabindex: '-1', i18n: 'admin.profile.title' }), status));
    showAdminError(status, err);
    return;
  }
  page.me = me;
  replaceChildren(deps.root, h('div', { class: 'profile profile--admin' },
    h('h1', { id: 'profile-title', class: 'pf-title', tabindex: '-1', i18n: 'admin.profile.title' }),
    h('div', { class: 'pf-grid' },
      h('div', { class: 'pf-col' }, profileCard(me), passwordCard(me)),
      h('div', { class: 'pf-col' }, authenticatorCard(), signinsCard(me))),
    senderCard()));
  paintFacts();
}

// Counts, dates and the sign-in list are worded again after a language change.
onLangChange(() => {
  if (page.me && page.deps && page.deps.root.isConnected) paintFacts();
});
