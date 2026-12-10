/*
 * fillmycheque - cheque records page of the app (#cheques): status of each saved cheque and its reminders
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { api } from '../lib/api.js';
import { confirmDialog } from '../lib/dialog.js';
import { h, replaceChildren } from '../lib/dom.js';
import { formatDate } from '../lib/format.js';
import { openFormDialog } from '../lib/form-dialog.js';
import { onLangChange, t, tNodes } from '../lib/i18n.js';
import { clearStatus, showError, showStatus } from '../lib/status.js';
import { CHEQUE_STATUSES, backTarget, dayMs, groupAmount, nextStatus, reminderDates, reminderStage, uaeDay } from '../shared/cheques.js';
import { LIMITS } from '../shared/limits.js';
import { paths } from './endpoints.js';
import { errorMessage } from './record-prompt.js';

/** Icon shown with each status, always next to its words. */
export const STATUS_ICONS = Object.freeze({ printed: '○', scheduled: 'ℹ', cashed: '✓', cancelled: '✕' });
/** Badge colour of each status. */
const STATUS_BADGE = Object.freeze({ printed: 'neutral', scheduled: 'info', cashed: 'ok', cancelled: 'error' });
/** The filters, in the order shown. */
export const FILTERS = Object.freeze(['all', ...CHEQUE_STATUSES]);
const CHEQUE_NO_RE = /^[A-Za-z0-9-]*$/;
const DAY = 24 * 60 * 60 * 1000;
/** The daily job runs at 05:00 UTC (09:00 in the UAE), see vercel.json. */
export const DAILY_RUN_UTC_MS = 5 * 60 * 60 * 1000;

/**
 * Number of records per filter.
 * @param {{ status: string }[]} items
 * @returns {Record<string, number>}
 */
export function filterCounts(items) {
  const out = { all: items.length };
  for (const s of CHEQUE_STATUSES) out[s] = 0;
  for (const item of items) if (Object.prototype.hasOwnProperty.call(out, item.status)) out[item.status] += 1;
  return out;
}

/**
 * The records shown for a filter: upcoming cheques first (soonest date
 * first), then the ones whose date has passed (most recent first).
 * @param {{ status: string, chequeDate: string, createdAt: string }[]} items
 * @param {string} filter 'all' or a status
 * @param {string} today yyyy-mm-dd
 * @returns {object[]}
 */
export function viewItems(items, filter, today) {
  const chosen = filter === 'all' ? [...items] : items.filter((i) => i.status === filter);
  const byDate = (a, b) => (a.chequeDate < b.chequeDate ? -1 : a.chequeDate > b.chequeDate ? 1
    : a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0);
  const upcoming = chosen.filter((i) => i.chequeDate >= today).sort(byDate);
  const past = chosen.filter((i) => i.chequeDate < today).sort((a, b) => byDate(b, a));
  return [...upcoming, ...past];
}

/**
 * The actions a record card offers: the next step, cancelling, and the
 * step back that corrects a mis-click.
 * @param {{ status: string, prev?: string|null }} item
 * @returns {{ next: string|null, cancel: boolean, back: string|null }}
 */
export function cardActions(item) {
  return {
    next: nextStatus(item.status),
    cancel: item.status === 'printed' || item.status === 'scheduled',
    back: backTarget(item)
  };
}

/**
 * The UAE day of the next daily run: today while it is before 09:00 in the
 * UAE (05:00 UTC), else tomorrow.
 * @param {number} now ms
 * @returns {string} yyyy-mm-dd
 */
export function nextRunDay(now) {
  const day = uaeDay(now);
  if (dayMs(day) + DAILY_RUN_UTC_MS > now) return day;
  return new Date(dayMs(day) + DAY).toISOString().slice(0, 10);
}

