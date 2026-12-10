/*
 * fillmycheque - current user routes (/api/me/*)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { normaliseLang } from '../../public/js/shared/langs.js';
import { LIMITS } from '../../public/js/shared/limits.js';
import { checkPassword } from '../../public/js/shared/password-policy.js';
import { clearFlow, codeSentBody, readFlowOrFail, startFlow } from '../auth/flows.js';
import { assertNotLocked, recordUserFailure, sendQuietlyToUser, signInOnDevice } from '../auth/user-account.js';
import { isOtpCode } from '../crypto/codes.js';
import { newId } from '../crypto/ids.js';
import { invalidInput } from '../http/guards.js';
import { HttpError } from '../http/respond.js';
import { writeAllowanceFor } from '../http/user-limit.js';
import * as activity from '../repo/activity.js';
import { activityPath } from '../repo/activity.js';
import { countEvent } from '../repo/analytics.js';
import * as audit from '../repo/audit.js';
import * as directory from '../repo/directory.js';
import { deleteUserData } from '../repo/user-data.js';
import { monthOf, secondsToMonthEnd } from '../storage/usage.js';
import { updateUser } from '../repo/users.js';
import { mailLang } from '../mail/lang.js';
import { isBool, maskEmail, validName } from '../validate.js';
import { checkFlowCode, sendCode } from './auth.js';

const MAX_PASSWORD_INPUT = 1024;

/** Storage path of a user's activity list (kept here for existing callers). */
export { activityPath };

/**
 * Reads a user's activity list, newest first (SPEC 6.3.8).
 * @param {{ secureStore: object }} ctx
 * @param {string} userId
 * @returns {Promise<object[]>}
 */
export function readActivity(ctx, userId) {
  return activity.read(ctx, userId);
}

/**
 * Counts activity items newer than the time the user last looked. The
 * user's own actions (such as a revert) are never counted as unread.
 * @param {object[]} items
 * @param {string|null} seenAt ISO time or null (never looked)
 * @returns {number}
 */
export function unreadCount(items, seenAt) {
  const seen = seenAt ? Date.parse(seenAt) : -Infinity;
  return items.filter((item) => !item.action.startsWith('user.') && Date.parse(item.at) > seen).length;
}

/**
 * Updates the signed-in user's own record. The session is checked again
 * inside the write, so a change made after a concurrent sign-out everywhere
 * or block is refused with 401 signed_out.
 * @param {object} ctx route context with ctx.auth from the user guard
 * @param {(user: object) => object|undefined} mutate
 * @returns {Promise<{ user: object, etag: string, changed: boolean }>}
 */
async function updateSelf(ctx, mutate) {
  const { user, etag, session } = ctx.auth;
  const signedOut = () => {
    ctx.sessions.clear(ctx.res, 'session');
    return new HttpError(401, 'signed_out');
  };
  const saved = await updateUser(ctx, user.id, (current) => {
    const valid = current.status === 'active' && current.sessionVersion === session.ver &&
      current.sessions.some((s) => s.sid === session.sid);
    if (!valid) throw signedOut();
    return mutate(current);
  }, { from: { user, etag } });
  if (!saved) throw signedOut();
  return saved;
}

async function refreshDirectory(ctx, user) {
  try {
    await directory.upsertEntry(ctx, directory.entryFromUser(user));
  } catch (err) {
    // The directory is a cache; the daily job repairs it.
    ctx.log.warn('directory_update_failed', { error: err && err.name ? err.name : 'Error' });
  }
}

/**
 * How much of the account's monthly save allowance is used, so the page can
 * warn before saves start to answer 429. Null when the meter cannot be read.
 */
async function saveAllowance(ctx, userId) {
  if (!ctx.usage || typeof ctx.usage.getAccountWrites !== 'function') return null;
  try {
    const principal = 'u:' + userId;
    const limit = writeAllowanceFor(principal, ctx.config && ctx.config.maxUsers);
    const used = Math.min(await ctx.usage.getAccountWrites(monthOf(ctx.now), principal), limit);
    return { used, limit, retryAfter: secondsToMonthEnd(ctx.now) };
  } catch {
    return null;
  }
}

