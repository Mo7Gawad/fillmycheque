/*
 * fillmycheque - profile and settings page of the app (#profile): name, password, devices, admin permissions, email sender, activity, deletion
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { api } from '../lib/api.js';
import { holdButton, releaseButton, startCountdown } from '../lib/countdown.js';
import { confirmDialog } from '../lib/dialog.js';
import { clear, h, replaceChildren } from '../lib/dom.js';
import { formatCountdown } from '../lib/format.js';
import { openFormDialog } from '../lib/form-dialog.js';
import { onLangChange, t, tNodes, tParts } from '../lib/i18n.js';
import { createLangSwitch } from '../lib/lang-switch.js';
import { createOtpInput } from '../lib/otp-input.js';
import { createPasswordField } from '../lib/password-field.js';
import { activityTimeLabel, createNameForm, passwordChangedText, sessionsList } from '../lib/profile-common.js';
import { localDetail } from '../lib/detail-text.js';
import { createMailSenderPanel } from '../lib/mail-sender.js';
import { clearFieldError, clearStatus, describeError, markFieldError, showError, showStatus } from '../lib/status.js';
import { clearAccountKeys, forgetChequeDetails, userTag } from './device-data.js';
import * as photoDb from './photo-db.js';

/** The word typed to confirm account deletion (the server checks it too). */
export const DELETE_WORD = 'DELETE';

/** sessionStorage key read once by the sign-in page to say what just happened. */
export const NOTICE_KEY = 'fmc.notice';

/** Sections that become their own screen on a phone (#profile/<name>). */
export const PHONE_SECTIONS = Object.freeze(['password', 'signins', 'sender', 'activity']);

/** A permission row: its words come from the dictionary in the page language. */
function permission(key, labelKey, textKey) {
  return Object.freeze({
    key,
    labelKey,
    textKey,
    get label() {
      return t(labelKey);
    },
    get text() {
      return t(textKey);
    }
  });
}

/** The two admin permissions, in the order and words of the design. */
export const PERMISSIONS = Object.freeze([
  permission('editPositions', 'app.perm.edit', 'app.perm.editText'),
  permission('photo', 'app.perm.photo', 'app.perm.photoText')
]);

const BLOCKING = new Set(['paused', 'locked', 'rate_limited', 'too_many_codes', 'resend_wait']);

/**
 * True when the confirmation box holds exactly the word DELETE.
 * @param {unknown} text
 * @returns {boolean}
 */
export function deleteGateOk(text) {
  return text === DELETE_WORD;
}

/**
 * The phone sub-screen named in the hash ("#profile/password"), or ''.
 * @param {string} param
 * @returns {string}
 */
export function subViewFor(param) {
  const name = String(param || '').toLowerCase();
  return PHONE_SECTIONS.includes(name) ? name : '';
}

/**
 * Badge text for unread admin activity ("2 new"), or '' for none.
 * @param {number} n
 * @returns {string}
 */
export function unreadText(n) {
  const count = Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  return count ? t('app.act.new', { n: count }) : '';
}

function quoted(name) {
  return t('app.tpl.quoted', { text: name || t('app.act.aTemplate') });
}

/**
 * Words of one admin activity item. Parts are strings or `{ strong }`;
 * nothing is HTML. `detail` is shown on its own muted line when present.
 * @param {{ action: string, templateName?: string|null, note?: string|null, detail?: string|null }} item
 * @returns {{ parts: Array<string|{strong: string}>, note: string, detail: string, byUser: boolean }}
 */
export function activityParts(item) {
  const it = item || {};
  const name = quoted(it.templateName);
  let parts;
  let detail = '';
  switch (it.action) {
    case 'support.saved_new':
      parts = tParts('app.act.added', { name: { strong: name } });
      detail = localDetail(it.detail);
      break;
    case 'support.overwrote':
      parts = it.detail ? tParts('app.act.changedWith', { name: { strong: name }, changes: localDetail(it.detail) })
        : tParts('app.act.changed', { name: { strong: name } });
      break;
    case 'support.viewed_template':
      parts = [t('app.act.viewedTemplate', { name })];
      break;
    case 'support.viewed_photo':
      parts = [t('app.act.viewedPhoto', { name })];
      break;
    case 'support.replaced_photo':
      parts = tParts('app.act.replacedPhoto', { name: { strong: name } });
      break;
    case 'support.started':
      parts = [t('app.act.started')];
      break;
    case 'support.ended':
      parts = [t('app.act.ended')];
      break;
    case 'sender.admin_on':
      parts = [t('app.act.senderOn')];
      break;
    case 'sender.admin_off':
      parts = [t('app.act.senderOff')];
      break;
    case 'user.reverted_admin_change':
      parts = [t('app.act.reverted', { name })];
      break;
    default:
      parts = [it.detail ? localDetail(it.detail) : t('app.act.other')];
  }
  return {
    parts,
    note: it.note ? ' · ' + t('app.act.note', { note: it.note }) : '',
    detail,
    byUser: typeof it.action === 'string' && it.action.startsWith('user.')
  };
}