/**
 * The days a Scheduled record still gets reminder emails, worked out as
 * the daily job does: the stage days from the next run on, plus the next
 * run itself while the cheque was scheduled after the last run inside a
 * stage (the nearest reminder then goes on that run). Null for other
 * statuses; an empty list when no reminder is still to come.
 * @param {{ status: string, chequeDate: string, statusAt?: { scheduled?: string|null } }} item
 * @param {number} now ms
 * @returns {string[]|null}
 */
export function upcomingReminders(item, now) {
  if (item.status !== 'scheduled') return null;
  if (!(item.chequeDate > uaeDay(now))) return [];
  const run = nextRunDay(now);
  const days = reminderDates(item.chequeDate).map((r) => r.day).filter((day) => day >= run);
  const scheduledAt = Date.parse(item.statusAt && item.statusAt.scheduled);
  const firstRunToCome = Number.isFinite(scheduledAt) && nextRunDay(scheduledAt) >= run;
  if (firstRunToCome && reminderStage(item.chequeDate, run) !== null && !days.includes(run)) days.unshift(run);
  return days.sort();
}

/**
 * The reminder line of a record card, or null when it gets no reminders.
 * @param {{ status: string, chequeDate: string, statusAt?: object }} item
 * @param {number} now ms
 * @returns {{ key: string, dates: string[] }|null}
 */
export function reminderNote(item, now) {
  const days = upcomingReminders(item, now);
  if (!days) return null;
  if (days.length) return { key: 'app.cheques.reminders', dates: days };
  const today = uaeDay(now);
  if (item.chequeDate === today) return { key: 'app.cheques.remindersToday', dates: [] };
  if (item.chequeDate < today) return { key: 'app.cheques.remindersNone', dates: [] };
  return { key: 'app.cheques.remindersDone', dates: [] };
}

/**
 * Words of a status ("Cashed by beneficiary").
 * @param {string} status
 * @returns {string}
 */
export function statusText(status) {
  return t('app.cheques.status.' + status);
}

/**
 * A yyyy-mm-dd day as a short date ("24 Dec", with the year when it is
 * not this year).
 * @param {string} day
 * @param {number} [now]
 * @returns {string}
 */
export function dayText(day, now = Date.now()) {
  const [y, m, d] = String(day).split('-').map(Number);
  return formatDate(new Date(y, m - 1, d), now);
}

const state = {
  root: null,
  status: null,
  items: [],
  filter: 'all',
  loaded: false,
  busy: new Set(),
  // Records whose reminders could not be set up when they were scheduled.
  noReminders: new Set(),
  pendingFocus: null,
  canWrite: () => true,
  onNetworkError: () => {},
  visible: false
};

function showMessage(err) {
  const msg = errorMessage(err);
  if (err && err.error === 'offline') state.onNetworkError();
  showStatus(state.status, msg.kind, msg.parts);
}

function replaceItem(item) {
  const index = state.items.findIndex((i) => i.id === item.id);
  if (index === -1) state.items.push(item);
  else state.items[index] = item;
}

function dropItem(id) {
  state.items = state.items.filter((i) => i.id !== id);
}

/** Applies the answer of a failed change to the list (newer record, or gone). */
function settleError(err, item) {
  if (err && err.error === 'conflict' && err.current && err.current.id === item.id) replaceItem(err.current);
  else if (err && err.status === 404) dropItem(item.id);
}

async function run(item, work) {
  if (state.busy.has(item.id)) return;
  state.busy.add(item.id);
  render();
  try {
    await work();
  } finally {
    state.busy.delete(item.id);
    render();
  }
}

/**
 * Where keyboard focus was in the list: the record and the action button.
 * @param {Element|null} active document.activeElement
 * @param {Element} list
 * @returns {{ id: string, action: string|null }|null}
 */
export function focusKeyOf(active, list) {
  if (!active || !list || !list.contains(active)) return null;
  const cardEl = active.closest('[data-id]');
  if (!cardEl) return null;
  return { id: cardEl.getAttribute('data-id'), action: active.getAttribute('data-action') || null };
}

