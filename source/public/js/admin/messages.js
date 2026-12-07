/*
 * fillmycheque - wording of admin console errors (authenticator codes, never email codes)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { LIMITS } from '../shared/limits.js';
import { durationWords, formatDuration, waitWords } from '../lib/format.js';
import { describeError, showStatus } from '../lib/status.js';

const strong = (text) => ({ strong: text });

/** Shown under every wrong authenticator code. */
export const CLOCK_TIP = "Tip: check the phone's clock is set automatically.";

const FIELD_TEXT = {
  email: 'Enter a valid email address.',
  newEmail: 'Enter a valid new email address, different from the current one.',
  name: 'Enter a name (up to 60 characters).',
  code: 'Enter the 6-digit code from Microsoft Authenticator.',
  recoveryCode: 'Enter a recovery code in the form XXXX-XXXX.',
  token: 'Enter the setup token.',
  password: 'Enter the password.',
  note: 'The note can be up to 200 characters.',
  fields: 'One of the positions is outside the allowed range.',
  nudge: 'The shift must be between -20 and 20 mm.'
};

function triesText(n) {
  return n === 1 ? '1 try left' : n + ' tries left';
}

/**
 * Turns an admin API error into words. Admin sign-in uses Microsoft
 * Authenticator and recovery codes only, so nothing here talks about email
 * codes or warning emails. Codes that are not admin specific fall back to
 * the shared wording.
 * @param {{ error?: string, retryAfter?: number, triesLeft?: number, field?: string }|string} err
 * @param {{ flow?: 'signin'|'setup'|'forgot'|'stepup'|'load' }} [context] 'load' for a list or view that failed to load
 * @returns {{ kind: 'ok'|'warn'|'error'|'info'|'neutral', parts: Array<string|{strong: string}> }}
 */
