/*
 * fillmycheque - sends an email to an account holder through the sender that account uses
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { lockWritesAllowed } from '../auth/lockout.js';
import * as adminAccount from '../repo/admin-account.js';
import { clearFailure, noteFailure } from '../repo/mail-sender.js';
import { updateUser } from '../repo/users.js';
import { monthOf } from '../storage/usage.js';
import { OwnMailError, senderOf, sendOwn } from './user-mail.js';

/**
 * Templates an account's own sender sends while it is active (SPEC 9.12).
 * Every other email always goes through the default sender: approved,
 * invited, setup_code and email_changed (no own sender can exist yet, or
 * the email change has just reset it), and the security notices
 * password_changed, account_locked and sender_changed, so a sender that is
 * not the holder's cannot hide a credential change or a lockout.
 */
export const OWN_SENDER_TEMPLATES = Object.freeze(new Set([
  'signin_code', 'reset_code', 'pwchange_code', 'support_change',
  'account_deleted', 'cheque_due_soon', 'cheque_due_tomorrow', 'sender_test', 'admin_digest'
]));

function errName(err) {
  return err && err.name ? err.name : 'Error';
}

function relayOpts(opts) {
  return opts && Number.isFinite(opts.timeoutMs) ? { timeoutMs: opts.timeoutMs } : {};
}

async function writesAllowed(ctx) {
  try {
    return lockWritesAllowed(await ctx.usage.getApproxWrites(monthOf(ctx.clock.now())));
  } catch {
    return true;
  }
}

/**
 * Notes (failure) or clears (success after a failure) the state of an own
 * sender on the account. A failure is noted at most once a day; both are
 * best effort and never fail the request.
 */
async function noteOwnState(ctx, target, change) {
  try {
    if (!(await writesAllowed(ctx))) return;
    const apply = (record) => {
      const next = change(record.mail);
      return next === undefined ? undefined : { ...record, mail: next };
    };
    if (target.kind === 'admin') await adminAccount.update(ctx, apply);
    else await updateUser(ctx, target.id, apply);
  } catch (err) {
    ctx.log.warn('sender_note_failed', { error: errName(err) });
  }
}

async function sendThrough(ctx, account, target, template, to, data, lang, opts) {
  const sender = OWN_SENDER_TEMPLATES.has(template) ? senderOf(account) : { kind: 'default' };
  if (sender.kind !== 'own') return ctx.mail.send(template, to, data, lang, relayOpts(opts));
  // The own sender is called directly (not through ctx.mail), so its sends
  // are not counted as default-relay emails in the analytics. No fallback.
  try {
    const out = await sendOwn(ctx, sender, template, to, data, lang, relayOpts(opts));
    if (account.mail.own && account.mail.own.failedAt) await noteOwnState(ctx, target, clearFailure);
    return out;
  } catch (err) {
    if (err instanceof OwnMailError) {
      ctx.log.warn('own_mail_failed', { error: err.reason });
      const now = ctx.clock.now();
      await noteOwnState(ctx, target, (mail) => noteFailure(mail, now, err.reason));
    }
    throw err;
  }
}

/**
 * Sends a templated email to a user through the sender the user's account
 * uses: the user's own sender while it is active (for the templates in
 * OWN_SENDER_TEMPLATES), else the default sender (`ctx.mail`).
 * @param {object} ctx
 * @param {{ id: string, email: string, mail?: object }} user the user record
 * @param {string} template
 * @param {object} data
 * @param {string} lang
 * @param {{ timeoutMs?: number }} [opts] e.g. a shorter relay timeout in the daily job
 * @returns {Promise<{ ok: true, remaining: number|null }>}
 * @throws {import('./relay-client.js').MailUnavailableError} an OwnMailError when the own sender failed
 */
export async function deliverToUser(ctx, user, template, data, lang, opts) {
  return sendThrough(ctx, user, { kind: 'user', id: user.id }, template, user.email, data, lang, opts);
}

/**
 * Sends a templated email to the admin (ADMIN_EMAIL) through the sender
 * the admin uses. `opts.account` is an admin record already read (saves a
 * read); otherwise it is read here.
 * @param {object} ctx
 * @param {string} template
 * @param {object} data
 * @param {string} lang
 * @param {{ timeoutMs?: number, account?: object }} [opts]
 * @returns {Promise<{ ok: true, remaining: number|null }>}
 * @throws {import('./relay-client.js').MailUnavailableError}
 */
export async function deliverToAdmin(ctx, template, data, lang, opts = {}) {
  let account = opts && opts.account ? opts.account : null;
  if (!account && OWN_SENDER_TEMPLATES.has(template)) {
    const found = await adminAccount.get(ctx);
    account = found ? found.account : null;
  }
  return sendThrough(ctx, account, { kind: 'admin' }, template, ctx.config.adminEmail, data, lang, opts);
}
