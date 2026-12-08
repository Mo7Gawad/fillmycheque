/*
 * fillmycheque - admin authentication routes (/api/admin: setup, sign-in, step-up, forgot)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { checkPassword } from '../../public/js/shared/password-policy.js';
import {
  auditQuietly, checkTotp, failReserved, matchRecovery, newAdminSession, newRecoverySet, recoveryLeft, releaseAttempt,
  requireStep, reserveAdminAttempt, stepFingerprint, successLock, useRecovery, useTotp, withSession
} from '../auth/admin-factors.js';
import { updateAdminCookie } from '../auth/admin-guard.js';
import { newLock, recordSuccess } from '../auth/lockout.js';
import { removeSession } from '../auth/sessions.js';
import { holdFloor, startTimer } from '../auth/timing.js';
import { isOtpCode } from '../crypto/codes.js';
import { hmacHex, safeEqualHex } from '../crypto/mac.js';
import { generateSecret, otpauthUri } from '../crypto/totp.js';
import { invalidInput } from '../http/guards.js';
import { pickedLang, requestLang } from '../http/cookies.js';
import { HttpError } from '../http/respond.js';
import * as adminAccount from '../repo/admin-account.js';
import { PreconditionFailedError } from '../storage/store.js';
import { validEmail } from '../validate.js';

// Longest password input accepted before the policy check.
const MAX_PASSWORD_INPUT = 1024;
const MAX_TOKEN_INPUT = 512;
const MAX_RECOVERY_INPUT = 40;

const AUTH = { rateGroup: 'auth' };

/**
 * Reads a password field: a string of reasonable length, otherwise
 * 400 invalid_input.
 * @param {unknown} value
 * @param {string} field
 * @returns {string}
 */
export function requirePasswordInput(value, field) {
  if (typeof value !== 'string' || value.length > MAX_PASSWORD_INPUT) invalidInput(field);
  return value;
}

/**
 * Reads a 6-digit authenticator code field, otherwise 400 invalid_input.
 * @param {unknown} value
 * @param {string} [field]
 * @returns {string}
 */
export function requireTotpInput(value, field = 'code') {
  if (!isOtpCode(value)) invalidInput(field);
  return value;
}

/**
 * Reads a body that carries exactly one of `code` (authenticator) or
 * `recoveryCode`.
 * @param {object} body
 * @returns {{ code: string|null, recoveryCode: string|null }}
 */
export function requireCodeOrRecovery(body) {
  const hasCode = body.code !== undefined;
  const hasRecovery = body.recoveryCode !== undefined;
  if (hasCode === hasRecovery) invalidInput(hasCode ? 'recoveryCode' : 'code');
  if (hasCode) return { code: requireTotpInput(body.code), recoveryCode: null };
  if (typeof body.recoveryCode !== 'string' || body.recoveryCode.length > MAX_RECOVERY_INPUT) invalidInput('recoveryCode');
  return { code: null, recoveryCode: body.recoveryCode };
}

/**
 * Checks a new admin password against the shared policy; 400 weak_password
 * with the rules otherwise.
 * @param {object} ctx
 * @param {string} password
 */
export function assertStrongPassword(ctx, password) {
  const policy = checkPassword(password, ctx.config.adminEmail);
  if (!policy.ok) throw new HttpError(400, 'weak_password', { rules: policy.rules });
}

function requireEmailInput(value) {
  const email = validEmail(value);
  if (!email) invalidInput('email');
  return email;
}

// Compares two secrets through their MACs, so neither the content nor the
// length of the expected value shows in the timing.
function sameSecret(ctx, label, given, expected) {
  const key = ctx.config.keys.otpKey;
  return safeEqualHex(hmacHex(key, label + '|' + given), hmacHex(key, label + '|' + expected));
}

function isAdminRecord(ctx, found) {
  return Boolean(found && adminAccount.isActive(found.account) && found.account.email === ctx.config.adminEmail);
}

function iso(ms) {
  return new Date(ms).toISOString();
}

/** Language to keep with the admin record on sign-in: the one picked on the page wins. */
function signinLang(ctx, account) {
  return pickedLang(ctx.req) || account.lang || requestLang(ctx.req);
}

