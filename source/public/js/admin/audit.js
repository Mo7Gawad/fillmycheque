/*
 * fillmycheque - admin Audit log view: read-only list with filters and paging
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { h, qs, replaceChildren } from '../lib/dom.js';
import { localDetail } from '../lib/detail-text.js';
import { formatDate } from '../lib/format.js';
import { t } from '../lib/i18n.js';
import { showAdminError } from './messages.js';
import { call } from './state.js';

/**
 * Symbol and words (dictionary keys) for every audit action. Support
 * actions carry the "Support" tag so they stand out without relying on colour.
 */
export const ACTION_LABELS = Object.freeze({
  'admin.setup': { symbol: '→', label: 'admin.audit.a.adminSetup', group: 'admin.audit.group.admin' },
  'admin.signin': { symbol: '→', label: 'admin.audit.a.adminSignin', group: 'admin.audit.group.admin' },
  'admin.locked': { symbol: '⚠', label: 'admin.audit.a.adminLocked', group: 'admin.audit.group.admin' },
  'admin.recovery_used': { symbol: '⚠', label: 'admin.audit.a.recoveryUsed', group: 'admin.audit.group.admin' },
  'admin.recovery_regenerated': { symbol: '↻', label: 'admin.audit.a.recoveryNew', group: 'admin.audit.group.admin' },
  'admin.password_changed': { symbol: '→', label: 'admin.audit.a.adminPassword', group: 'admin.audit.group.admin' },
  'admin.totp_replaced': { symbol: '↻', label: 'admin.audit.a.totpReplaced', group: 'admin.audit.group.admin' },
  'admin.logout_all': { symbol: '→', label: 'admin.audit.a.adminLogoutAll', group: 'admin.audit.group.admin' },
  'admin.mail_sender_on': { symbol: '✉', label: 'admin.audit.a.adminSenderOn', group: 'admin.audit.group.admin' },
  'admin.mail_sender_off': { symbol: '↺', label: 'admin.audit.a.adminSenderOff', group: 'admin.audit.group.admin' },
  'support.started': { symbol: '●', tag: 'admin.audit.supportTag', label: 'admin.audit.a.supportStarted', group: 'admin.audit.group.support' },
  'support.ended': { symbol: '●', tag: 'admin.audit.supportTag', label: 'admin.audit.a.supportEnded', group: 'admin.audit.group.support' },
  'support.saved_new': { symbol: '●', tag: 'admin.audit.supportTag', label: 'admin.audit.a.savedNew', group: 'admin.audit.group.support' },
  'support.overwrote': { symbol: '●', tag: 'admin.audit.supportTag', label: 'admin.audit.a.overwrote', group: 'admin.audit.group.support' },
  'support.viewed_template': { symbol: '●', tag: 'admin.audit.supportTag', label: 'admin.audit.a.viewedTemplate', group: 'admin.audit.group.support' },
  'support.viewed_photo': { symbol: '●', tag: 'admin.audit.supportTag', label: 'admin.audit.a.viewedPhoto', group: 'admin.audit.group.support' },
  'support.replaced_photo': { symbol: '●', tag: 'admin.audit.supportTag', label: 'admin.audit.a.replacedPhoto', group: 'admin.audit.group.support' },
  'user.approved': { symbol: '✓', label: 'admin.audit.a.approved', group: 'admin.audit.group.users' },
  'user.rejected': { symbol: '✕', label: 'admin.audit.a.rejected', group: 'admin.audit.group.users' },
  'user.invited': { symbol: '+', label: 'admin.audit.a.invited', group: 'admin.audit.group.users' },
  'user.blocked': { symbol: '✕', label: 'admin.audit.a.blocked', group: 'admin.audit.group.users' },
  'user.unblocked': { symbol: '✓', label: 'admin.audit.a.unblocked', group: 'admin.audit.group.users' },
  'user.removed': { symbol: '✕', label: 'admin.audit.a.removed', group: 'admin.audit.group.users' },
  'user.email_changed': { symbol: '✎', label: 'admin.audit.a.emailChanged', group: 'admin.audit.group.users' },
  'user.deleted_self': { symbol: '✕', label: 'admin.audit.a.deletedSelf', group: 'admin.audit.group.users' },
  'user.reverted_admin_change': { symbol: '↺', label: 'admin.audit.a.reverted', group: 'admin.audit.group.users' },
  'user.mail_sender_on': { symbol: '✉', label: 'admin.audit.a.senderOn', group: 'admin.audit.group.users' },
  'user.mail_sender_off': { symbol: '↺', label: 'admin.audit.a.senderOff', group: 'admin.audit.group.users' },
  'system.purge': { symbol: 'ℹ', label: 'admin.audit.a.purge', group: 'admin.audit.group.system' },
  'system.digest': { symbol: 'ℹ', label: 'admin.audit.a.digest', group: 'admin.audit.group.system' }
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
  const tag = known.tag ? t(known.tag) : null;
  const label = t(known.label);
  const kind = String(action).split('.')[0];
  return { symbol: known.symbol, tag, label, text: known.symbol + ' ' + (tag ? tag + ' ' : '') + label, kind };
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
  const time = String(date.getHours()).padStart(2, '0') + ':' + String(date.getMinutes()).padStart(2, '0');
  return t('time.dayTime', { day: formatDate(date, now), time });
}

/**
 * Details cell text: the stored detail and, when there is one, the note.
 * @param {{ detail?: string|null, note?: string|null }} event
 * @returns {string}
 */
export function detailText(event) {
  const parts = [];
  if (event.detail) parts.push(localDetail(event.detail));
  if (event.note) parts.push(t('admin.audit.note', { note: event.note }));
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

  // Action choices, grouped as in the labels (built again after a language change).
  function fillChoices() {
    const action = actionSel.value;
    const days = daysSel.value || String(DEFAULT_DAYS);
    const groups = new Map();
    for (const [value, def] of Object.entries(ACTION_LABELS)) {
      if (!groups.has(def.group)) groups.set(def.group, []);
      const text = def.tag ? t('admin.audit.tagged', { tag: t(def.tag), label: t(def.label) }) : t(def.label);
      groups.get(def.group).push(h('option', { value }, text));
    }
    replaceChildren(actionSel, h('option', { value: '', i18n: 'admin.audit.allActions' }),
      [...groups.entries()].map(([group, opts]) => h('optgroup', { label: t(group) }, opts)));
    replaceChildren(daysSel, DAY_CHOICES.map((d) => h('option', { value: String(d) },
      d === 365 ? t('admin.audit.lastYear') : t('admin.audit.lastDays', { count: d }))));
    actionSel.value = action;
    daysSel.value = days;
  }
  fillChoices();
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
      h('td', { dataset: { label: t('admin.audit.time') } }, h('time', { datetime: event.at }, formatTime(event.at))),
      h('td', { dataset: { label: t('admin.audit.action') } },
        h('span', { class: 'audit-action audit-action--' + label.kind },
          // The arrow points the way the page reads.
          h('span', { class: 'audit-action__symbol' + (label.symbol === '→' ? ' icon-dir' : ''), 'aria-hidden': 'true' }, label.symbol), ' ',
          label.tag ? h('span', { class: 'audit-action__tag' }, label.tag + ' ') : null,
          label.label)),
      h('td', { dataset: { label: t('admin.audit.user') } }, h('span', { class: 'cell-email', dir: 'ltr' }, event.userEmail || '—')),
      h('td', { dataset: { label: t('admin.audit.template') } }, h('bdi', null, event.templateName || '—')),
      h('td', { dataset: { label: t('admin.audit.details') } }, h('span', { class: 'cell-detail', dir: 'auto' }, detailText(event))));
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
          t(page === 0 ? 'admin.audit.noEvents' : 'admin.audit.noOlder'))));
      } else {
        replaceChildren(body, items.map(row));
      }
      const first = page * PAGE_SIZE + 1;
      pageText.textContent = items.length ? t('admin.audit.showing', { from: first, to: first + items.length - 1 }) : '';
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
      replaceChildren(userSel, h('option', { value: '', i18n: 'admin.audit.allUsers' }), users.map((u) => h('option', { value: u.id }, u.email)));
      // A user picked earlier who no longer exists falls back to all users.
      userSel.value = users.some((u) => u.id === chosen) ? chosen : '';
    } catch {
      if (!userSel.options.length) replaceChildren(userSel, h('option', { value: '', i18n: 'admin.audit.allUsers' }));
    }
  }

  return {
    async show() {
      fillChoices();
      await loadUsers();
      restart();
    }
  };
}