/**
 * Puts focus back after the list was drawn again: on the same action of
 * the same record; on the record itself while its buttons are busy (and
 * remembers the action); on the record's first action when that action is
 * gone; on `fallback` (the page title) when the record is no longer shown.
 * @param {{ id: string, action: string|null }} key
 * @param {Element} list
 * @param {Element|null} fallback
 * @returns {{ id: string, action: string|null }|null} the key to keep for the next drawing
 */
export function restoreFocus(key, list, fallback) {
  const cardEl = [...list.querySelectorAll('[data-id]')].find((el) => el.getAttribute('data-id') === key.id);
  if (!cardEl) {
    if (fallback) fallback.focus();
    return null;
  }
  const buttons = [...cardEl.querySelectorAll('button[data-action]')];
  const same = key.action ? buttons.find((b) => b.getAttribute('data-action') === key.action) : null;
  if (same && !same.disabled) {
    same.focus();
    return null;
  }
  if (buttons.some((b) => b.disabled)) {
    cardEl.focus();
    return key;
  }
  const first = buttons.find((b) => !b.disabled);
  (first || cardEl).focus();
  return null;
}

function setStatus(item, status) {
  return run(item, async () => {
    const change = { rev: item.rev, status };
    try {
      const out = await api('PATCH', paths.cheques(item.id), change);
      replaceItem(out.item);
      if (out.reminders === false) {
        state.noReminders.add(out.item.id);
        showStatus(state.status, 'warn', t('app.cheques.remindersFailed'));
      } else {
        state.noReminders.delete(out.item.id);
        showStatus(state.status, 'ok', t('app.cheques.changed', { status: statusText(out.item.status) }));
      }
    } catch (err) {
      settleError(err, item);
      showMessage(err);
    }
  });
}

async function cancelCheque(item) {
  const ok = await confirmDialog({
    title: t('app.cheques.cancelTitle'),
    body: t('app.cheques.cancelText'),
    confirmLabel: t('app.cheques.cancel'),
    cancelLabel: t('app.cheques.keep'),
    danger: true
  });
  if (ok) await setStatus(item, 'cancelled');
}

async function deleteRecord(item) {
  const ok = await confirmDialog({
    title: t('app.cheques.deleteTitle'),
    body: t('app.cheques.deleteText'),
    confirmLabel: t('app.cheques.delete'),
    danger: true
  });
  if (!ok) return;
  await run(item, async () => {
    try {
      await api('DELETE', paths.cheques(item.id));
      dropItem(item.id);
      showStatus(state.status, 'ok', t('app.cheques.deleted'));
    } catch (err) {
      settleError(err, item);
      showMessage(err);
    }
  });
}

function editRecord(item) {
  const noInput = h('input', { class: 'input', id: 'chq-edit-no', dir: 'ltr', autocomplete: 'off', maxlength: String(LIMITS.chequeNoMax),
    value: item.chequeNo, 'aria-describedby': 'chq-edit-no-hint' });
  const noteInput = h('input', { class: 'input', id: 'chq-edit-note', dir: 'auto', autocomplete: 'off',
    maxlength: String(LIMITS.chequeNoteMax), value: item.note });
  let current = item;
  return openFormDialog({
    title: t('app.cheques.editTitle'),
    body: [
      h('div', { class: 'field' }, h('label', { class: 'label', for: 'chq-edit-no' }, t('app.cheques.noLabel')), noInput,
        h('p', { class: 'hint', id: 'chq-edit-no-hint' }, t('app.cheques.noHint'))),
      h('div', { class: 'field' }, h('label', { class: 'label', for: 'chq-edit-note' }, t('app.cheques.noteLabel')), noteInput)
    ],
    submitLabel: t('common.save'),
    initialFocus: noInput,
    async onSubmit(ui) {
      const chequeNo = noInput.value.trim();
      if (!CHEQUE_NO_RE.test(chequeNo) || chequeNo.length > LIMITS.chequeNoMax) {
        showStatus(ui.status, 'error', t('app.cheques.badNo'));
        return false;
      }
      const change = { rev: current.rev, chequeNo, note: noteInput.value };
      try {
        const out = await api('PATCH', paths.cheques(item.id), change);
        replaceItem(out.item);
        render();
        showStatus(state.status, 'ok', t('common.saved'));
        return out.item;
      } catch (err) {
        settleError(err, current);
        if (err && err.error === 'conflict' && err.current) current = err.current;
        render();
        const msg = errorMessage(err);
        showStatus(ui.status, msg.kind, msg.parts);
        return err && err.status === 404 ? null : false;
      }
    }
  });
}

