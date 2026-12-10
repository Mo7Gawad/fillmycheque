/*
 * fillmycheque - user authentication routes (/api/auth/*)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { LIMITS } from '../../public/js/shared/limits.js';
import { checkPassword } from '../../public/js/shared/password-policy.js';
import {
  FLOW_PURPOSE, advanceFlow, clearFlow, codeSentBody, failShadowCode, markCodeResent, markWrongCode, readFlowOrFail,
  resendShadowCode, startFlow
} from '../auth/flows.js';
import { isUnauthPurpose } from '../auth/otp-limits.js';
import { validateUserSession } from '../auth/sessions.js';
import { holdFloor, startTimer } from '../auth/timing.js';
import { assertNotLocked, recordUserFailure, sendQuietlyToUser, signInOnDevice } from '../auth/user-account.js';
import { isOtpCode } from '../crypto/codes.js';
import { newId } from '../crypto/ids.js';
import { hmacHex, safeEqualHex } from '../crypto/mac.js';
import { invalidInput } from '../http/guards.js';
import { HttpError } from '../http/respond.js';
import { deliverToUser } from '../mail/deliver.js';
import { mailLang } from '../mail/lang.js';
import { MailUnavailableError } from '../mail/relay-client.js';
import { CODE_TEMPLATE_FOR } from '../mail/templates.js';
import { countEvent } from '../repo/analytics.js';
import * as codeQuota from '../repo/code-quota.js';
import * as directory from '../repo/directory.js';
import * as emailIndex from '../repo/email-index.js';
import * as otp from '../repo/otp.js';
import { buildUser, createUser, deleteUser, getUser, updateUser } from '../repo/users.js';
import { maskEmail, validEmail, validName, validNote } from '../validate.js';

// Longest password input accepted before the policy check; longer input is
// refused as malformed without hashing it.
const MAX_PASSWORD_INPUT = 1024;
// Flows that send a code to an existing account take longer (mail relay);
// their neutral answers are held for longer.
const START_FLOOR_FACTOR = 3;

const AUTH = { rateGroup: 'auth' };

function requireEmail(value) {
  const email = validEmail(value);
  if (!email) invalidInput('email');
  return email;
}

function requirePasswordInput(value, field) {
  if (typeof value !== 'string' || value.length > MAX_PASSWORD_INPUT) invalidInput(field);
  return value;
}

function requireCode(value) {
  if (!isOtpCode(value)) invalidInput('code');
  return value;
}

/**
 * Finds the account for an email. ADMIN_EMAIL is never a user account, and
 * an index entry that no longer matches its record counts as unknown.
 * Reads only; never writes.
 * @param {object} ctx
 * @param {string} email normalised email
 * @returns {Promise<{ user: object, etag: string }|null>}
 */
export async function findUserByEmail(ctx, email) {
  if (email === ctx.config.adminEmail) return null;
  const userId = await emailIndex.lookup(ctx, email);
  if (!userId) return null;
  const found = await getUser(ctx, userId);
  return found && found.user.email === email ? found : null;
}

/**
 * Issues a code and emails it. Per-account limits answer 429; a mail
 * failure cancels the code (and its send) and answers 503 mail_unavailable
 * (own_mail_failed when the account's own sender failed).
 * Setup and reset codes also count towards a shared daily cap; once it is
 * reached nothing is issued or sent and the result is false, so callers can
 * keep their usual neutral answer.
 * @param {object} ctx
 * @param {object} user
 * @param {string} purpose
 * @param {string} flowId
 * @param {number} now
 * @param {object} [opts] passed to otp.issue
 * @returns {Promise<boolean>} true when a code was sent
 */