async function getMe(ctx) {
  const { user, session } = ctx.auth;
  const items = await readActivity(ctx, user.id);
  return {
    // Opaque account id: the page uses it only to keep each account's device data apart.
    id: user.id,
    email: user.email,
    name: user.name,
    perms: { ...user.perms },
    passwordChangedAt: user.passwordChangedAt,
    sessions: user.sessions.slice(0, LIMITS.recentSessionsShown).map((s) => ({
      device: s.device, at: s.at, current: s.sid === session.sid
    })),
    activityUnread: unreadCount(items, user.activitySeenAt),
    lang: user.lang,
    // Which sender sends this account's emails; no address or secret.
    mailSender: { mode: user.mail.mode, failedAt: user.mail.own ? user.mail.own.failedAt : null },
    saveAllowance: await saveAllowance(ctx, user.id)
  };
}

/**
 * Changes the name and/or the language. Nothing is written when both are
 * already as stored, so picking the same language again costs no write.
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
  const saved = await updateSelf(ctx, (user) => {
    const next = { ...user };
    if (hasName) next.name = name;
    if (hasLang) next.lang = lang;
    return next.name === user.name && next.lang === user.lang ? undefined : next;
  });
  if (saved.changed && hasName) await refreshDirectory(ctx, saved.user);
  return hasLang ? { ok: true, name: saved.user.name, lang: saved.user.lang } : { ok: true, name: saved.user.name };
}

async function putPermissions(ctx) {
  const { editPositions, photo } = ctx.body;
  if (!isBool(editPositions)) invalidInput('editPositions');
  if (!isBool(photo)) invalidInput('photo');
  const saved = await updateSelf(ctx, (user) => {
    if (user.perms.editPositions === editPositions && user.perms.photo === photo) return undefined;
    return { ...user, perms: { editPositions, photo } };
  });
  if (saved.changed) await refreshDirectory(ctx, saved.user);
  return { ok: true, perms: { ...saved.user.perms } };
}

function passwordInput(value, field) {
  if (typeof value !== 'string' || value.length > MAX_PASSWORD_INPUT) invalidInput(field);
  return value;
}

async function passwordStart(ctx) {
  const now = ctx.now;
  const { user, etag } = ctx.auth;
  const currentPassword = passwordInput(ctx.body.currentPassword, 'currentPassword');
  const newPassword = passwordInput(ctx.body.newPassword, 'newPassword');
  assertNotLocked(user, now);
  if (!user.passwordHash || !(await ctx.passwords.verifyPassword(currentPassword, user.passwordHash))) {
    const state = await recordUserFailure(ctx, { user, etag }, now);
    if (state.blocked) throw new HttpError(429, state.blocked, { retryAfter: state.retryAfter });
    throw new HttpError(401, 'bad_password');
  }
  const policy = checkPassword(newPassword, user.email);
  if (!policy.ok) throw new HttpError(400, 'weak_password', { rules: policy.rules });
  // The new password is hashed now and kept, encrypted, with the code until
  // the code is confirmed.
  const pendingHash = await ctx.passwords.hashPassword(newPassword);
  const flowId = newId();
  await sendCode(ctx, user, 'pwchange', flowId, now, { pendingHash });
  const masked = maskEmail(user.email);
  startFlow(ctx, ctx.res, { flow: 'pwchange', uid: user.id, em: masked, flowId }, now);
  return codeSentBody({ masked });
}

async function passwordConfirm(ctx) {
  const now = ctx.now;
  const { user, etag } = ctx.auth;
  const flow = readFlowOrFail(ctx, ctx.req, ['pwchange'], now);
  if (flow.uid !== user.id) throw new HttpError(410, 'flow_expired');
  if (!isOtpCode(ctx.body.code)) invalidInput('code');
  const pendingHash = await checkFlowCode(ctx, { user, etag }, flow, ctx.body.code, now);
  if (!pendingHash) throw new HttpError(410, 'code_expired');
  const nowIso = new Date(now).toISOString();
  // Bumping the version signs out every other device; this one gets a new
  // session in the same write.
  const saved = await signInOnDevice(ctx, ctx.req, ctx.res, user.id, now, {
    bump: true,
    apply: (u) => ({ ...u, passwordHash: pendingHash, passwordChangedAt: nowIso })
  });
  clearFlow(ctx, ctx.res);
  await sendQuietlyToUser(ctx, saved, 'password_changed', {}, mailLang(ctx, saved.lang, { self: true }));
  return { ok: true };
}

async function logoutAll(ctx) {
  await updateSelf(ctx, (user) => ({ ...user, sessionVersion: user.sessionVersion + 1, sessions: [] }));
  ctx.sessions.clear(ctx.res, 'session');
  return { ok: true };
}

async function getActivity(ctx) {
  const { user } = ctx.auth;
  const items = await readActivity(ctx, user.id);
  return { items, unread: unreadCount(items, user.activitySeenAt) };
}

async function activitySeen(ctx) {
  const { user } = ctx.auth;
  const items = await readActivity(ctx, user.id);
  // Nothing new: skip the write.
  if (unreadCount(items, user.activitySeenAt) === 0) return { ok: true };
  const nowIso = new Date(ctx.now).toISOString();
  await updateSelf(ctx, (u) => ({ ...u, activitySeenAt: nowIso }));
  return { ok: true };
}

/**
 * Deletes the signed-in user's account and everything stored for it. The
 * body must be { confirm: 'DELETE', password }: the current password is
 * re-entered so a left-open session cannot wipe the account, and a wrong
 * password counts towards the account lockout. The audit event keeps no
 * email address; the goodbye email is best effort.
 */
