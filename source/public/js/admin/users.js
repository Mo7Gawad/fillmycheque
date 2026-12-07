/*
 * fillmycheque - admin Users view: meters, requests, invitations, block/unblock, change email, remove
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { confirmDialog } from '../lib/dialog.js';
import { h, qs, replaceChildren } from '../lib/dom.js';
import { formatDate } from '../lib/format.js';
import { clearStatus, markFieldError, showStatus } from '../lib/status.js';
import { looksLikeEmail, looksLikeName } from '../lib/validate.js';
import { LIMITS } from '../shared/limits.js';
import { openFormDialog } from './form-dialog.js';
import { loadMeters } from './meters.js';
import { showAdminError } from './messages.js';
import { call } from './state.js';
import { withStepUp } from './stepup.js';

export const TABS = Object.freeze(['pending', 'active', 'blocked']);
const TAB_NAMES = { pending: 'Pending', active: 'Active', blocked: 'Blocked' };
const EMPTY_TEXT = {
  pending: 'No requests waiting. New access requests appear here.',
  active: 'No active users yet. Approve a request or invite someone by email.',
  blocked: 'Nobody is blocked.'
};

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
  if (sameDay(date, today)) return 'Today';
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (sameDay(date, yesterday)) return 'Yesterday';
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
    edit: (edit ? '✓' : '✕') + ' edit',
    photo: (photo ? '✓' : '✕') + ' photo',
    spoken: (edit ? 'Can edit positions and sizes' : 'Cannot edit positions and sizes') + ', ' +
      (photo ? 'can view and replace the photo' : 'cannot view the photo')
  };
}

/**
 * Name of a tab with its count, e.g. "Pending (2)"; a dash while the count is not loaded.
 * @param {string} tab
 * @param {number} count
 * @returns {string}
 */
export function tabLabel(tab, count) {
  return TAB_NAMES[tab] + ' (' + (Number.isFinite(count) ? count : '–') + ')';
}

/**
 * Status text after an unblock. A user who was never approved goes back to
 * Pending rather than Active, and the admin is told where to find them.
 * @param {string} email
 * @param {string} [status] status returned by the server
 * @returns {Array<string|{ strong: string }>}
 */
export function unblockedText(email, status) {
  return ['Unblocked ', { strong: email }, status === 'pending'
    ? '. Their request is back in Pending for you to approve or reject.'
    : '. They can sign in again.'];
}

function field(id, label, input, hint) {
  // The hint is read out with the input, not only seen next to it.
  if (hint) input.setAttribute('aria-describedby', id + '-hint');
  return h('div', { class: 'field' }, h('label', { class: 'label', for: id }, label), input,
    hint ? h('p', { class: 'hint', id: id + '-hint' }, hint) : null);
}