export async function sendCode(ctx, user, purpose, flowId, now, opts = {}) {
  const capped = isUnauthPurpose(purpose);
  // The slot is reserved before anything is issued or sent, in one
  // conditional write, so parallel requests cannot pass the cap.
  if (capped && !(await codeQuota.reserve(ctx, now))) {
    ctx.log.warn('code_quota_reached', { purpose });
    return false;
  }
  let sent = false;
  try {
    const issued = await otp.issue(ctx, user.id, purpose, flowId, now, opts);
    if (!issued.ok) throw new HttpError(429, issued.error, { retryAfter: issued.retryAfter });
    try {
      // Codes anybody can ask for go in the stored language; a password
      // change is asked for from the signed-in page.
      // Through the account's own sender when it has one (never for set-up
      // codes); a failure there is not sent again by the default sender.
      await deliverToUser(ctx, user, CODE_TEMPLATE_FOR[purpose], { code: issued.code },
        mailLang(ctx, user.lang, { self: purpose === 'pwchange' }));
    } catch (err) {
      await otp.cancel(ctx, user.id, purpose, { dropSendAt: now });
      throw err;
    }
    sent = true;
  } finally {
    // Nothing was sent: the reserved slot goes back.
    if (capped && !sent) await codeQuota.release(ctx, now);
  }
  return true;
}

/**
 * Checks a code for a real account inside a flow. Paused or locked accounts
 * answer 429 before the check. A wrong code counts towards the account
 * lockout and the code's own tries.
 * @param {object} ctx
 * @param {{ user: object, etag: string }} found
 * @param {object} flow
 * @param {string} code
 * @param {number} now
 * @returns {Promise<string|null>} pendingHash stored with the code (password change)
 */
export async function checkFlowCode(ctx, found, flow, code, now) {
  assertNotLocked(found.user, now);
  const result = await otp.verify(ctx, found.user.id, FLOW_PURPOSE[flow.flow], flow.flowId, code, now);
  if (result.ok) return result.pendingHash;
  if (result.error === 'code_expired') throw new HttpError(410, 'code_expired');
  // The cookie changes after a wrong code exactly as it does for a flow
  // without an account.
  markWrongCode(ctx, ctx.res, flow, now, result.error === 'code_cancelled');
  const state = await recordUserFailure(ctx, found, now);
  if (result.error === 'code_cancelled') throw new HttpError(410, 'code_cancelled');
  if (state.blocked) throw new HttpError(429, state.blocked, { retryAfter: state.retryAfter });
  throw new HttpError(401, 'bad_code', { triesLeft: result.triesLeft });
}

async function loadFlowUser(ctx, flow, check) {
  const found = await getUser(ctx, flow.uid);
  if (!found || found.user.status !== 'active' || !check(found.user)) throw new HttpError(410, 'flow_expired');
  return found;
}

const needsSetup = (user) => user.passwordHash === null;
const hasPassword = (user) => user.passwordHash !== null;

/**
 * Short keyed fingerprint of the account state a confirmed code was given
 * for: password hash, session version and email. The setup_ok and reset_ok
 * flows carry it, so they set a password only once (the hash changes) and
 * stop working when the account is signed out everywhere, blocked or moved
 * to another email in the meantime (the version or email changes).
 */
function accountFingerprint(ctx, user, label = 'confirmed-flow') {
  const basis = [label, String(user.passwordHash), String(user.sessionVersion), String(user.email)]
    .join('\u0000');
  return hmacHex(ctx.config.keys.otpKey, basis).slice(0, 32);
}

/** Qualifier for a confirmed flow: the account still matches its fingerprint. */
function sameAccountAs(ctx, flow, qualifies, label) {
  return (user) => qualifies(user) && typeof flow.ph === 'string' &&
    safeEqualHex(accountFingerprint(ctx, user, label), flow.ph);
}

// The sign-in flow carries its own fingerprint (a different label, so it can
// never stand in for a confirmed setup or reset flow). A password reset, a
// password change or "sign out everywhere" made while a sign-in is waiting
// for its code changes the fingerprint, and that sign-in has to start again.
const SIGNIN_LABEL = 'signin-flow';

async function requestAccess(ctx) {
  const started = startTimer();
  const email = requireEmail(ctx.body.email);
  const name = validName(ctx.body.name);
  if (!name) invalidInput('name');
  const note = validNote(ctx.body.note, LIMITS.requestNoteMax);
  if (note === null) invalidInput('note');
  try {
    await createPendingUser(ctx, email, name, note);
  } catch (err) {
    // The answer never depends on what happened; the failure is only logged.
    ctx.log.warn('request_access_failed', { error: err && err.name ? err.name : 'Error' });
  }
  // A new request does several storage writes; the longer floor keeps it
  // from being measurably slower than a request for a known email.
  await holdFloor(ctx, started, START_FLOOR_FACTOR);
  return { ok: true };
}

