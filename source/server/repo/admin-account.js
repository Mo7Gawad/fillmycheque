/*
 * fillmycheque - super admin record (admin/account.enc)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { normaliseLang } from '../../public/js/shared/langs.js';
import { newLock } from '../auth/lockout.js';
import { isId, newId } from '../crypto/ids.js';
import { HttpError } from '../http/respond.js';
import { PreconditionFailedError } from '../storage/store.js';
import { cleanMail } from './mail-sender.js';

/** Storage path of the single admin record. */
export const ADMIN_ACCOUNT_PATH = 'admin/account.enc';

/** Name shown until the admin sets one on the profile page. */
export const DEFAULT_ADMIN_NAME = 'Site owner';

const LOCK_KEYS = Object.keys(newLock());
const BASE32_RE = /^[A-Z2-7]{16,128}$/;
const MAC_RE = /^[0-9a-f]{64}$/;

function isoOrNull(value) {
  return typeof value === 'string' && value ? value : null;
}

function step(value) {
  return Number.isInteger(value) && value >= 0 ? value : 0;
}

function cleanLock(lock) {
  const out = newLock();
  if (lock && typeof lock === 'object') {
    for (const key of LOCK_KEYS) {
      const value = lock[key];
      if (key === 'fails' || key === 'dayFails') out[key] = Number.isInteger(value) && value >= 0 ? value : 0;
      else out[key] = isoOrNull(value);
    }
  }
  return out;
}

function cleanTotp(totp) {
  const t = totp && typeof totp === 'object' ? totp : {};
  return {
    status: t.status === 'active' ? 'active' : 'pending',
    secret: typeof t.secret === 'string' && BASE32_RE.test(t.secret) ? t.secret : '',
    since: isoOrNull(t.since),
    lastUsedStep: step(t.lastUsedStep)
  };
}

function cleanPending(pending) {
  if (!pending || typeof pending !== 'object') return null;
  if (typeof pending.secret !== 'string' || !BASE32_RE.test(pending.secret)) return null;
  return { secret: pending.secret, createdAt: isoOrNull(pending.createdAt) };
}

function cleanRecovery(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter((r) => r && typeof r.mac === 'string' && MAC_RE.test(r.mac))
    .map((r) => ({ mac: r.mac, usedAt: isoOrNull(r.usedAt) }));
}

/**
 * Normalises the support context kept with an admin session entry:
 * `{ uid, id, notified }` while support mode is open for user `uid`, else
 * null. The server copy is what counts; the cookie only names it, so an
 * older copy of the cookie cannot reopen a support session that ended.
 * @param {unknown} sup
 * @returns {{ uid: string, id: string, notified: boolean }|null}
 */
export function cleanSupport(sup) {
  if (!sup || typeof sup !== 'object' || !isId(sup.uid) || !isId(sup.id)) return null;
  return { uid: sup.uid, id: sup.id, notified: sup.notified === true };
}

function cleanSessions(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter((s) => s && isId(s.sid) && typeof s.at === 'string')
    .map((s) => ({
      sid: s.sid,
      at: s.at,
      device: typeof s.device === 'string' ? s.device : 'Unknown device',
      sup: cleanSupport(s.sup)
    }));
}

/**
 * Returns the support context stored with one admin session, or null.
 * @param {object} account normalised admin record
 * @param {string} sid session id
 * @returns {{ uid: string, id: string, notified: boolean }|null}
 */
export function supportOf(account, sid) {
  const list = account && Array.isArray(account.sessions) ? account.sessions : [];
  const entry = list.find((s) => s.sid === sid);
  return entry ? cleanSupport(entry.sup) : null;
}

/**
 * Sets (or clears, with null) the support context of one admin session
 * in a conditional write. Throws 401 signed_out when that session is no
 * longer listed.
 * @param {{ secureStore: object }} ctx
 * @param {string} sid
 * @param {{ uid: string, id: string, notified?: boolean }|null} sup
 * @param {{ from?: { account: object, etag: string } }} [opts]
 * @returns {Promise<{ account: object, etag: string, changed: boolean }|null>}
 */
export function setSupport(ctx, sid, sup, opts = {}) {
  const next = cleanSupport(sup);
  return update(ctx, (a) => {
    const entry = a.sessions.find((s) => s.sid === sid);
    if (!entry) throw new HttpError(401, 'signed_out');
    if (JSON.stringify(cleanSupport(entry.sup)) === JSON.stringify(next)) return undefined;
    entry.sup = next;
    return a;
  }, opts.from ? { from: opts.from } : {});
}

/**
 * Ends every support session that points at a user (for example when the
 * user is removed or blocked). Skips the write when there is none.
 * @param {{ secureStore: object }} ctx
 * @param {string} userId
 * @returns {Promise<void>}
 */
export async function dropSupportFor(ctx, userId) {
  await update(ctx, (a) => {
    let changed = false;
    for (const entry of a.sessions) {
      if (entry.sup && entry.sup.uid === userId) {
        entry.sup = null;
        changed = true;
      }
    }
    return changed ? a : undefined;
  });
}

/**
 * Normalises an admin record to the fields of SPEC 6.3.10. Unknown fields
 * are dropped so nothing unexpected is ever stored.
 * @param {object} account
 * @returns {object}
 */