/**
 * Positions in the list of the items that are new since the user last
 * looked: the newest `unread` items made by the admin (the user's own
 * actions never count as new, like on the server).
 * @param {Array<{ action: string }>} items newest first
 * @param {number} unread
 * @returns {Set<number>}
 */
export function newItemIndexes(items, unread) {
  const out = new Set();
  let left = Number.isFinite(unread) ? unread : 0;
  (items || []).forEach((item, i) => {
    if (left > 0 && item && !String(item.action).startsWith('user.')) {
      out.add(i);
      left--;
    }
  });
  return out;
}

/**
 * True when an activity item can still be reverted: the item says so and
 * the template still keeps the version from before the admin's change.
 * @param {{ revertable?: boolean, templateId?: string|null }} item
 * @param {Array<{ id: string, prevUntil?: string|null }>} templates index items
 * @param {number} [now]
 * @returns {boolean}
 */
export function canRevertItem(item, templates, now = Date.now()) {
  if (!item || item.revertable !== true || !item.templateId) return false;
  const tpl = (templates || []).find((t) => t && t.id === item.templateId);
  if (!tpl || !tpl.prevUntil) return false;
  const until = Date.parse(tpl.prevUntil);
  return Number.isFinite(until) && until > now;
}

/**
 * Wording of errors in the password change (the account is signed in, so
 * pauses read as for setup and reset, not as a sign-in).
 * @param {object} err
 * @returns {{ kind: string, parts: Array<string|{strong: string}> }}
 */
export function passwordErrorParts(err) {
  const code = err && err.error;
  if (code === 'bad_password') {
    return { kind: 'error', parts: [t('app.pw.wrongCurrent')] };
  }
  if (code === 'flow_expired') return { kind: 'warn', parts: [t('app.pw.timedOut')] };
  if (code === 'invalid_input' && (err.field === 'currentPassword' || err.field === 'newPassword')) {
    return { kind: 'error', parts: [t('app.pw.checkPasswords')] };
  }
  return describeError(err, { flow: 'reset' });
}

/**
 * Message for a failed account deletion. A wrong password gets one generic
 * message (nothing was deleted); a malformed request asks to check the
 * fields; everything else uses the password messages.
 * @param {{ error?: string, retryAfter?: number }} err
 * @returns {{ kind: string, parts: Array }}
 */
export function deleteErrorParts(err) {
  const code = err && err.error;
  if (code === 'bad_password') {
    return { kind: 'error', parts: [t('app.del.wrongPassword')] };
  }
  if (code === 'invalid_input') return { kind: 'error', parts: [t('app.del.checkFields', { word: DELETE_WORD })] };
  return passwordErrorParts(err);
}

// ---------- Page state ----------

const view = {
  deps: null,
  root: null,
  me: null,
  rendered: false,
  loading: null,
  sub: '',
  unread: 0,
  seenSent: false,
  observer: null,
  seenTimer: null,
  els: {}
};

const storageOf = () => (view.deps && view.deps.storage) || window.localStorage;
const canWrite = () => !view.deps || !view.deps.canWrite || view.deps.canWrite();

function setUnread(n) {
  view.unread = Math.max(0, Number(n) || 0);
  const badge = view.els.rowBadge;
  if (badge) {
    badge.textContent = unreadText(view.unread);
    badge.hidden = view.unread === 0;
  }
  if (view.deps && view.deps.setUnread) view.deps.setUnread(view.unread);
}

// `title` is a dictionary key.
function card(id, title, extra, ...children) {
  return h('section', { class: ['card', 'pf-card', extra], id, 'aria-labelledby': id + '-title' },
    h('h2', { class: 'pf-card__title', id: id + '-title', tabindex: '-1' }, h('span', { i18n: title })),
    children);
}

// ---------- Profile card ----------

function profileCard(me) {
  const name = createNameForm({
    id: 'pf-name',
    value: me.name,
    save: async (value) => (await api('PATCH', '/api/me', { name: value })).name,
    showErr: (where, err) => showError(where, err),
    onSaved: (value) => {
      view.me = { ...view.me, name: value };
    }
  });
  return card('pf-profile', 'admin.profile.title', 'pf-main',
    name.element,
    h('div', { class: 'field pf-ro' },
      h('label', { class: 'label', for: 'pf-email' }, h('span', { class: 'only-wide', i18n: 'app.profile.email' }), h('span', { class: 'only-narrow', i18n: 'app.profile.emailShort' })),
      h('div', { class: 'pf-ro__box' },
        h('span', { class: 'pf-ro__lock', 'aria-hidden': 'true' }, '🔒'),
        h('input', { class: 'input pf-ro__input', id: 'pf-email', type: 'email', dir: 'ltr', readOnly: true, value: me.email, 'aria-describedby': 'pf-email-hint' })),
      h('p', { class: 'hint', id: 'pf-email-hint' },
        h('span', { class: 'only-wide', i18n: 'app.profile.emailHint' }),
        h('span', { class: 'only-narrow', i18n: 'app.profile.emailHintShort' }))),
    // The language of the pages and of the emails sent to this account.
    h('div', { class: 'field pf-lang' },
      createLangSwitch({ compact: true }),
      h('p', { class: 'hint', i18n: 'app.profile.langHint' })));
}