function actionButtons(item) {
  const { next, cancel, back } = cardActions(item);
  const disabled = state.busy.has(item.id) || !state.canWrite();
  const btn = (action, label, onClick, kind = '') => h('button', {
    type: 'button', class: ['btn', 'btn-sm', kind], disabled, onClick, 'data-action': action
  }, label);
  return h('div', { class: 'cheque-item__actions' },
    next ? btn('next', t(next === 'scheduled' ? 'app.cheques.toScheduled' : 'app.cheques.toCashed'), () => setStatus(item, next), 'btn-primary') : null,
    back ? btn('back', t('app.cheques.back', { status: statusText(back) }), () => setStatus(item, back)) : null,
    cancel ? btn('cancel', t('app.cheques.cancel'), () => cancelCheque(item)) : null,
    btn('edit', t('app.cheques.edit'), () => editRecord(item)),
    btn('delete', t('app.cheques.delete'), () => deleteRecord(item), 'btn-danger'));
}

function card(item, now) {
  const meta = [];
  if (item.templateName) meta.push(h('span', null, t('app.cheques.template', { name: item.templateName })));
  if (item.chequeNo) meta.push(h('span', { dir: 'auto' }, t('app.cheques.number', { no: item.chequeNo })));
  if (item.note) meta.push(h('span', { dir: 'auto' }, t('app.cheques.note', { note: item.note })));
  const note = reminderNote(item, now);
  let reminderLine = null;
  if (note) {
    reminderLine = h('p', { class: 'muted small cheque-item__reminders' },
      t(note.key, { dates: note.dates.map((d) => dayText(d)).join(t('app.cheques.listSep')) }));
  }
  const warn = state.noReminders.has(item.id) && item.status === 'scheduled'
    ? h('p', { class: 'status status--warn cheque-item__warn', role: 'status' },
      h('span', { class: 'status__icon', 'aria-hidden': 'true' }, '⚠'),
      h('span', { class: 'status__text' }, t('app.cheques.remindersFailed')))
    : null;
  return h('li', { class: 'cheque-item', 'data-status': item.status, 'data-id': item.id, tabindex: '-1' },
    h('div', { class: 'cheque-item__main' },
      h('p', { class: 'cheque-item__head' },
        h('span', { class: 'cheque-item__date' }, t('app.cheques.dated', { date: dayText(item.chequeDate) })),
        ' · ',
        h('bdi', { class: 'cheque-item__payee', dir: 'auto' }, item.beneficiary)),
      h('p', { class: 'cheque-item__amount' }, tNodes('app.cheques.amount', { amount: h('bdi', { dir: 'ltr' }, groupAmount(item.amount)) })),
      h('p', { class: 'cheque-item__status' },
        h('span', { class: 'muted' }, t('app.cheques.statusLabel')), ' ',
        h('span', { class: ['badge', 'badge--' + STATUS_BADGE[item.status]] },
          h('span', { 'aria-hidden': 'true' }, STATUS_ICONS[item.status]), statusText(item.status))),
      meta.length ? h('p', { class: 'muted small cheque-item__meta' }, meta) : null,
      warn || reminderLine),
    actionButtons(item));
}

