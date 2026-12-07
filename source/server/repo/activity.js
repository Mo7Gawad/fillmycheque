/*
 * fillmycheque - per-user activity list (activity/<userId>.enc)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { LIMITS } from '../../public/js/shared/limits.js';
import { isId } from '../crypto/ids.js';

/**
 * Returns the storage path of a user's activity list.
 * @param {string} userId
 * @returns {string}
 */
export function activityPath(userId) {
  if (!isId(userId)) throw new TypeError('Invalid user id');
  return 'activity/' + userId + '.enc';
}

function text(value, max) {
  return typeof value === 'string' ? value.slice(0, max) : null;
}

function isTime(value) {
  return typeof value === 'string' && Number.isFinite(Date.parse(value));
}

/**
 * Normalises one activity item to the fields of SPEC 6.3.8; anything else
 * is dropped, so codes, cookies or cheque text can never be stored or shown.
 * @param {object} item
 * @returns {{ at: string, action: string, templateId: string|null, templateName: string|null,
 *   note: string|null, detail: string|null, revertable: boolean }}
 */
export function cleanItem(item) {
  return {
    at: String(item.at),
    action: text(item.action, 60) || '',
    templateId: isId(item.templateId) ? item.templateId : null,
    templateName: text(item.templateName, LIMITS.templateNameMax),
    note: text(item.note, LIMITS.supportNoteMax),
    detail: text(item.detail, 300),
    revertable: item.revertable === true
  };
}

function cleanList(value) {
  const items = value && Array.isArray(value.items) ? value.items : [];
  return items
    .filter((item) => item && isTime(item.at))
    .map(cleanItem)
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .slice(0, LIMITS.activityMax);
}

/**
 * Reads a user's activity list, newest first. A missing file gives [].
 * @param {{ secureStore: object }} ctx
 * @param {string} userId
 * @returns {Promise<object[]>}
 */
export async function read(ctx, userId) {
  const record = await ctx.secureStore.getJson(activityPath(userId));
  return cleanList(record ? record.value : null);
}

/**
 * Adds an item at the top of the list, keeping the newest 100.
 * `settleTemplate` marks older items of that template as no longer
 * revertable (used after a revert, which removes the kept version).
 * @param {{ secureStore: object, clock: { now(): number } }} ctx
 * @param {string} userId
 * @param {{ at?: string, action: string, templateId?: string|null, templateName?: string|null,
 *   note?: string|null, detail?: string|null, revertable?: boolean }} item
 * @param {{ settleTemplate?: string }} [opts]
 * @returns {Promise<object>} the stored item
 */
export async function append(ctx, userId, item, opts = {}) {
  const entry = cleanItem({ ...item, at: isTime(item.at) ? item.at : new Date(ctx.clock.now()).toISOString() });
  await ctx.secureStore.updateJson(activityPath(userId), (current) => {
    let items = cleanList(current);
    if (opts.settleTemplate) {
      items = items.map((i) => (i.templateId === opts.settleTemplate && i.revertable ? { ...i, revertable: false } : i));
    }
    return { v: 1, items: [entry, ...items].slice(0, LIMITS.activityMax) };
  });
  return entry;
}

/**
 * Deletes a user's activity list (missing is not an error).
 * @param {{ secureStore: object }} ctx
 * @param {string} userId
 * @returns {Promise<void>}
 */
export async function remove(ctx, userId) {
  await ctx.secureStore.delete(activityPath(userId));
}
