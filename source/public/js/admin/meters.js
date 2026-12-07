/*
 * fillmycheque - admin usage meters: emails sent today and storage writes this month
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { h, replaceChildren } from '../lib/dom.js';
import { LIMITS } from '../shared/limits.js';
import { showAdminError } from './messages.js';
import { call } from './state.js';

/** Share of a limit at which a meter turns amber. */
export const WARN_AT = 0.8;

/**
 * Formats a whole number with thousands separators ("2,000").
 * @param {number} n
 * @returns {string}
 */
export function formatCount(n) {
  return Math.round(Number(n) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/**
 * State of one meter.
 * @param {number|null} used null when unknown
 * @param {number} limit
 * @returns {{ level: 'ok'|'warn'|'full'|'unknown', ratio: number }} ratio is 0-1 (clamped)
 */
export function meterState(used, limit) {
  if (!Number.isFinite(used) || !(limit > 0)) return { level: 'unknown', ratio: 0 };
  const ratio = Math.min(1, Math.max(0, used / limit));
  if (used >= limit) return { level: 'full', ratio };
  return { level: ratio >= WARN_AT ? 'warn' : 'ok', ratio };
}

/**
 * Builds the two meters' content from GET /api/admin/usage.
 * @param {{ emailsToday: number|null, emailLimit: number, blobWritesApprox: number, blobWriteLimit: number }} usage
 * @returns {Array<{ key: string, label: string, value: string, note: string, level: string, ratio: number, used: number|null, limit: number }>}
 */
export function meterModels(usage) {
  const emailLimit = Number(usage.emailLimit) || 100;
  const writeLimit = Number(usage.blobWriteLimit) || LIMITS.blobWriteLimit;
  const emails = Number.isFinite(usage.emailsToday) ? usage.emailsToday : null;
  const writes = Number.isFinite(usage.blobWritesApprox) ? usage.blobWritesApprox : null;
  return [
    {
      key: 'emails',
      label: 'Emails today',
      used: emails,
      limit: emailLimit,
      value: emails === null ? 'unknown / ' + formatCount(emailLimit) : formatCount(emails) + ' / ' + formatCount(emailLimit),
      note: emails === null
        ? "The mail relay didn't answer, so today's count is unknown."
        : 'At ' + formatCount(emailLimit) + ', emails stop until tomorrow. The last ' + LIMITS.gmailReserve +
          ' are kept for users\' sign-in codes.',
      ...meterState(emails, emailLimit)
    },
    {
      key: 'writes',
      label: 'Blob writes this month',
      used: writes,
      limit: writeLimit,
      value: (writes === null ? 'unknown' : formatCount(writes)) + ' / ' + formatCount(writeLimit) + ' (approx.)',
      note: 'At ' + formatCount(writeLimit) + ', saving pauses until next month (no bill). Printing still works.',
      ...meterState(writes, writeLimit)
    }
  ];
}

/**
 * Text pieces of a meter's value. A full meter says so in visible words and
 * a different symbol, so the state never depends on colour alone.
 * @param {{ level: string, value: string }} m
 * @returns {Array<string|{ text: string, hidden?: boolean, srOnly?: boolean }>} hidden parts are decorative, srOnly parts are for screen readers
 */
export function meterValueText(m) {
  if (m.level === 'full') return [{ text: '✕ ', hidden: true }, m.value, ' · Limit reached'];
  if (m.level === 'warn') return [{ text: '⚠ ', hidden: true }, m.value, { text: ' (over 80%)', srOnly: true }];
  return [m.value];
}

function meterValueParts(m) {
  return meterValueText(m).map((p) => {
    if (typeof p === 'string') return p;
    return p.srOnly ? h('span', { class: 'sr-only' }, p.text) : h('span', { 'aria-hidden': 'true' }, p.text);
  });
}

function meterElement(m) {
  const fill = h('span', { class: 'meter__fill' });
  // Width through the CSSOM, which the Content Security Policy allows.
  fill.style.width = Math.round(m.ratio * 100) + '%';
  const bar = h('div', {
    class: 'meter__bar',
    role: 'meter',
    'aria-label': m.label,
    'aria-valuemin': '0',
    'aria-valuemax': String(m.limit),
    'aria-valuenow': m.used === null ? null : String(Math.min(m.used, m.limit)),
    'aria-valuetext': m.value
  }, fill);
  return h('div', { class: ['meter', 'meter--' + m.level] },
    h('div', { class: 'meter__head' },
      h('span', { class: 'meter__label' }, m.label),
      h('span', { class: 'meter__value' }, ...meterValueParts(m))),
    bar,
    h('p', { class: 'meter__note' }, m.note));
}

/**
 * Loads the usage figures and shows the meters in a container.
 * @param {HTMLElement} container
 * @returns {Promise<object|null>} the usage answer, or null when it failed
 */
export async function loadMeters(container) {
  try {
    const usage = await call('GET', '/api/admin/usage');
    replaceChildren(container, meterModels(usage).map(meterElement));
    return usage;
  } catch (err) {
    if (err.error === 'signed_out') return null;
    const box = h('div', { class: 'status-region' });
    replaceChildren(container, box);
    showAdminError(box, err, { flow: 'load' });
    return null;
  }
}
