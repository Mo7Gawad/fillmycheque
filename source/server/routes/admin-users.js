/*
 * fillmycheque - admin console: users, approvals, invites, usage meters (/api/admin/users, /api/admin/usage)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { normaliseLang } from '../../public/js/shared/langs.js';
import { LIMITS } from '../../public/js/shared/limits.js';
import { auditQuietly } from '../auth/admin-factors.js';
import { updateAdminCookie } from '../auth/admin-guard.js';
import { sendQuietly } from '../auth/user-account.js';
import { invalidInput } from '../http/guards.js';
import { HttpError } from '../http/respond.js';
import { mailLang } from '../mail/lang.js';
import * as adminAccount from '../repo/admin-account.js';
import { countEvent } from '../repo/analytics.js';
import * as directory from '../repo/directory.js';
import * as emailIndex from '../repo/email-index.js';
import { defaultMail } from '../repo/mail-sender.js';
import { otpPath } from '../repo/otp.js';
import { deleteUserData } from '../repo/user-data.js';
import { buildUser, getUser, updateUser, userPath } from '../repo/users.js';
import { createReservedUser } from './auth.js';
import { PreconditionFailedError } from '../storage/store.js';
import { monthOf } from '../storage/usage.js';
import { validEmail, validName } from '../validate.js';

const STATUSES = ['pending', 'active', 'blocked'];

/**
 * Reads a user fresh, or answers 404 not_found.
 * @param {object} ctx route context
 * @param {string} id user id from the path
 * @returns {Promise<{ user: object, etag: string }>}
 */
export async function loadUser(ctx, id) {
  const found = await getUser(ctx, id);
  if (!found) throw new HttpError(404, 'not_found');
  return found;
}

/**
 * Refreshes a user's entry in the admin directory. The directory is only a
 * cache (the daily job rebuilds it), so a failure is logged and ignored.
 * @param {object} ctx
 * @param {object} user user record
 * @returns {Promise<void>}
 */
export async function refreshDirectory(ctx, user) {
  try {
    await directory.upsertEntry(ctx, directory.entryFromUser(user));
  } catch (err) {
    ctx.log.warn('directory_update_failed', { uid: user.id, error: err && err.name ? err.name : 'Error' });
  }
}

function invalidState() {
  return new HttpError(409, 'invalid_state');
}

/**
 * Moves a user from one status to another in one conditional write. The
 * status is checked again inside the write, so two admin tabs acting at
 * once cannot both succeed. Wrong state answers 409 invalid_state.
 * `from` is one status or a list of allowed ones.
 */
async function transition(ctx, id, from, apply) {
  const allowed = Array.isArray(from) ? from : [from];
  const found = await loadUser(ctx, id);
  if (!allowed.includes(found.user.status)) throw invalidState();
  const saved = await updateUser(ctx, id, (user) => {
    if (!allowed.includes(user.status)) throw invalidState();
    return apply(user);
  }, { from: found });
  if (!saved) throw new HttpError(404, 'not_found');
  await refreshDirectory(ctx, saved.user);
  return saved.user;
}

/**
 * Leaves support mode when the user it points at is removed or blocked: the
 * server copy of every admin session is cleared, and so is this cookie.
 */
async function dropSupportFor(ctx, userId) {
  try {
    await adminAccount.dropSupportFor(ctx, userId);
  } catch (err) {
    // requireSupport also refuses users that are not active.
    ctx.log.warn('support_state_failed', { uid: userId, error: err && err.name ? err.name : 'Error' });
  }
  const sup = ctx.auth.session.sup;
  if (sup && sup.uid === userId) updateAdminCookie(ctx, ctx.res, { sup: null });
}

function byName(a, b) {
  return a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }) || a.email.localeCompare(b.email);
}

function byCreated(a, b) {
  return String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
}

async function listUsers(ctx) {
  const status = ctx.query.get('status') || 'pending';
  if (!STATUSES.includes(status)) invalidInput('status');
  const dir = await directory.get(ctx);
  const items = dir.users.filter((e) => e.status === status);
  // Requests are handled oldest first; accounts are looked up by name.
  items.sort(status === 'pending' ? byCreated : byName);
  return { items, counts: await directory.counts(ctx, dir) };
}

