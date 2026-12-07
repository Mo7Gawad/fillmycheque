/*
 * fillmycheque - email code records (otp/<userId>.enc)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { LIMITS } from '../../public/js/shared/limits.js';
import { canSend, isUnauthPurpose, perDayFor, pruneSends } from '../auth/otp-limits.js';
import { OTP_PURPOSES, isOtpCode, newOtpCode, otpMac } from '../crypto/codes.js';
import { isId } from '../crypto/ids.js';
import { safeEqualHex } from '../crypto/mac.js';

/**
 * Returns the storage path of a user's code record.
 * @param {string} userId
 * @returns {string}
 */
export function otpPath(userId) {
  if (!isId(userId)) throw new TypeError('Invalid user id');
  return 'otp/' + userId + '.enc';
}

function emptySlots() {
  return Object.fromEntries(OTP_PURPOSES.map((p) => [p, null]));
}

function emptyRecord() {
  return { v: 2, current: emptySlots(), sends: [], sendsUnauth: [] };
}

function cleanSlot(c, purpose) {
  if (!c || typeof c !== 'object' || typeof c.mac !== 'string' || c.purpose !== purpose) return null;
  return {
    mac: c.mac,
    purpose,
    flowId: String(c.flowId),
    issuedAt: String(c.issuedAt),
    expiresAt: String(c.expiresAt),
    attempts: Number.isInteger(c.attempts) && c.attempts >= 0 ? c.attempts : 0,
    pendingHash: typeof c.pendingHash === 'string' ? c.pendingHash : null
  };
}

function stringList(value) {
  return Array.isArray(value) ? value.filter((s) => typeof s === 'string') : [];
}

/**
 * Brings a stored record to the current shape: one code slot per purpose
 * and separate send lists for sign-in/password-change codes and for codes
 * that can be started with only an email (setup, reset). Version 1 records
 * kept a single slot; their code is moved to the slot of its purpose.
 */
function cleanRecord(value) {
  if (!value || typeof value !== 'object') return emptyRecord();
  const current = emptySlots();
  const raw = value.current;
  if (raw && typeof raw === 'object' && typeof raw.mac === 'string') {
    if (OTP_PURPOSES.includes(raw.purpose)) current[raw.purpose] = cleanSlot(raw, raw.purpose);
  } else if (raw && typeof raw === 'object') {
    for (const p of OTP_PURPOSES) current[p] = cleanSlot(raw[p], p);
  }
  return { v: 2, current, sends: stringList(value.sends), sendsUnauth: stringList(value.sendsUnauth) };
}

function sendsKey(purpose) {
  return isUnauthPurpose(purpose) ? 'sendsUnauth' : 'sends';
}

/**
 * Issues a new email code for a user and stores only its HMAC. Each purpose
 * has its own slot, so a reset or setup code never replaces an outstanding
 * sign-in code; a new code replaces only the outstanding code of the same
 * purpose. Sending limits are checked first (60 s gap, 3 per 15 minutes,
 * 10 per day for sign-in and password change; setup and reset have their
 * own list capped at 3 per day); when they refuse, nothing is written.
 *
 * @param {{ secureStore: object, config: object }} ctx
 * @param {string} userId
 * @param {'signin'|'setup'|'reset'|'pwchange'} purpose
 * @param {string} flowId flow id the code is bound to
 * @param {number} now ms
 * @param {{ pendingHash?: string|null, keepPendingHash?: boolean }} [opts] new password hash
 *   (pwchange only); keepPendingHash carries it over from the outstanding
 *   code of the same flow (resend)
 * @returns {Promise<{ ok: true, code: string } | { ok: false, error: 'resend_wait'|'too_many_codes', retryAfter: number }>}
 */
export async function issue(ctx, userId, purpose, flowId, now, opts = {}) {
  if (!OTP_PURPOSES.includes(purpose)) throw new TypeError('Unknown code purpose');
  if (!isId(flowId)) throw new TypeError('Invalid flow id');
  const code = newOtpCode();
  const key = sendsKey(purpose);
  let refused = null;
  const pendingFor = (slot) => {
    if (typeof opts.pendingHash === 'string') return opts.pendingHash;
    if (opts.keepPendingHash && slot && slot.flowId === flowId) return slot.pendingHash;
    return null;
  };
  await ctx.secureStore.updateJson(otpPath(userId), (value) => {
    refused = null;
    const record = cleanRecord(value);
    const sends = pruneSends(record[key], now);
    const allowed = canSend(sends, now, perDayFor(purpose));
    if (!allowed.ok) {
      refused = allowed;
      return undefined;
    }
    const slot = {
      mac: otpMac(ctx.config.keys.otpKey, userId, purpose, flowId, code),
      purpose,
      flowId,
      issuedAt: new Date(now).toISOString(),
      expiresAt: new Date(now + LIMITS.codeTtl).toISOString(),
      attempts: 0,
      pendingHash: purpose === 'pwchange' ? pendingFor(record.current[purpose]) : null
    };
    return {
      ...record,
      current: { ...record.current, [purpose]: slot },
      [key]: [...sends, new Date(now).toISOString()]
    };
  });
  if (refused) return { ok: false, error: refused.error, retryAfter: refused.retryAfter };
  return { ok: true, code };
}