/**
 * Wires the Users view.
 * @param {{ root: HTMLElement, onOpenTemplates: (entry: object) => void }} options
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
    if (event.key === 'ArrowRight') next = TABS[(i + 1) % TABS.length];
    else if (event.key === 'ArrowLeft') next = TABS[(i + TABS.length - 1) % TABS.length];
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
      ? { kind: 'warn', parts: ['Approved ', { strong: entry.email }, ", but the email with the set-up link couldn't be sent. Ask them to open the site and choose \"Set up\"."] }
      : { kind: 'ok', parts: ['Approved ', { strong: entry.email }, '. We emailed them a link to set their password.'] }));
  }

  async function reject(entry) {
    const ok = await confirmDialog({
      title: 'Reject this request?',
      body: [h('p', null, 'The request from ', h('strong', null, entry.email), ' is deleted. No email is sent.')],
      confirmLabel: 'Reject request',
      danger: true
    });
    if (!ok) return null;
    return act(() => call('POST', userPath(entry, 'reject'), {}), { kind: 'ok', parts: ['Request from ', { strong: entry.email }, ' rejected.'] });
  }

  async function block(entry) {
    const ok = await confirmDialog({
      title: 'Block ' + entry.email + '?',
      body: [h('p', null, entry.status === 'pending'
        ? 'Their request moves to Blocked and they cannot ask again with this email until you unblock them. Like any request, it is deleted 30 days after it was made.'
        : "They are signed out everywhere at once and can't sign in until you unblock them. Their templates are kept.")],
      confirmLabel: 'Block',
      danger: true
    });
    if (!ok) return null;
    return act(() => withStepUp(() => call('POST', userPath(entry, 'block'), {}), 'block'),
      { kind: 'ok', parts: ['Blocked ', { strong: entry.email }, '.'] });
  }

  function unblock(entry) {
    return act(() => withStepUp(() => call('POST', userPath(entry, 'unblock'), {}), 'unblock'),
      (answer) => ({ kind: 'ok', parts: unblockedText(entry.email, answer && answer.status) }));
  }

  async function changeEmail(entry) {
    const input = h('input', { class: 'input', id: 'new-email', type: 'email', autocomplete: 'off', autocapitalize: 'none',
      spellcheck: 'false', maxlength: String(LIMITS.emailMax), required: true });
    const done = await openFormDialog({
      title: 'Change email',
      submitLabel: 'Change email',
      body: [
        h('p', null, 'Current email: ', h('strong', null, entry.email)),
        field('new-email', 'New email', input),
        h('p', { class: 'muted small' }, 'They are signed out everywhere and both addresses get an email about the change. They sign in with the new address and their current password.')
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
    if (done) showStatus(statusEl, 'ok', ['Email changed from ', { strong: entry.email }, ' to ', { strong: done }, '.']);
    await refresh();
  }

  async function remove(entry) {
    const input = h('input', { class: 'input', id: 'remove-confirm', type: 'email', autocomplete: 'off', autocapitalize: 'none',
      spellcheck: 'false', maxlength: String(LIMITS.emailMax) });
    const matches = () => input.value.trim().toLowerCase() === entry.email.toLowerCase();
    const done = await openFormDialog({
      title: 'Remove ' + entry.email + '?',
      submitLabel: 'Remove user and all data',
      submitKind: 'danger',
      canSubmit: matches,
      body: [
        h('div', { class: 'status status--error', role: 'note' },
          h('span', { class: 'status__icon', 'aria-hidden': 'true' }, '✕'),
          h('span', { class: 'status__text' }, 'All their data is deleted: the account, every template, photos kept in the account and the activity list. This cannot be undone.')),
        field('remove-confirm', 'Type their email to confirm', input, 'Type: ' + entry.email)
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
    if (done) showStatus(statusEl, 'ok', ['Removed ', { strong: entry.email }, ' and all their data.']);
    await refresh();
  }

  async function invite() {
    const email = h('input', { class: 'input', id: 'invite-email', type: 'email', autocomplete: 'off', autocapitalize: 'none',
      spellcheck: 'false', maxlength: String(LIMITS.emailMax), required: true });
    const name = h('input', { class: 'input', id: 'invite-name', type: 'text', autocomplete: 'off', maxlength: String(LIMITS.nameMax), required: true });
    const done = await openFormDialog({
      title: 'Invite by email',
      submitLabel: 'Send invitation',
      body: [
        field('invite-email', 'Email', email),
        field('invite-name', 'Name', name),
        h('p', { class: 'muted small' }, 'Their account is active straight away. We email them a link to set their password.')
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
          const answer = await withStepUp(() => call('POST', '/api/admin/users/invite', { email: emailValue, name: name.value.trim() }), 'invite');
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
      if (done.mailSent) showStatus(statusEl, 'ok', ['Invitation sent to ', { strong: done.email }, '.']);
      else showStatus(statusEl, 'warn', ['Account created for ', { strong: done.email }, ", but the invitation email couldn't be sent. Ask them to open the site and choose \"Set up\"."]);
      selectTab('active', false);
    }
    await refresh();
  }

  // ---------- Table ----------

  function button(label, cls, onClick, extra = {}) {
    return h('button', { type: 'button', class: ['btn', 'btn-sm', cls], onClick, ...extra }, label);
  }

  function cell(label, ...content) {
    return h('td', { dataset: { label } }, ...content);
  }

  function rowFor(entry) {
    const email = cell('Email', h('span', { class: 'cell-email' }, entry.email));
    const name = cell('Name', entry.name || '—');
    const aria = (verb) => ({ 'aria-label': verb + ' ' + entry.email });
    if (tab === 'pending') {
      return h('tr', null, email, name,
        cell('Note', entry.note ? h('span', { class: 'cell-note' }, entry.note) : '—'),
        cell('Requested', dayLabel(entry.createdAt)),
        cell('Actions', h('div', { class: 'row-actions' },
          button(h('span', null, h('span', { 'aria-hidden': 'true' }, '✓ '), 'Approve'), 'btn-success', () => approve(entry), aria('Approve')),
          button('Reject', 'btn-secondary', () => reject(entry), aria('Reject')),
          button('Block', 'btn-danger', () => block(entry), aria('Block')))));
    }
    const perms = permsText(entry.perms);
    const permsCell = cell('Lets admin…',
      h('span', { class: 'perms', 'aria-hidden': 'true' },
        h('span', { class: entry.perms && entry.perms.editPositions === false ? 'perm perm--off' : 'perm perm--on' }, perms.edit), ' ',
        h('span', { class: entry.perms && entry.perms.photo ? 'perm perm--on' : 'perm perm--off' }, perms.photo)),
      h('span', { class: 'sr-only' }, perms.spoken));
    if (tab === 'active') {
      const canEdit = !(entry.perms && entry.perms.editPositions === false);
      return h('tr', null, email, name,
        cell('Templates', String(entry.templates)),
        cell('Last sign-in', dayLabel(entry.lastSigninAt)),
        permsCell,
        cell('Actions', h('div', { class: 'row-actions' },
          button(canEdit ? 'Open templates' : 'View only', 'btn-secondary',
            () => options.onOpenTemplates(entry), aria(canEdit ? 'Open templates of' : 'View templates of')),
          button('Block', 'btn-secondary', () => block(entry), aria('Block')),
          button('Change email…', 'btn-secondary', () => changeEmail(entry), aria('Change email of')),
          button('Remove…', 'btn-danger', () => remove(entry), aria('Remove')))));
    }
    return h('tr', null, email, name,
      cell('Templates', String(entry.templates)),
      cell('Last sign-in', dayLabel(entry.lastSigninAt)),
      cell('Actions', h('div', { class: 'row-actions' },
        button('Unblock', 'btn-secondary', () => unblock(entry), aria('Unblock')),
        button('Remove…', 'btn-danger', () => remove(entry), aria('Remove')))));
  }

  const HEADS = {
    pending: ['Email', 'Name', 'Note', 'Requested', 'Actions'],
    active: ['Email', 'Name', 'Templates', 'Last sign-in', 'Lets admin…', 'Actions'],
    blocked: ['Email', 'Name', 'Templates', 'Last sign-in', 'Actions']
  };

  function renderTable(items) {
    if (!items.length) {
      replaceChildren(panel, h('p', { class: 'muted empty' }, EMPTY_TEXT[tab]));
      return;
    }
    const table = h('table', { class: ['data-table', 'data-table--' + tab] },
      h('caption', { class: 'sr-only' }, TAB_NAMES[tab] + ' users'),
      h('thead', null, h('tr', null, HEADS[tab].map((t) => h('th', { scope: 'col' }, t)))),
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
      replaceChildren(panel, box, button('Try again', 'btn-secondary', () => loadList()));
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