export function describeAdminError(err, context = {}) {
  const e = typeof err === 'string' ? { error: err } : err || {};
  const wait = e.retryAfter;
  switch (e.error) {
    case 'bad_credentials':
      if (context.flow === 'setup') return { kind: 'error', parts: ['The setup token or the admin email is wrong.'] };
      if (context.flow === 'forgot') {
        return { kind: 'error', parts: ["Those details didn't work. Check the email, the authenticator code and the recovery code."] };
      }
      return { kind: 'error', parts: ['Email or password is wrong.'] };
    case 'bad_code':
      if (context.flow === 'setup') {
        return { kind: 'error', parts: ["That code didn't work. Check the phone's time is set automatically."] };
      }
      if (Number.isFinite(e.triesLeft)) {
        return { kind: 'error', parts: ["That code didn't work. ", strong(triesText(e.triesLeft)), ' before a 15-minute lock. ', CLOCK_TIP] };
      }
      return { kind: 'error', parts: ["That code didn't work. ", CLOCK_TIP] };
    case 'bad_password':
      return { kind: 'error', parts: ['The current password is wrong.'] };
    case 'paused':
      return { kind: 'error', parts: ['Too many wrong attempts. Sign-in is paused for ', strong(durationWords(wait === undefined ? 900 : wait)), '.'] };
    case 'locked':
      return {
        kind: 'error',
        parts: ['Sign-in is locked for ', strong(formatDuration(wait === undefined ? 3600 : wait)), ' after too many wrong attempts.']
      };
    case 'flow_expired':
      if (context.flow === 'setup') return { kind: 'warn', parts: ['This setup step timed out. Start again from the setup token.'] };
      if (context.flow === 'forgot') return { kind: 'warn', parts: ['This step timed out. Start the password reset again.'] };
      return { kind: 'warn', parts: ['Your sign-in timed out. Enter your password again.'] };
    case 'setup_closed':
      return { kind: 'info', parts: ['Setup is closed. The admin account is already set up.'] };
    case 'signed_out':
      return { kind: 'warn', parts: ["You've been signed out. Sign in again to continue."] };
    case 'stepup_cancelled':
      return { kind: 'info', parts: ['Cancelled. Nothing was changed.'] };
    case 'stepup_required':
      return { kind: 'warn', parts: ['This needs a fresh code from Microsoft Authenticator.'] };
    case 'confirm_mismatch':
      return { kind: 'error', parts: ["The email you typed doesn't match this user's email."] };
    case 'email_taken':
      return { kind: 'error', parts: ['That email address already has an account or a request.'] };
    case 'user_limit':
      return { kind: 'error', parts: ['The user limit is reached. Remove an account before adding another.'] };
    case 'invalid_state':
      return { kind: 'warn', parts: ['This user was changed meanwhile (perhaps in another tab). The list has been refreshed.'] };
    case 'not_found':
      return { kind: 'warn', parts: ['This item no longer exists. The list has been refreshed.'] };
    case 'conflict':
      return { kind: 'warn', parts: ['The user saved this template meanwhile. Reload it to see their version, then make your change again.'] };
    case 'edit_not_allowed':
      return { kind: 'error', parts: ["The user doesn't allow the admin to edit positions and sizes."] };
    case 'photo_not_allowed':
      return { kind: 'error', parts: ["The user doesn't allow the admin to view or replace the cheque photo."] };
    case 'photo_not_online':
      return { kind: 'error', parts: ['The user keeps this photo on their own device only, so there is no account copy to replace.'] };
    case 'support_not_started':
      return { kind: 'warn', parts: ['Support mode has ended. Open the user\'s templates again from Users.'] };
    case 'confirm_required':
      return { kind: 'error', parts: ['Tick "I understand their current version will be replaced" to overwrite.'] };
    case 'template_limit':
      return { kind: 'error', parts: ['The user already has 20 templates. Overwrite one instead of saving a new version.'] };
    case 'name_taken':
      return { kind: 'error', parts: ['The user already has a template with that name.'] };
    case 'too_large':
      return { kind: 'error', parts: ['This photo is too large even after shrinking. Choose another photo.'] };
    case 'invalid_photo':
      return { kind: 'error', parts: ["We couldn't read this photo. Use a JPG or PNG; it will be shrunk to 400 KB."] };
    case 'weak_password':
      return { kind: 'error', parts: ["This password doesn't meet the rules below."] };
    case 'invalid_input':
      return { kind: 'error', parts: [FIELD_TEXT[e.field] || 'Some of the details are not valid. Check them and try again.'] };
    case 'rate_limited':
      if (e.scope === 'month') {
        return {
          kind: 'warn',
          parts: ["Support changes have used the admin's save allowance for this month. They start again in ",
            strong(waitWords(wait || 24 * 60 * 60)), '. Your edits are still in the editor; nothing was changed for the user.']
        };
      }
      // A list that failed to load holds nothing typed, so it does not say so.
      return {
        kind: 'error',
        parts: ['Too many requests in a short time. Please wait ', strong(waitWords(wait || 60)),
          ' and try again.' + (context.flow === 'load' ? '' : ' What you entered is still here.')]
      };
    case 'service_paused':
      return {
        kind: 'warn',
        parts: ['Saving is paused until next month because the monthly storage limit is nearly used. Your edits are still in the editor; nothing was changed for the user.']
      };
    default:
      return describeError(e);
  }
}

/**
 * The notice about the admin's monthly save allowance for support changes,
 * or null while less than LIMITS.allowanceWarnAt of it is used.
 * @param {{ used: number, limit: number, retryAfter?: number }|null} info
 * @returns {{ kind: 'warn'|'info', parts: Array<string|{strong: string}> }|null}
 */
export function adminAllowanceNotice(info) {
  if (!info || !(info.limit > 0) || !Number.isFinite(info.used)) return null;
  if (info.used >= info.limit) return describeAdminError({ error: 'rate_limited', scope: 'month', retryAfter: info.retryAfter });
  const share = info.used / info.limit;
  if (share < LIMITS.allowanceWarnAt) return null;
  return {
    kind: 'info',
    parts: ['Support changes have used ', strong(Math.min(99, Math.floor(share * 100)) + ' %'),
      " of the admin's save allowance for this month. Users' own saves are not affected."]
  };
}

/**
 * Plain text of describeAdminError (tests and simple labels).
 * @param {object|string} err
 * @param {object} [context]
 * @returns {string}
 */
export function adminErrorText(err, context) {
  return describeAdminError(err, context).parts.map((p) => (typeof p === 'string' ? p : p.strong)).join('');
}

/**
 * Shows the message for an admin API error in a container.
 * @param {Element} container
 * @param {object|string} err
 * @param {object} [context]
 * @returns {HTMLElement}
 */
export function showAdminError(container, err, context) {
  const { kind, parts } = describeAdminError(err, context);
  return showStatus(container, kind, parts);
}
