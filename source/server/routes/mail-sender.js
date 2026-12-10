/*
 * fillmycheque - the own email sender set-up (/api/me/mail-sender, /api/admin/users/:id/mail-sender, /api/admin/me/mail-sender)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { randomBytes } from 'node:crypto';
import { LIMITS } from '../../public/js/shared/limits.js';
import { auditQuietly } from '../auth/admin-factors.js';
import { assertNotLocked, recordUserFailure } from '../auth/user-account.js';
import { isOtpCode, newOtpCode } from '../crypto/codes.js';
import { newId } from '../crypto/ids.js';
import { hmacHex, safeEqualHex } from '../crypto/mac.js';
import { invalidInput } from '../http/guards.js';
import { HttpError } from '../http/respond.js';
import { mailLang } from '../mail/lang.js';
import { MailUnavailableError } from '../mail/relay-client.js';
import { ownClient, senderFailReason, userRelayScript } from '../mail/user-mail.js';
import * as activity from '../repo/activity.js';
import * as adminAccount from '../repo/admin-account.js';
import * as audit from '../repo/audit.js';
import * as directory from '../repo/directory.js';
import {
  assertCanTest, issueTest, resetMail, senderView, setUrl, startSetup, testMacInput, verifyTest
} from '../repo/mail-sender.js';
import { getUser, updateUser } from '../repo/users.js';
import { validRelayUrl } from '../validate.js';

// Three kinds of account use the same seven routes (SPEC 9.12): the
// signed-in user ('self'), a user as seen by the admin ('user'), and the
// admin's own account ('admin'). A "subject" hides the difference: who the
// emails go to, the key the test code is bound to, how the record is
// written, and what is recorded after a change.

// Same bound as the other password checks of a signed-in user (routes/me.js).
const MAX_PASSWORD_INPUT = 1024;

function errName(err) {
  return err && err.name ? err.name : 'Error';
}

async function refreshDirectory(ctx, user) {
  try {
    await directory.upsertEntry(ctx, directory.entryFromUser(user));
  } catch (err) {
    // The directory is a cache; the daily job repairs it.
    ctx.log.warn('directory_update_failed', { error: errName(err) });
  }
}

async function auditSelf(ctx, event) {
  try {
    await audit.append(ctx, { actor: 'user', ...event });
  } catch (err) {
    ctx.log.warn('audit_write_failed', { error: errName(err) });
  }
}

async function activityQuietly(ctx, userId, item) {
  try {
    await activity.append(ctx, userId, item);
  } catch (err) {
    ctx.log.warn('activity_failed', { uid: userId, error: errName(err) });
  }
}

/** The signed-in user. The session is checked again inside each write. */
function selfSubject(ctx) {
  const { user, etag, session } = ctx.auth;
  let latest = user;
  return {
    key: user.id,
    email: user.email,
    lang: mailLang(ctx, user.lang, { self: true }),
    by: 'user',
    mail: user.mail,
    // A session alone cannot change where the account's codes go: the
    // current password is typed again, as for deleting the account, and a
    // wrong one counts towards the lockout.
    async stepUp() {
      const password = ctx.body.password;
      if (typeof password !== 'string' || !password || password.length > MAX_PASSWORD_INPUT) invalidInput('password');
      assertNotLocked(user, ctx.now);
      if (!user.passwordHash || !(await ctx.passwords.verifyPassword(password, user.passwordHash))) {
        const state = await recordUserFailure(ctx, { user, etag }, ctx.now);
        if (state.blocked) throw new HttpError(429, state.blocked, { retryAfter: state.retryAfter });
        throw new HttpError(401, 'bad_password');
      }
    },
    async update(change) {
      const saved = await updateUser(ctx, user.id, (current) => {
        const valid = current.status === 'active' && current.sessionVersion === session.ver &&
          current.sessions.some((s) => s.sid === session.sid);
        if (!valid) {
          ctx.sessions.clear(ctx.res, 'session');
          throw new HttpError(401, 'signed_out');
        }
        const next = change(current.mail);
        return next === undefined ? undefined : { ...current, mail: next };
      }, { from: { user, etag } });
      if (!saved) throw new HttpError(401, 'signed_out');
      latest = saved.user;
      return saved.user.mail;
    },
    async changed(on) {
      await auditSelf(ctx, {
        action: on ? 'user.mail_sender_on' : 'user.mail_sender_off', userId: user.id, userEmail: user.email,
        detail: on ? 'Own email sender turned on by the user' : 'Switched back to the default sender by the user'
      });
      await refreshDirectory(ctx, latest);
    }
  };
}

