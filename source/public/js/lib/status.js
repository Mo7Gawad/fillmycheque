/*
 * fillmycheque - status messages: wording for error codes and accessible display
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { LIMITS } from '../shared/limits.js';
import { durationWords, formatDuration, waitWords } from './format.js';

/** Icon glyph shown before the words of each kind of message. */
export const STATUS_ICONS = Object.freeze({ ok: '✓', warn: '⚠', error: '✕', info: 'ℹ', neutral: '⦸' });

const FIELD_TEXT = {
  email: 'Enter a valid email address.',
  name: 'Enter your name (up to 60 characters).',
  note: 'The note can be up to 140 characters.',
  code: 'Enter the 6-digit code from the email.',
  password: 'Enter your password.'
};

const strong = (text) => ({ strong: text });

function triesLeftText(n) {
  return n === 1 ? '1 try left' : n + ' tries left';
}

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
  switch (e.error) {
    case 'bad_credentials':
      return { kind: 'error', parts: ['Email or password is wrong.'] };
    case 'bad_code':
      if (Number.isFinite(e.triesLeft)) {
        return { kind: 'error', parts: ["That code didn't work. ", strong(triesLeftText(e.triesLeft)), ' for this code.'] };
      }
      return { kind: 'error', parts: ["That code didn't work. Check the latest email and try again."] };
    case 'code_cancelled':
      return context.flow && context.flow !== 'signin'
        ? { kind: 'error', parts: ['This code is cancelled after too many tries. Send a new code to try again.'] }
        : { kind: 'error', parts: ['This code is cancelled after too many tries. Sign in again to get a new one.'] };
    case 'code_expired':
      return { kind: 'warn', parts: ['This code has expired. Codes last 5 minutes.'] };
    case 'paused': {
      const pause = strong(durationWords(wait === undefined ? 900 : wait));
      // Setup and reset are not a sign-in, so their wording leaves it out.
      return context.flow === 'setup' || context.flow === 'reset'
        ? { kind: 'error', parts: ['Too many wrong attempts. Try again in ', pause, '.'] }
        : { kind: 'error', parts: ['Too many wrong attempts. Sign-in is paused for ', pause, '.'] };
    }
    case 'locked': {
      const lock = strong(formatDuration(wait === undefined ? 3600 : wait));
      const lead = context.flow === 'setup' || context.flow === 'reset'
        ? ['Your account is locked for ', lock]
        : ['Sign-in is locked for ', lock];
      return {
        kind: 'error',
        parts: [...lead, ' after too many wrong attempts. We emailed you a warning.',
          " Wasn't you? The email explains how to change your password."]
      };
    }
    case 'too_many_codes':
      return { kind: 'error', parts: ['Too many codes requested. Try again in ', strong(formatDuration(wait || 60)), '.'] };
    case 'resend_wait':
      return { kind: 'info', parts: ['A code was sent a moment ago. You can get a new one in ', strong(formatDuration(wait || 60)), '.'] };
    case 'mail_unavailable':
      return { kind: 'error', parts: ["We couldn't send the email right now. Try again in a few minutes."] };
    case 'rate_limited': {
      const kept = context.flow === 'save' ? ' Your changes are still here and kept on this device.' : '';
      if (e.scope === 'month') {
        return {
          kind: 'warn',
          parts: ["You've used this month's save allowance for your account. Saving starts again in ",
            strong(waitWords(wait || 24 * 60 * 60)), '. Printing still works.' + kept]
        };
      }
      return { kind: 'error', parts: ['Too many requests in a short time. Please wait ', strong(waitWords(wait || 60)), ' and try again.' + kept] };
    }
    case 'offline':
      return { kind: 'neutral', parts: ["You're offline. Check your connection and try again."] };
    case 'service_paused':
      return {
        kind: 'warn',
        parts: ['Saving is paused until next month (free limit reached). Printing still works and your changes are kept on this device.']
      };
    case 'signed_out':
      return { kind: 'warn', parts: ["You've been signed out. Sign in again to save templates. What you typed is still here."] };
    case 'flow_expired':
      return context.flow === 'signin'
        ? { kind: 'warn', parts: ['Your sign-in timed out. Enter your password again to get a new code.'] }
        : { kind: 'warn', parts: ['This step timed out. Enter your email again to get a new code.'] };
    case 'weak_password':
      return { kind: 'error', parts: ["This password doesn't meet the rules below."] };
    case 'invalid_input':
      return { kind: 'error', parts: [FIELD_TEXT[e.field] || 'Some of the details are not valid. Check them and try again.'] };
    case 'not_configured':
      return { kind: 'error', parts: ['The service is not set up yet. Try again later.'] };
    default:
      return { kind: 'error', parts: ['Something went wrong on our side. Try again in a minute.'] };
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
  return {
    kind: 'info',
    parts: ["You've used ", strong(Math.min(99, Math.floor(share * 100)) + ' %'),
      " of this month's save allowance. Saving stops when it runs out and starts again next month; printing always works."]
  };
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
