/*
 * fillmycheque - admin user directory cache (meta/directory.enc)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { isId } from '../crypto/ids.js';

export const DIRECTORY_PATH = 'meta/directory.enc';

/**
 * Builds a directory entry (SPEC 6.3.2) from a user record. The template
 * count is kept from an existing entry unless given.
 * @param {object} user user record
 * @param {{ templates?: number }} [extra]
 * @returns {object}
 */
export function entryFromUser(user, extra = {}) {
  const entry = {
    id: user.id,
    email: user.email,
    name: user.name,
    status: user.status,
    approved: Boolean(user.approvedAt),
    note: user.requestNote || '',
    createdAt: user.createdAt || null,
    lastSigninAt: user.lastSigninAt || null,
    perms: { editPositions: user.perms ? user.perms.editPositions !== false : true, photo: Boolean(user.perms && user.perms.photo) },
    // 'own' when the user's own email sender is active, so the admin list
    // can show it without reading user files.
    sender: user.mail && user.mail.mode === 'own' ? 'own' : 'default'
  };
  if (Number.isInteger(extra.templates)) entry.templates = extra.templates;
  return entry;
}

function cleanEntry(entry) {
  const perms = entry.perms && typeof entry.perms === 'object' ? entry.perms : {};
  const status = ['pending', 'active', 'blocked'].includes(entry.status) ? entry.status : 'pending';
  return {
    id: entry.id,
    email: String(entry.email || ''),
    name: String(entry.name || ''),
    status,
    // Older entries have no flag: anyone past pending is taken as approved,
    // which keeps them counted towards MAX_USERS (the safe side).
    approved: typeof entry.approved === 'boolean' ? entry.approved : status !== 'pending',
    note: typeof entry.note === 'string' ? entry.note : '',
    createdAt: typeof entry.createdAt === 'string' ? entry.createdAt : null,
    lastSigninAt: typeof entry.lastSigninAt === 'string' ? entry.lastSigninAt : null,
    templates: Number.isInteger(entry.templates) && entry.templates >= 0 ? entry.templates : 0,
    perms: { editPositions: perms.editPositions !== false, photo: perms.photo === true },
    ...(entry.sender === 'own' ? { sender: 'own' } : {})
  };
}

function cleanDirectory(value) {
  const users = value && Array.isArray(value.users) ? value.users.filter((e) => e && isId(e.id)) : [];
  return { v: 1, users: users.map(cleanEntry) };
}

/**
 * Reads the directory fresh. A missing file gives an empty directory.
 * @param {{ secureStore: object }} ctx
 * @returns {Promise<{ v: 1, users: object[] }>}
 */
export async function get(ctx) {
  const record = await ctx.secureStore.getJson(DIRECTORY_PATH);
  return cleanDirectory(record ? record.value : null);
}

/**
 * Adds or updates one entry (matched by id). Fields not given keep their
 * stored values. Skips the write when nothing changes.
 * @param {{ secureStore: object }} ctx
 * @param {object} entry at least { id }
 * @returns {Promise<void>}
 */
export async function upsertEntry(ctx, entry) {
  if (!entry || !isId(entry.id)) throw new TypeError('Invalid directory entry');
  await ctx.secureStore.updateJson(DIRECTORY_PATH, (current) => {
    const dir = cleanDirectory(current);
    const index = dir.users.findIndex((e) => e.id === entry.id);
    const before = index === -1 ? null : dir.users[index];
    const merged = cleanEntry({ ...(before || {}), ...entry });
    if (before && JSON.stringify(before) === JSON.stringify(merged)) return undefined;
    if (index === -1) dir.users.push(merged);
    else dir.users[index] = merged;
    return dir;
  });
}

/**
 * Removes one entry by user id. Skips the write when it is not there.
 * @param {{ secureStore: object }} ctx
 * @param {string} id
 * @returns {Promise<void>}
 */
export async function removeEntry(ctx, id) {
  await ctx.secureStore.updateJson(DIRECTORY_PATH, (current) => {
    const dir = cleanDirectory(current);
    const users = dir.users.filter((e) => e.id !== id);
    if (users.length === dir.users.length) return undefined;
    return { v: 1, users };
  });
}

/**
 * True for an access request that was blocked before it was ever approved.
 * Such records hold no account and are purged like pending requests.
 * @param {object} entry directory entry
 * @returns {boolean}
 */
export function isBlockedRequest(entry) {
  return entry.status === 'blocked' && entry.approved === false;
}

/**
 * Counts users by status, for the pending cap and MAX_USERS. `total` leaves
 * out blocked requests, so a flood of refused sign-ups never uses up the
 * user slots.
 * @param {{ secureStore: object }} ctx
 * @param {{ v: 1, users: object[] }} [dir] an already-read directory
 * @returns {Promise<{ pending: number, active: number, blocked: number, total: number }>}
 */
export async function counts(ctx, dir) {
  const { users } = dir || await get(ctx);
  return countEntries(users);
}

function countEntries(users) {
  const out = { pending: 0, active: 0, blocked: 0, total: 0 };
  for (const e of users) {
    out[e.status] += 1;
    if (!isBlockedRequest(e)) out.total += 1;
  }
  return out;
}

/**
 * Reserves a place for a new user in one conditional write: the entry is
 * added only while the caps still allow it (`maxPending` pending requests,
 * when given, and `maxUsers` users in total), checked on the directory as
 * it is written. Parallel requests therefore cannot pass the caps. The
 * user file is written after this; callers remove the entry again when
 * that fails.
 * @param {{ secureStore: object }} ctx
 * @param {object} entry full entry (see entryFromUser) with a new id
 * @param {{ maxUsers: number, maxPending?: number }} caps
 * @returns {Promise<boolean>} true when the place was reserved
 */
export async function reserveEntry(ctx, entry, caps) {
  if (!entry || !isId(entry.id)) throw new TypeError('Invalid directory entry');
  let reserved = false;
  await ctx.secureStore.updateJson(DIRECTORY_PATH, (current) => {
    const dir = cleanDirectory(current);
    reserved = false;
    if (dir.users.some((e) => e.id === entry.id)) return undefined;
    const c = countEntries(dir.users);
    if (Number.isFinite(caps.maxPending) && entry.status === 'pending' && c.pending >= caps.maxPending) return undefined;
    if (c.total >= caps.maxUsers) return undefined;
    dir.users.push(cleanEntry(entry));
    reserved = true;
    return dir;
  }, { retries: 5 });
  return reserved;
}

/**
 * Sets the template count shown in the admin list. Skips the write when the
 * entry is missing (the daily job rebuilds it) or the count is unchanged.
 * @param {{ secureStore: object }} ctx
 * @param {string} id user id
 * @param {number} count
 * @returns {Promise<boolean>} true when the directory was written
 */
export async function setTemplateCount(ctx, id, count) {
  if (!isId(id) || !Number.isInteger(count) || count < 0) throw new TypeError('Invalid template count');
  const out = await ctx.secureStore.updateJson(DIRECTORY_PATH, (current) => {
    const dir = cleanDirectory(current);
    const entry = dir.users.find((e) => e.id === id);
    if (!entry || entry.templates === count) return undefined;
    entry.templates = count;
    return dir;
  });
  return out.changed;
}