/** A user as seen by the admin: active users only; the workspace id is not a user. */
async function userSubject(ctx) {
  const id = ctx.params.id;
  if (ctx.auth.account && ctx.auth.account.workspaceId === id) throw new HttpError(404, 'not_found');
  const found = await getUser(ctx, id);
  if (!found) throw new HttpError(404, 'not_found');
  if (found.user.status !== 'active') throw new HttpError(409, 'invalid_state');
  const { user } = found;
  let latest = user;
  return {
    key: user.id,
    email: user.email,
    lang: mailLang(ctx, user.lang),
    by: 'admin',
    mail: user.mail,
    async update(change) {
      const saved = await updateUser(ctx, id, (current) => {
        if (current.status !== 'active') throw new HttpError(409, 'invalid_state');
        // The address changed meanwhile: the sender being set up is for the old one.
        if (current.email !== user.email) throw new HttpError(409, 'conflict');
        const next = change(current.mail);
        return next === undefined ? undefined : { ...current, mail: next };
      }, { from: found });
      if (!saved) throw new HttpError(404, 'not_found');
      latest = saved.user;
      return saved.user.mail;
    },
    async changed(on) {
      await auditQuietly(ctx, {
        action: on ? 'user.mail_sender_on' : 'user.mail_sender_off', userId: user.id, userEmail: user.email,
        detail: on ? 'Own email sender turned on by the admin' : 'Switched back to the default sender by the admin'
      });
      await activityQuietly(ctx, user.id, {
        action: on ? 'sender.admin_on' : 'sender.admin_off',
        detail: on ? 'Own email sender turned on by the admin' : 'Switched back to the default sender by the admin'
      });
      await refreshDirectory(ctx, latest);
    }
  };
}

/** The admin's own account; its emails go to ADMIN_EMAIL. */
function adminSubject(ctx) {
  const { account, etag } = ctx.auth;
  return {
    key: 'admin',
    email: ctx.config.adminEmail,
    lang: mailLang(ctx, account.lang, { self: true }),
    by: 'admin',
    mail: account.mail,
    async update(change) {
      const saved = await adminAccount.update(ctx, (current) => {
        const next = change(current.mail);
        return next === undefined ? undefined : { ...current, mail: next };
      }, { from: { account, etag } });
      if (!saved) throw new HttpError(401, 'signed_out');
      return saved.account.mail;
    },
    async changed(on) {
      await auditQuietly(ctx, {
        action: on ? 'admin.mail_sender_on' : 'admin.mail_sender_off',
        detail: on ? 'Own email sender turned on' : 'Switched back to the default sender'
      });
    }
  };
}

/** The per-account limit of set-up steps (they may call the account's web app). */
function checkSenderLimit(ctx) {
  if (!ctx.userLimiter || !ctx.principal) return;
  const limited = ctx.userLimiter.check(ctx.principal, 'sender');
  if (!limited.ok) throw new HttpError(429, 'rate_limited', { retryAfter: limited.retryAfter });
}

/**
 * Tells the account holder, through the DEFAULT sender, that an own sender
 * now sends the account's emails, so a sender turned on by someone else
 * cannot stay unnoticed. Best effort: the change is already saved.
 */
async function noticeQuietly(ctx, subject) {
  try {
    await ctx.mail.send('sender_changed', subject.email, {}, subject.lang);
  } catch (err) {
    ctx.log.warn('sender_notice_failed', { error: err && err.reason ? err.reason : errName(err) });
  }
}

function testMac(ctx, key, setupId, code) {
  return hmacHex(ctx.config.keys.otpKey, testMacInput(key, setupId, code));
}

