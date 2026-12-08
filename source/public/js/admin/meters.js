/*
 * fillmycheque - admin usage meters: emails sent today and storage writes this month
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { h, replaceChildren } from '../lib/dom.js';
import { t } from '../lib/i18n.js';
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
 * @returns {Array<{ key: string, label: string, value: string, fraction: string, note: string, level: string, ratio: number, used: number|null, limit: number }>}
 */
export function meterModels(usage) {
  const emailLimit = Number(usage.emailLimit) || 100;
  const writeLimit = Number(usage.blobWriteLimit) || LIMITS.blobWriteLimit;
  const emails = Number.isFinite(usage.emailsToday) ? usage.emailsToday : null;
  const writes = Number.isFinite(usage.blobWritesApprox) ? usage.blobWritesApprox : null;
  const fraction = (used, limit) => t('admin.meters.ofLimit', { used: used === null ? t('admin.meters.unknown') : formatCount(used), limit: formatCount(limit) });
  return [
    {
      key: 'emails',
      label: t('admin.meters.emails'),
      used: emails,
      limit: emailLimit,
      value: fraction(emails, emailLimit),
      fraction: fraction(emails, emailLimit),
      note: emails === null
        ? t('admin.meters.emailsUnknown')
        : t('admin.meters.emailsNote', { limit: formatCount(emailLimit), reserve: LIMITS.gmailReserve }),
      ...meterState(emails, emailLimit)
    },
    {
      key: 'writes',
      label: t('admin.meters.writes'),
      used: writes,
      limit: writeLimit,
      value: t('admin.meters.ofLimitApprox', { used: writes === null ? t('admin.meters.unknown') : formatCount(writes), limit: formatCount(writeLimit) }),
      fraction: fraction(writes, writeLimit),
      note: t('admin.meters.writesNote', { limit: formatCount(writeLimit) }),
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
  if (m.level === 'full') return [{ text: '✕ ', hidden: true }, m.value, ' · ' + t('admin.meters.full')];
  if (m.level === 'warn') return [{ text: '⚠ ', hidden: true }, m.value, { text: ' ' + t('admin.meters.over'), srOnly: true }];
  return [m.value];
}

// "21 / 2,000" reads left to right in every language, like the other counters.
function fractionParts(text, fraction) {
  const at = fraction ? text.indexOf(fraction) : -1;
  if (at < 0) return [text];
  return [text.slice(0, at), h('bdi', { dir: 'ltr' }, fraction), text.slice(at + fraction.length)].filter((p) => p !== '');
}

function meterValueParts(m) {
  return meterValueText(m).flatMap((p) => {
    if (typeof p === 'string') return p === m.value ? fractionParts(p, m.fraction) : p;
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
