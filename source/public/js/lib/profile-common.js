/*
 * fillmycheque - parts shared by the user and admin profile pages: time labels, sign-in list, name form
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { LIMITS } from '../shared/limits.js';
import { h } from './dom.js';
import { formatDate } from './format.js';
import { t } from './i18n.js';
import { clearStatus, showStatus } from './status.js';

// A sign-in this recent is shown as "now".
const NOW_WINDOW = 2 * 60 * 1000;

function toDate(value) {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function sameDay(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/**
 * Local clock time "08:10".
 * @param {Date|string|number} value
 * @returns {string} empty for an invalid date
 */
export function clockTime(value) {
  const date = toDate(value);
  if (!date) return '';
  return String(date.getHours()).padStart(2, '0') + ':' + String(date.getMinutes()).padStart(2, '0');
}

/**
 * When a device last signed in, as the design shows it: "now" for this
 * device or the last two minutes, "today 08:10", "yesterday 18:20", then
 * "5 Dec" (with the year when it differs, and the time with `withTime`).
 * @param {string|number|Date} at
 * @param {{ now?: number|Date, current?: boolean, withTime?: boolean }} [options]
 * @returns {string}
 */
export function signinTimeLabel(at, options = {}) {
  const now = toDate(options.now === undefined ? Date.now() : options.now);
  if (options.current) return t('time.now');
  const date = toDate(at);
  if (!date || !now) return '';
  const diff = now.getTime() - date.getTime();
  if (diff < NOW_WINDOW) return t('time.now');
  if (sameDay(date, now)) return t('time.today', { time: clockTime(date) });
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (sameDay(date, yesterday)) return t('time.yesterday', { time: clockTime(date) });
  const day = formatDate(date, now);
  return options.withTime ? t('time.dayTime', { day, time: clockTime(date) }) : day;
}

/**
 * Date and time of an activity item: "7 Dec, 14:32".
 * @param {string|number|Date} at
 * @param {number|Date} [now]
 * @returns {string}
 */
export function activityTimeLabel(at, now = Date.now()) {
  const date = toDate(at);
  if (!date) return '';
  return t('time.dateTime', { date: formatDate(date, now), time: clockTime(date) });
}

/**
 * The note after the password heading: "last changed 2 Dec", or '' when
 * the date is unknown.
 * @param {string|null|undefined} at
 * @param {number|Date} [now]
 * @returns {string}
 */
export function passwordChangedText(at, now = Date.now()) {
  const day = at ? formatDate(at, now) : '';
  return day ? t('profile.passwordChanged', { date: day }) : '';
}

/**
 * The device name of a sign-in. Browser and system names stay as the server
 * wrote them; the server's "Unknown device" is shown in the page language.
 * @param {string|undefined} device
 * @returns {string}
 */
export function deviceName(device) {
  return !device || device === 'Unknown device' ? t('device.unknown') : device;
}

/**
 * Builds the "Recent sign-ins" list (newest first, this device tagged).
 * @param {Array<{ device?: string, at?: string, current?: boolean }>} sessions
 * @param {{ now?: number, withTime?: boolean, id?: string }} [options]
 * @returns {HTMLElement}
 */
export function sessionsList(sessions, options = {}) {
  const list = Array.isArray(sessions) ? sessions : [];
  if (!list.length) return h('p', { class: 'muted small', i18n: 'profile.noSignins' });
  const now = options.now === undefined ? Date.now() : options.now;
  return h('ul', { class: 'pf-list', id: options.id || null }, list.map((s) => h('li', { class: 'pf-list__item' },
    h('span', { class: 'pf-list__main' },
      h('b', null, deviceName(s.device)),
      s.current ? [' ', h('span', { class: 'badge badge--info', i18n: 'profile.thisDevice' })] : null),
    h('span', { class: 'muted pf-list__time' }, signinTimeLabel(s.at, { now, current: !!s.current, withTime: !!options.withTime })))));
}

/**
 * Creates the Name field with its own Save button and "✓ Saved" note.
 * `save` gets the trimmed name and resolves with the stored name; errors
 * are shown by `showErr`.
 * @param {{ id: string, value: string, save: (name: string) => Promise<string>,
 *   showErr: (container: Element, err: object) => void, onSaved?: (name: string) => void }} options
 * @returns {{ element: HTMLElement, input: HTMLInputElement }}
 */
export function createNameForm(options) {
  const input = h('input', {
    class: 'input', id: options.id, name: 'name', type: 'text', autocomplete: 'name',
    maxlength: String(LIMITS.nameMax), required: true, value: options.value || ''
  });
  const button = h('button', { class: 'btn btn-sm', type: 'submit', i18n: 'common.save' });
  const status = h('div', { class: 'status-region pf-inline-status', id: options.id + '-status' });
  let saved = input.value;
  // A guard flag and aria-busy instead of disabling the button, which would
  // drop keyboard focus to the page.
  let saving = false;
  const form = h('form', { class: 'pf-name', novalidate: true },
    h('label', { class: 'label', for: options.id, i18n: 'profile.name' }),
    h('div', { class: 'pf-name__row' }, input, button),
    status);

  input.addEventListener('input', () => {
    input.removeAttribute('aria-invalid');
    if (status.firstChild && input.value !== saved) clearStatus(status);
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (saving) return;
    const name = input.value.trim().replace(/\s+/g, ' ');
    if (!name || [...name].length > LIMITS.nameMax) {
      input.setAttribute('aria-invalid', 'true');
      options.showErr(status, { error: 'invalid_input', field: 'name' });
      input.focus();
      return;
    }
    saving = true;
    button.setAttribute('aria-busy', 'true');
    button.setAttribute('aria-disabled', 'true');
    try {
      const stored = await options.save(name);
      saved = typeof stored === 'string' ? stored : name;
      input.value = saved;
      showStatus(status, 'ok', t('common.saved'));
      if (options.onSaved) options.onSaved(saved);
    } catch (err) {
      options.showErr(status, err);
    } finally {
      saving = false;
      button.removeAttribute('aria-busy');
      button.removeAttribute('aria-disabled');
    }
  });
  return { element: form, input };
}
