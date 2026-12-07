/*
 * fillmycheque - admin Audit log view: read-only list with filters and paging
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { h, qs, replaceChildren } from '../lib/dom.js';
import { formatDate } from '../lib/format.js';
import { showAdminError } from './messages.js';
import { call } from './state.js';

/**
 * Symbol and words for every audit action. Support actions carry the
 * "Support" tag so they stand out without relying on colour.
 */
export const ACTION_LABELS = Object.freeze({
  'admin.setup': { symbol: '→', label: 'Admin account set up', group: 'Admin' },
  'admin.signin': { symbol: '→', label: 'Admin sign-in', group: 'Admin' },
  'admin.locked': { symbol: '⚠', label: 'Admin sign-in paused or locked', group: 'Admin' },
  'admin.recovery_used': { symbol: '⚠', label: 'Recovery code used', group: 'Admin' },
  'admin.recovery_regenerated': { symbol: '↻', label: 'New recovery codes', group: 'Admin' },
  'admin.password_changed': { symbol: '→', label: 'Admin password changed', group: 'Admin' },
  'admin.totp_replaced': { symbol: '↻', label: 'Authenticator replaced', group: 'Admin' },
  'admin.logout_all': { symbol: '→', label: 'Admin logged out everywhere', group: 'Admin' },
  'support.started': { symbol: '●', tag: 'Support', label: 'Started support mode', group: 'Support mode' },
  'support.ended': { symbol: '●', tag: 'Support', label: 'Ended support mode', group: 'Support mode' },
  'support.saved_new': { symbol: '●', tag: 'Support', label: 'Saved new version', group: 'Support mode' },
  'support.overwrote': { symbol: '●', tag: 'Support', label: 'Overwrote template', group: 'Support mode' },
  'support.viewed_template': { symbol: '●', tag: 'Support', label: 'Viewed template', group: 'Support mode' },
  'support.viewed_photo': { symbol: '●', tag: 'Support', label: 'Viewed photo', group: 'Support mode' },
  'support.replaced_photo': { symbol: '●', tag: 'Support', label: 'Replaced photo', group: 'Support mode' },
  'user.approved': { symbol: '✓', label: 'Approved user', group: 'Users' },
  'user.rejected': { symbol: '✕', label: 'Rejected request', group: 'Users' },
  'user.invited': { symbol: '+', label: 'Invited user', group: 'Users' },
  'user.blocked': { symbol: '✕', label: 'Blocked user', group: 'Users' },
  'user.unblocked': { symbol: '✓', label: 'Unblocked user', group: 'Users' },
  'user.removed': { symbol: '✕', label: 'Removed user', group: 'Users' },
  'user.email_changed': { symbol: '✎', label: 'Changed user email', group: 'Users' },
  'user.deleted_self': { symbol: '✕', label: 'User deleted their account', group: 'Users' },
  'user.reverted_admin_change': { symbol: '↺', label: 'User reverted an admin change', group: 'Users' },
  'system.purge': { symbol: 'ℹ', label: 'Daily clean-up', group: 'System' },
  'system.digest': { symbol: 'ℹ', label: 'Daily digest sent', group: 'System' }
});

/** Choices of the date filter, in days. */
export const DAY_CHOICES = Object.freeze([7, 30, 90, 365]);
const DEFAULT_DAYS = 30;
const PAGE_SIZE = 20;

/**
 * Label of an action, e.g. "● Support Saved new version" or
 * "✓ Approved user". Unknown actions show their raw name.
 * @param {string} action
 * @returns {{ symbol: string, tag: string|null, label: string, text: string, kind: string }}
 */
export function actionLabel(action) {
  const known = Object.prototype.hasOwnProperty.call(ACTION_LABELS, action) ? ACTION_LABELS[action] : null;
  if (!known) return { symbol: '•', tag: null, label: String(action || ''), text: '• ' + String(action || ''), kind: 'other' };
  const tag = known.tag || null;
  const kind = String(action).split('.')[0];
  return { symbol: known.symbol, tag, label: known.label, text: known.symbol + ' ' + (tag ? tag + ' ' : '') + known.label, kind };
}

/**
 * Time of an event for the table: "7 Dec 14:32" in the browser's time zone
 * (year added when it is not the current year).
 * @param {string} iso
 * @param {number|Date} [now]
 * @returns {string}
 */
export function formatTime(iso, now = Date.now()) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return formatDate(date, now) + ' ' + String(date.getHours()).padStart(2, '0') + ':' + String(date.getMinutes()).padStart(2, '0');
}

/**
 * Details cell text: the stored detail and, when there is one, the note.
 * @param {{ detail?: string|null, note?: string|null }} event
 * @returns {string}
 */
export function detailText(event) {
  const parts = [];
  if (event.detail) parts.push(event.detail);
  if (event.note) parts.push('note “' + event.note + '”');
  return parts.length ? parts.join(' · ') : '—';
}

/**
 * Query string for the audit route.
 * @param {{ user?: string, action?: string, days?: number, cursor?: string|null }} filters
 * @returns {string}
 */
export function auditQuery(filters) {
  const q = new URLSearchParams();
  if (filters.user) q.set('user', filters.user);
  if (filters.action) q.set('action', filters.action);
  q.set('days', String(filters.days || DEFAULT_DAYS));
  if (filters.cursor) q.set('cursor', filters.cursor);
  return '/api/admin/audit?' + q.toString();
}

/**
 * Loads every user (all three lists) for the user filter, sorted by email.
 * @returns {Promise<Array<{ id: string, email: string }>>}
 */