async function usage(ctx) {
  let remaining = null;
  try {
    const quota = await ctx.mail.quota();
    remaining = Number.isFinite(quota.remaining) ? quota.remaining : null;
  } catch {
    // The relay is unreachable: the meter shows "unknown".
    remaining = null;
  }
  const limit = ctx.config.gmailDailyLimit;
  const counts = await directory.counts(ctx);
  return {
    emailsToday: remaining === null ? null : Math.max(0, limit - remaining),
    emailLimit: limit,
    emailsRemaining: remaining,
    blobWritesApprox: await ctx.usage.getApproxWrites(monthOf(ctx.now)),
    blobReadsApprox: await ctx.usage.getApproxReads(monthOf(ctx.now)),
    blobWriteLimit: LIMITS.blobWriteLimit,
    pending: counts.pending
  };
}

function requireEmail(value, field) {
  const email = validEmail(value);
  if (!email) invalidInput(field);
  return email;
}

async function invite(ctx) {
  const email = requireEmail(ctx.body.email, 'email');
  const name = validName(ctx.body.name);
  if (!name) invalidInput('name');
  // Optional: the language of the invitation and of the person's pages.
  // Codes of earlier versions (an open page from before) are taken as ar.
  const given = ctx.body.lang === undefined || ctx.body.lang === null ? null : ctx.body.lang;
  const lang = given === null ? null : normaliseLang(given);
  if (given !== null && !lang) invalidInput('lang');
  if (email === ctx.config.adminEmail || (await emailIndex.lookup(ctx, email))) {
    throw new HttpError(409, 'email_taken');
  }
  const counts = await directory.counts(ctx);
  if (counts.total >= ctx.config.maxUsers) throw new HttpError(409, 'user_limit');

  // The place is reserved against MAX_USERS in one conditional write first.
  const user = buildUser(ctx, { email, name, status: 'active', invited: true, lang });
  if (!(await directory.reserveEntry(ctx, directory.entryFromUser(user, { templates: 0 }), { maxUsers: ctx.config.maxUsers }))) {
    throw new HttpError(409, 'user_limit');
  }
  // The create-only claim settles a race with a request for the same email.
  if (!(await createReservedUser(ctx, user))) throw new HttpError(409, 'email_taken');
  const mailSent = await sendQuietly(ctx, 'invited', email, { name }, mailLang(ctx, lang));
  await auditQuietly(ctx, {
    action: 'user.invited', userId: user.id, userEmail: email,
    detail: mailSent ? 'Invitation sent' : 'Account created; the invitation email could not be sent'
  });
  countEvent(ctx, 'iv');
  return { ok: true, id: user.id, mailSent };
}

async function approve(ctx) {
  const nowIso = new Date(ctx.now).toISOString();
  const user = await transition(ctx, ctx.params.id, 'pending', (u) => ({ ...u, status: 'active', approvedAt: nowIso }));
  // The name was typed by the requester, so it is not put in the email.
  countEvent(ctx, 'ap');
  const mailSent = await sendQuietly(ctx, 'approved', user.email, {}, mailLang(ctx, user.lang));
  await auditQuietly(ctx, {
    action: 'user.approved', userId: user.id, userEmail: user.email,
    detail: 'Fresh authenticator code used' + (mailSent ? '' : '; the approval email could not be sent')
  });
  return { ok: true, mailSent };
}

async function reject(ctx) {
  const found = await loadUser(ctx, ctx.params.id);
  const { user } = found;
  if (user.status !== 'pending') throw invalidState();
  // Conditional on the record just read: an approval in between wins.
  try {
    await ctx.secureStore.delete(userPath(user.id), { ifMatch: found.etag });
  } catch (err) {
    if (err instanceof PreconditionFailedError) throw invalidState();
    throw err;
  }
  await emailIndex.release(ctx, user.email, user.id);
  await ctx.secureStore.delete(otpPath(user.id));
  await directory.removeEntry(ctx, user.id);
  countEvent(ctx, 'rj');
  await auditQuietly(ctx, { action: 'user.rejected', userId: user.id, userEmail: user.email, detail: 'Access request declined' });
  return { ok: true };
}

async function block(ctx) {
  // A new session version and an empty list sign the user out everywhere
  // on their very next request. A pending request can be blocked too, so
  // the same address cannot simply ask again.
  const user = await transition(ctx, ctx.params.id, ['pending', 'active'], (u) => ({
    ...u, status: 'blocked', sessionVersion: u.sessionVersion + 1, sessions: []
  }));
  await dropSupportFor(ctx, user.id);
  await auditQuietly(ctx, { action: 'user.blocked', userId: user.id, userEmail: user.email, detail: 'Signed out everywhere' });
  return { ok: true };
}