/**
 * Checks a code. Wrong codes count towards the code's 5 tries (the 5th
 * cancels it); a correct code is used up at once (single use).
 *
 * Results:
 * - `{ ok: true, pendingHash }` (pendingHash is set for pwchange);
 * - `{ ok: false, error: 'bad_code', triesLeft }`;
 * - `{ ok: false, error: 'code_cancelled' }` on the 5th wrong try;
 * - `{ ok: false, error: 'code_expired' }` when no matching code is
 *   outstanding or it is older than 5 minutes (no write in that case).
 *
 * @param {{ secureStore: object, config: object }} ctx
 * @param {string} userId
 * @param {string} purpose
 * @param {string} flowId
 * @param {unknown} code typed code
 * @param {number} now ms
 * @returns {Promise<{ ok: true, pendingHash: string|null } | { ok: false, error: string, triesLeft?: number }>}
 */
export async function verify(ctx, userId, purpose, flowId, code, now) {
  let result = null;
  await ctx.secureStore.updateJson(otpPath(userId), (value) => {
    const record = cleanRecord(value);
    const c = OTP_PURPOSES.includes(purpose) ? record.current[purpose] : null;
    if (!c || c.flowId !== flowId) {
      result = { ok: false, error: 'code_expired' };
      return undefined;
    }
    const expires = Date.parse(c.expiresAt);
    if (!Number.isFinite(expires) || now >= expires) {
      result = { ok: false, error: 'code_expired' };
      return undefined;
    }
    // Always compute the MAC so a malformed code takes the same path.
    const typed = isOtpCode(code) ? code : '';
    const match = safeEqualHex(otpMac(ctx.config.keys.otpKey, userId, purpose, flowId, typed), c.mac) && typed !== '';
    if (match) {
      result = { ok: true, pendingHash: c.pendingHash };
      return { ...record, current: { ...record.current, [purpose]: null } };
    }
    const attempts = c.attempts + 1;
    if (attempts >= LIMITS.codeMaxTries) {
      result = { ok: false, error: 'code_cancelled' };
      return { ...record, current: { ...record.current, [purpose]: null } };
    }
    result = { ok: false, error: 'bad_code', triesLeft: LIMITS.codeMaxTries - attempts };
    return { ...record, current: { ...record.current, [purpose]: { ...c, attempts } } };
  });
  return result;
}

/**
 * Cancels the outstanding code of one purpose. With `dropSendAt` the
 * matching send time is removed as well, so a code that never reached the
 * user (mail failure) does not count towards the sending limits.
 * @param {{ secureStore: object }} ctx
 * @param {string} userId
 * @param {string} purpose
 * @param {{ dropSendAt?: number }} [opts]
 * @returns {Promise<void>}
 */
export async function cancel(ctx, userId, purpose, opts = {}) {
  if (!OTP_PURPOSES.includes(purpose)) throw new TypeError('Unknown code purpose');
  const key = sendsKey(purpose);
  const dropIso = Number.isFinite(opts.dropSendAt) ? new Date(opts.dropSendAt).toISOString() : null;
  await ctx.secureStore.updateJson(otpPath(userId), (value) => {
    if (!value) return undefined;
    const record = cleanRecord(value);
    let sends = record[key];
    if (dropIso) {
      const i = sends.lastIndexOf(dropIso);
      if (i !== -1) sends = [...sends.slice(0, i), ...sends.slice(i + 1)];
    }
    if (!record.current[purpose] && sends.length === record[key].length) return undefined;
    return { ...record, current: { ...record.current, [purpose]: null }, [key]: sends };
  });
}

/**
 * Tells whether a stored code record can be deleted by the daily job: no
 * code is outstanding (every slot is empty or expired) and no code was sent
 * in the last 24 hours, so the sending limits no longer need it.
 * @param {unknown} value decrypted record
 * @param {number} now ms
 * @returns {boolean}
 */
export function isStale(value, now) {
  const record = cleanRecord(value);
  for (const p of OTP_PURPOSES) {
    const slot = record.current[p];
    if (!slot) continue;
    const expires = Date.parse(slot.expiresAt);
    // An unreadable expiry counts as expired: such a code can never be used.
    if (Number.isFinite(expires) && expires > now) return false;
  }
  return pruneSends(record.sends, now).length === 0 && pruneSends(record.sendsUnauth, now).length === 0;
}
