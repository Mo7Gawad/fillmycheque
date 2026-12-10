/*
 * fillmycheque - the user's own email sender: which sender an account uses, and its relay client
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { validEmail } from '../validate.js';
import { MailUnavailableError } from './relay-client.js';
import { FIXED_APP_URL_PLACEHOLDER, FIXED_TO_PLACEHOLDER, USER_RELAY_SOURCE } from './user-relay-source.js';

/**
 * A send through an account's own sender failed. There is no fallback to
 * the default sender; the API answers 503 own_mail_failed.
 */
export class OwnMailError extends MailUnavailableError {
  /** @param {string} [reason] short machine reason, never user data */
  constructor(reason) {
    super(reason);
    this.name = 'OwnMailError';
    this.own = true;
  }
}

/** Short reasons a test send may report back to the page (SPEC 9.12). */
export const SENDER_FAIL_REASONS = Object.freeze([
  'auth', 'not_configured', 'bad_recipient', 'bad_reply', 'http', 'network', 'redirect', 'quota', 'refused'
]);

/**
 * Maps a relay failure reason to one of SENDER_FAIL_REASONS.
 * @param {unknown} reason
 * @returns {string}
 */
export function senderFailReason(reason) {
  if (SENDER_FAIL_REASONS.includes(reason)) return reason;
  if (reason === 'expired' || reason === 'replay') return 'auth';
  if (reason === 'bad_template' || reason === 'bad_data' || reason === 'bad_request') return 'refused';
  return 'refused';
}

/**
 * Which sender sends an account's emails.
 * @param {{ mail?: { mode: string, own: { url: string, secret: string }|null } }|null|undefined} account user or admin record
 * @returns {{ kind: 'default' } | { kind: 'own', url: string, secret: string }}
 */
export function senderOf(account) {
  const mail = account && account.mail;
  if (mail && mail.mode === 'own' && mail.own && mail.own.url && mail.own.secret) {
    return { kind: 'own', url: mail.own.url, secret: mail.own.secret };
  }
  return { kind: 'default' };
}

/**
 * The relay client of an own sender, from the app's factory
 * (`ctx.userRelayFactory`: production uses createRelayClient with
 * redirect 'google'; tests and the dev server use a fake).
 * @param {{ userRelayFactory: (url: string, secret: string) => { send: Function } }} ctx
 * @param {string} url
 * @param {string} secret
 * @returns {{ send: Function }}
 */
export function ownClient(ctx, url, secret) {
  if (typeof ctx.userRelayFactory !== 'function') throw new OwnMailError('not_configured');
  return ctx.userRelayFactory(url, secret);
}

/**
 * Sends through an own sender. Every relay failure becomes an
 * OwnMailError; an invalid request (a bug) is passed on as it is.
 * @param {object} ctx
 * @param {{ url: string, secret: string }} sender
 * @param {string} template
 * @param {string} to
 * @param {object} data
 * @param {string} lang
 * @param {{ timeoutMs?: number }} [opts]
 * @returns {Promise<{ ok: true, remaining: number|null }>}
 */
export async function sendOwn(ctx, sender, template, to, data, lang, opts = {}) {
  try {
    return await ownClient(ctx, sender.url, sender.secret).send(template, to, data, lang, opts);
  } catch (err) {
    if (err instanceof OwnMailError) throw err;
    if (err instanceof MailUnavailableError) throw new OwnMailError(err.reason);
    if (err instanceof TypeError) throw err;
    throw new OwnMailError('network');
  }
}

const APP_URL_RE = /^(https:\/\/[A-Za-z0-9.-]+|http:\/\/localhost)(:\d{1,5})?$/;

function scriptString(value) {
  // JSON text is a valid Apps Script string; "<" is escaped as well, and a
  // line break can never appear (both values are validated first).
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

/**
 * The script a user copies into their own Apps Script project: the relay
 * with its recipient fixed to the account's address and its links fixed
 * to the site's address. It holds no secret.
 * @param {string} email the account's address
 * @param {string} appOrigin APP_ORIGIN
 * @returns {string}
 */
export function userRelayScript(email, appOrigin) {
  const to = validEmail(email);
  if (!to || to !== email || /\s/.test(email) || email.includes('</')) throw new TypeError('Invalid address');
  const origin = String(appOrigin || '').replace(/\/+$/, '');
  if (!APP_URL_RE.test(origin)) throw new TypeError('Invalid site address');
  return USER_RELAY_SOURCE
    .replace(FIXED_TO_PLACEHOLDER, () => scriptString(to))
    .replace(FIXED_APP_URL_PLACEHOLDER, () => scriptString(origin));
}