// ---------- Password card ----------

function passwordCard(me) {
  const status = h('div', { class: 'status-region', id: 'pf-pw-status' });
  const current = createPasswordField({ id: 'pf-current', label: 'admin.profile.currentPassword', autocomplete: 'current-password' });
  const next = createPasswordField({
    id: 'pf-new', label: 'auth.newPassword', autocomplete: 'new-password', withRules: true,
    emailGetter: () => (view.me ? view.me.email : ''),
    onInput: () => confirm.refresh()
  });
  const confirm = createPasswordField({ id: 'pf-confirm', label: 'admin.confirmNewPassword', autocomplete: 'new-password', matchWith: next });
  const submit = h('button', { class: 'btn btn-primary', type: 'submit', 'aria-describedby': 'pf-pw-next', i18n: 'common.continue' });
  // Lets password managers file the new password under the right account.
  const username = h('input', { type: 'email', autocomplete: 'username', value: me.email, hidden: true, readOnly: true, tabindex: '-1' });
  const form = h('form', { class: 'pf-pw', novalidate: true },
    username, current.element, next.element, confirm.element, status,
    h('div', { class: 'pf-actions' }, submit, h('span', { class: 'muted small', id: 'pf-pw-next', i18n: 'app.pw.next' })));
  const doneStatus = h('div', { class: 'status-region', id: 'pf-pw-done-status' });
  const back = h('button', { class: 'btn btn-sm', type: 'button', i18n: 'app.pw.backToProfile' });
  const done = h('div', { class: 'pf-pw-done', hidden: true }, doneStatus, back);
  const changed = h('span', { class: 'muted pf-card__note' }, passwordChangedText(me.passwordChangedAt) ? ' · ' + passwordChangedText(me.passwordChangedAt) : '');

  const section = card('pf-password', 'auth.signin.password', 'pf-sub', form, done);
  section.dataset.sub = 'password';
  section.querySelector('.pf-card__title').append(changed);

  function resetForm() {
    current.reset();
    next.reset();
    confirm.reset();
    clearStatus(status);
  }

  back.addEventListener('click', () => {
    resetForm();
    done.hidden = true;
    form.hidden = false;
    if (view.sub === 'password' && view.deps && view.deps.router) view.deps.router.go('profile');
    else current.focus();
  });

  function fail(field, err) {
    const { kind, parts } = passwordErrorParts(err);
    const msg = showStatus(status, kind, parts);
    if (field) {
      field.setInvalid(true);
      markFieldError(field.input, msg);
      field.focus();
    }
    return msg;
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    for (const f of [current, next, confirm]) clearFieldError(f.input);
    if (!current.value()) {
      const msg = showStatus(status, 'error', t('app.pw.enterCurrent'));
      markFieldError(current.input, msg);
      current.focus();
      return;
    }
    if (!next.state().ok) {
      fail(next, { error: 'weak_password' });
      return;
    }
    if (!confirm.matches()) {
      const msg = showStatus(status, 'error', t('app.pw.noMatch'));
      confirm.setInvalid(true);
      markFieldError(confirm.input, msg);
      confirm.focus();
      return;
    }
    if (next.value() === current.value()) {
      const msg = showStatus(status, 'error', t('admin.profile.samePassword'));
      markFieldError(next.input, msg);
      next.focus();
      return;
    }
    submit.disabled = true;
    submit.setAttribute('aria-busy', 'true');
    const body = { currentPassword: current.value(), newPassword: next.value() };
    let answer;
    try {
      answer = await api('POST', '/api/me/password/start', body);
    } catch (err) {
      submit.removeAttribute('aria-busy');
      submit.disabled = false;
      if (err.error === 'signed_out') return;
      if (err.error === 'bad_password') fail(current, err);
      else if (err.error === 'weak_password') {
        if (err.rules) next.showServerRules(err.rules);
        fail(next, err);
      } else {
        fail(null, err);
        if (BLOCKING.has(err.error)) holdButton(submit, err.retryAfter || 60);
      }
      return;
    }
    submit.removeAttribute('aria-busy');
    submit.disabled = false;
    clearStatus(status);
    // Disabling the button blurred it; focus it again so the code dialog
    // hands focus back here, next to the status message, when it closes.
    submit.focus();
    const result = await confirmCodeDialog(answer);
    if (result !== true) {
      // Typed passwords must not stay readable in the form on a shared device.
      current.reset();
      next.reset();
      confirm.reset();
    }
    if (result === true) {
      resetForm();
      form.hidden = true;
      done.hidden = false;
      const msg = showStatus(doneStatus, 'ok', t('app.pw.changed'));
      msg.tabIndex = -1;
      msg.focus();
      refreshMe();
    } else if (result === 'expired') {
      fail(null, { error: 'flow_expired' });
    } else if (result === 'blocked') {
      showStatus(status, 'warn', t('app.pw.blocked'));
    } else {
      showStatus(status, 'info', t('app.pw.notChanged'));
    }
    if (result !== true) current.focus();
  });

  return { section, changed };
}

