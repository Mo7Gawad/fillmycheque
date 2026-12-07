/*
 * fillmycheque - admin second factors, lockout and sessions (shared by the admin routes)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { LIMITS } from '../../public/js/shared/limits.js';
import { newRecoveryCodes, normaliseRecoveryCode, recoveryMac } from '../crypto/codes.js';
import { decode } from '../crypto/base32.js';
import { newId } from '../crypto/ids.js';
import { hmacHex, safeEqualHex } from '../crypto/mac.js';
import { verifyTotp } from '../crypto/totp.js';
import { HttpError } from '../http/respond.js';
import * as adminAccount from '../repo/admin-account.js';
import * as audit from '../repo/audit.js';
import { PreconditionFailedError } from '../storage/store.js';
import { monthOf } from '../storage/usage.js';
import { deviceLabel } from './device.js';
import { checkLock, lockWritesAllowed, recordFailure, recordSuccess } from './lockout.js';
import { addSession, newSessionEntry } from './sessions.js';

/**
 * Throws 429 paused/locked while the admin account is blocked by the
 * lockout rules. Nothing is written.
 * @param {object} account
 * @param {number} now
 */
export function assertAdminNotLocked(account, now) {
  const state = checkLock(account.lock, now);
  if (state.blocked) throw new HttpError(429, state.blocked, { retryAfter: state.retryAfter });
}

/**
 * Wrong attempts left before the 15-minute pause.
 * @param {object} lock
 * @returns {number}
 */
export function triesLeft(lock) {
  return Math.max(0, LIMITS.lockWindowFails - (Number(lock && lock.fails) || 0));
}

/**
 * Writes an audit event without failing the request: the action itself
 * already succeeded. Failures are logged without any data.
 * @param {object} ctx
 * @param {object} event
 */
export async function auditQuietly(ctx, event) {
  try {
    await audit.append(ctx, { actor: 'admin', ...event });
  } catch (err) {
    ctx.log.warn('audit_write_failed', { error: err && err.name ? err.name : 'Error' });
  }
}

// Retry hint when another attempt changed the record at the same moment.
const BUSY_RETRY_AFTER = 2;

async function lockWritesOk(ctx, now) {
  try {
    return lockWritesAllowed(await ctx.usage.getApproxWrites(monthOf(now)));
  } catch {
    return true;
  }
}

function busy() {
  return new HttpError(429, 'paused', { retryAfter: BUSY_RETRY_AFTER });
}

/**
 * Reserves one admin attempt before any password or code is checked: the
 * failure is written first (one conditional write on the record that was
 * read), and only then may the caller check the secret. Parallel requests
 * therefore cannot all test a guess against the same unlocked record: the
 * first one wins the write and the others answer 429 without checking
 * anything. A correct secret undoes the provisional failure in its success
 * write (see `successLock`). The write is skipped when the monthly write
 * budget is nearly used (SPEC 8.1).
 *
 * Throws 429 paused/locked when the account is already blocked.
 * @param {object} ctx
 * @param {{ account: object, etag: string }} found current record
 * @param {number} now
 * @returns {Promise<{ found: { account: object, etag: string }, prior: object, outcome: object, written: boolean, now: number }>}
 *   `found` is the record after the reservation, `prior` the lock state before it
 */
export async function reserveAdminAttempt(ctx, found, now) {
  assertAdminNotLocked(found.account, now);
  const prior = found.account.lock;
  const outcome = recordFailure(prior, now);
  if (!(await lockWritesOk(ctx, now))) return { found, prior, outcome, written: false, now };
  try {
    const saved = await adminAccount.update(ctx, (a) => ({ ...a, lock: outcome.lock }), { from: found, retries: 0 });
    return { found: { account: saved.account, etag: saved.etag }, prior, outcome, written: true, now };
  } catch (err) {
    if (err instanceof PreconditionFailedError) throw busy();
    throw err;
  }
}

/**
 * Lock state to store when the reserved attempt succeeded: the provisional
 * failure is removed and the short window is reset (the day count before
 * the attempt is kept).
 * @param {{ prior: object }} reservation
 * @returns {object}
 */
export function successLock(reservation) {
  return recordSuccess(reservation.prior);
}

