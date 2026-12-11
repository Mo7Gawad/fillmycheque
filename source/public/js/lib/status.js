/*
 * fillmycheque - status messages: wording for error codes and accessible display
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { LIMITS } from '../shared/limits.js';
import { durationWords, formatDuration, waitWords } from './format.js';
import { t, tParts } from './i18n.js';

/** Icon glyph shown before the words of each kind of message. */
export const STATUS_ICONS = Object.freeze({ ok: '✓', warn: '⚠', error: '✕', info: 'ℹ', neutral: '⦸' });

// Dictionary keys of the validation message of each field.
const FIELD_KEYS = {
  email: 'field.email',
  name: 'field.name',
  note: 'field.note',
  code: 'field.code',
  password: 'field.password'
};

const strong = (text) => ({ strong: text });
const message = (kind, key, params) => ({ kind, parts: tParts(key, params) });

/**
 * Turns an API error into the words shown to people. Parts are strings or
 * `{ strong: text }` for emphasised words; nothing here is HTML.
 * @param {{ error?: string, retryAfter?: number, triesLeft?: number, field?: string }|string} err
 * @param {{ flow?: 'signin'|'setup'|'reset' }} [context]
 * @returns {{ kind: 'ok'|'warn'|'error'|'info'|'neutral', parts: Array<string|{strong: string}> }}
 */
export function describeError(err, context = {}) {
  const e = typeof err === 'string' ? { error: err } : err || {};
  const wait = e.retryAfter;
  const flow = context.flow === 'setup' || context.flow === 'reset';
  switch (e.error) {
    case 'bad_credentials':
      return message('error', 'err.badCredentials');
    case 'bad_code':
      if (Number.isFinite(e.triesLeft)) {
        return message('error', 'err.badCode.tries', { tries: strong(t('err.badCode.triesLeft', { count: e.triesLeft })) });
      }
      return message('error', 'err.badCode');
    case 'code_cancelled':
      return context.flow && context.flow !== 'signin'
        ? message('error', 'err.codeCancelled.flow')
        : message('error', 'err.codeCancelled.signin');
    case 'code_expired':
      return message('warn', 'err.codeExpired');
    case 'paused': {
      const pause = strong(durationWords(wait === undefined ? 900 : wait));
      // Setup and reset are not a sign-in, so their wording leaves it out.
      return flow ? message('error', 'err.paused.flow', { wait: pause }) : message('error', 'err.paused.signin', { wait: pause });
    }
    case 'locked': {
      const lock = strong(formatDuration(wait === undefined ? 3600 : wait));
      return flow ? message('error', 'err.locked.flow', { wait: lock }) : message('error', 'err.locked.signin', { wait: lock });
    }
    case 'too_many_codes':
      return message('error', 'err.tooManyCodes', { wait: strong(formatDuration(wait || 60)) });
    case 'resend_wait':
      return message('info', 'err.resendWait', { wait: strong(formatDuration(wait || 60)) });
    case 'mail_unavailable':
      return message('error', 'err.mailUnavailable');
    case 'own_mail_failed':
      // The account's own email sender (Google Apps Script) did not send it.
      return message('error', 'err.ownMailFailed');
    case 'rate_limited': {
      const save = context.flow === 'save';
      if (e.scope === 'month') {
        return message('warn', save ? 'err.rateLimited.month.save' : 'err.rateLimited.month',
          { wait: strong(waitWords(wait || 24 * 60 * 60)) });
      }
      return message('error', save ? 'err.rateLimited.save' : 'err.rateLimited', { wait: strong(waitWords(wait || 60)) });
    }
    case 'offline':
      return message('neutral', 'err.offline');
    case 'service_paused':
      return message('warn', 'err.servicePaused');
    case 'reload_required':
      return message('warn', 'err.reload_required');
    case 'signed_out':
      return message('warn', 'err.signedOut');
    case 'flow_expired':
      return context.flow === 'signin' ? message('warn', 'err.flowExpired.signin') : message('warn', 'err.flowExpired.flow');
    case 'weak_password':
      return message('error', 'err.weakPassword');
    case 'invalid_input':
      return message('error', FIELD_KEYS[e.field] || 'err.invalidInput');
    case 'not_configured':
      return message('error', 'err.notConfigured');
    default:
      return message('error', 'err.server');
  }
}

/**
 * The notice about the account's monthly save allowance, or null while
 * less than LIMITS.allowanceWarnAt of it is used.
 * @param {{ used: number, limit: number, retryAfter?: number }|null} info
 * @returns {{ kind: 'warn'|'info', parts: Array<string|{strong: string}> }|null}
 */