async function setupStatus(ctx) {
  if (!ctx.config.adminSetupToken) return { open: false };
  const found = await adminAccount.get(ctx);
  return { open: !(found && adminAccount.isActive(found.account)) };
}

async function setupStart(ctx) {
  const started = startTimer();
  const { body, config, now } = ctx;
  if (typeof body.token !== 'string' || body.token.length > MAX_TOKEN_INPUT) invalidInput('token');
  const email = requireEmailInput(body.email);
  const password = requirePasswordInput(body.password, 'password');

  const found = await adminAccount.get(ctx);
  if (!config.adminSetupToken || (found && adminAccount.isActive(found.account))) {
    throw new HttpError(403, 'setup_closed');
  }
  // Both checks always run, so a wrong token and a wrong email look the same.
  const tokenOk = sameSecret(ctx, 'setup-token', body.token, config.adminSetupToken);
  const emailOk = sameSecret(ctx, 'setup-email', email, config.adminEmail);
  if (!tokenOk || !emailOk) {
    await holdFloor(ctx, started);
    throw new HttpError(401, 'bad_credentials');
  }
  assertStrongPassword(ctx, password);

  const nowIso = iso(now);
  const secret = generateSecret();
  const account = {
    email: config.adminEmail,
    name: found ? found.account.name : adminAccount.DEFAULT_ADMIN_NAME,
    passwordHash: await ctx.passwords.hashPassword(password),
    passwordChangedAt: nowIso,
    totp: { status: 'pending', secret, since: null, lastUsedStep: 0 },
    totpPending: null,
    recovery: [],
    sessionVersion: 1,
    sessions: [],
    lock: newLock(),
    createdAt: nowIso,
    workspaceId: found ? found.account.workspaceId : null
  };
  // Setup can be restarted until the first code is confirmed.
  const saved = found ? await adminAccount.replace(ctx, account, found.etag) : await adminAccount.create(ctx, account);
  ctx.sessions.issueAdminStep(ctx.res, 'setup', now, { fp: stepFingerprint(ctx, saved.account, 'setup') });
  return { otpauthUri: otpauthUri(secret), secret };
}

async function setupConfirm(ctx) {
  const { now } = ctx;
  const code = requireTotpInput(ctx.body.code);
  const found = await adminAccount.get(ctx);
  if (!ctx.config.adminSetupToken || !found || adminAccount.isActive(found.account)) {
    ctx.sessions.clear(ctx.res, 'adminStep');
    throw new HttpError(410, 'flow_expired');
  }
  requireStep(ctx, 'setup', found, now);
  const secret = found.account.totp.secret;
  const result = checkTotp(secret, code, now, 0);
  // A typing mistake during first setup does not lock anything.
  if (!result.ok) throw new HttpError(401, 'bad_code');

  const recovery = newRecoverySet(ctx);
  const { sid, entry } = newAdminSession(ctx.req, now);
  let saved;
  try {
    saved = await adminAccount.update(ctx, (a) => {
      if (adminAccount.isActive(a) || a.totp.secret !== secret) return undefined;
      return {
        ...a,
        totp: { status: 'active', secret, since: iso(now), lastUsedStep: result.step },
        totpPending: null,
        recovery: recovery.entries,
        sessionVersion: 1,
        sessions: [entry],
        lock: newLock(),
        lang: signinLang(ctx, a)
      };
    }, { from: found, retries: 0 });
  } catch (err) {
    if (!(err instanceof PreconditionFailedError)) throw err;
    saved = null;
  }
  if (!saved || !saved.changed) {
    ctx.sessions.clear(ctx.res, 'adminStep');
    throw new HttpError(410, 'flow_expired');
  }
  ctx.sessions.issueAdminSession(ctx.res, { sid, ver: saved.account.sessionVersion, sf: now }, now);
  ctx.sessions.clear(ctx.res, 'adminStep');
  await auditQuietly(ctx, { action: 'admin.setup', detail: 'Admin account set up with an authenticator app' });
  return { recoveryCodes: recovery.codes };
}

