/*
 * fillmycheque - admin recovery code and authenticator key formatting
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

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
 * and dashes ignored, then written as XXXX-XXXX.
 * @param {string} input
 * @returns {string|null} the code, or null when it cannot be one
 */
export function normaliseRecoveryInput(input) {
  const compact = String(input || '').toUpperCase().replace(/[\s-]+/g, '');
  if (compact.length !== 8) return null;
  const code = compact.slice(0, 4) + '-' + compact.slice(4);
  return RECOVERY_RE.test(code) ? code : null;
}

/**
 * Tidies a recovery code while it is typed: upper case, only letters and
 * digits, a dash after the fourth character, at most 9 characters.
 * @param {string} input
 * @returns {string}
 */
export function formatRecoveryTyping(input) {
  const compact = String(input || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  return compact.length > 4 ? compact.slice(0, 4) + '-' + compact.slice(4) : compact;
}

/**
 * Text of the downloadable recovery codes file.
 * @param {string[]} codes
 * @param {Date} [date]
 * @returns {string}
 */
export function recoveryFileText(codes, date = new Date()) {
  const day = date.toISOString().slice(0, 10);
  return [
    'fillmycheque - admin recovery codes',
    'Created ' + day,
    '',
    'Each code works one time. Keep this file somewhere safe and private.',
    'Use a code to sign in when your phone is not with you, or together with',
    'an authenticator code to reset the admin password.',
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
  return 'Recovery code used. You have ' + n + ' of ' + RECOVERY_TOTAL + ' left.' +
    (n <= 3 ? ' Generate new codes from your profile soon.' : '');
}