/**
 * The "Change password · confirm" dialog: the emailed code, its expiry
 * countdown and the resend wait (both mirror the server, which enforces
 * them). Resolves true when the password was changed, 'expired' when the
 * step timed out, 'blocked' after a pause or lock, null when cancelled.
 * @param {{ masked?: string, expiresIn?: number, resendIn?: number }} answer
 * @returns {Promise<true|'expired'|'blocked'|null>}
 */
function confirmCodeDialog(answer) {
  let otp = null;
  let expiry = null;
  let resendWait = null;
  let ended = false;
  let blocked = false;
  const timer = h('p', { class: 'timer', id: 'pf-code-timer', 'aria-live': 'off' });
  const resend = h('button', { class: 'btn-link pf-resend', type: 'button' }, t('auth.code.resend'));
  const lead = h('p', { id: 'pf-code-lead', i18n: 'app.pw.codeLead' },
    answer.masked ? h('b', { 'data-slot': 'email', dir: 'ltr' }, answer.masked) : h('b', { 'data-slot': 'email', i18n: 'app.pw.yourEmail' }));
  const slot = h('div', { class: 'pf-otp' });

  function stopTimers() {
    if (expiry) expiry.stop();
    if (resendWait) resendWait.stop();
    expiry = null;
    resendWait = null;
    releaseButton(resend);
  }

  function startTimers(timing, ui) {
    stopTimers();
    ended = false;
    timer.classList.remove('is-expired');
    expiry = startCountdown(timing.expiresIn || 300, (left) => {
      replaceChildren(timer, h('span', { 'aria-hidden': 'true' }, '⏱ '),
        tNodesTime('auth.code.expiresIn', formatCountdown(left)));
    }, () => {
      showError(ui.status, 'code_expired', { flow: 'reset' });
      endCode(t('auth.code.expired'), ui);
    });
    resendWait = startCountdown(timing.resendIn === undefined ? 60 : timing.resendIn, (left) => {
      resend.disabled = left > 0;
      resend.textContent = left > 0 ? t('auth.code.resendIn', { time: formatCountdown(left) }) : t('auth.code.resend');
    });
  }

  function endCode(text, ui) {
    if (expiry) expiry.stop();
    expiry = null;
    ended = true;
    otp.setDisabled(true);
    timer.classList.add('is-expired');
    timer.textContent = text;
    if (!resendWait || resendWait.left() === 0) {
      resend.disabled = false;
      resend.textContent = t('auth.code.sendNew');
    }
    ui.refresh();
  }

  return openFormDialog({
    title: t('app.pw.confirmTitle'),
    body: [lead, slot, timer, h('p', { class: 'pf-resend-row' }, resend)],
    submitLabel: t('adminSetup.confirm'),
    canSubmit: () => !ended && !blocked,
    onOpen(ui) {
      otp = createOtpInput({ label: 'auth.code.label', describedBy: 'pf-code-lead', onComplete: () => ui.dialog.querySelector('form').requestSubmit() });
      slot.appendChild(otp.element);
      startTimers(answer, ui);
      resend.addEventListener('click', async () => {
        if (resend.disabled || blocked) return;
        resend.disabled = true;
        resend.setAttribute('aria-busy', 'true');
        try {
          const timing = await api('POST', '/api/auth/resend', {});
          otp.reset();
          otp.setDisabled(false);
          startTimers(timing, ui);
          ui.refresh();
          showStatus(ui.status, 'ok', t('auth.code.newSent'));
          otp.focus();
        } catch (err) {
          if (err.error === 'flow_expired') {
            ui.close('expired');
            return;
          }
          if (err.error === 'signed_out') {
            ui.close(null);
            return;
          }
          showError(ui.status, err, { flow: 'reset' });
          resend.disabled = false;
          if (BLOCKING.has(err.error)) {
            if (resendWait) resendWait.stop();
            resendWait = null;
            resend.textContent = t(ended ? 'auth.code.sendNew' : 'auth.code.resend');
            holdButton(resend, err.retryAfter || 60);
          }
        } finally {
          resend.removeAttribute('aria-busy');
        }
      });
      setTimeout(() => otp.focus(), 0);
    },
    async onSubmit(ui) {
      const code = otp.value();
      if (!/^\d{6}$/.test(code)) {
        showError(ui.status, { error: 'invalid_input', field: 'code' });
        otp.setError(true);
        otp.focus();
        return false;
      }
      try {
        await api('POST', '/api/me/password/confirm', { code });
        return true;
      } catch (err) {
        switch (err.error) {
          case 'flow_expired':
            return 'expired';
          case 'signed_out':
            return 'signed_out';
          case 'code_cancelled':
            showError(ui.status, err, { flow: 'reset' });
            otp.setError(true);
            endCode(t('auth.code.cancelled'), ui);
            return false;
          case 'code_expired':
            showError(ui.status, err, { flow: 'reset' });
            endCode(t('auth.code.expired'), ui);
            return false;
          case 'paused':
          case 'locked': {
            const { kind, parts } = describeError(err, { flow: 'reset' });
            showStatus(ui.status, kind, [...parts, ' ', t('admin.stepup.tryLater')]);
            blocked = true;
            otp.setDisabled(true);
            resend.disabled = true;
            stopTimers();
            return false;
          }
          default:
            showError(ui.status, err, { flow: 'reset' });
            otp.setError(true);
            otp.focus();
            return false;
        }
      }
    }
  }).then((value) => {
    stopTimers();
    if (value === 'signed_out') return null;
    if (value === null && blocked) return 'blocked';
    return value;
  });
}

