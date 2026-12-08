/*
 * fillmycheque - admin recovery code and authenticator key formatting
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { t } from '../lib/i18n.js';
import { toWesternDigits } from '../shared/langs.js';

/** Characters used in recovery codes (no 0/O, 1/I/L or U, same as the server). */
export const RECOVERY_ALPHABET = 'ABCDEFGHJKMNPQRSTVWXYZ23456789';

const RECOVERY_RE = /^[ABCDEFGHJKMNPQRSTVWXYZ23456789]{4}-[ABCDEFGHJKMNPQRSTVWXYZ23456789]{4}$/;

/** Number of recovery codes in a full set. */
export const RECOVERY_TOTAL = 10;

/**
 * Formats an authenticator key in groups of four for manual entry
 * ("ABCD EFGH IJKL ...").
 * @param {string} secret base32 key
 * @returns {string}
 */
export function groupKey(secret) {
  return String(secret || '').replace(/\s+/g, '').toUpperCase().replace(/(.{4})(?=.)/g, '$1 ');
}

/**
 * Reads a typed recovery code the way the server does: upper case, spaces
 * and dashes ignored (Arabic-Indic digits count as 0-9), then written as XXXX-XXXX.
 * @param {string} input
 * @returns {string|null} the code, or null when it cannot be one
 */
export function normaliseRecoveryInput(input) {
  const compact = toWesternDigits(String(input || '')).toUpperCase().replace(/[\s-]+/g, '');
  if (compact.length !== 8) return null;
  const code = compact.slice(0, 4) + '-' + compact.slice(4);
  return RECOVERY_RE.test(code) ? code : null;
}

/**
 * Tidies a recovery code while it is typed: upper case, only letters and
 * Western digits (Arabic-Indic ones are converted), a dash after the fourth character, at most 9 characters.
 * @param {string} input
 * @returns {string}
 */
export function formatRecoveryTyping(input) {
  const compact = toWesternDigits(String(input || '')).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  return compact.length > 4 ? compact.slice(0, 4) + '-' + compact.slice(4) : compact;
}

/**
 * Text of the downloadable recovery codes file, in the page language.
 * @param {string[]} codes
 * @param {Date} [date]
 * @returns {string}
 */
export function recoveryFileText(codes, date = new Date()) {
  const day = date.toISOString().slice(0, 10);
  return [
    t('admin.codes.fileTitle'),
    t('admin.codes.fileCreated', { date: day }),
    '',
    t('admin.codes.fileLine1'),
    t('admin.codes.fileLine2'),
    t('admin.codes.fileLine3'),
    '',
    ...codes.map((c, i) => String(i + 1).padStart(2, ' ') + '. ' + c),
    ''
  ].join('\r\n');
}

/**
 * Sentence for the number of recovery codes left after a sign-in.
 * @param {number} left
 * @returns {string}
 */
export function recoveryLeftText(left) {
  const n = Number.isFinite(left) ? left : 0;
  return t(n <= 3 ? 'admin.codes.leftLow' : 'admin.codes.left', { n, total: RECOVERY_TOTAL });
}
