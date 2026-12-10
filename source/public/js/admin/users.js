/*
 * fillmycheque - admin Users view: meters, requests, invitations, block/unblock, change email, remove
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { confirmDialog } from '../lib/dialog.js';
import { h, qs, replaceChildren } from '../lib/dom.js';
import { formatDate } from '../lib/format.js';
import { getLang, t, tNodes, tParts } from '../lib/i18n.js';
import { clearStatus, markFieldError, showStatus } from '../lib/status.js';
import { looksLikeEmail, looksLikeName } from '../lib/validate.js';
import { LANGS, NATIVE_NAMES, isRtl } from '../shared/langs.js';
import { LIMITS } from '../shared/limits.js';
import { openFormDialog } from './form-dialog.js';
import { loadMeters } from './meters.js';
import { showAdminError } from './messages.js';
import { call } from './state.js';
import { withStepUp } from './stepup.js';

export const TABS = Object.freeze(['pending', 'active', 'blocked']);
// Dictionary keys of each tab's name, empty text and table caption.
const TAB_NAMES = { pending: 'admin.users.tab.pending', active: 'admin.users.tab.active', blocked: 'admin.users.tab.blocked' };
const EMPTY_TEXT = { pending: 'admin.users.empty.pending', active: 'admin.users.empty.active', blocked: 'admin.users.empty.blocked' };
const CAPTIONS = { pending: 'admin.users.caption.pending', active: 'admin.users.caption.active', blocked: 'admin.users.caption.blocked' };

/**
 * Day label for tables: "Today", "Yesterday", "7 Dec" (year added when it
 * differs), or "—" when there is no date.
 * @param {string|null} iso
 * @param {number|Date} [now]
 * @returns {string}
 */
export function dayLabel(iso, now = Date.now()) {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  const today = new Date(now instanceof Date ? now.getTime() : now);
  const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  if (sameDay(date, today)) return t('time.todayCap');
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (sameDay(date, yesterday)) return t('time.yesterdayCap');
  return formatDate(date, today);
}

/**
 * Words for what a user lets the admin do, as shown in the Active table.
 * @param {{ editPositions?: boolean, photo?: boolean }} perms
 * @returns {{ edit: string, photo: string, spoken: string }}
 */
export function permsText(perms) {
  const edit = !perms || perms.editPositions !== false;
  const photo = Boolean(perms && perms.photo);
  return {
    edit: (edit ? '✓' : '✕') + ' ' + t('admin.users.perm.edit'),
    photo: (photo ? '✓' : '✕') + ' ' + t('admin.users.perm.photo'),
    spoken: t('admin.users.perm.spoken', {
      edit: t(edit ? 'admin.users.perm.canEdit' : 'admin.users.perm.cannotEdit'),
      photo: t(photo ? 'admin.users.perm.canPhoto' : 'admin.users.perm.cannotPhoto')
    })
  };
}

/**
 * Name of a tab with its count, e.g. "Pending (2)"; a dash while the count is not loaded.
 * @param {string} tab
 * @param {number} count
 * @returns {string}
 */
export function tabLabel(tab, count) {
  return t('admin.users.tabLabel', { name: t(TAB_NAMES[tab]), count: Number.isFinite(count) ? String(count) : '–' });
}

/**
 * Status text after an unblock. A user who was never approved goes back to
 * Pending rather than Active, and the admin is told where to find them.
 * @param {string} email
 * @param {string} [status] status returned by the server
 * @returns {Array<string|{ strong: string }>}
 */
export function unblockedText(email, status) {
  return tParts(status === 'pending' ? 'admin.users.unblockedPending' : 'admin.users.unblocked', { email: { strong: email } });
}

function field(id, label, input, hint) {
  // The hint is read out with the input, not only seen next to it.
  if (hint) input.setAttribute('aria-describedby', id + '-hint');
  return h('div', { class: 'field' }, h('label', { class: 'label', for: id, i18n: label }), input,
    hint ? h('p', { class: 'hint', id: id + '-hint' }, hint) : null);
}

/**
 * The "Email language" select of the invite dialog: the language of the
 * invitation and of later emails until the person picks one themselves.
 * Starts with the admin's own page language.
 * @returns {HTMLSelectElement}
 */