function handlers(subjectOf) {
  return {
    async status(ctx) {
      const subject = await subjectOf(ctx);
      return senderView(subject.mail, subject.email, ctx.now);
    },

    async script(ctx) {
      const subject = await subjectOf(ctx);
      return { code: userRelayScript(subject.email, ctx.config.appOrigin), email: subject.email };
    },

    async secret(ctx) {
      checkSenderLimit(ctx);
      const subject = await subjectOf(ctx);
      // The admin routes already need a fresh authenticator code.
      if (subject.stepUp) await subject.stepUp();
      // 32 random bytes: 43 printable characters, as the relay requires.
      // Shown in this answer only, never again and never logged.
      const fresh = { id: newId(), secret: randomBytes(32).toString('base64url') };
      await subject.update((mail) => startSetup(mail, ctx.now, fresh));
      return { secret: fresh.secret };
    },

    async url(ctx) {
      const url = validRelayUrl(ctx.body.url);
      if (!url) invalidInput('url');
      checkSenderLimit(ctx);
      const subject = await subjectOf(ctx);
      await subject.update((mail) => setUrl(mail, url));
      return { ok: true };
    },

    async test(ctx) {
      checkSenderLimit(ctx);
      const subject = await subjectOf(ctx);
      const target = assertCanTest(subject.mail, ctx.now);
      const code = newOtpCode();
      try {
        await ownClient(ctx, target.url, target.secret).send('sender_test', subject.email, { code }, subject.lang);
      } catch (err) {
        if (!(err instanceof MailUnavailableError)) throw err;
        ctx.log.warn('sender_test_failed', { error: err.reason });
        throw new HttpError(502, 'sender_test_failed', { reason: senderFailReason(err.reason) });
      }
      const mac = testMac(ctx, subject.key, target.id, code);
      await subject.update((mail) => issueTest(mail, ctx.now, target.id, mac));
      return { ok: true, expiresIn: LIMITS.senderTestTtlSeconds };
    },

    async verify(ctx) {
      if (!isOtpCode(ctx.body.code)) invalidInput('code');
      checkSenderLimit(ctx);
      const subject = await subjectOf(ctx);
      let outcome = null;
      await subject.update((mail) => {
        const setupId = mail && mail.setup ? mail.setup.id : '';
        const matches = (mac) => safeEqualHex(testMac(ctx, subject.key, setupId, ctx.body.code), mac);
        outcome = verifyTest(mail, ctx.now, matches, subject.by);
        return outcome.mail;
      });
      if (outcome.result === 'ok') {
        await subject.changed(true);
        await noticeQuietly(ctx, subject);
        return { ok: true, mode: 'own' };
      }
      if (outcome.result === 'bad') throw new HttpError(401, 'bad_code', { triesLeft: outcome.triesLeft });
      throw new HttpError(410, outcome.result === 'expired' ? 'code_expired' : 'code_cancelled');
    },

    async reset(ctx) {
      const scope = ctx.body.scope;
      if (scope !== 'all' && scope !== 'setup') invalidInput('scope');
      const subject = await subjectOf(ctx);
      const before = subject.mail && subject.mail.mode === 'own';
      const mail = await subject.update((current) => resetMail(current, scope));
      if (before && mail.mode === 'default') await subject.changed(false);
      return { ok: true, mode: mail.mode };
    }
  };
}

function register(router, base, subjectOf, auth, secretFields = []) {
  const h = handlers(subjectOf);
  const READ = { auth: auth.read, userRateGroup: 'reads' };
  // Set-up steps: per-account write and set-up limits, and they stop at the
  // content share of the monthly write budget. Switching back to the
  // default sender is never stopped by the budget.
  const STEP = { auth: auth.write, userRateGroup: 'writes', writeBudget: 'content' };
  const RESET = { auth: auth.write, userRateGroup: 'writes' };
  router.add('GET', base, h.status, READ);
  router.add('GET', base + '/script', h.script, READ);
  router.add('POST', base + '/secret', h.secret, { ...STEP, fields: secretFields });
  router.add('POST', base + '/url', h.url, { ...STEP, fields: ['url'] });
  router.add('POST', base + '/test', h.test, { ...STEP, fields: [] });
  router.add('POST', base + '/verify', h.verify, { ...STEP, fields: ['code'] });
  router.add('POST', base + '/reset', h.reset, { ...RESET, fields: ['scope'] });
}

/**
 * Registers the own email sender routes (SPEC 9.12): for the signed-in
 * user, for a user under the admin (reads need an admin session, changes a
 * fresh authenticator code), and for the admin's own account.
 * @param {{ add: Function }} router
 */
export function registerRoutes(router) {
  register(router, '/me/mail-sender', selfSubject, { read: 'user', write: 'user' }, ['password']);
  register(router, '/admin/users/:id/mail-sender', userSubject, { read: 'admin', write: 'adminFresh' });
  register(router, '/admin/me/mail-sender', adminSubject, { read: 'admin', write: 'adminFresh' });
}