async function createPendingUser(ctx, email, name, note) {
  // The same reads happen for every email, known or not.
  const count = await directory.counts(ctx);
  const known = await emailIndex.lookup(ctx, email);
  if (email === ctx.config.adminEmail || known) return;
  if (count.pending >= LIMITS.maxPendingRequests || count.total >= ctx.config.maxUsers) return;
  // The place is reserved in the directory first, in one conditional write
  // that checks both caps, so a burst of requests cannot pass them.
  // No language yet: anybody can request access for any address, so the
  // request must not choose the language of that address's emails. It is
  // first stored at the first sign-in, after the person proved the address.
  const user = buildUser(ctx, { email, name, note, status: 'pending', invited: false, lang: null });
  const reserved = await directory.reserveEntry(ctx, directory.entryFromUser(user, { templates: 0 }), {
    maxPending: LIMITS.maxPendingRequests, maxUsers: ctx.config.maxUsers
  });
  if (!reserved) return;
  if (await createReservedUser(ctx, user)) countEvent(ctx, 'rq');
}

/**
 * Writes the user file and claims the email for a user whose directory
 * place is already reserved. When a step fails (or another request claimed
 * the address first) everything written so far is removed again, so no
 * place is held by a request that does not exist.
 * @returns {Promise<boolean>} true when the user exists now
 */
export async function createReservedUser(ctx, user) {
  let created = false;
  try {
    await createUser(ctx, { ...user, note: user.requestNote });
    created = true;
    if (await emailIndex.claim(ctx, user.email, user.id)) return true;
  } catch (err) {
    await undoReservation(ctx, user.id, created);
    throw err;
  }
  await undoReservation(ctx, user.id, created);
  return false;
}

async function undoReservation(ctx, userId, created) {
  try {
    if (created) await deleteUser(ctx, userId);
    await directory.removeEntry(ctx, userId);
  } catch (err) {
    // The daily job removes directory entries without a user file.
    ctx.log.warn('reservation_undo_failed', { uid: userId, error: err && err.name ? err.name : 'Error' });
  }
}

async function signin(ctx) {
  const started = startTimer();
  const email = requireEmail(ctx.body.email);
  const password = requirePasswordInput(ctx.body.password, 'password');
  const now = ctx.now;
  const wrong = async () => {
    await holdFloor(ctx, started);
    return new HttpError(401, 'bad_credentials');
  };

  const found = await findUserByEmail(ctx, email);
  if (!found || found.user.status !== 'active' || !found.user.passwordHash) {
    // Same cost as a real check, and nothing is written for unknown emails
    // (the failure count is buffered and rides a later meter flush).
    await ctx.passwords.dummyVerify(password);
    countEvent(ctx, 'sf');
    throw await wrong();
  }
  assertNotLocked(found.user, now);
  if (!(await ctx.passwords.verifyPassword(password, found.user.passwordHash))) {
    const state = await recordUserFailure(ctx, found, now);
    if (state.blocked) throw new HttpError(429, state.blocked, { retryAfter: state.retryAfter });
    throw await wrong();
  }
  const flowId = newId();
  await sendCode(ctx, found.user, 'signin', flowId, now);
  const masked = maskEmail(email);
  const ph = accountFingerprint(ctx, found.user, SIGNIN_LABEL);
  startFlow(ctx, ctx.res, { flow: 'signin', uid: found.user.id, em: masked, flowId, ph }, now);
  return codeSentBody({ masked });
}

async function verifySignin(ctx) {
  const now = ctx.now;
  const flow = readFlowOrFail(ctx, ctx.req, ['signin'], now);
  const code = requireCode(ctx.body.code);
  if (!flow.uid) failShadowCode(ctx, ctx.res, flow, now);
  const unchanged = sameAccountAs(ctx, flow, hasPassword, SIGNIN_LABEL);
  const found = await loadFlowUser(ctx, flow, unchanged);
  await checkFlowCode(ctx, found, flow, code, now);
  await signInOnDevice(ctx, ctx.req, ctx.res, found.user.id, now, {
    from: found,
    // Checked again inside the write: a reset or sign-out everywhere that
    // lands while the code is checked also ends this sign-in.
    apply: (user) => {
      if (!unchanged(user)) throw new HttpError(410, 'flow_expired');
      return user;
    }
  });
  clearFlow(ctx, ctx.res);
  return { ok: true };
}

