/*
 * fillmycheque - shared user account steps: lockout, sign-in on a device, emails
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { newId } from '../crypto/ids.js';
import { pickedLang, requestLang } from '../http/cookies.js';
import { HttpError } from '../http/respond.js';
import { deliverToUser } from '../mail/deliver.js';
import { mailLang } from '../mail/lang.js';
import { MailUnavailableError } from '../mail/relay-client.js';
import { countEvent, markActive } from '../repo/analytics.js';
import * as directory from '../repo/directory.js';
import { updateUser } from '../repo/users.js';
import { monthOf } from '../storage/usage.js';
import { deviceLabel } from './device.js';
import { checkLock, lockWritesAllowed, recordFailure, recordSuccess } from './lockout.js';
import { addSession, newSessionEntry } from './sessions.js';

/**
 * Throws 429 paused/locked when the account is blocked by the lockout rules.
 * Nothing is written.
 * @param {object} user
 * @param {number} now
 */
export function assertNotLocked(user, now) {
  const state = checkLock(user.lock, now);
  if (state.blocked) throw new HttpError(429, state.blocked, { retryAfter: state.retryAfter });
}

/**
 * Records one failed attempt (wrong password or wrong code) on a real,
 * active account. The write is skipped when the monthly write budget is
 * nearly used (SPEC 8.1). Sends the account_locked warning at most once per
 * 24 hours; a mail failure there is logged and ignored.
 * @param {object} ctx app context
 * @param {{ user: object, etag: string }} from current record
 * @param {number} now
 * @returns {Promise<{ blocked: 'paused'|'locked'|null, retryAfter: number }>} lock state after this failure
 */
export async function recordUserFailure(ctx, from, now) {
  let allowed = true;
  try {
    allowed = lockWritesAllowed(await ctx.usage.getApproxWrites(monthOf(now)));
  } catch {
    allowed = true;
  }
  let outcome = recordFailure(from.user.lock, now);
  if (allowed) {
    const saved = await updateUser(ctx, from.user.id, (user) => {
      outcome = recordFailure(user.lock, now);
      return { ...user, lock: outcome.lock };
    }, { from });
    if (!saved) return { blocked: null, retryAfter: 0 };
    if (outcome.warn) await sendQuietlyToUser(ctx, saved.user, 'account_locked', {}, mailLang(ctx, saved.user.lang));
  }
  const state = checkLock(outcome.lock, now);
  countEvent(ctx, 'sf');
  if (state.blocked) countEvent(ctx, 'sl');
  return state;
}

/**
 * Sends an email whose failure must not fail the request (confirmations
 * and warnings). Failures are logged without any user data.
 * @param {object} ctx
 * @param {string} template
 * @param {string} to
 * @param {object} data
 * @param {string} [lang] recipient's language (see server/mail/lang.js)
 * @returns {Promise<boolean>} true when the relay accepted it
 */
export async function sendQuietly(ctx, template, to, data, lang) {
  try {
    await ctx.mail.send(template, to, data, lang);
    return true;
  } catch (err) {
    ctx.log.warn('mail_not_sent', { error: err instanceof MailUnavailableError ? err.reason : 'error' });
    return false;
  }
}

/**
 * Sends an email to a user whose failure must not fail the request,
 * through the sender the user's account uses (server/mail/deliver.js).
 * Failures are logged without any user data.
 * @param {object} ctx
 * @param {object} user the user record
 * @param {string} template
 * @param {object} data
 * @param {string} [lang]
 * @returns {Promise<boolean>} true when the sender accepted it
 */
export async function sendQuietlyToUser(ctx, user, template, data, lang) {
  try {
    await deliverToUser(ctx, user, template, data, lang);
    return true;
  } catch (err) {
    ctx.log.warn('mail_not_sent', { error: err instanceof MailUnavailableError ? err.reason : 'error' });
    return false;
  }
}

function sameUtcDay(a, b) {
  return typeof a === 'string' && typeof b === 'string' && a.slice(0, 10) === b.slice(0, 10);
}

/**
 * Signs a user in on this device: creates a session id, adds it to the
 * session list (or replaces the list), resets the short lockout window,
 * updates lastSigninAt and issues the session cookie. `bump` raises the
 * session version, which signs out every other device. `apply` can change
 * the record in the same write (for example to set a new password).
 * The directory's lastSigninAt is refreshed only on the first sign-in of a
 * UTC day, to save writes.
 * @param {object} ctx app context
 * @param {import('node:http').IncomingMessage} req
 * @param {import('node:http').ServerResponse} res
 * @param {string} userId
 * @param {number} now
 * @param {{ bump?: boolean, from?: { user: object, etag: string }, apply?: (user: object) => object, requireActive?: boolean }} [opts]
 * @returns {Promise<object>} the saved user
 */
export async function signInOnDevice(ctx, req, res, userId, now, opts = {}) {
  const sid = newId();
  const nowIso = new Date(now).toISOString();
  const entry = newSessionEntry(sid, deviceLabel(req.headers['user-agent']), now);
  let previousSignin = null;
  let inactive = false;
  const saved = await updateUser(ctx, userId, (user) => {
    inactive = user.status !== 'active';
    if (inactive) return undefined;
    previousSignin = user.lastSigninAt;
    let next = opts.apply ? opts.apply({ ...user }) : { ...user };
    if (opts.bump) next = { ...next, sessionVersion: next.sessionVersion + 1, sessions: [entry] };
    else next = { ...next, sessions: addSession(next.sessions, entry) };
    // The language picked on the page wins; the browser's language only
    // fills in a missing one. It rides on this write, so it costs nothing.
    const lang = pickedLang(req) || next.lang || requestLang(req);
    return { ...next, lock: recordSuccess(next.lock), lastSigninAt: nowIso, lang };
  }, opts.from ? { from: opts.from } : {});
  // The account was blocked or removed between the steps.
  if (!saved || inactive) throw new HttpError(410, 'flow_expired');
  ctx.sessions.issueUserSession(res, saved.user, sid, now);
  countEvent(ctx, 'si');
  markActive(ctx, saved.user.id);
  if (!sameUtcDay(previousSignin, nowIso)) {
    try {
      await directory.upsertEntry(ctx, directory.entryFromUser(saved.user));
    } catch (err) {
      // The directory is a cache; the daily job repairs it.
      ctx.log.warn('directory_update_failed', { error: err && err.name ? err.name : 'Error' });
    }
  }
  return saved.user;
}