export function normaliseAccount(account) {
  const a = account && typeof account === 'object' ? account : {};
  return {
    v: 1,
    email: String(a.email || ''),
    name: typeof a.name === 'string' && a.name ? a.name : DEFAULT_ADMIN_NAME,
    passwordHash: typeof a.passwordHash === 'string' && a.passwordHash ? a.passwordHash : null,
    passwordChangedAt: isoOrNull(a.passwordChangedAt),
    totp: cleanTotp(a.totp),
    totpPending: cleanPending(a.totpPending),
    recovery: cleanRecovery(a.recovery),
    sessionVersion: Number.isInteger(a.sessionVersion) && a.sessionVersion > 0 ? a.sessionVersion : 1,
    sessions: cleanSessions(a.sessions),
    lock: cleanLock(a.lock),
    createdAt: isoOrNull(a.createdAt),
    // Owner id of the admin's own templates and photos (SPEC 9.8).
    workspaceId: isId(a.workspaceId) ? a.workspaceId : null,
    // Language of the console and of the admin's emails; null means English.
    // Earlier codes (ar-AE, ar-EG) read as ar; the next write stores ar.
    lang: normaliseLang(a.lang),
    // Which sender sends the admin's emails (SPEC 6.3.10, 9.12).
    mail: cleanMail(a.mail)
  };
}

/**
 * Tells whether a record is a fully set up admin (authenticator confirmed).
 * @param {object|null|undefined} account
 * @returns {boolean}
 */
export function isActive(account) {
  return Boolean(account && account.totp && account.totp.status === 'active' && account.totp.secret);
}

/**
 * Reads the admin record fresh from the store.
 * @param {{ secureStore: object }} ctx
 * @returns {Promise<{ account: object, etag: string }|null>} null when no admin exists yet
 */
export async function get(ctx) {
  const record = await ctx.secureStore.getJson(ADMIN_ACCOUNT_PATH);
  if (!record || !record.value) return null;
  return { account: normaliseAccount(record.value), etag: record.etag };
}

/**
 * Creates the admin record (create-only write). Fails with
 * PreconditionFailedError when a record already exists.
 * @param {{ secureStore: object }} ctx
 * @param {object} account
 * @returns {Promise<{ account: object, etag: string }>}
 */
export async function create(ctx, account) {
  const clean = normaliseAccount(account);
  const { etag } = await ctx.secureStore.putJson(ADMIN_ACCOUNT_PATH, clean, { createOnly: true });
  return { account: clean, etag };
}

/**
 * Read-modify-write of the admin record with optimistic concurrency.
 *
 * `mutate(account)` receives a copy of the current record and returns the
 * new record, or undefined to skip the write. It can run more than once
 * when the record changed in between, so it must not have side effects.
 * A known record may be passed as `from` to save the first read. With
 * `retries: 0` a concurrent change throws PreconditionFailedError instead of
 * re-reading, which callers use when the change must apply to exactly the
 * state they checked (for example a one-time code).
 *
 * @param {{ secureStore: object }} ctx
 * @param {(account: object) => object|undefined} mutate
 * @param {{ from?: { account: object, etag: string }, retries?: number }} [opts]
 * @returns {Promise<{ account: object, etag: string, changed: boolean }|null>} null when no admin exists
 */
export async function update(ctx, mutate, opts = {}) {
  const retries = opts.retries === undefined ? 3 : opts.retries;
  let current = opts.from || null;
  for (let attempt = 0; ; attempt++) {
    if (!current) current = await get(ctx);
    if (!current) return null;
    const next = mutate(structuredClone(current.account));
    if (next === undefined) return { account: current.account, etag: current.etag, changed: false };
    const clean = normaliseAccount(next);
    try {
      const { etag } = await ctx.secureStore.putJson(ADMIN_ACCOUNT_PATH, clean, { ifMatch: current.etag });
      return { account: clean, etag, changed: true };
    } catch (err) {
      if (!(err instanceof PreconditionFailedError) || attempt >= retries) throw err;
      current = null;
    }
  }
}

/**
 * Replaces a record that is known by its ETag (one conditional write, no
 * retry). Used to restart a first setup that was never confirmed.
 * @param {{ secureStore: object }} ctx
 * @param {object} account
 * @param {string} etag
 * @returns {Promise<{ account: object, etag: string }>}
 */
export async function replace(ctx, account, etag) {
  const clean = normaliseAccount(account);
  const out = await ctx.secureStore.putJson(ADMIN_ACCOUNT_PATH, clean, { ifMatch: etag });
  return { account: clean, etag: out.etag };
}

/**
 * Returns the owner id of the admin's own workspace (templates/<id>/ and
 * photos/<id>/), creating it on first use with one conditional write. When
 * two requests race, the id written first wins and both return it. The id
 * never has a user file, so it can never pass the user guard.
 * @param {{ secureStore: object }} ctx
 * @param {{ account: object, etag: string }} found admin record just read
 * @returns {Promise<{ workspaceId: string, account: object, etag: string }>}
 */
export async function ensureWorkspaceId(ctx, found) {
  if (found.account.workspaceId) return { workspaceId: found.account.workspaceId, account: found.account, etag: found.etag };
  const out = await update(ctx, (a) => (a.workspaceId ? undefined : { ...a, workspaceId: newId() }), { from: found });
  if (!out || !out.account.workspaceId) throw new HttpError(401, 'signed_out');
  return { workspaceId: out.account.workspaceId, account: out.account, etag: out.etag };
}
