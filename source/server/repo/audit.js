/*
 * fillmycheque - admin audit log (one encrypted file per event under audit/)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { LIMITS } from '../../public/js/shared/limits.js';
import { isId, randomToken } from '../crypto/ids.js';
import { invalidInput } from '../http/guards.js';

const DAY = 24 * 60 * 60 * 1000;
const INV_BASE = 9999999999999;
const PREFIX = 'audit/';
// Bounds the work of one page request: at most this many list calls.
const MAX_LIST_PAGES = 10;
const LIST_PAGE = 1000;
const NAME_RE = /^audit\/(\d{13})_([a-z]{2})_(-|[A-Za-z0-9_-]{22})_([A-Za-z0-9_-]{6})\.enc$/;
const ACTORS = new Set(['admin', 'user', 'system']);

/**
 * Short action codes used in audit file names (SPEC 6.3.9). The code lets
 * the audit page filter by action with `list` alone, without reading files.
 */
export const ACTION_CODES = Object.freeze({
  'admin.setup': 'as',
  'admin.signin': 'an',
  'admin.locked': 'al',
  'admin.recovery_used': 'ru',
  'admin.recovery_regenerated': 'rg',
  'admin.password_changed': 'ap',
  'admin.totp_replaced': 'at',
  'admin.logout_all': 'ao',
  'support.started': 'ss',
  'support.ended': 'se',
  'support.saved_new': 'sn',
  'support.overwrote': 'so',
  'support.viewed_template': 'sv',
  'support.viewed_photo': 'sp',
  'support.replaced_photo': 'sr',
  'user.approved': 'ua',
  'user.rejected': 'ur',
  'user.invited': 'ui',
  'user.blocked': 'ub',
  'user.unblocked': 'uu',
  'user.removed': 'ux',
  'user.email_changed': 'ue',
  'user.deleted_self': 'ud',
  'user.reverted_admin_change': 'uv',
  'user.mail_sender_on': 'mo',
  'user.mail_sender_off': 'mf',
  'admin.mail_sender_on': 'am',
  'admin.mail_sender_off': 'af',
  'system.purge': 'yp',
  'system.digest': 'yd'
});

const ACTION_BY_CODE = Object.freeze(Object.fromEntries(Object.entries(ACTION_CODES).map(([a, c]) => [c, a])));

/**
 * The inverted time used as the first part of the file name, so the newest
 * event sorts first.
 * @param {number} ms
 * @returns {string} 13 digits
 */
export function invertedTime(ms) {
  return String(INV_BASE - Math.floor(ms)).padStart(13, '0');
}

/**
 * Builds the storage path of an audit event.
 * @param {number} ms event time
 * @param {string} action an action from ACTION_CODES
 * @param {string|null} subject target user id, or null
 * @returns {string}
 */
export function auditPath(ms, action, subject) {
  const code = Object.hasOwn(ACTION_CODES, action) ? ACTION_CODES[action] : null;
  if (!code) throw new TypeError('Unknown audit action');
  if (subject !== null && subject !== undefined && !isId(subject)) throw new TypeError('Invalid audit subject');
  return PREFIX + invertedTime(ms) + '_' + code + '_' + (subject || '-') + '_' + randomToken(6) + '.enc';
}

/**
 * Splits an audit path into its parts.
 * @param {string} pathname
 * @returns {{ inv: string, code: string, action: string|null, subject: string|null, rand: string }|null}
 */
export function parseAuditPath(pathname) {
  const m = NAME_RE.exec(String(pathname));
  if (!m) return null;
  return { inv: m[1], code: m[2], action: ACTION_BY_CODE[m[2]] || null, subject: m[3] === '-' ? null : m[3], rand: m[4] };
}

function textOrNull(value, max) {
  return typeof value === 'string' && value ? value.slice(0, max) : null;
}

/**
 * Appends one audit event (one create-only write).
 * Events never contain codes, passwords, cookies or IP addresses.
 * @param {{ secureStore: object, clock: { now(): number } }} ctx
 * @param {{ action: string, actor?: 'admin'|'user'|'system', userId?: string|null, userEmail?: string|null,
 *   templateId?: string|null, templateName?: string|null, detail?: string|null, note?: string|null }} event
 * @returns {Promise<{ pathname: string, event: object }>}
 */
