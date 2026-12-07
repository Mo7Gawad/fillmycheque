/*
 * fillmycheque - opt-in cheque photos kept online (photos/<userId>/<tplId>.enc)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { LIMITS } from '../../public/js/shared/limits.js';
import { isId } from '../crypto/ids.js';
import { HttpError } from '../http/respond.js';
import { PreconditionFailedError } from '../storage/store.js';
import { validBase64Jpeg } from '../validate.js';
import { getTemplate, photoPath, setPhotoFlag, templatePath } from './templates.js';

export { photoPath };

const BASE64_RE = /^[A-Za-z0-9+/]*={0,2}$/;

/**
 * Checks an uploaded photo. Oversized data answers 413 too_large; anything
 * that is not a strict base64 JPEG (FF D8 FF ... FF D9) answers
 * 400 invalid_photo.
 * @param {unknown} data base64 text
 * @returns {Buffer} the decoded bytes
 */
export function checkPhoto(data) {
  if (typeof data === 'string' && BASE64_RE.test(data)) {
    const padding = data.endsWith('==') ? 2 : data.endsWith('=') ? 1 : 0;
    const decoded = Math.floor((data.length * 3) / 4) - padding;
    if (decoded > LIMITS.photoMaxBytes) throw new HttpError(413, 'too_large');
  }
  const bytes = validBase64Jpeg(data, LIMITS.photoMaxBytes);
  if (!bytes) throw new HttpError(400, 'invalid_photo');
  return bytes;
}

/**
 * Reads a template's online photo.
 * @param {{ secureStore: object }} ctx
 * @param {string} userId
 * @param {string} templateId
 * @returns {Promise<{ mime: 'image/jpeg', data: string }|null>}
 */
export async function get(ctx, userId, templateId) {
  if (!isId(templateId)) return null;
  const record = await ctx.secureStore.getJson(photoPath(userId, templateId));
  const value = record && record.value;
  if (!value || value.mime !== 'image/jpeg' || typeof value.data !== 'string') return null;
  return { mime: 'image/jpeg', data: value.data };
}

/**
 * Stores (or replaces) a template's photo in its own encrypted file and
 * sets `photoOnline` in the template and the index.
 * @param {{ secureStore: object, clock: { now(): number }, log: object }} ctx
 * @param {string} userId
 * @param {string} templateId
 * @param {unknown} base64 JPEG as base64 text (checked here)
 * @param {'user'|'admin'} updatedBy
 * @returns {Promise<{ bytes: number }|null>} null when the template does not exist
 */
export async function put(ctx, userId, templateId, base64, updatedBy) {
  const bytes = checkPhoto(base64);
  if (!(await getTemplate(ctx, userId, templateId))) return null;
  await ctx.secureStore.putJson(photoPath(userId, templateId), {
    v: 1,
    mime: 'image/jpeg',
    data: base64,
    bytes: bytes.length,
    updatedAt: new Date(ctx.clock.now()).toISOString(),
    updatedBy: updatedBy === 'admin' ? 'admin' : 'user'
  });
  if (!(await setPhotoFlag(ctx, userId, templateId, true))) {
    // The template was deleted in between: do not keep an orphan photo.
    await ctx.secureStore.delete(photoPath(userId, templateId));
    return null;
  }
  return { bytes: bytes.length };
}

/**
 * Replaces an online photo only while the template is still the version
 * the caller checked (same etag, `photoOnline` true). Used by support mode,
 * so a user who switches the photo to "this device only" while the admin
 * uploads is never switched back to online.
 *
 * The new photo is written, then the template record is rewritten with
 * ifMatch on the checked etag. If that fails, the template changed in
 * between: the photo file is deleted when the user no longer keeps the
 * photo online, otherwise the earlier photo is put back. Either way the
 * caller gets PreconditionFailedError (409 conflict).
 * @param {{ secureStore: object, clock: { now(): number }, log: object }} ctx
 * @param {string} userId
 * @param {string} templateId
 * @param {unknown} base64 JPEG as base64 text (checked here)
 * @param {string} etag the template etag the caller checked
 * @returns {Promise<{ bytes: number }>}
 */
export async function replaceOnline(ctx, userId, templateId, base64, etag) {
  const bytes = checkPhoto(base64);
  const found = await getTemplate(ctx, userId, templateId);
  if (!found || found.etag !== etag || !found.template.photoOnline) throw new PreconditionFailedError();
  const pathname = photoPath(userId, templateId);
  const before = await ctx.secureStore.getJson(pathname);
  await ctx.secureStore.putJson(pathname, {
    v: 1,
    mime: 'image/jpeg',
    data: base64,
    bytes: bytes.length,
    updatedAt: new Date(ctx.clock.now()).toISOString(),
    updatedBy: 'admin'
  });
  try {
    // Rewriting the unchanged record moves its etag: a later switch to
    // "this device only" is then seen by a write that is already done.
    await ctx.secureStore.putJson(templatePath(userId, templateId), found.template, { ifMatch: etag });
  } catch (err) {
    if (err instanceof PreconditionFailedError) await undoReplace(ctx, userId, templateId, before);
    throw err;
  }
  return { bytes: bytes.length };
}

async function undoReplace(ctx, userId, templateId, before) {
  const pathname = photoPath(userId, templateId);
  try {
    const now = await getTemplate(ctx, userId, templateId);
    if (now && now.template.photoOnline && before) await ctx.secureStore.putJson(pathname, before.value);
    else await ctx.secureStore.delete(pathname);
  } catch (err) {
    ctx.log.warn('photo_undo_failed', { uid: userId, tid: templateId, error: err && err.name ? err.name : 'Error' });
  }
}

/**
 * Deletes a template's online photo (the copy on the user's device is not
 * affected) and clears `photoOnline`. The flag is cleared first, so a
 * support upload running at the same time sees the change and removes its
 * own copy (replaceOnline).
 * @param {{ secureStore: object, log: object }} ctx
 * @param {string} userId
 * @param {string} templateId
 * @returns {Promise<boolean>} false when the template does not exist
 */
export async function remove(ctx, userId, templateId) {
  if (!(await getTemplate(ctx, userId, templateId))) return false;
  await setPhotoFlag(ctx, userId, templateId, false);
  await ctx.secureStore.delete(photoPath(userId, templateId));
  return true;
}
