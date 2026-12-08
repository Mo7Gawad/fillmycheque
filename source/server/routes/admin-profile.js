/*
 * fillmycheque - admin profile routes (/api/admin/me, password, recovery codes, authenticator)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { normaliseLang } from '../../public/js/shared/langs.js';
import { LIMITS } from '../../public/js/shared/limits.js';
import {
  auditQuietly, checkTotp, failReserved, newAdminSession, newRecoverySet, recoveryLeft, requireStep,
  reserveAdminAttempt, stepFingerprint, useRecovery, useTotp
} from '../auth/admin-factors.js';
import { updateAdminCookie } from '../auth/admin-guard.js';
import { generateSecret, otpauthUri } from '../crypto/totp.js';
import { invalidInput } from '../http/guards.js';
import { HttpError } from '../http/respond.js';
import * as adminAccount from '../repo/admin-account.js';
import { PreconditionFailedError } from '../storage/store.js';
import { validName } from '../validate.js';
import { assertStrongPassword, requireCodeOrRecovery, requirePasswordInput, requireTotpInput } from './admin-auth.js';

function iso(ms) {
  return new Date(ms).toISOString();
}

function current(ctx) {
  return { account: ctx.auth.account, etag: ctx.auth.etag };
}

function pendingIsFresh(pending, now) {
  const created = pending && Date.parse(pending.createdAt);
  return Number.isFinite(created) && now - created <= LIMITS.totpPendingTtl && created <= now;
}

/** Support mode as the server knows it: only when the cookie and the stored copy agree. */
function supportFor(account, session) {
  const sup = session.sup;
  const stored = adminAccount.supportOf(account, session.sid);
  if (!sup || !stored || sup.uid !== stored.uid || sup.id !== stored.id) return null;
  return { uid: stored.uid };
}

async function getMe(ctx) {
  const { account, session } = ctx.auth;
  const sessions = [...account.sessions]
    .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))
    .slice(0, LIMITS.recentSessionsShown)
    .map((s) => ({ device: s.device, at: s.at, current: s.sid === session.sid }));
  return {
    email: account.email,
    name: account.name,
    lang: account.lang,
    totpSince: account.totp.since,
    recoveryLeft: recoveryLeft(account),
    sessions,
    sessionEndsAt: iso(session.exp),
    idleEndsAt: iso(session.la + LIMITS.adminIdleTtl),
    passwordChangedAt: account.passwordChangedAt,
    // When the last authenticator code was accepted, so the console can say
    // how old it is before asking for a fresh one.
    lastCodeAt: typeof session.sf === 'number' && session.sf > 0 ? iso(session.sf) : null,
    // The user whose templates are open in support mode, so a reloaded
    // console can show the banner and offer to leave it.
    support: supportFor(ctx.auth.account, session)
  };
}

/**
 * Changes the admin's name and/or language. Nothing is written when both
 * are already as stored.
 */
async function patchMe(ctx) {
  const hasName = ctx.body.name !== undefined;
  const hasLang = ctx.body.lang !== undefined;
  if (!hasName && !hasLang) invalidInput('name');
  const name = hasName ? validName(ctx.body.name) : null;
  if (hasName && !name) invalidInput('name');
  // Codes of earlier versions (an open page from before) are taken as ar.
  const lang = hasLang ? normaliseLang(ctx.body.lang) : null;
  if (hasLang && !lang) invalidInput('lang');
  const saved = await adminAccount.update(ctx, (a) => {
    const next = { ...a };
    if (hasName) next.name = name;
    if (hasLang) next.lang = lang;
    return next.name === a.name && next.lang === a.lang ? undefined : next;
  }, { from: current(ctx) });
  const account = saved && saved.account ? saved.account : ctx.auth.account;
  return hasLang ? { ok: true, name: account.name, lang: account.lang } : { ok: true, name };
}

async function changePassword(ctx) {
  const { body, now } = ctx;
  const currentPassword = requirePasswordInput(body.currentPassword, 'currentPassword');
  const newPassword = requirePasswordInput(body.newPassword, 'newPassword');
  const code = requireTotpInput(body.code);
  const found = current(ctx);
  assertStrongPassword(ctx, newPassword);
  // One reserved attempt covers both the password and the code.
  const reservation = await reserveAdminAttempt(ctx, found, now);
  if (!(await ctx.passwords.verifyPassword(currentPassword, found.account.passwordHash))) {
    await failReserved(ctx, reservation, 'bad_password');
  }
  const hash = await ctx.passwords.hashPassword(newPassword);
  const { sid, entry } = newAdminSession(ctx.req, now);
  // Every other device is signed out; this one keeps a fresh session.
  const saved = await useTotp(ctx, reservation, code, (a) => ({
    ...a,
    passwordHash: hash,
    passwordChangedAt: iso(now),
    sessionVersion: a.sessionVersion + 1,
    // This device keeps its support session, if one is open.
    sessions: [{ ...entry, sup: adminAccount.supportOf(a, ctx.auth.session.sid) }]
  }));
  ctx.sessions.issueAdminSession(ctx.res, { sid, ver: saved.account.sessionVersion, sf: now, sup: ctx.auth.session.sup }, now);
  await auditQuietly(ctx, { action: 'admin.password_changed', detail: 'Changed on the profile page' });
  return { ok: true };
}