export async function append(ctx, event) {
  const now = ctx.clock.now();
  const userId = isId(event.userId) ? event.userId : null;
  const pathname = auditPath(now, event.action, userId);
  const record = {
    v: 1,
    at: new Date(now).toISOString(),
    actor: ACTORS.has(event.actor) ? event.actor : 'admin',
    action: event.action,
    userId,
    userEmail: textOrNull(event.userEmail, 254),
    templateId: isId(event.templateId) ? event.templateId : null,
    templateName: textOrNull(event.templateName, 60),
    detail: textOrNull(event.detail, 300),
    note: textOrNull(event.note, 200)
  };
  await ctx.secureStore.putJson(pathname, record, { createOnly: true });
  return { pathname, event: record };
}

function encodeCursor(storeCursor, after) {
  return Buffer.from(JSON.stringify({ c: storeCursor || null, a: after || null }), 'utf8').toString('base64url');
}

function decodeCursor(text) {
  if (text === undefined || text === null || text === '') return { c: null, a: null };
  if (typeof text !== 'string' || text.length > 2048 || !/^[A-Za-z0-9_-]+$/.test(text)) return null;
  try {
    const obj = JSON.parse(Buffer.from(text, 'base64url').toString('utf8'));
    if (!obj || typeof obj !== 'object') return null;
    const c = obj.c === null || (typeof obj.c === 'string' && obj.c.length <= 1024) ? obj.c : undefined;
    const a = obj.a === null || (typeof obj.a === 'string' && NAME_RE.test(obj.a)) ? obj.a : undefined;
    if (c === undefined || a === undefined) return null;
    return { c, a };
  } catch {
    return null;
  }
}

/**
 * Lists audit events, newest first, filtered by user, action and age.
 * Filtering uses the file names only; just the files of the returned page
 * are read. Invalid filters answer 400 invalid_input.
 * @param {{ secureStore: object, clock: { now(): number } }} ctx
 * @param {{ user?: string|null, action?: string|null, days?: number, cursor?: string|null, limit?: number }} [query]
 * @returns {Promise<{ items: object[], cursor: string|null }>}
 */
export async function list(ctx, query = {}) {
  const user = query.user || null;
  if (user !== null && !isId(user)) invalidInput('user');
  const action = query.action || null;
  if (action !== null && !Object.hasOwn(ACTION_CODES, action)) invalidInput('action');
  const days = query.days === undefined || query.days === null ? 30 : query.days;
  if (!Number.isInteger(days) || days < 1 || days > 365) invalidInput('days');
  const limit = query.limit === undefined ? LIMITS.auditPageSize : query.limit;
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) invalidInput('limit');
  const start = decodeCursor(query.cursor);
  if (!start) invalidInput('cursor');

  // Events older than the window have a larger inverted time.
  const oldest = invertedTime(ctx.clock.now() - days * DAY);
  const code = action ? ACTION_CODES[action] : null;
  const picked = [];
  let storeCursor = start.c;
  let after = start.a;
  let next = null;

  for (let pages = 0; ; pages++) {
    const page = await ctx.secureStore.list(PREFIX, { cursor: storeCursor || undefined, limit: LIST_PAGE });
    let done = false;
    for (const item of page.items) {
      if (after && item.pathname <= after) continue;
      const parts = parseAuditPath(item.pathname);
      if (!parts) continue;
      if (parts.inv > oldest) {
        done = true;
        break;
      }
      if (code && parts.code !== code) continue;
      if (user && parts.subject !== user) continue;
      picked.push(item.pathname);
      if (picked.length === limit) {
        next = encodeCursor(storeCursor, item.pathname);
        done = true;
        break;
      }
    }
    if (done || !page.hasMore || !page.cursor) break;
    storeCursor = page.cursor;
    after = null;
    if (pages + 1 >= MAX_LIST_PAGES) {
      // Stop scanning here; the next request continues from this point.
      next = encodeCursor(storeCursor, null);
      break;
    }
  }

  const records = await Promise.all(picked.map((p) => ctx.secureStore.getJson(p)));
  const items = [];
  records.forEach((record, i) => {
    // An event purged between the list and the read is skipped.
    if (!record || !record.value) return;
    const e = record.value;
    items.push({
      id: picked[i].slice(PREFIX.length, -'.enc'.length),
      at: e.at,
      actor: e.actor,
      action: e.action,
      userId: e.userId || null,
      userEmail: e.userEmail || null,
      templateId: e.templateId || null,
      templateName: e.templateName || null,
      detail: e.detail || null,
      note: e.note || null
    });
  });
  return { items, cursor: next };
}