async function deleteMe(ctx) {
  const now = ctx.now;
  const { user, etag } = ctx.auth;
  if (ctx.body.confirm !== 'DELETE') invalidInput('confirm');
  const password = passwordInput(ctx.body.password, 'password');
  assertNotLocked(user, now);
  if (!user.passwordHash || !(await ctx.passwords.verifyPassword(password, user.passwordHash))) {
    const state = await recordUserFailure(ctx, { user, etag }, now);
    if (state.blocked) throw new HttpError(429, state.blocked, { retryAfter: state.retryAfter });
    throw new HttpError(401, 'bad_password');
  }
  await deleteUserData(ctx, user);
  countEvent(ctx, 'dl');
  ctx.sessions.clear(ctx.res, 'session');
  try {
    await audit.append(ctx, { action: 'user.deleted_self', actor: 'user', userId: user.id, userEmail: null, detail: 'Account deleted by its owner' });
  } catch (err) {
    // The account is already gone; a missing audit line must not undo that.
    ctx.log.warn('audit_failed', { uid: user.id, error: err && err.name ? err.name : 'Error' });
  }
  // The record read before the deletion still names the account's sender.
  await sendQuietlyToUser(ctx, user, 'account_deleted', {}, mailLang(ctx, user.lang, { self: true }));
  return { ok: true };
}

/**
 * Registers the /me routes (SPEC 9.3). All need a user session.
 * @param {{ add: Function }} router
 */
export function registerRoutes(router) {
  const USER = { auth: 'user' };
  // Reads are limited per account; every route that writes is limited per
  // account too. Profile changes that are not needed for security (name,
  // permissions, "seen") also stop at the content share of the monthly
  // write budget; sign out everywhere and deletion always stay available.
  const READ = { ...USER, userRateGroup: 'reads' };
  const WRITE = { ...USER, userRateGroup: 'writes' };
  const PROFILE = { ...WRITE, writeBudget: 'content' };
  router.add('GET', '/me', getMe, READ);
  router.add('PATCH', '/me', patchMe, { ...PROFILE, fields: ['name', 'lang'] });
  router.add('PUT', '/me/permissions', putPermissions, { ...PROFILE, fields: ['editPositions', 'photo'] });
  router.add('POST', '/me/password/start', passwordStart, { ...WRITE, rateGroup: 'auth', fields: ['currentPassword', 'newPassword'] });
  router.add('POST', '/me/password/confirm', passwordConfirm, { ...WRITE, rateGroup: 'auth', fields: ['code'] });
  router.add('POST', '/me/logout-all', logoutAll, { ...WRITE, fields: [] });
  router.add('GET', '/me/activity', getActivity, READ);
  router.add('POST', '/me/activity/seen', activitySeen, { ...PROFILE, fields: [] });
  router.add('POST', '/me/delete', deleteMe, { ...WRITE, rateGroup: 'auth', fields: ['confirm', 'password'] });
}