// ---------- Recent sign-ins ----------

function signinsCard(me) {
  const listSlot = h('div', { class: 'pf-list-slot' }, sessionsList(me.sessions));
  const status = h('div', { class: 'status-region', id: 'pf-signins-status' });
  const button = h('button', { class: 'btn', type: 'button', 'aria-describedby': 'pf-logoutall-note', onClick: () => logoutEverywhere(status),
    i18n: 'admin.profile.logoutAll' });
  const section = card('pf-signins', 'admin.profile.signins', 'pf-sub', listSlot, status,
    h('div', { class: 'pf-actions' }, button, h('span', { class: 'muted small', id: 'pf-logoutall-note', i18n: 'admin.profile.logoutAllNote' })));
  section.dataset.sub = 'signins';
  return { section, listSlot };
}

async function logoutEverywhere(status) {
  const ok = await confirmDialog({
    title: t('admin.profile.logoutAllTitle'),
    body: t('app.profile.logoutAllText'),
    confirmLabel: t('admin.profile.logoutAll')
  });
  if (!ok) return;
  try {
    await api('POST', '/api/me/logout-all', {});
  } catch (err) {
    if (err.error !== 'signed_out') {
      showError(status || view.els.pageStatus, err);
      return;
    }
  }
  // This device is signed out too: the cheque details go, as on Log out.
  forgetChequeDetails(storageOf());
  leaveWithNotice('logged_out_all');
}

function leaveWithNotice(notice) {
  try {
    window.sessionStorage.setItem(NOTICE_KEY, notice);
  } catch {
    // The sign-in page then shows no notice.
  }
  window.location.replace('/');
}

// ---------- Admin permissions ----------

function permissionsCard(me) {
  const perms = { editPositions: !!(me.perms && me.perms.editPositions), photo: !!(me.perms && me.perms.photo) };
  const status = h('div', { class: 'status-region pf-inline-status', id: 'pf-perms-status' });
  const switches = {};
  // aria-disabled rather than disabled: a disabled button loses keyboard focus.
  let saving = false;

  function paint(key) {
    const sw = switches[key];
    sw.button.setAttribute('aria-checked', perms[key] ? 'true' : 'false');
    sw.state.textContent = t(perms[key] ? 'app.photo.on' : 'app.photo.off');
  }

  async function toggle(key) {
    if (saving) return;
    saving = true;
    const before = perms[key];
    perms[key] = !before;
    paint(key);
    for (const sw of Object.values(switches)) sw.button.setAttribute('aria-disabled', 'true');
    clearStatus(status);
    const body = { editPositions: perms.editPositions, photo: perms.photo };
    try {
      const answer = await api('PUT', '/api/me/permissions', body);
      if (answer && answer.perms) {
        perms.editPositions = !!answer.perms.editPositions;
        perms.photo = !!answer.perms.photo;
      }
      showStatus(status, 'ok', t('common.saved'));
    } catch (err) {
      // Put the switch back: nothing was saved.
      perms[key] = before;
      showError(status, err);
    } finally {
      for (const k of Object.keys(switches)) {
        paint(k);
        switches[k].button.removeAttribute('aria-disabled');
      }
      saving = false;
    }
  }

  const rows = PERMISSIONS.map((p) => {
    const id = 'pf-perm-' + p.key;
    const state = h('span', { class: 'switch__state', 'aria-hidden': 'true' }, t(perms[p.key] ? 'app.photo.on' : 'app.photo.off'));
    const button = h('button', {
      class: 'switch', type: 'button', role: 'switch', id,
      'aria-checked': perms[p.key] ? 'true' : 'false',
      'aria-labelledby': id + '-label',
      'aria-describedby': id + '-text pf-perms-status',
      onClick: () => toggle(p.key)
    }, h('span', { class: 'switch__track', 'aria-hidden': 'true' }), state);
    switches[p.key] = { button, state };
    return h('div', { class: 'swrow pf-swrow' }, button,
      h('div', null,
        h('b', { class: 'swrow__label', id: id + '-label', i18n: p.labelKey }),
        h('p', { class: 'muted small swrow__text pf-swrow__text', id: id + '-text', i18n: p.textKey })));
  });
  // The On/Off words are drawn here, not bound: word them again on a change.
  onLangChange(() => {
    for (const k of Object.keys(switches)) if (switches[k].button.isConnected) paint(k);
  });
  return card('pf-perms', 'app.perm.title', 'pf-main', rows, status);
}

// ---------- Email sender ----------

function senderCard() {
  const slot = h('div', { class: 'pf-sender' });
  const section = card('pf-sender', 'sender.title', 'pf-sub', h('p', { class: 'muted small', i18n: 'sender.lead' }), slot);
  section.dataset.sub = 'sender';
  view.els.senderPanel = createMailSenderPanel({
    root: slot,
    base: '/api/me/mail-sender',
    owner: 'self',
    askPassword: true,
    onChange: () => refreshMe()
  });
  return section;
}

