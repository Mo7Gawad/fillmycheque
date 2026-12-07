/*
 * fillmycheque - names of the data the app page keeps on this device, and clearing it
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { CUSTOM_WORDS_KEY } from './words.js';

/** localStorage key of the last date, beneficiary and amount (device only, as the offline tool). */
export const LAST_INPUT_KEY = 'fmc.lastInput.v1';
/** localStorage key of the Print the date / beneficiary / amount ticks. */
export const TOGGLES_KEY = 'fmc.printToggles.v1';

// 32-bit FNV-1a over UTF-16 code units, started from the given offset basis.
function fnv1a(text, basis) {
  let hash = basis >>> 0;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/**
 * Short, stable tag of an account id used to keep each account's device
 * data apart in a shared browser profile. It only separates data; it is not
 * a secret and is not used for any access decision.
 * @param {string|null|undefined} userId
 * @returns {string} 16 hex characters, or 'x' when the account is unknown
 */
export function userTag(userId) {
  if (typeof userId !== 'string' || !userId) return 'x';
  const text = 'fmc:' + userId;
  return fnv1a(text, 0x811c9dc5) + fnv1a(text, 0x050c5d1f);
}

/**
 * localStorage key of the template in use for one account.
 * @param {string} tag see userTag
 * @returns {string}
 */
export function activeKey(tag) {
  return 'fmc.' + (tag || 'x') + '.activeTemplate.v1';
}

/**
 * localStorage key of the unsaved positions of one template for one account.
 * @param {string} tag see userTag
 * @param {string} templateId
 * @returns {string}
 */
export function draftKey(tag, templateId) {
  return 'fmc.' + (tag || 'x') + '.draft.' + templateId;
}

/**
 * Removes the cheque details and the edited wording from this device. Used
 * on log out, also when the server cannot be reached, because this data
 * never needs the server to be cleared.
 * @param {Pick<Storage, 'removeItem'>} storage
 */
export function forgetChequeDetails(storage) {
  storage.removeItem(LAST_INPUT_KEY);
  storage.removeItem(CUSTOM_WORDS_KEY);
}

/**
 * Removes the deleted account's own entries from this browser's storage:
 * its template choice and drafts ("fmc.<tag>." keys) and the cheque
 * details and edited wording of the session that deleted it. Other
 * accounts that use this browser keep their data, and the print ticks
 * (a device setting shared by every account) stay.
 * @param {Pick<Storage, 'length'|'key'|'removeItem'>} storage
 * @param {string} tag see userTag; 'x' (unknown account) removes only the cheque details
 * @returns {number} how many account entries were removed (cheque details not counted)
 */
export function clearAccountKeys(storage, tag) {
  forgetChequeDetails(storage);
  if (typeof tag !== 'string' || !/^[0-9a-f]{16}$/.test(tag)) return 0;
  const prefix = 'fmc.' + tag + '.';
  const keys = [];
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (typeof key === 'string' && key.startsWith(prefix)) keys.push(key);
  }
  for (const key of keys) storage.removeItem(key);
  return keys.length;
}