function errNameOf(err) {
  return err && err.name ? err.name : 'Error';
}

async function resend(ctx) {
  const now = ctx.now;
  const flow = readFlowOrFail(ctx, ctx.req, ['signin', 'setup', 'reset', 'pwchange'], now);
  if (!flow.uid) {
    resendShadowCode(ctx, ctx.res, flow, now);
    return codeSentBody();
  }
  let check = flow.flow === 'setup' ? needsSetup : hasPassword;
  if (flow.flow === 'signin') check = sameAccountAs(ctx, flow, hasPassword, SIGNIN_LABEL);
  const found = await loadFlowUser(ctx, flow, check);
  assertNotLocked(found.user, now);
  const purpose = FLOW_PURPOSE[flow.flow];
  // When the shared setup/reset cap is reached nothing is sent, but the
  // answer and the cookie stay the same as for a flow without an account.
  // Anyone can start a setup or reset flow, so there a failed send (for
  // example a broken own sender) is logged and answered like a flow without
  // an account too; sign-in (after the password) and pwchange (signed in)
  // keep the explicit error.
  try {
    await sendCode(ctx, found.user, purpose, flow.flowId, now, { keepPendingHash: purpose === 'pwchange' });
  } catch (err) {
    if (!(err instanceof MailUnavailableError) || (flow.flow !== 'reset' && flow.flow !== 'setup')) throw err;
    ctx.log.warn('code_not_sent', { error: err.reason || errNameOf(err) });
  }
  // A new code gives the flow a fresh 10 minutes.
  markCodeResent(ctx, ctx.res, flow, now);
  return codeSentBody();
}

/**
 * Shared start step of setup and reset: always the same answer. A code is
 * sent only when the account qualifies; limits and mail failures are not
 * revealed here (the page offers "send a new code").
 */
function startStep(flowName, qualifies) {
  return async (ctx) => {
    const started = startTimer();
    const email = requireEmail(ctx.body.email);
    const now = ctx.now;
    const flowId = newId();
    let uid = null;
    try {
      const found = await findUserByEmail(ctx, email);
      if (found && found.user.status === 'active' && qualifies(found.user)) {
        uid = found.user.id;
        await sendCode(ctx, found.user, flowName, flowId, now);
      }
    } catch (err) {
      ctx.log.warn('code_not_sent', { error: err && err.code ? err.code : err && err.name ? err.name : 'Error' });
    }
    startFlow(ctx, ctx.res, { flow: flowName, uid, em: maskEmail(email), flowId }, now);
    await holdFloor(ctx, started, START_FLOOR_FACTOR);
    return codeSentBody();
  };
}

function verifyStep(flowName, nextFlow, qualifies) {
  return async (ctx) => {
    const now = ctx.now;
    const flow = readFlowOrFail(ctx, ctx.req, [flowName], now);
    const code = requireCode(ctx.body.code);
    if (!flow.uid) failShadowCode(ctx, ctx.res, flow, now);
    const found = await loadFlowUser(ctx, flow, qualifies);
    await checkFlowCode(ctx, found, flow, code, now);
    advanceFlow(ctx, ctx.res, flow, nextFlow, now, { ph: accountFingerprint(ctx, found.user) });
    return { ok: true };
  };
}

function weakPassword(rules) {
  return new HttpError(400, 'weak_password', { rules });
}

