/*
 * fillmycheque - user records (users/<userId>.enc)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { normaliseLang } from '../../public/js/shared/langs.js';
import { newLock } from '../auth/lockout.js';
import { isId, newId } from '../crypto/ids.js';
import { PreconditionFailedError } from '../storage/store.js';
import { cleanMail } from './mail-sender.js';

const STATUSES = new Set(['pending', 'active', 'blocked']);
const LOCK_KEYS = Object.keys(newLock());

/**
 * Returns the storage path of a user record.
 * @param {string} id user id
 * @returns {string}
 */
export function userPath(id) {
  if (!isId(id)) throw new TypeError('Invalid user id');
  return 'users/' + id + '.enc';
}

function isoOrNull(value) {
  return typeof value === 'string' && value ? value : null;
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

function cleanSessions(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter((s) => s && isId(s.sid) && typeof s.at === 'string')
    .map((s) => ({ sid: s.sid, at: s.at, device: typeof s.device === 'string' ? s.device : 'Unknown device' }));
}

/**
 * Normalises a user record to the fields of SPEC 6.3.1. Unknown fields are
 * dropped so nothing unexpected is ever stored.
 * @param {object} user
 * @returns {object}
 */
export function normaliseUser(user) {
  const perms = user.perms && typeof user.perms === 'object' ? user.perms : {};
  return {
    v: 1,
    id: user.id,
    email: String(user.email),
    name: String(user.name),
    status: STATUSES.has(user.status) ? user.status : 'pending',
    requestNote: typeof user.requestNote === 'string' ? user.requestNote : '',
    createdAt: isoOrNull(user.createdAt),
    approvedAt: isoOrNull(user.approvedAt),
    invited: user.invited === true,
    passwordHash: typeof user.passwordHash === 'string' && user.passwordHash ? user.passwordHash : null,
    passwordChangedAt: isoOrNull(user.passwordChangedAt),
    sessionVersion: Number.isInteger(user.sessionVersion) && user.sessionVersion > 0 ? user.sessionVersion : 1,
    sessions: cleanSessions(user.sessions),
    perms: { editPositions: perms.editPositions !== false, photo: perms.photo === true },
    lock: cleanLock(user.lock),
    lastSigninAt: isoOrNull(user.lastSigninAt),
    activitySeenAt: isoOrNull(user.activitySeenAt),
    // Language of the pages and emails; null until one is known (emails then go in English).
    // Earlier codes (ar-AE, ar-EG) read as ar; the next write stores ar.
    lang: normaliseLang(user.lang),
    // Which sender sends this account's emails (SPEC 6.3.1, 9.12).
    mail: cleanMail(user.mail)
  };
}

/**
 * Reads a user record fresh from the store.
 * @param {{ secureStore: object }} ctx
 * @param {string} id
 * @returns {Promise<{ user: object, etag: string }|null>} null when missing or the id is malformed
 */
export async function getUser(ctx, id) {
  if (!isId(id)) return null;
  const record = await ctx.secureStore.getJson(userPath(id));
  if (!record || !record.value || record.value.id !== id) return null;
  return { user: normaliseUser(record.value), etag: record.etag };
}

/**
 * Builds a new user record without storing it. Defaults follow SPEC 6.3.1:
 * no password, session version 1, no sessions, permissions
 * { editPositions: true, photo: false }, a clean lock state.
 * @param {{ clock: { now(): number } }} ctx
 * @param {{ id?: string, email: string, name: string, note?: string, status?: 'pending'|'active'|'blocked', invited?: boolean,
 *   lang?: string|null }} input
 *   id defaults to a fresh random id
 * @returns {object}
 */
export function buildUser(ctx, { id, email, name, note = '', status = 'pending', invited = false, lang = null }) {
  const nowIso = new Date(ctx.clock.now()).toISOString();
  return normaliseUser({
    id: isId(id) ? id : newId(),
    email,
    name,
    status,
    requestNote: note,
    createdAt: nowIso,
    approvedAt: status === 'active' ? nowIso : null,
    invited,
    passwordHash: null,
    passwordChangedAt: null,
    sessionVersion: 1,
    sessions: [],
    perms: { editPositions: true, photo: false },
    lock: newLock(),
    lastSigninAt: null,
    activitySeenAt: null,
    lang
  });
}

/**
 * Creates a new user record (create-only write), built by buildUser().
 * @param {{ secureStore: object, clock: { now(): number } }} ctx
 * @param {{ id?: string, email: string, name: string, note?: string, status?: 'pending'|'active'|'blocked', invited?: boolean }} input
 * @returns {Promise<{ user: object, etag: string }>}
 */
export async function createUser(ctx, input) {
  const user = buildUser(ctx, input);
  const { etag } = await ctx.secureStore.putJson(userPath(user.id), user, { createOnly: true });
  return { user, etag };
}

/**
 * Read-modify-write of a user record with optimistic concurrency.
 *
 * `mutate(user)` receives a copy of the current record and returns the new
 * record, or undefined to skip the write. It can run more than once when
 * another request changed the record in between, so it must not have side
 * effects. A known record and ETag may be passed as `from` to save the first
 * read; a conflict then falls back to fresh reads.
 *
 * @param {{ secureStore: object }} ctx
 * @param {string} id
 * @param {(user: object) => object|undefined} mutate
 * @param {{ from?: { user: object, etag: string }, retries?: number }} [opts]
 * @returns {Promise<{ user: object, etag: string, changed: boolean }|null>} null when the user does not exist
 */
export async function updateUser(ctx, id, mutate, opts = {}) {
  const retries = opts.retries === undefined ? 3 : opts.retries;
  let current = opts.from || null;
  for (let attempt = 0; ; attempt++) {
    if (!current) current = await getUser(ctx, id);
    if (!current) return null;
    const next = mutate(structuredClone(current.user));
    if (next === undefined) return { user: current.user, etag: current.etag, changed: false };
    const clean = normaliseUser({ ...next, id });
    try {
      const { etag } = await ctx.secureStore.putJson(userPath(id), clean, { ifMatch: current.etag });
      return { user: clean, etag, changed: true };
    } catch (err) {
      if (!(err instanceof PreconditionFailedError) || attempt >= retries) throw err;
      current = null;
    }
  }
}

/**
 * Deletes a user record (missing is not an error).
 * @param {{ secureStore: object }} ctx
 * @param {string} id
 * @returns {Promise<void>}
 */
export async function deleteUser(ctx, id) {
  await ctx.secureStore.delete(userPath(id));
}
