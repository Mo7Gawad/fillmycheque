/*
 * fillmycheque - email index (emails/<emailMac>.enc -> user id)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { isId } from '../crypto/ids.js';
import { emailMac } from '../crypto/mac.js';
import { PreconditionFailedError } from '../storage/store.js';

/**
 * Returns the index path for an email. The file name is an HMAC of the
 * normalised email, so no stored path ever contains an address.
 * @param {{ config: { keys: { indexKey: Buffer } } }} ctx
 * @param {string} email
 * @returns {string}
 */
export function emailPath(ctx, email) {
  return 'emails/' + emailMac(ctx.config.keys.indexKey, email) + '.enc';
}

/**
 * Finds the user id registered for an email (one fresh read, no write).
 * @param {{ config: object, secureStore: object }} ctx
 * @param {string} email normalised email
 * @returns {Promise<string|null>}
 */
export async function lookup(ctx, email) {
  const record = await ctx.secureStore.getJson(emailPath(ctx, email));
  const userId = record && record.value ? record.value.userId : null;
  return isId(userId) ? userId : null;
}

/**
 * Registers an email for a user with a create-only write, so two requests
 * can never claim the same address.
 * @param {{ config: object, secureStore: object }} ctx
 * @param {string} email normalised email
 * @param {string} userId
 * @returns {Promise<boolean>} false when the email is already taken
 */
export async function claim(ctx, email, userId) {
  if (!isId(userId)) throw new TypeError('Invalid user id');
  try {
    await ctx.secureStore.putJson(emailPath(ctx, email), { v: 1, userId }, { createOnly: true });
    return true;
  } catch (err) {
    if (err instanceof PreconditionFailedError) return false;
    throw err;
  }
}

/**
 * Removes the index entry for an email, but only while it still points to
 * `userId`. The delete is conditional on the ETag of that read, so an entry
 * that was re-pointed or re-claimed in between is left alone. Missing is
 * not an error.
 * @param {{ config: object, secureStore: object }} ctx
 * @param {string} email normalised email
 * @param {string} userId the account the entry must belong to
 * @returns {Promise<boolean>} true when an entry was removed
 */
export async function release(ctx, email, userId) {
  if (!isId(userId)) throw new TypeError('Invalid user id');
  const pathname = emailPath(ctx, email);
  const record = await ctx.secureStore.getJson(pathname);
  if (!record || !record.value || record.value.userId !== userId) return false;
  try {
    await ctx.secureStore.delete(pathname, { ifMatch: record.etag });
    return true;
  } catch (err) {
    if (err instanceof PreconditionFailedError) return false;
    throw err;
  }
}