async function setupComplete(ctx) {
  const now = ctx.now;
  const flow = readFlowOrFail(ctx, ctx.req, ['setup_ok'], now);
  const password = requirePasswordInput(ctx.body.password, 'password');
  if (!flow.uid || typeof flow.ph !== 'string') throw new HttpError(410, 'flow_expired');
  const unchanged = sameAccountAs(ctx, flow, needsSetup);
  const found = await loadFlowUser(ctx, flow, unchanged);
  const policy = checkPassword(password, found.user.email);
  if (!policy.ok) throw weakPassword(policy.rules);
  const hash = await ctx.passwords.hashPassword(password);
  const nowIso = new Date(now).toISOString();
  await signInOnDevice(ctx, ctx.req, ctx.res, found.user.id, now, {
    from: found,
    apply: (user) => {
      if (!unchanged(user)) throw new HttpError(410, 'flow_expired');
      return { ...user, passwordHash: hash, passwordChangedAt: nowIso };
    }
  });
  clearFlow(ctx, ctx.res);
  return { ok: true };
}

async function resetComplete(ctx) {
  const now = ctx.now;
  const flow = readFlowOrFail(ctx, ctx.req, ['reset_ok'], now);
  const password = requirePasswordInput(ctx.body.password, 'password');
  if (!flow.uid || typeof flow.ph !== 'string') throw new HttpError(410, 'flow_expired');
  // A reset flow sets a password once; a copy of its cookie cannot be
  // replayed after the password, session version or email has changed.
  const unchanged = sameAccountAs(ctx, flow, hasPassword);
  const found = await loadFlowUser(ctx, flow, unchanged);
  const policy = checkPassword(password, found.user.email);
  if (!policy.ok) throw weakPassword(policy.rules);
  const hash = await ctx.passwords.hashPassword(password);
  const nowIso = new Date(now).toISOString();
  // A reset signs out every other device and keeps only this one.
  const user = await signInOnDevice(ctx, ctx.req, ctx.res, found.user.id, now, {
    from: found,
    bump: true,
    apply: (u) => {
      if (!unchanged(u)) throw new HttpError(410, 'flow_expired');
      return { ...u, passwordHash: hash, passwordChangedAt: nowIso };
    }
  });
  clearFlow(ctx, ctx.res);
  await sendQuietlyToUser(ctx, user, 'password_changed', {}, mailLang(ctx, user.lang));
  return { ok: true };
}

async function logout(ctx) {
  const found = await validateUserSession(ctx, ctx.req);
  if (found && ctx.userLimiter) {
    // The same per-account write limit as the other routes that write.
    const limited = ctx.userLimiter.check('u:' + found.user.id, 'writes');
    if (!limited.ok) throw new HttpError(429, 'rate_limited', { retryAfter: limited.retryAfter });
  }
  if (found) {
    const sid = found.session.sid;
    await updateUser(ctx, found.user.id, (user) => {
      if (!user.sessions.some((s) => s.sid === sid)) return undefined;
      return { ...user, sessions: user.sessions.filter((s) => s.sid !== sid) };
    });
  }
  ctx.sessions.clear(ctx.res, 'session');
  return { ok: true };
}

/**
 * Registers the /auth routes (SPEC 9.2). All are POST, pass the Origin
 * guard and use the 'auth' per-IP rate group.
 * @param {{ add: Function }} router
 */
export function registerRoutes(router) {
  router.add('POST', '/auth/request-access', requestAccess, { ...AUTH, fields: ['email', 'name', 'note'] });
  router.add('POST', '/auth/signin', signin, { ...AUTH, fields: ['email', 'password'] });
  router.add('POST', '/auth/verify', verifySignin, { ...AUTH, fields: ['code'] });
  router.add('POST', '/auth/resend', resend, { ...AUTH, fields: [] });
  router.add('POST', '/auth/setup/start', startStep('setup', needsSetup), { ...AUTH, fields: ['email'] });
  router.add('POST', '/auth/setup/verify', verifyStep('setup', 'setup_ok', needsSetup), { ...AUTH, fields: ['code'] });
  router.add('POST', '/auth/setup/complete', setupComplete, { ...AUTH, fields: ['password'] });
  router.add('POST', '/auth/reset/start', startStep('reset', hasPassword), { ...AUTH, fields: ['email'] });
  router.add('POST', '/auth/reset/verify', verifyStep('reset', 'reset_ok', hasPassword), { ...AUTH, fields: ['code'] });
  router.add('POST', '/auth/reset/complete', resetComplete, { ...AUTH, fields: ['password'] });
  router.add('POST', '/auth/logout', logout, { ...AUTH, fields: [] });
}