async function unblock(ctx) {
  // Someone blocked while still waiting for approval goes back to the
  // pending list rather than straight in.
  const user = await transition(ctx, ctx.params.id, 'blocked', (u) => ({ ...u, status: u.approvedAt ? 'active' : 'pending' }));
  await auditQuietly(ctx, { action: 'user.unblocked', userId: user.id, userEmail: user.email, detail: 'Access restored' });
  return { ok: true, status: user.status };
}

async function remove(ctx) {
  const { user } = await loadUser(ctx, ctx.params.id);
  const typed = typeof ctx.body.confirmEmail === 'string' ? ctx.body.confirmEmail.trim().normalize('NFC').toLowerCase() : '';
  if (!typed || typed !== user.email) throw new HttpError(400, 'confirm_mismatch');
  await deleteUserData(ctx, user);
  countEvent(ctx, 'rm');
  await dropSupportFor(ctx, user.id);
  await auditQuietly(ctx, { action: 'user.removed', userId: user.id, userEmail: user.email, detail: 'Account and all its data deleted' });
  return { ok: true };
}

async function changeEmail(ctx) {
  const newEmail = requireEmail(ctx.body.newEmail, 'newEmail');
  const { user } = await loadUser(ctx, ctx.params.id);
  const oldEmail = user.email;
  if (newEmail === oldEmail) invalidInput('newEmail');
  if (newEmail === ctx.config.adminEmail) throw new HttpError(409, 'email_taken');
  if (!(await emailIndex.claim(ctx, newEmail, user.id))) throw new HttpError(409, 'email_taken');

  let saved;
  try {
    saved = await updateUser(ctx, user.id, (u) => {
      // A change made meanwhile (another tab) wins; this one would leave
      // the email index pointing at the wrong address.
      if (u.email !== oldEmail) throw new HttpError(409, 'conflict');
      // The user's own sender sends only to the old address: back to the default.
      return { ...u, email: newEmail, sessionVersion: u.sessionVersion + 1, sessions: [], mail: defaultMail() };
    });
  } catch (err) {
    await emailIndex.release(ctx, newEmail, user.id);
    throw err;
  }
  if (!saved) {
    await emailIndex.release(ctx, newEmail, user.id);
    throw new HttpError(404, 'not_found');
  }
  await emailIndex.release(ctx, oldEmail, user.id);
  // Codes already sent to the old address must not work any more.
  await ctx.secureStore.delete(otpPath(user.id));
  await refreshDirectory(ctx, saved.user);
  await sendQuietly(ctx, 'email_changed', oldEmail, {}, mailLang(ctx, saved.user.lang));
  await sendQuietly(ctx, 'email_changed', newEmail, {}, mailLang(ctx, saved.user.lang));
  await auditQuietly(ctx, {
    action: 'user.email_changed', userId: user.id, userEmail: newEmail,
    detail: 'Previous address ' + oldEmail + '; signed out everywhere'
  });
  if (user.mail && user.mail.mode === 'own') {
    await auditQuietly(ctx, {
      action: 'user.mail_sender_off', userId: user.id, userEmail: newEmail,
      detail: 'Email address changed; back to the default sender'
    });
  }
  return { ok: true };
}

/**
 * Registers the admin user-management routes (SPEC 9.6). Every route needs
 * an admin session; approve, invite, block, unblock, remove and change email
 * also need an authenticator code from the last 10 minutes (403
 * stepup_required otherwise).
 * @param {{ add: Function }} router
 */
export function registerRoutes(router) {
  const ADMIN = { auth: 'admin' };
  const FRESH = { auth: 'adminFresh' };
  router.add('GET', '/admin/users', listUsers, ADMIN);
  router.add('GET', '/admin/usage', usage, ADMIN);
  router.add('POST', '/admin/users/invite', invite, { ...FRESH, fields: ['email', 'name', 'lang'] });
  router.add('POST', '/admin/users/:id/approve', approve, { ...FRESH, fields: [] });
  router.add('POST', '/admin/users/:id/reject', reject, { ...ADMIN, fields: [] });
  router.add('POST', '/admin/users/:id/block', block, { ...FRESH, fields: [] });
  router.add('POST', '/admin/users/:id/unblock', unblock, { ...FRESH, fields: [] });
  router.add('POST', '/admin/users/:id/remove', remove, { ...FRESH, fields: ['confirmEmail'] });
  router.add('POST', '/admin/users/:id/email', changeEmail, { ...FRESH, fields: ['newEmail'] });
}