function emailLangSelect() {
  const select = h('select', { class: 'input', id: 'invite-lang' });
  for (const lang of LANGS) {
    select.appendChild(h('option', { value: lang, lang, dir: isRtl(lang) ? 'rtl' : 'ltr' }, NATIVE_NAMES[lang]));
  }
  select.value = getLang();
  return select;
}

/**
 * Wires the Users view.
 * @param {{ root: HTMLElement, onOpenTemplates: (entry: object) => void, onOpenSender?: (entry: object) => void }} options
 * @returns {{ show: () => Promise<void>, refresh: () => Promise<void> }}
 */
export function createUsersView(options) {
  const { root } = options;
  const metersEl = qs('#meters', root);
  const statusEl = qs('#users-status', root);
  const tabList = qs('#users-tabs', root);
  const panel = qs('#users-panel', root);
  const inviteBtn = qs('#invite-btn', root);

  let tab = 'pending';
  let counts = { pending: null, active: null, blocked: null };
  let loading = 0;

  const tabButtons = {};
  for (const name of TABS) {
    const btn = h('button', {
      type: 'button',
      role: 'tab',
      class: 'tab',
      id: 'tab-' + name,
      'aria-controls': 'users-panel',
      'aria-selected': name === tab ? 'true' : 'false',
      tabIndex: name === tab ? 0 : -1,
      onClick: () => selectTab(name, true)
    }, tabLabel(name, 0));
    tabButtons[name] = btn;
    tabList.appendChild(btn);
  }
  tabList.addEventListener('keydown', (event) => {
    const i = TABS.indexOf(tab);
    let next = null;
    // Right to left pages step the other way with the side arrows.
    const rtl = document.documentElement.dir === 'rtl';
    const fwd = rtl ? 'ArrowLeft' : 'ArrowRight';
    const back = rtl ? 'ArrowRight' : 'ArrowLeft';
    if (event.key === fwd) next = TABS[(i + 1) % TABS.length];
    else if (event.key === back) next = TABS[(i + TABS.length - 1) % TABS.length];
    else if (event.key === 'Home') next = TABS[0];
    else if (event.key === 'End') next = TABS[TABS.length - 1];
    if (!next) return;
    event.preventDefault();
    selectTab(next, true);
    tabButtons[next].focus();
  });

  function paintTabs() {
    for (const name of TABS) {
      const on = name === tab;
      tabButtons[name].textContent = tabLabel(name, counts[name]);
      tabButtons[name].setAttribute('aria-selected', on ? 'true' : 'false');
      tabButtons[name].tabIndex = on ? 0 : -1;
    }
    panel.setAttribute('aria-labelledby', 'tab-' + tab);
  }

  function selectTab(name, load) {
    tab = name;
    paintTabs();
    if (load) loadList();
  }

  // ---------- Actions ----------

  async function act(run, okText) {
    clearStatus(statusEl);
    try {
      const answer = await run();
      const text = typeof okText === 'function' ? okText(answer) : okText;
      if (text) showStatus(statusEl, text.kind || 'ok', text.parts || text);
      await refresh();
      return answer;
    } catch (err) {
      // Signed out: the console is replaced by the sign-in page.
      if (err.error === 'signed_out') return null;
      showAdminError(statusEl, err);
      if (err.error !== 'stepup_cancelled') await refresh();
      return null;
    }
  }

  const userPath = (entry, action) => '/api/admin/users/' + encodeURIComponent(entry.id) + '/' + action;

  function approve(entry) {
    return act(() => withStepUp(() => call('POST', userPath(entry, 'approve'), {}), 'approve'), (answer) => (answer && answer.mailSent === false
      ? { kind: 'warn', parts: tParts('admin.users.approvedNoMail', { email: { strong: entry.email } }) }
      : { kind: 'ok', parts: tParts('admin.users.approved', { email: { strong: entry.email } }) }));
  }

  async function reject(entry) {
    const ok = await confirmDialog({
      title: t('admin.users.rejectTitle'),
      body: [h('p', null, tNodes('admin.users.rejectText', { email: { strong: entry.email } }))],
      confirmLabel: t('admin.users.rejectConfirm'),
      danger: true
    });
    if (!ok) return null;
    return act(() => call('POST', userPath(entry, 'reject'), {}), { kind: 'ok', parts: tParts('admin.users.rejected', { email: { strong: entry.email } }) });
  }

  async function block(entry) {
    const ok = await confirmDialog({
      title: t('admin.users.blockTitle', { email: entry.email }),
      body: [h('p', null, t(entry.status === 'pending' ? 'admin.users.blockPending' : 'admin.users.blockActive'))],
      confirmLabel: t('admin.users.block'),
      danger: true
    });
    if (!ok) return null;
    return act(() => withStepUp(() => call('POST', userPath(entry, 'block'), {}), 'block'),
      { kind: 'ok', parts: tParts('admin.users.blocked', { email: { strong: entry.email } }) });
  }

  function unblock(entry) {
    return act(() => withStepUp(() => call('POST', userPath(entry, 'unblock'), {}), 'unblock'),
      (answer) => ({ kind: 'ok', parts: unblockedText(entry.email, answer && answer.status) }));
  }

  async function changeEmail(entry) {
    const input = h('input', { class: 'input', id: 'new-email', type: 'email', dir: 'ltr', autocomplete: 'off', autocapitalize: 'none',
      spellcheck: 'false', maxlength: String(LIMITS.emailMax), required: true });
    const done = await openFormDialog({
      title: t('admin.users.changeEmail'),
      submitLabel: t('admin.users.changeEmail'),
      body: [
        h('p', null, tNodes('admin.users.currentEmail', { email: { strong: entry.email } })),
        field('new-email', 'admin.users.newEmail', input),
        h('p', { class: 'muted small', i18n: 'admin.users.changeEmailNote' })
      ],
      initialFocus: input,
      async onSubmit(ui) {
        const value = input.value.trim();
        if (!looksLikeEmail(value) || value.toLowerCase() === entry.email.toLowerCase()) {
          markFieldError(input, showAdminError(ui.status, { error: 'invalid_input', field: 'newEmail' }));
          input.focus();
          return false;
        }
        try {
          await withStepUp(() => call('POST', userPath(entry, 'email'), { newEmail: value }), 'email');
          return value;
        } catch (err) {
          if (err.error === 'signed_out') return null;
          showAdminError(ui.status, err);
          if (err.error === 'stepup_cancelled') return false;
          if (err.error === 'not_found' || err.error === 'conflict') return null;
          input.focus();
          return false;
        }
      }
    });
    if (done) showStatus(statusEl, 'ok', tParts('admin.users.emailChanged', { from: { strong: entry.email }, to: { strong: done } }));
    await refresh();
  }

  async function remove(entry) {
    const input = h('input', { class: 'input', id: 'remove-confirm', type: 'email', dir: 'ltr', autocomplete: 'off', autocapitalize: 'none',
      spellcheck: 'false', maxlength: String(LIMITS.emailMax) });
    const matches = () => input.value.trim().toLowerCase() === entry.email.toLowerCase();
    const done = await openFormDialog({
      title: t('admin.users.removeTitle', { email: entry.email }),
      submitLabel: t('admin.users.removeSubmit'),
      submitKind: 'danger',
      canSubmit: matches,
      body: [
        h('div', { class: 'status status--error', role: 'note' },
          h('span', { class: 'status__icon', 'aria-hidden': 'true' }, '✕'),
          h('span', { class: 'status__text', i18n: 'admin.users.removeWarn' })),
        field('remove-confirm', 'admin.users.removeType', input, tNodes('admin.users.removeTypeHint', { email: entry.email }))
      ],
      initialFocus: input,
      onOpen(ui) {
        input.addEventListener('input', ui.refresh);
      },
      async onSubmit(ui) {
        if (!matches()) return false;
        try {
          await withStepUp(() => call('POST', userPath(entry, 'remove'), { confirmEmail: input.value.trim() }), 'remove');
          return true;
        } catch (err) {
          if (err.error === 'signed_out') return null;
          showAdminError(ui.status, err);
          if (err.error === 'not_found') return null;
          return false;
        }
      }
    });
    if (done) showStatus(statusEl, 'ok', tParts('admin.users.removed', { email: { strong: entry.email } }));
    await refresh();
  }

  async function invite() {
    const email = h('input', { class: 'input', id: 'invite-email', type: 'email', dir: 'ltr', autocomplete: 'off', autocapitalize: 'none',
      spellcheck: 'false', maxlength: String(LIMITS.emailMax), required: true });
    const name = h('input', { class: 'input', id: 'invite-name', type: 'text', dir: 'auto', autocomplete: 'off', maxlength: String(LIMITS.nameMax), required: true });
    const lang = emailLangSelect();
    const done = await openFormDialog({
      title: t('admin.users.inviteTitle'),
      submitLabel: t('admin.users.inviteSubmit'),
      body: [
        field('invite-email', 'auth.email', email),
        field('invite-name', 'profile.name', name),
        field('invite-lang', 'admin.users.inviteLang', lang),
        h('p', { class: 'muted small', i18n: 'admin.users.inviteNote' })
      ],
      initialFocus: email,
      async onSubmit(ui) {
        const emailValue = email.value.trim();
        if (!looksLikeEmail(emailValue)) {
          markFieldError(email, showAdminError(ui.status, { error: 'invalid_input', field: 'email' }));
          email.focus();
          return false;
        }
        if (!looksLikeName(name.value)) {
          markFieldError(name, showAdminError(ui.status, { error: 'invalid_input', field: 'name' }));
          name.focus();
          return false;
        }
        try {
          const answer = await withStepUp(() => call('POST', '/api/admin/users/invite', { email: emailValue, name: name.value.trim(), lang: lang.value }), 'invite');
          return { email: emailValue, mailSent: answer.mailSent !== false };
        } catch (err) {
          if (err.error === 'signed_out') return null;
          const msg = showAdminError(ui.status, err);
          if (err.error === 'email_taken' || (err.error === 'invalid_input' && err.field === 'email')) {
            markFieldError(email, msg);
            email.focus();
          }
          return false;
        }
      }
    });
    if (done) {
      if (done.mailSent) showStatus(statusEl, 'ok', tParts('admin.users.invited', { email: { strong: done.email } }));
      else showStatus(statusEl, 'warn', tParts('admin.users.invitedNoMail', { email: { strong: done.email } }));
      selectTab('active', false);
    }
    await refresh();
  }

  // ---------- Table ----------

  function button(label, cls, onClick, extra = {}) {
    return h('button', { type: 'button', class: ['btn', 'btn-sm', cls], onClick, ...extra }, label);
  }

  // The column name of a cell is shown above it on phones (data-label).
  function cell(labelKey, ...content) {
    return h('td', { dataset: { label: t(labelKey) } }, ...content);
  }

  function rowFor(entry) {
    const email = cell('admin.users.col.email', h('span', { class: 'cell-email', dir: 'ltr' }, entry.email),
      entry.sender === 'own' ? [' ', h('span', { class: 'badge badge--info tag-own-mail' }, t('admin.users.ownMailTag'))] : null);
    const name = cell('admin.users.col.name', h('bdi', null, entry.name || '—'));
    const aria = (key) => ({ 'aria-label': t(key, { email: entry.email }) });
    if (tab === 'pending') {
      return h('tr', null, email, name,
        cell('admin.users.col.note', entry.note ? h('span', { class: 'cell-note', dir: 'auto' }, entry.note) : '—'),
        cell('admin.users.col.requested', dayLabel(entry.createdAt)),
        cell('admin.users.col.actions', h('div', { class: 'row-actions' },
          button(h('span', null, h('span', { 'aria-hidden': 'true' }, '✓ '), t('admin.users.approve')), 'btn-success', () => approve(entry), aria('admin.users.aria.approve')),
          button(t('admin.users.reject'), 'btn-secondary', () => reject(entry), aria('admin.users.aria.reject')),
          button(t('admin.users.block'), 'btn-danger', () => block(entry), aria('admin.users.aria.block')))));
    }
    const perms = permsText(entry.perms);
    const permsCell = cell('admin.users.col.perms',
      h('span', { class: 'perms', 'aria-hidden': 'true' },
        h('span', { class: entry.perms && entry.perms.editPositions === false ? 'perm perm--off' : 'perm perm--on' }, perms.edit), ' ',
        h('span', { class: entry.perms && entry.perms.photo ? 'perm perm--on' : 'perm perm--off' }, perms.photo)),
      h('span', { class: 'sr-only' }, perms.spoken));
    if (tab === 'active') {
      const canEdit = !(entry.perms && entry.perms.editPositions === false);
      return h('tr', null, email, name,
        cell('admin.users.col.templates', h('span', { dir: 'ltr' }, String(entry.templates))),
        cell('admin.users.col.lastSignin', dayLabel(entry.lastSigninAt)),
        permsCell,
        cell('admin.users.col.actions', h('div', { class: 'row-actions' },
          button(t(canEdit ? 'admin.users.openTemplates' : 'admin.users.viewOnly'), 'btn-secondary',
            () => options.onOpenTemplates(entry), aria(canEdit ? 'admin.users.aria.open' : 'admin.users.aria.view')),
          button(t('admin.users.block'), 'btn-secondary', () => block(entry), aria('admin.users.aria.block')),
          button(t('admin.users.changeEmailMenu'), 'btn-secondary', () => changeEmail(entry), aria('admin.users.aria.changeEmail')),
          button(t('admin.users.senderMenu'), 'btn-secondary', () => options.onOpenSender && options.onOpenSender(entry), aria('admin.users.aria.sender')),
          button(t('admin.users.removeMenu'), 'btn-danger', () => remove(entry), aria('admin.users.aria.remove')))));
    }
    return h('tr', null, email, name,
      cell('admin.users.col.templates', h('span', { dir: 'ltr' }, String(entry.templates))),
      cell('admin.users.col.lastSignin', dayLabel(entry.lastSigninAt)),
      cell('admin.users.col.actions', h('div', { class: 'row-actions' },
        button(t('admin.users.unblock'), 'btn-secondary', () => unblock(entry), aria('admin.users.aria.unblock')),
        button(t('admin.users.removeMenu'), 'btn-danger', () => remove(entry), aria('admin.users.aria.remove')))));
  }

  const HEADS = {
    pending: ['email', 'name', 'note', 'requested', 'actions'],
    active: ['email', 'name', 'templates', 'lastSignin', 'perms', 'actions'],
    blocked: ['email', 'name', 'templates', 'lastSignin', 'actions']
  };

  function renderTable(items) {
    if (!items.length) {
      replaceChildren(panel, h('p', { class: 'muted empty', i18n: EMPTY_TEXT[tab] }));
      return;
    }
    const table = h('table', { class: ['data-table', 'data-table--' + tab] },
      h('caption', { class: 'sr-only', i18n: CAPTIONS[tab] }),
      h('thead', null, h('tr', null, HEADS[tab].map((col) => h('th', { scope: 'col', i18n: 'admin.users.col.' + col })))),
      h('tbody', null, items.map(rowFor)));
    replaceChildren(panel, h('div', { class: 'table-wrap' }, table));
  }

  async function loadList() {
    const mine = ++loading;
    panel.setAttribute('aria-busy', 'true');
    try {
      const answer = await call('GET', '/api/admin/users?status=' + tab);
      if (mine !== loading) return;
      counts = answer.counts || counts;
      paintTabs();
      renderTable(Array.isArray(answer.items) ? answer.items : []);
    } catch (err) {
      if (mine !== loading || err.error === 'signed_out') return;
      const box = h('div', { class: 'status-region' });
      replaceChildren(panel, box, button(t('common.tryAgain'), 'btn-secondary', () => loadList()));
      showAdminError(box, err, { flow: 'load' });
    } finally {
      if (mine === loading) panel.removeAttribute('aria-busy');
    }
  }

  async function refresh() {
    await Promise.all([loadList(), loadMeters(metersEl)]);
  }

  inviteBtn.addEventListener('click', invite);

  return {
    async show() {
      await refresh();
    },
    refresh
  };
}