async function signin(ctx) {
  const started = startTimer();
  const { now } = ctx;
  const email = requireEmailInput(ctx.body.email);
  const password = requirePasswordInput(ctx.body.password, 'password');
  const wrong = async () => {
    await holdFloor(ctx, started);
    return new HttpError(401, 'bad_credentials');
  };

  const found = await adminAccount.get(ctx);
  if (email !== ctx.config.adminEmail || !isAdminRecord(ctx, found)) {
    // Same cost as a real check; nothing is written.
    await ctx.passwords.dummyVerify(password);
    throw await wrong();
  }
  const reservation = await reserveAdminAttempt(ctx, found, now);
  if (!(await ctx.passwords.verifyPassword(password, found.account.passwordHash))) {
    await holdFloor(ctx, started);
    return failReserved(ctx, reservation, 'bad_credentials');
  }
  // The lockout counters are reset only after the second step succeeds, so
  // a correct password only takes back its own provisional failure.
  await releaseAttempt(ctx, reservation);
  ctx.sessions.issueAdminStep(ctx.res, 'pw_ok', now, { fp: stepFingerprint(ctx, found.account, 'pw_ok') });
  return { ok: true };
}

async function verify(ctx) {
  const { now } = ctx;
  const input = requireCodeOrRecovery(ctx.body);
  const found = await adminAccount.get(ctx);
  if (!isAdminRecord(ctx, found)) {
    ctx.sessions.clear(ctx.res, 'adminStep');
    throw new HttpError(410, 'flow_expired');
  }
  requireStep(ctx, 'pw_ok', found, now);
  const reservation = await reserveAdminAttempt(ctx, found, now);

  const { sid, entry } = newAdminSession(ctx.req, now);
  // The language rides on the same write as the new session.
  const addSession = (a) => ({ ...a, sessions: withSession(a, entry), lang: signinLang(ctx, a) });
  const saved = input.code !== null
    ? await useTotp(ctx, reservation, input.code, addSession)
    : await useRecovery(ctx, reservation, input.recoveryCode, addSession);

  ctx.sessions.issueAdminSession(ctx.res, { sid, ver: saved.account.sessionVersion, sf: now }, now);
  ctx.sessions.clear(ctx.res, 'adminStep');
  if (input.recoveryCode !== null) {
    await auditQuietly(ctx, { action: 'admin.recovery_used', detail: 'Used to sign in' });
  }
  await auditQuietly(ctx, {
    action: 'admin.signin',
    detail: input.code !== null ? 'Password + authenticator app' : 'Password + recovery code'
  });
  return { ok: true, recoveryLeft: recoveryLeft(saved.account) };
}

async function stepup(ctx) {
  const { now } = ctx;
  const code = requireTotpInput(ctx.body.code);
  const found = { account: ctx.auth.account, etag: ctx.auth.etag };
  const reservation = await reserveAdminAttempt(ctx, found, now);
  await useTotp(ctx, reservation, code);
  updateAdminCookie(ctx, ctx.res, { sf: now });
  return { ok: true };
}

async function logout(ctx) {
  const sid = ctx.auth.session.sid;
  await adminAccount.update(ctx, (a) => ({ ...a, sessions: removeSession(a.sessions, sid) }),
    { from: { account: ctx.auth.account, etag: ctx.auth.etag } });
  ctx.sessions.clear(ctx.res, 'admin');
  ctx.sessions.clear(ctx.res, 'adminStep');
  return { ok: true };
}

async function logoutAll(ctx) {
  await adminAccount.update(ctx, (a) => ({ ...a, sessionVersion: a.sessionVersion + 1, sessions: [] }),
    { from: { account: ctx.auth.account, etag: ctx.auth.etag } });
  ctx.sessions.clear(ctx.res, 'admin');
  ctx.sessions.clear(ctx.res, 'adminStep');
  await auditQuietly(ctx, { action: 'admin.logout_all', detail: 'Signed out on every device' });
  return { ok: true };
}