/**
 * Removes a provisional failure without resetting anything else, for a
 * first step (correct password) whose counters reset only after the second
 * step. A concurrent change answers 429 so the caller simply tries again.
 * @param {object} ctx
 * @param {{ found: object, prior: object, written: boolean }} reservation
 * @returns {Promise<void>}
 */
export async function releaseAttempt(ctx, reservation) {
  if (!reservation.written) return;
  try {
    await adminAccount.update(ctx, (a) => ({ ...a, lock: reservation.prior }), { from: reservation.found, retries: 0 });
  } catch (err) {
    if (err instanceof PreconditionFailedError) throw busy();
    throw err;
  }
}

/**
 * Ends a reserved attempt as a failure and throws the matching error: 429
 * when the failure started a pause or lock, otherwise 401 with the given
 * code. The failure is already stored, so nothing more is written; only the
 * start of a pause or lock is audited (the admin never gets email).
 * `withTries` adds the wrong attempts left before the pause.
 * @param {object} ctx
 * @param {{ outcome: object, written: boolean, now: number }} reservation
 * @param {string} code error code for the 401
 * @param {{ withTries?: boolean }} [opts]
 * @returns {Promise<never>}
 */
export async function failReserved(ctx, reservation, code, opts = {}) {
  const { outcome, written, now } = reservation;
  if (written && outcome.event) {
    await auditQuietly(ctx, {
      action: 'admin.locked',
      detail: outcome.event === 'locked' ? 'Sign-in locked for the rest of the day' : 'Sign-in paused for 15 minutes'
    });
  }
  const state = checkLock(outcome.lock, now);
  if (state.blocked) throw new HttpError(429, state.blocked, { retryAfter: state.retryAfter });
  throw new HttpError(401, code, opts.withTries ? { triesLeft: triesLeft(outcome.lock) } : undefined);
}

/**
 * Checks an authenticator code against a base32 secret: the previous,
 * current or next 30-second step, later than `lastUsedStep` (replay
 * protection). Malformed input simply fails.
 * @param {string} secretB32
 * @param {unknown} code
 * @param {number} now
 * @param {number} lastUsedStep
 * @returns {{ ok: boolean, step: number|null }}
 */
export function checkTotp(secretB32, code, now, lastUsedStep) {
  const secret = decode(secretB32);
  if (!secret || secret.length === 0) return { ok: false, step: null };
  return verifyTotp(secret, code, now, lastUsedStep);
}

/**
 * Finds an unused recovery code. Every stored entry is compared in
 * constant time, whether or not an earlier one matched.
 * @param {object} ctx
 * @param {object} account
 * @param {unknown} input typed code
 * @returns {number} index in account.recovery, or -1
 */
export function matchRecovery(ctx, account, input) {
  const code = normaliseRecoveryCode(input);
  // A malformed input still costs one MAC and the same comparisons.
  const mac = recoveryMac(ctx.config.keys.otpKey, code || 'invalid');
  let found = -1;
  account.recovery.forEach((entry, i) => {
    const same = safeEqualHex(entry.mac, mac);
    if (same && code && entry.usedAt === null && found === -1) found = i;
  });
  return found;
}

/**
 * Number of recovery codes not used yet.
 * @param {object} account
 * @returns {number}
 */
export function recoveryLeft(account) {
  return account.recovery.filter((r) => r.usedAt === null).length;
}

/**
 * Creates a new set of recovery codes: the plain codes (shown once) and the
 * stored entries (MACs only).
 * @param {object} ctx
 * @returns {{ codes: string[], entries: { mac: string, usedAt: null }[] }}
 */
export function newRecoverySet(ctx) {
  const codes = newRecoveryCodes(LIMITS.recoveryCodeCount);
  return { codes, entries: codes.map((c) => ({ mac: recoveryMac(ctx.config.keys.otpKey, c), usedAt: null })) };
}

/**
 * Keyed fingerprint carried by the admin step cookie. It ties the cookie to
 * the state it was issued for: a new password, a new session version, a
 * restarted setup or (for pw_ok) a completed second step makes older step
 * cookies useless.
 * @param {object} ctx
 * @param {object} account
 * @param {string} stage
 * @returns {string}
 */
