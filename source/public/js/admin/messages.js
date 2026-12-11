/*
 * fillmycheque - wording of admin console errors (authenticator codes, never email codes)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { LIMITS } from '../shared/limits.js';
import { durationWords, formatDuration, waitWords } from '../lib/format.js';
import { t, tParts } from '../lib/i18n.js';
import { describeError, showStatus } from '../lib/status.js';

const strong = (text) => ({ strong: text });
const message = (kind, key, params) => ({ kind, parts: tParts(key, params) });

/** Shown under every wrong authenticator code. */
export const CLOCK_TIP = 'admin.err.clockTip';

// Dictionary keys of the validation message of each field.
const FIELD_KEYS = {
  email: 'admin.field.email',
  newEmail: 'admin.field.newEmail',
  name: 'admin.field.name',
  code: 'admin.field.code',
  recoveryCode: 'admin.field.recoveryCode',
  token: 'admin.field.token',
  password: 'admin.field.password',
  note: 'admin.field.note',
  fields: 'admin.field.fields',
  nudge: 'admin.field.nudge',
  cheque: 'admin.field.cheque'
};

// Error codes whose wording is one fixed text.
const SIMPLE = {
  bad_password: ['error', 'admin.err.badPassword'],
  setup_closed: ['info', 'admin.err.setupClosed'],
  signed_out: ['warn', 'admin.err.signedOut'],
  stepup_cancelled: ['info', 'admin.err.stepupCancelled'],
  stepup_required: ['warn', 'admin.err.stepupRequired'],
  confirm_mismatch: ['error', 'admin.err.confirmMismatch'],
  email_taken: ['error', 'admin.err.emailTaken'],
  user_limit: ['error', 'admin.err.userLimit'],
  invalid_state: ['warn', 'admin.err.invalidState'],
  not_found: ['warn', 'admin.err.notFound'],
  conflict: ['warn', 'admin.err.conflict'],
  edit_not_allowed: ['error', 'admin.err.editNotAllowed'],
  photo_not_allowed: ['error', 'admin.err.photoNotAllowed'],
  photo_not_online: ['error', 'admin.err.photoNotOnline'],
  support_not_started: ['warn', 'admin.err.supportNotStarted'],
  confirm_required: ['error', 'admin.err.confirmRequired'],
  template_limit: ['error', 'admin.err.templateLimit'],
  name_taken: ['error', 'admin.err.nameTaken'],
  too_large: ['error', 'admin.err.tooLarge'],
  invalid_photo: ['error', 'admin.err.invalidPhoto'],
  weak_password: ['error', 'err.weakPassword'],
  service_paused: ['warn', 'admin.err.servicePaused']
};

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
  if (Object.hasOwn(SIMPLE, e.error || '')) return message(...SIMPLE[e.error]);
  switch (e.error) {
    case 'bad_credentials':
      if (context.flow === 'setup') return message('error', 'admin.err.badCredentials.setup');
      if (context.flow === 'forgot') return message('error', 'admin.err.badCredentials.forgot');
      return message('error', 'err.badCredentials');
    case 'bad_code':
      if (context.flow === 'setup') return message('error', 'admin.err.badCode.setup');
      if (Number.isFinite(e.triesLeft)) {
        return message('error', 'admin.err.badCode.tries', {
          tries: strong(t('err.badCode.triesLeft', { count: e.triesLeft })), tip: t(CLOCK_TIP)
        });
      }
      return message('error', 'admin.err.badCode', { tip: t(CLOCK_TIP) });
    case 'paused':
      return message('error', 'err.paused.signin', { wait: strong(durationWords(wait === undefined ? 900 : wait)) });
    case 'locked':
      return message('error', 'admin.err.locked', { wait: strong(formatDuration(wait === undefined ? 3600 : wait)) });
    case 'flow_expired':
      if (context.flow === 'setup') return message('warn', 'admin.err.flowExpired.setup');
      if (context.flow === 'forgot') return message('warn', 'admin.err.flowExpired.forgot');
      return message('warn', 'admin.err.flowExpired');
    case 'invalid_input':
      return message('error', FIELD_KEYS[e.field] || 'err.invalidInput');
    case 'rate_limited':
      if (e.scope === 'month') {
        return message('warn', 'admin.err.rateLimited.month', { wait: strong(waitWords(wait || 24 * 60 * 60)) });
      }
      // A list that failed to load holds nothing typed, so it does not say so.
      return message('error', context.flow === 'load' ? 'err.rateLimited' : 'admin.err.rateLimited.kept',
        { wait: strong(waitWords(wait || 60)) });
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
  return message('info', 'admin.err.allowanceNear', { share: strong(t('fmt.percent', { n: Math.min(99, Math.floor(share * 100)) })) });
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