// ---------- Admin activity ----------

function activityCard() {
  const status = h('div', { class: 'status-region', id: 'pf-activity-status' });
  const list = h('div', { class: 'pf-activity-list', 'aria-busy': 'true' }, h('p', { class: 'muted', role: 'status', i18n: 'common.loading' }));
  const section = card('pf-activity', 'app.act.title', 'pf-sub', status, list);
  section.dataset.sub = 'activity';
  view.els.activityStatus = status;
  view.els.activityList = list;
  return section;
}

async function loadActivity() {
  const list = view.els.activityList;
  if (!list) return;
  let answer;
  try {
    answer = await api('GET', '/api/me/activity');
  } catch (err) {
    list.setAttribute('aria-busy', 'false');
    clear(list);
    if (err.error !== 'signed_out') showError(view.els.activityStatus, err);
    return;
  }
  const items = Array.isArray(answer.items) ? answer.items : [];
  let index = [];
  if (items.some((i) => i.revertable && i.templateId)) {
    try {
      index = (await api('GET', '/api/templates')).items || [];
    } catch {
      // Without the list no Revert link is offered; My templates still has it.
    }
  }
  setUnread(Number(answer.unread) || 0);
  view.els.activityData = { items, index };
  renderActivity(items, index);
  view.els.activityReady = true;
  watchSeen();
}

function renderActivity(items, index) {
  const list = view.els.activityList;
  list.setAttribute('aria-busy', 'false');
  if (!items.length) {
    replaceChildren(list, h('p', { class: 'muted', i18n: 'app.act.empty' }));
    return;
  }
  const fresh = newItemIndexes(items, view.unread);
  const now = Date.now();
  const writable = canWrite();
  replaceChildren(list, h('ul', { class: 'pf-activity' }, items.map((item, i) => {
    const { parts, note, detail } = activityParts(item);
    const text = h('span', { class: 'pf-activity__text' }, parts.map((p) => (typeof p === 'string' ? p : h('b', null, p.strong))), note);
    let revert = null;
    if (view.deps && view.deps.templates && canRevertItem(item, index, now)) {
      revert = h('button', {
        class: 'btn-link pf-revert', type: 'button', disabled: !writable,
        'aria-label': t('app.act.revertLabel', { name: quoted(item.templateName) }),
        onClick: async () => {
          const done = await view.deps.templates.revert(item.templateId, { msgEl: view.els.activityStatus });
          if (done) loadActivity();
        }
      }, t('app.act.revert'));
    }
    return h('li', { class: 'pf-activity__item' },
      h('span', { class: 'muted pf-activity__time' }, activityTimeLabel(item.at, now)),
      h('span', { class: 'pf-activity__main' },
        fresh.has(i) ? [h('span', { class: 'badge badge--warn' }, t('app.act.newBadge')), ' '] : null,
        text,
        revert ? [' ', revert] : null,
        detail ? h('span', { class: 'muted small pf-activity__detail' }, detail) : null));
  })));
}

/** How long the activity card must stay at least half on screen to count as read. */
const SEEN_DWELL_MS = 1500;

function stopWatchingSeen() {
  if (view.observer) view.observer.disconnect();
  view.observer = null;
  if (view.seenTimer) clearTimeout(view.seenTimer);
  view.seenTimer = null;
}

/** Tells the server the admin activity was read and clears the unread count. */
async function markSeen() {
  if (view.seenSent || view.unread === 0) return;
  view.seenSent = true;
  stopWatchingSeen();
  try {
    await api('POST', '/api/me/activity/seen', {});
    setUnread(0);
  } catch {
    // Stays unread; the next visit tries again.
    view.seenSent = false;
  }
}

/**
 * Marks the activity as seen when the person went to it (#profile/activity)
 * or kept the card at least half visible for a moment. On a tall screen the
 * card is visible at once, so being on screen alone does not count.
 */
function watchSeen() {
  stopWatchingSeen();
  const section = document.getElementById('pf-activity');
  if (!section || view.unread === 0 || view.seenSent) return;
  if (view.sub === 'activity') {
    markSeen();
    return;
  }
  if (typeof IntersectionObserver !== 'function') return;
  view.observer = new IntersectionObserver((entries) => {
    const visible = entries.some((e) => e.isIntersecting && e.intersectionRatio >= 0.5);
    if (visible && !view.seenTimer) {
      view.seenTimer = setTimeout(() => {
        view.seenTimer = null;
        markSeen();
      }, SEEN_DWELL_MS);
    } else if (!visible && view.seenTimer) {
      clearTimeout(view.seenTimer);
      view.seenTimer = null;
    }
  }, { threshold: [0, 0.5] });
  view.observer.observe(section);
}

// ---------- Danger zone ----------