export async function loadAllUsers() {
  const lists = await Promise.all(['pending', 'active', 'blocked'].map((s) => call('GET', '/api/admin/users?status=' + s)));
  const all = lists.flatMap((l) => (Array.isArray(l.items) ? l.items : []));
  return all.sort((a, b) => a.email.localeCompare(b.email));
}

/**
 * Wires the Audit log view.
 * @param {{ root: HTMLElement }} options
 * @returns {{ show: () => Promise<void> }}
 */
export function createAuditView(options) {
  const { root } = options;
  const userSel = qs('#audit-user', root);
  const actionSel = qs('#audit-action', root);
  const daysSel = qs('#audit-days', root);
  const clearBtn = qs('#audit-clear', root);
  const statusEl = qs('#audit-status', root);
  const body = qs('#audit-body', root);
  const pageText = qs('#audit-page', root);
  const newerBtn = qs('#audit-newer', root);
  const olderBtn = qs('#audit-older', root);

  // Action choices, grouped as in the labels.
  const groups = new Map();
  for (const [action, def] of Object.entries(ACTION_LABELS)) {
    if (!groups.has(def.group)) groups.set(def.group, []);
    groups.get(def.group).push(h('option', { value: action }, (def.tag ? def.tag + ': ' : '') + def.label));
  }
  replaceChildren(actionSel, h('option', { value: '' }, 'All actions'),
    [...groups.entries()].map(([label, opts]) => h('optgroup', { label }, opts)));
  replaceChildren(daysSel, DAY_CHOICES.map((d) => h('option', { value: String(d), selected: d === DEFAULT_DAYS }, d === 365 ? 'Last year' : 'Last ' + d + ' days')));
  daysSel.value = String(DEFAULT_DAYS);

  // cursors[i] is the cursor that loads page i (page 0 has none).
  let cursors = [null];
  let page = 0;
  let nextCursor = null;
  let seq = 0;

  function filters() {
    return { user: userSel.value, action: actionSel.value, days: Number(daysSel.value) || DEFAULT_DAYS };
  }

  function row(event) {
    const label = actionLabel(event.action);
    return h('tr', { class: 'audit-row audit-row--' + label.kind },
      h('td', { dataset: { label: 'Time' } }, h('time', { datetime: event.at }, formatTime(event.at))),
      h('td', { dataset: { label: 'Action' } },
        h('span', { class: 'audit-action audit-action--' + label.kind },
          h('span', { class: 'audit-action__symbol', 'aria-hidden': 'true' }, label.symbol + ' '),
          label.tag ? h('span', { class: 'audit-action__tag' }, label.tag + ' ') : null,
          label.label)),
      h('td', { dataset: { label: 'User' } }, h('span', { class: 'cell-email' }, event.userEmail || '—')),
      h('td', { dataset: { label: 'Template' } }, event.templateName || '—'),
      h('td', { dataset: { label: 'Details' } }, h('span', { class: 'cell-detail' }, detailText(event))));
  }

  async function load() {
    const mine = ++seq;
    body.setAttribute('aria-busy', 'true');
    newerBtn.disabled = true;
    olderBtn.disabled = true;
    try {
      const answer = await call('GET', auditQuery({ ...filters(), cursor: cursors[page] }));
      if (mine !== seq) return;
      const items = Array.isArray(answer.items) ? answer.items : [];
      nextCursor = answer.cursor || null;
      replaceChildren(statusEl);
      if (!items.length) {
        replaceChildren(body, h('tr', null, h('td', { colSpan: 5, class: 'muted empty' },
          page === 0 ? 'No events match these filters.' : 'No older events.')));
      } else {
        replaceChildren(body, items.map(row));
      }
      const first = page * PAGE_SIZE + 1;
      pageText.textContent = items.length ? 'Showing ' + first + '–' + (first + items.length - 1) + ', newest first' : '';
      newerBtn.disabled = page === 0;
      olderBtn.disabled = !nextCursor;
    } catch (err) {
      if (mine !== seq || err.error === 'signed_out') return;
      showAdminError(statusEl, err, { flow: 'load' });
      newerBtn.disabled = page === 0;
    } finally {
      if (mine === seq) body.removeAttribute('aria-busy');
    }
  }

  function restart() {
    cursors = [null];
    page = 0;
    load();
  }

  for (const sel of [userSel, actionSel, daysSel]) sel.addEventListener('change', restart);
  clearBtn.addEventListener('click', () => {
    userSel.value = '';
    actionSel.value = '';
    daysSel.value = String(DEFAULT_DAYS);
    restart();
  });
  olderBtn.addEventListener('click', () => {
    if (!nextCursor) return;
    page += 1;
    cursors[page] = nextCursor;
    load();
  });
  newerBtn.addEventListener('click', () => {
    if (page === 0) return;
    page -= 1;
    load();
  });

  async function loadUsers() {
    const chosen = userSel.value;
    try {
      const users = await loadAllUsers();
      replaceChildren(userSel, h('option', { value: '' }, 'All users'), users.map((u) => h('option', { value: u.id }, u.email)));
      // A user picked earlier who no longer exists falls back to all users.
      userSel.value = users.some((u) => u.id === chosen) ? chosen : '';
    } catch {
      if (!userSel.options.length) replaceChildren(userSel, h('option', { value: '' }, 'All users'));
    }
  }

  return {
    async show() {
      await loadUsers();
      restart();
    }
  };
}