async function forgot(ctx) {
  const started = startTimer();
  const { body, now } = ctx;
  const email = requireEmailInput(body.email);
  if (typeof body.code !== 'string' || body.code.length > 16) invalidInput('code');
  if (typeof body.recoveryCode !== 'string' || body.recoveryCode.length > MAX_RECOVERY_INPUT) invalidInput('recoveryCode');
  const wrong = async () => {
    await holdFloor(ctx, started);
    return new HttpError(401, 'bad_credentials');
  };

  const found = await adminAccount.get(ctx);
  if (email !== ctx.config.adminEmail || !isAdminRecord(ctx, found)) throw await wrong();
  const reservation = await reserveAdminAttempt(ctx, found, now);

  // Both factors are always checked, so the answer never says which failed.
  const totp = checkTotp(found.account.totp.secret, body.code, now, found.account.totp.lastUsedStep);
  const index = matchRecovery(ctx, found.account, body.recoveryCode);
  const fail = async () => {
    await holdFloor(ctx, started);
    return failReserved(ctx, reservation, 'bad_credentials');
  };
  if (!totp.ok || index === -1) return fail();

  const mac = found.account.recovery[index].mac;
  const usedAt = iso(now);
  let saved;
  try {
    saved = await adminAccount.update(ctx, (a) => ({
      ...a,
      totp: { ...a.totp, lastUsedStep: totp.step },
      recovery: a.recovery.map((r) => (r.mac === mac ? { ...r, usedAt } : r)),
      lock: successLock(reservation)
    }), { from: reservation.found, retries: 0 });
  } catch (err) {
    if (err instanceof PreconditionFailedError) return fail();
    throw err;
  }
  ctx.sessions.issueAdminStep(ctx.res, 'reset_ok', now, { fp: stepFingerprint(ctx, saved.account, 'reset_ok'), at: now });
  await auditQuietly(ctx, { action: 'admin.recovery_used', detail: 'Used to reset the password' });
  return { ok: true };
}

async function forgotComplete(ctx) {
  const { now } = ctx;
  const password = requirePasswordInput(ctx.body.password, 'password');
  const found = await adminAccount.get(ctx);
  if (!isAdminRecord(ctx, found)) {
    ctx.sessions.clear(ctx.res, 'adminStep');
    throw new HttpError(410, 'flow_expired');
  }
  const step = requireStep(ctx, 'reset_ok', found, now);
  assertStrongPassword(ctx, password);

  const hash = await ctx.passwords.hashPassword(password);
  const { sid, entry } = newAdminSession(ctx.req, now);
  const saved = await adminAccount.update(ctx, (a) => {
    // The step cookie sets a password only once: afterwards the hash differs.
    if (!safeEqualHex(stepFingerprint(ctx, a, 'reset_ok'), step.fp)) return undefined;
    return {
      ...a,
      passwordHash: hash,
      passwordChangedAt: iso(now),
      sessionVersion: a.sessionVersion + 1,
      sessions: [entry],
      lock: recordSuccess(a.lock),
      lang: signinLang(ctx, a)
    };
  }, { from: found });
  if (!saved || !saved.changed) {
    ctx.sessions.clear(ctx.res, 'adminStep');
    throw new HttpError(410, 'flow_expired');
  }
  // Step-up freshness counts from the moment both factors were checked.
  const sf = Number.isFinite(step.at) && step.at <= now ? step.at : 0;
  ctx.sessions.issueAdminSession(ctx.res, { sid, ver: saved.account.sessionVersion, sf }, now);
  ctx.sessions.clear(ctx.res, 'adminStep');
  await auditQuietly(ctx, { action: 'admin.password_changed', detail: 'Reset with authenticator app and recovery code' });
  return { ok: true };
}

/**
 * Registers the admin authentication routes.
 * @param {{ add: Function }} router
 */
export function registerRoutes(router) {
  router.add('GET', '/admin/setup/status', setupStatus);
  router.add('POST', '/admin/setup/start', setupStart, { ...AUTH, fields: ['token', 'email', 'password'] });
  router.add('POST', '/admin/setup/confirm', setupConfirm, { ...AUTH, fields: ['code'] });
  router.add('POST', '/admin/signin', signin, { ...AUTH, fields: ['email', 'password'] });
  router.add('POST', '/admin/verify', verify, { ...AUTH, fields: ['code', 'recoveryCode'] });
  router.add('POST', '/admin/stepup', stepup, { ...AUTH, auth: 'admin', fields: ['code'] });
  router.add('POST', '/admin/logout', logout, { auth: 'admin', fields: [] });
  router.add('POST', '/admin/logout-all', logoutAll, { auth: 'admin', fields: [] });
  router.add('POST', '/admin/forgot', forgot, { ...AUTH, fields: ['email', 'code', 'recoveryCode'] });
  router.add('POST', '/admin/forgot/complete', forgotComplete, { ...AUTH, fields: ['password'] });
}