function dangerCard() {
  const button = h('button', { class: 'btn btn-danger pf-danger__btn', type: 'button', 'aria-describedby': 'pf-danger-note', onClick: deleteAccount },
    h('span', { class: 'only-wide', i18n: 'app.del.button' }),
    h('span', { class: 'only-narrow', i18n: 'app.del.buttonShort' }));
  return h('section', { class: 'card pf-card pf-danger pf-main', id: 'pf-danger', i18nAttr: { 'aria-label': 'app.del.region' } },
    h('div', { class: 'pf-actions' }, button,
      h('span', { class: 'muted small', id: 'pf-danger-note', i18n: 'app.del.note' })));
}

async function deleteAccount() {
  const input = h('input', {
    class: 'input pf-delete-input', id: 'pf-delete-confirm', type: 'text', dir: 'ltr', autocomplete: 'off', autocapitalize: 'characters',
    spellcheck: 'false', maxlength: '20'
  });
  const password = createPasswordField({ id: 'pf-delete-password', label: 'admin.profile.currentPassword', autocomplete: 'current-password' });
  const deleted = await openFormDialog({
    title: t('app.del.title'),
    body: [
      h('p', { i18n: 'app.del.text' }),
      // The word stays DELETE in every language: the server checks it.
      h('label', { class: 'label', for: 'pf-delete-confirm', i18n: 'app.del.typeWord' }, h('b', { 'data-slot': 'word', dir: 'ltr', lang: 'en' }, DELETE_WORD)),
      input,
      h('p', { class: 'muted small', id: 'pf-delete-password-note', i18n: 'app.del.passwordNote' }),
      password.element
    ],
    submitLabel: t('app.del.submit'),
    submitKind: 'danger',
    initialFocus: input,
    canSubmit: () => deleteGateOk(input.value) && password.value().length > 0,
    onOpen(ui) {
      const note = 'pf-delete-password-note';
      const refs = (password.input.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean);
      if (!refs.includes(note)) password.input.setAttribute('aria-describedby', [note, ...refs].join(' '));
      input.addEventListener('input', () => ui.refresh());
      password.input.addEventListener('input', () => {
        password.setInvalid(false);
        ui.refresh();
      });
    },
    async onSubmit(ui) {
      const entered = password.value();
      try {
        await api('POST', '/api/me/delete', { confirm: DELETE_WORD, password: entered });
        return true;
      } catch (err) {
        if (err.error === 'signed_out') return 'signed_out';
        const { kind, parts } = deleteErrorParts(err);
        const msg = showStatus(ui.status, kind, parts);
        if (err.error === 'bad_password') {
          password.setInvalid(true);
          markFieldError(password.input, msg);
          password.focus();
        }
        return false;
      }
    }
  });
  if (deleted === 'signed_out') {
    // This device is signed out now: drop the cheque details, as on Log out.
    forgetChequeDetails(storageOf());
    return;
  }
  if (deleted !== true) return;
  // Only the deleted account's own device data goes; other accounts that
  // use this browser keep their drafts, template choice and photos.
  const tag = userTag(view.me && view.me.id);
  try {
    await photoDb.clearOwner(tag);
  } catch {
    // No device storage, or nothing kept.
  }
  clearAccountKeys(storageOf(), tag);
  leaveWithNotice('deleted');
}

// ---------- Phone rows and sub-screens ----------

function phoneRows() {
  const badge = h('span', { class: 'badge badge--warn pf-rows__badge', hidden: true });
  view.els.rowBadge = badge;
  const row = (sub, label, extra) => h('a', { class: 'pf-rows__item', href: '#profile/' + sub },
    h('span', { class: 'pf-rows__label', i18n: label }), extra || null, h('span', { class: 'pf-rows__chev icon-dir', 'aria-hidden': 'true' }, '›'));
  return h('nav', { class: 'card pf-rows only-narrow pf-main', i18nAttr: { 'aria-label': 'app.profile.more' } },
    row('password', 'admin.profile.changePassword'),
    row('signins', 'admin.profile.signins'),
    row('sender', 'sender.title'),
    row('activity', 'app.profile.activityRow', badge));
}

function applySub(param, focus) {
  const sub = subViewFor(param);
  view.sub = sub;
  const root = view.els.page;
  if (!root) return;
  root.dataset.sub = sub;
  // On a phone only the chosen section shows; wider screens show everything
  // (the classes only act at phone width).
  for (const el of root.querySelectorAll('.pf-main')) el.classList.toggle('pf-phone-off', !!sub);
  for (const el of root.querySelectorAll('.pf-sub')) el.classList.toggle('pf-phone-off', el.dataset.sub !== sub);
  view.els.back.classList.toggle('pf-phone-off', !sub);
  view.els.title.classList.toggle('pf-phone-off', !!sub);
  // Opening the activity screen reads it (once its list has been shown).
  if (sub === 'activity' && view.els.activityReady) markSeen();
  if (!focus) return;
  const target = sub ? document.getElementById('pf-' + sub + '-title') : view.els.title;
  if (target) {
    target.focus({ preventScroll: !sub });
    if (sub) target.scrollIntoView({ block: 'start' });
  }
}

// ---------- Loading and rendering ----------