async function regenerateRecovery(ctx) {
  const { now } = ctx;
  const code = requireTotpInput(ctx.body.code);
  const found = current(ctx);
  const reservation = await reserveAdminAttempt(ctx, found, now);
  const recovery = newRecoverySet(ctx);
  await useTotp(ctx, reservation, code, (a) => ({ ...a, recovery: recovery.entries }));
  updateAdminCookie(ctx, ctx.res, { sf: now });
  await auditQuietly(ctx, { action: 'admin.recovery_regenerated', detail: 'New recovery codes; the old ones no longer work' });
  return { recoveryCodes: recovery.codes };
}

async function replaceStart(ctx) {
  const { now } = ctx;
  const input = requireCodeOrRecovery(ctx.body);
  const found = current(ctx);
  const reservation = await reserveAdminAttempt(ctx, found, now);
  const secret = generateSecret();
  const setPending = (a) => ({ ...a, totpPending: { secret, createdAt: iso(now) } });
  const saved = input.code !== null
    ? await useTotp(ctx, reservation, input.code, setPending)
    : await useRecovery(ctx, reservation, input.recoveryCode, setPending);
  updateAdminCookie(ctx, ctx.res, { sf: now });
  ctx.sessions.issueAdminStep(ctx.res, 'replace', now, { fp: stepFingerprint(ctx, saved.account, 'replace') });
  if (input.recoveryCode !== null) {
    await auditQuietly(ctx, { action: 'admin.recovery_used', detail: 'Used to replace the authenticator app' });
  }
  return { otpauthUri: otpauthUri(secret), secret };
}

async function replaceConfirm(ctx) {
  const { now } = ctx;
  const code = requireTotpInput(ctx.body.code);
  const found = current(ctx);
  const pending = found.account.totpPending;
  requireStep(ctx, 'replace', found, now);
  if (!pending || !pendingIsFresh(pending, now)) {
    ctx.sessions.clear(ctx.res, 'adminStep');
    throw new HttpError(410, 'flow_expired');
  }
  // The new entry has never been used, so any step in the window is valid.
  const result = checkTotp(pending.secret, code, now, 0);
  if (!result.ok) throw new HttpError(401, 'bad_code');
  // A new authenticator usually follows a lost phone: every other device is
  // signed out and this one keeps a fresh session.
  const { sid, entry } = newAdminSession(ctx.req, now);
  let saved;
  try {
    saved = await adminAccount.update(ctx, (a) => {
      if (!a.totpPending || a.totpPending.secret !== pending.secret) return undefined;
      return {
        ...a,
        totp: { status: 'active', secret: pending.secret, since: iso(now), lastUsedStep: result.step },
        totpPending: null,
        sessionVersion: a.sessionVersion + 1,
        sessions: [{ ...entry, sup: adminAccount.supportOf(a, ctx.auth.session.sid) }]
      };
    }, { from: found, retries: 0 });
  } catch (err) {
    if (!(err instanceof PreconditionFailedError)) throw err;
    saved = null;
  }
  ctx.sessions.clear(ctx.res, 'adminStep');
  if (!saved || !saved.changed) throw new HttpError(410, 'flow_expired');
  ctx.sessions.issueAdminSession(ctx.res, { sid, ver: saved.account.sessionVersion, sf: now, sup: ctx.auth.session.sup }, now);
  await auditQuietly(ctx, { action: 'admin.totp_replaced', detail: 'Authenticator app replaced' });
  return { ok: true };
}

/**
 * Registers the admin profile routes.
 * @param {{ add: Function }} router
 */
export function registerRoutes(router) {
  router.add('GET', '/admin/me', getMe, { auth: 'admin' });
  router.add('PATCH', '/admin/me', patchMe, { auth: 'admin', fields: ['name', 'lang'] });
  router.add('POST', '/admin/password', changePassword, { rateGroup: 'auth', auth: 'admin', fields: ['currentPassword', 'newPassword', 'code'] });
  router.add('POST', '/admin/recovery-codes', regenerateRecovery, { rateGroup: 'auth', auth: 'admin', fields: ['code'] });
  router.add('POST', '/admin/totp/replace/start', replaceStart, { rateGroup: 'auth', auth: 'admin', fields: ['code', 'recoveryCode'] });
  router.add('POST', '/admin/totp/replace/confirm', replaceConfirm, { rateGroup: 'auth', auth: 'admin', fields: ['code'] });
}