export function stepFingerprint(ctx, account, stage) {
  let basis;
  if (stage === 'setup') basis = account.totp.secret;
  else if (stage === 'replace') basis = account.totpPending ? account.totpPending.secret : '';
  else basis = String(account.passwordHash) + '|' + account.sessionVersion;
  // The password step is single use: any accepted code (new TOTP step or
  // one recovery code fewer) changes the fingerprint, so a copy of the
  // cookie cannot open a second session.
  if (stage === 'pw_ok') basis += '|' + account.totp.lastUsedStep + '|' + recoveryLeft(account);
  return hmacHex(ctx.config.keys.otpKey, 'admin-step|' + stage + '|' + basis).slice(0, 32);
}

/**
 * Reads the admin step cookie for a stage and checks it against the current
 * record. Answers 410 flow_expired when the cookie is missing, expired, of
 * another stage or issued for an older state.
 * @param {object} ctx
 * @param {string} stage
 * @param {{ account: object }|null} found current admin record
 * @param {number} now
 * @returns {object} the step payload
 */
export function requireStep(ctx, stage, found, now) {
  const step = ctx.sessions.readAdminStep(ctx.req, now, [stage]);
  if (!step || !found || found.account.email !== ctx.config.adminEmail ||
      !safeEqualHex(step.fp, stepFingerprint(ctx, found.account, stage))) {
    ctx.sessions.clear(ctx.res, 'adminStep');
    throw new HttpError(410, 'flow_expired');
  }
  return step;
}

/**
 * Builds a new session entry for this device.
 * @param {import('node:http').IncomingMessage} req
 * @param {number} now
 * @returns {{ sid: string, entry: object }}
 */
export function newAdminSession(req, now) {
  const sid = newId();
  return { sid, entry: newSessionEntry(sid, deviceLabel(req.headers['user-agent']), now) };
}

/**
 * Adds a session entry (newest first, at most 10).
 * @param {object} account
 * @param {object} entry
 * @returns {object[]}
 */
export function withSession(account, entry) {
  return addSession(account.sessions, entry);
}

/**
 * Uses an authenticator code within a reserved attempt: checks it
 * (replay-protected), then saves the matched step, clears the provisional
 * failure and applies `apply` in one conditional write. A wrong code answers
 * 401 bad_code with the tries left (429 once paused). A concurrent change
 * of the record means the code may have been used twice, so it fails too.
 * @param {object} ctx
 * @param {object} reservation from reserveAdminAttempt
 * @param {string} code
 * @param {(account: object) => object} [apply] further changes in the same write
 * @returns {Promise<{ account: object, etag: string }>}
 */
export async function useTotp(ctx, reservation, code, apply = (a) => a) {
  const { found, now } = reservation;
  const result = checkTotp(found.account.totp.secret, code, now, found.account.totp.lastUsedStep);
  if (!result.ok) return failReserved(ctx, reservation, 'bad_code', { withTries: true });
  try {
    return await adminAccount.update(ctx, (a) => apply({
      ...a, totp: { ...a.totp, lastUsedStep: result.step }, lock: successLock(reservation)
    }), { from: found, retries: 0 });
  } catch (err) {
    if (err instanceof PreconditionFailedError) return failReserved(ctx, reservation, 'bad_code', { withTries: true });
    throw err;
  }
}

/**
 * Uses a recovery code within a reserved attempt: marks it used, clears the
 * provisional failure and applies `apply` in one conditional write.
 * Failures behave as in useTotp.
 * @param {object} ctx
 * @param {object} reservation from reserveAdminAttempt
 * @param {string} input typed recovery code
 * @param {(account: object) => object} [apply]
 * @returns {Promise<{ account: object, etag: string }>}
 */
export async function useRecovery(ctx, reservation, input, apply = (a) => a) {
  const { found, now } = reservation;
  const index = matchRecovery(ctx, found.account, input);
  if (index === -1) return failReserved(ctx, reservation, 'bad_code', { withTries: true });
  const mac = found.account.recovery[index].mac;
  const usedAt = new Date(now).toISOString();
  try {
    return await adminAccount.update(ctx, (a) => apply({
      ...a,
      recovery: a.recovery.map((r) => (r.mac === mac ? { ...r, usedAt } : r)),
      lock: successLock(reservation)
    }), { from: found, retries: 0 });
  } catch (err) {
    if (err instanceof PreconditionFailedError) return failReserved(ctx, reservation, 'bad_code', { withTries: true });
    throw err;
  }
}