async function refreshMe() {
  try {
    const me = await api('GET', '/api/me');
    view.me = me;
    if (view.deps && view.deps.onMe) view.deps.onMe(me);
    if (view.els.signinsList) replaceChildren(view.els.signinsList, sessionsList(me.sessions));
    if (view.els.pwChanged) {
      const text = passwordChangedText(me.passwordChangedAt);
      view.els.pwChanged.textContent = text ? ' · ' + text : '';
    }
  } catch {
    // The page keeps what it shows.
  }
}

function renderPage(me) {
  const pageStatus = h('div', { class: 'status-region', id: 'pf-page-status' });
  const title = h('h1', { id: 'profile-title', class: 'pf-title', tabindex: '-1', i18n: 'app.profile.title' });
  const back = h('a', { class: 'pf-back only-narrow', href: '#profile' },
    h('span', { class: 'icon-dir', 'aria-hidden': 'true' }, '‹ '), h('span', { i18n: 'admin.profile.title' }));
  const pw = passwordCard(me);
  const signins = signinsCard(me);
  const phoneLogout = h('button', { class: 'btn btn-block only-narrow pf-main pf-phone-logout', type: 'button', onClick: () => logoutEverywhere(pageStatus),
    i18n: 'admin.profile.logoutAll' });
  const page = h('div', { class: 'profile', 'data-sub': '' },
    back, title, pageStatus,
    h('div', { class: 'pf-grid' },
      h('div', { class: 'pf-col' }, profileCard(me), pw.section),
      h('div', { class: 'pf-col' }, signins.section, permissionsCard(me))),
    senderCard(),
    activityCard(),
    phoneRows(),
    phoneLogout,
    dangerCard());
  Object.assign(view.els, { page, title, back, pageStatus, signinsList: signins.listSlot, pwChanged: pw.changed });
  replaceChildren(view.root, page);
}

function renderFailure(err) {
  const retry = h('button', { class: 'btn btn-sm', type: 'button', onClick: () => {
    view.rendered = false;
    showProfile(view.deps);
  }, i18n: 'common.tryAgain' });
  const status = h('div', { class: 'status-region' });
  replaceChildren(view.root, h('div', { class: 'card' },
    h('h1', { id: 'profile-title', tabindex: '-1', i18n: 'app.profile.title' }),
    status, retry,
    h('p', { class: 'list-back' }, h('a', { href: '#main' }, h('span', { class: 'icon-dir', 'aria-hidden': 'true' }, '← '), h('span', { i18n: 'app.main.backToPrinting' })))));
  showError(status, err);
}

/**
 * Shows the profile page (and, on phones, the sub-screen named in the hash).
 * Loads the account fresh the first time it is opened after another view.
 * @param {{ root: HTMLElement, param?: string, me?: object, router?: { go: Function }, templates?: { revert: Function },
 *   canWrite?: () => boolean, storage?: Storage, setUnread?: (n: number) => void, onMe?: (me: object) => void,
 *   focus?: boolean }} deps
 * @returns {Promise<void>}
 */
export async function showProfile(deps) {
  view.deps = deps;
  view.root = deps.root;
  if (!view.rendered) {
    if (!view.loading) {
      view.loading = (async () => {
        let me = null;
        try {
          me = await api('GET', '/api/me');
        } catch (err) {
          if (!deps.me || err.error === 'signed_out') {
            renderFailure(err);
            return false;
          }
          me = deps.me;
        }
        view.me = me;
        if (deps.onMe) deps.onMe(me);
        view.seenSent = false;
        view.unread = Number(me.activityUnread) || 0;
        renderPage(me);
        setUnread(view.unread);
        view.rendered = true;
        loadActivity();
        return true;
      })().finally(() => {
        view.loading = null;
      });
    }
    const ok = await view.loading;
    if (!ok) return;
  }
  applySub(view.deps.param, view.deps.focus !== false);
}

/**
 * Called when another view is shown: the next visit reloads the account
 * (devices, activity) and the typed passwords are dropped.
 */
export function leaveProfile() {
  stopWatchingSeen();
  // The secret shown once is dropped with the panel.
  if (view.els.senderPanel) view.els.senderPanel.destroy();
  view.rendered = false;
  view.els = {};
  if (view.root) {
    replaceChildren(view.root, h('div', { class: 'card' },
      h('h1', { id: 'profile-title', tabindex: '-1', i18n: 'app.profile.title' }),
      h('p', { class: 'muted', role: 'status', i18n: 'common.loading' })));
  }
}

/** The code timer line: "Code expires in <b>4:59</b>". */
function tNodesTime(key, time) {
  return tNodes(key, { time: h('b', { dir: 'ltr' }, time) });
}

// Lists built from data (activity, sign-ins, unread badge) are worded again
// after a language change; typed passwords are kept.
onLangChange(() => {
  if (!view.rendered) return;
  setUnread(view.unread);
  if (view.els.activityData) renderActivity(view.els.activityData.items, view.els.activityData.index);
  if (view.me) {
    if (view.els.signinsList) replaceChildren(view.els.signinsList, sessionsList(view.me.sessions));
    if (view.els.pwChanged) {
      const text = passwordChangedText(view.me.passwordChangedAt);
      view.els.pwChanged.textContent = text ? ' · ' + text : '';
    }
  }
});
