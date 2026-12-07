/*
 * fillmycheque - quick input checks in the browser (the server always re-checks)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { LIMITS } from '../shared/limits.js';

// Same shape as the server's check: something@something.tld, no spaces or
// characters that are never part of an address.
const EMAIL_RE = /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[^\s@<>(),;:"]{2,}$/;

/**
 * Whether a typed email looks valid enough to send.
 * @param {string} value
 * @returns {boolean}
 */
export function looksLikeEmail(value) {
  const email = String(value || '').trim();
  return email.length >= LIMITS.emailMin && email.length <= LIMITS.emailMax && EMAIL_RE.test(email);
}

/**
 * Number of characters as the server counts them (code points after NFC).
 * @param {string} value
 * @returns {number}
 */
export function charCount(value) {
  return [...String(value || '').normalize('NFC')].length;
}

/**
 * Whether a name is usable: 1-60 characters after trimming.
 * @param {string} value
 * @returns {boolean}
 */
export function looksLikeName(value) {
  const n = charCount(String(value || '').trim().replace(/\s+/g, ' '));
  return n >= 1 && n <= LIMITS.nameMax;
}
