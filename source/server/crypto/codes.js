/*
 * fillmycheque - email codes and admin recovery codes
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { randomInt } from 'node:crypto';
import { hmacHex } from './mac.js';

export const OTP_PURPOSES = Object.freeze(['signin', 'setup', 'reset', 'pwchange']);
export const RECOVERY_ALPHABET = 'ABCDEFGHJKMNPQRSTVWXYZ23456789';
const RECOVERY_RE = /^[ABCDEFGHJKMNPQRSTVWXYZ23456789]{4}-[ABCDEFGHJKMNPQRSTVWXYZ23456789]{4}$/;

/**
 * Creates a new 6-digit email code.
 * @returns {string}
 */
export function newOtpCode() {
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

/**
 * Computes the stored form of an email code. The MAC binds the code to the
 * user, the purpose and the flow, so a code cannot be reused elsewhere.
 * @param {Buffer} key OTP_KEY
 * @param {string} userId
 * @param {string} purpose one of OTP_PURPOSES
 * @param {string} flowId
 * @param {string} code
 * @returns {string} hex MAC
 */
export function otpMac(key, userId, purpose, flowId, code) {
  return hmacHex(key, 'otp|' + userId + '|' + purpose + '|' + flowId + '|' + code);
}

/**
 * Tells whether a value looks like a 6-digit code.
 * @param {unknown} code
 * @returns {boolean}
 */
export function isOtpCode(code) {
  return typeof code === 'string' && /^\d{6}$/.test(code);
}

function recoveryCode() {
  let out = '';
  for (let i = 0; i < 8; i++) {
    if (i === 4) out += '-';
    out += RECOVERY_ALPHABET[randomInt(0, RECOVERY_ALPHABET.length)];
  }
  return out;
}

/**
 * Creates a list of new, distinct recovery codes in the form XXXX-XXXX.
 * @param {number} [count]
 * @returns {string[]}
 */
export function newRecoveryCodes(count = 10) {
  const set = new Set();
  while (set.size < count) set.add(recoveryCode());
  return [...set];
}

/**
 * Normalises typed recovery code input: upper-case, spaces and dashes
 * removed, then the dash re-inserted.
 * @param {unknown} input
 * @returns {string|null} XXXX-XXXX, or null when it cannot be a recovery code
 */
export function normaliseRecoveryCode(input) {
  if (typeof input !== 'string' || input.length > 40) return null;
  const compact = input.toUpperCase().replace(/[\s-]+/g, '');
  if (compact.length !== 8) return null;
  const code = compact.slice(0, 4) + '-' + compact.slice(4);
  return RECOVERY_RE.test(code) ? code : null;
}

/**
 * Computes the stored form of a recovery code.
 * @param {Buffer} key OTP_KEY
 * @param {string} code normalised code
 * @returns {string} hex MAC
 */
export function recoveryMac(key, code) {
  return hmacHex(key, 'recovery|' + code);
}