function filterBar(counts) {
  return h('div', { class: 'chips cheque-filters', role: 'group', 'aria-label': t('app.cheques.filters') },
    FILTERS.map((f) => h('button', {
      type: 'button',
      class: 'chip',
      'aria-pressed': state.filter === f ? 'true' : 'false',
      onClick: () => {
        state.filter = f;
        render();
      }
    }, t('app.cheques.filter.' + f, { n: counts[f] }))));
}

function render() {
  if (!state.root || !state.listEl) return;
  const now = Date.now();
  const day = uaeDay(now);
  if (!state.loaded) return;
  // Keyboard focus stays on the record (and the action) it was on.
  const current = focusKeyOf(document.activeElement, state.listEl);
  const active = document.activeElement;
  const elsewhere = !current && active && active !== document.body;
  const key = current && current.action ? current : elsewhere ? null : state.pendingFocus || current;
  const counts = filterCounts(state.items);
  replaceChildren(state.filterEl, state.items.length ? filterBar(counts) : null);
  const shown = viewItems(state.items, state.filter, day);
  replaceChildren(state.listEl, shown.map((item) => card(item, now)));
  state.pendingFocus = key ? restoreFocus(key, state.listEl, state.root.querySelector('#cheques-title')) : null;
  state.emptyEl.hidden = shown.length > 0;
  state.emptyEl.textContent = state.items.length ? t('app.cheques.emptyFilter') : t('app.cheques.empty');
}

function build(root) {
  state.root = root;
  state.status = h('div', { class: 'status-region', id: 'cheques-status' });
  state.filterEl = h('div', { class: 'cheque-filter-wrap' });
  state.listEl = h('ul', { class: 'cheque-list' });
  state.emptyEl = h('p', { class: 'muted', hidden: true });
  replaceChildren(root, h('div', { class: 'card' },
    h('h1', { class: 'list-title', id: 'cheques-title', tabindex: '-1', i18n: 'app.cheques.title' }),
    h('p', { class: 'muted small cheques-intro', i18n: 'app.cheques.intro' }),
    state.status,
    state.filterEl,
    h('p', { class: 'muted', role: 'status', id: 'cheques-loading', i18n: 'common.loading' }),
    state.emptyEl,
    state.listEl,
    h('p', { class: 'list-back' }, h('a', { href: '#main' },
      h('span', { class: 'icon-dir', 'aria-hidden': 'true' }, '← '), h('span', { i18n: 'app.main.backToPrinting' })))));
}

let langBound = false;

/**
 * Shows the records page: reads the list (one read per visit) and draws it.
 * @param {{ root: HTMLElement, focus?: boolean, canWrite?: () => boolean, onNetworkError?: () => void }} options
 * @returns {Promise<void>}
 */
export async function showCheques({ root, focus = false, canWrite, onNetworkError }) {
  state.canWrite = canWrite || (() => true);
  state.onNetworkError = onNetworkError || (() => {});
  state.visible = true;
  if (!langBound) {
    langBound = true;
    onLangChange(() => {
      if (state.visible) render();
    });
  }
  if (state.root !== root || !root.contains(state.listEl)) build(root);
  const title = root.querySelector('#cheques-title');
  if (focus && title) title.focus();
  const loading = root.querySelector('#cheques-loading');
  if (loading) loading.hidden = false;
  clearStatus(state.status);
  try {
    const out = await api('GET', paths.cheques());
    state.items = Array.isArray(out.items) ? out.items : [];
    state.loaded = true;
  } catch (err) {
    if (err && err.error === 'offline') state.onNetworkError();
    if (!state.loaded) state.items = [];
    showError(state.status, err);
  } finally {
    if (loading) loading.hidden = true;
  }
  render();
}

/** Called when another view is shown. */
export function leaveCheques() {
  state.visible = false;
}

/** Redraws the cards, for example after the page became writable again. */
export function refreshCheques() {
  if (state.visible) render();
}