export function allowanceNotice(info) {
  if (!info || !(info.limit > 0) || !Number.isFinite(info.used)) return null;
  if (info.used >= info.limit) {
    return describeError({ error: 'rate_limited', scope: 'month', retryAfter: info.retryAfter });
  }
  const share = info.used / info.limit;
  if (share < LIMITS.allowanceWarnAt) return null;
  return message('info', 'err.allowanceNear', { share: strong(t('fmt.percent', { n: Math.min(99, Math.floor(share * 100)) })) });
}

/**
 * Plain-text version of describeError (for tests and logs of the page).
 * @param {object|string} err
 * @param {object} [context]
 * @returns {string}
 */
export function errorText(err, context) {
  return describeError(err, context).parts.map((p) => (typeof p === 'string' ? p : p.strong)).join('');
}

function renderParts(parts) {
  const frag = document.createDocumentFragment();
  for (const part of parts) {
    if (part === null || part === undefined) continue;
    if (typeof part === 'string') frag.appendChild(document.createTextNode(part));
    else if (typeof part.nodeType === 'number') frag.appendChild(part);
    else if (typeof part.strong === 'string') {
      const b = document.createElement('strong');
      b.textContent = part.strong;
      frag.appendChild(b);
    }
  }
  return frag;
}

/**
 * Shows one message in a container, replacing what was there. Errors use
 * role="alert" (announced at once); other kinds use role="status".
 * @param {Element} container
 * @param {'ok'|'warn'|'error'|'info'|'neutral'} kind
 * @param {string|Array<string|Node|{strong: string}>} content
 * @returns {HTMLElement} the message element
 */
export function showStatus(container, kind, content) {
  const parts = Array.isArray(content) ? content : [content];
  const msg = document.createElement('div');
  msg.className = 'status status--' + kind;
  // A stable id lets a field point at the message with aria-describedby.
  if (container.id) msg.id = container.id + '-msg';
  msg.setAttribute('role', kind === 'error' ? 'alert' : 'status');
  const icon = document.createElement('span');
  icon.className = 'status__icon';
  icon.setAttribute('aria-hidden', 'true');
  icon.textContent = STATUS_ICONS[kind] || STATUS_ICONS.info;
  const text = document.createElement('span');
  text.className = 'status__text';
  text.appendChild(renderParts(parts));
  msg.append(icon, text);
  while (container.firstChild) container.removeChild(container.firstChild);
  container.appendChild(msg);
  return msg;
}

/**
 * Shows the message for an API error.
 * @param {Element} container
 * @param {object|string} err
 * @param {object} [context] see describeError
 * @returns {HTMLElement}
 */
export function showError(container, err, context) {
  const { kind, parts } = describeError(err, context);
  return showStatus(container, kind, parts);
}

/**
 * Adds or removes one id in a space-separated id list.
 * @param {string|null} list current attribute value
 * @param {string} id
 * @param {boolean} on
 * @returns {string} the new list ('' when empty)
 */
export function toggleIdRef(list, id, on) {
  const ids = String(list || '').split(/\s+/).filter((x) => x && x !== id);
  if (on) ids.push(id);
  return ids.join(' ');
}

/**
 * Removes the invalid mark and the link to its error message from a field.
 * @param {HTMLElement} input
 */
export function clearFieldError(input) {
  input.removeAttribute('aria-invalid');
  const ref = input.dataset.errorRef;
  if (!ref) return;
  delete input.dataset.errorRef;
  const next = toggleIdRef(input.getAttribute('aria-describedby'), ref, false);
  if (next) input.setAttribute('aria-describedby', next);
  else input.removeAttribute('aria-describedby');
}

/**
 * Marks a field invalid and links it to the message that explains why, so a
 * screen reader reads the reason when focus lands on the field. The link is
 * removed as soon as the person edits the field.
 * @param {HTMLElement} input
 * @param {HTMLElement} msg the element returned by showStatus/showError
 */
export function markFieldError(input, msg) {
  clearFieldError(input);
  input.setAttribute('aria-invalid', 'true');
  if (!msg || !msg.id) return;
  input.dataset.errorRef = msg.id;
  input.setAttribute('aria-describedby', toggleIdRef(input.getAttribute('aria-describedby'), msg.id, true));
  input.addEventListener('input', () => clearFieldError(input), { once: true });
}

/**
 * Removes any message from a container.
 * @param {Element} container
 */
export function clearStatus(container) {
  while (container.firstChild) container.removeChild(container.firstChild);
}
