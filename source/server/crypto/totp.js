/*
 * fillmycheque - time-based one-time passwords (RFC 6238, HMAC-SHA1)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { encode } from './base32.js';

export const TOTP_PERIOD_MS = 30_000;
export const TOTP_DIGITS = 6;

/**
 * Generates a new 20-byte TOTP secret.
 * @returns {string} the secret in base32 (no padding)
 */
export function generateSecret() {
  return encode(randomBytes(20));
}

/**
 * Computes the time step for a time.
 * @param {number} nowMs
 * @returns {number}
 */
export function stepAt(nowMs) {
  return Math.floor(nowMs / TOTP_PERIOD_MS);
}

/**
 * Computes the code for a time step (HOTP with the step as counter).
 * @param {Buffer} secret
 * @param {number} step
 * @param {number} [digits]
 * @returns {string}
 */
export function totpAt(secret, step, digits = TOTP_DIGITS) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = createHmac('sha1', secret).update(counter).digest();
  const offset = mac[mac.length - 1] & 0x0f;
  const binary = ((mac[offset] & 0x7f) << 24) | (mac[offset + 1] << 16) | (mac[offset + 2] << 8) | mac[offset + 3];
  return String(binary % 10 ** digits).padStart(digits, '0');
}

/**
 * Verifies a 6-digit code against the previous, current and next time step.
 * A code is accepted only for a step later than lastUsedStep, so a code can
 * never be used twice. Every candidate is compared in constant time.
 * @param {Buffer} secret
 * @param {unknown} code
 * @param {number} nowMs
 * @param {number} [lastUsedStep]
 * @returns {{ ok: boolean, step: number|null }}
 */
export function verifyTotp(secret, code, nowMs, lastUsedStep = 0) {
  if (typeof code !== 'string' || !/^\d{6}$/.test(code)) return { ok: false, step: null };
  const given = Buffer.from(code, 'utf8');
  const now = stepAt(nowMs);
  let matched = null;
  for (const step of [now - 1, now, now + 1]) {
    const expected = Buffer.from(totpAt(secret, step), 'utf8');
    // Keep checking every candidate so the time does not depend on the match.
    if (timingSafeEqual(expected, given) && matched === null) matched = step;
  }
  if (matched === null || matched <= (Number(lastUsedStep) || 0)) return { ok: false, step: null };
  return { ok: true, step: matched };
}

/**
 * Builds the otpauth:// URI shown as a QR code to the authenticator app.
 * @param {string} secretB32
 * @returns {string}
 */
export function otpauthUri(secretB32) {
  return 'otpauth://totp/fillmycheque:admin?secret=' + encodeURIComponent(secretB32) +
    '&issuer=fillmycheque&algorithm=SHA1&digits=6&period=30';
}

/**
 * Formats a base32 secret in groups of four for manual entry.
 * @param {string} secretB32
 * @returns {string}
 */
export function formatManualKey(secretB32) {
  return secretB32.replace(/(.{4})(?=.)/g, '$1 ');
}
