/*
 * fillmycheque - the cheque records of one owner (cheques/<ownerId>.enc)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { CHEQUE_STATUSES, canTransition, dayMs, normaliseAmount } from '../../public/js/shared/cheques.js';
import { LIMITS } from '../../public/js/shared/limits.js';
import { isId, newId } from '../crypto/ids.js';
import { HttpError } from '../http/respond.js';

/**
 * Path of an owner's records file. The owner is a user id or the admin's
 * workspace id.
 * @param {string} ownerId
 * @returns {string}
 */
export function chequesPath(ownerId) {
  if (!isId(ownerId)) throw new TypeError('Invalid owner id');
  return 'cheques/' + ownerId + '.enc';
}

function isoOrNull(value) {
  return typeof value === 'string' && Number.isFinite(Date.parse(value)) ? value : null;
}

function text(value, max) {
  return typeof value === 'string' ? [...value].slice(0, max).join('') : '';
}

/**
 * Normalises one stored record to the fields of SPEC 6.3.11. Anything else
 * is dropped. Returns null for a record that cannot be used.
 * @param {object} item
 * @returns {object|null}
 */
export function normaliseRecord(item) {
  if (!item || typeof item !== 'object' || !isId(item.id)) return null;
  if (!Number.isFinite(dayMs(item.chequeDate))) return null;
  const amount = normaliseAmount(typeof item.amount === 'string' ? item.amount : '');
  if (!amount) return null;
  const status = CHEQUE_STATUSES.includes(item.status) ? item.status : 'printed';
  const at = item.statusAt && typeof item.statusAt === 'object' ? item.statusAt : {};
  const statusAt = {};
  for (const s of CHEQUE_STATUSES) statusAt[s] = isoOrNull(at[s]);
  return {
    id: item.id,
    rev: Number.isInteger(item.rev) && item.rev > 0 ? item.rev : 1,
    status,
    prev: item.prev === 'printed' || item.prev === 'scheduled' ? item.prev : null,
    chequeDate: item.chequeDate,
    beneficiary: text(item.beneficiary, LIMITS.beneficiaryMax),
    amount,
    words: text(item.words, LIMITS.chequeWordsMax),
    wordsLang: item.wordsLang === 'ar' ? 'ar' : 'en',
    templateName: text(item.templateName, LIMITS.templateNameMax),
    chequeNo: text(item.chequeNo, LIMITS.chequeNoMax),
    note: text(item.note, LIMITS.chequeNoteMax),
    createdAt: isoOrNull(item.createdAt) || new Date(0).toISOString(),
    updatedAt: isoOrNull(item.updatedAt) || new Date(0).toISOString(),
    statusAt
  };
}

function itemsOf(value) {
  const items = value && Array.isArray(value.items) ? value.items : [];
  return items.map(normaliseRecord).filter(Boolean);
}

/**
 * Sorts records by cheque date, then by creation time (oldest first).
 * @param {object[]} items
 * @returns {object[]} a new array
 */
export function sortRecords(items) {
  return [...items].sort((a, b) => (a.chequeDate < b.chequeDate ? -1 : a.chequeDate > b.chequeDate ? 1
    : a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0));
}

/**
 * Reads an owner's records, sorted by cheque date. A missing file gives [].
 * @param {{ secureStore: object }} ctx
 * @param {string} owner
 * @returns {Promise<object[]>}
 */
export async function list(ctx, owner) {
  const record = await ctx.secureStore.getJson(chequesPath(owner));
  return sortRecords(itemsOf(record ? record.value : null));
}

/**
 * Adds a record with status Printed. The input is already validated.
 * Fails with 409 record_limit when the owner has the most records allowed.
 * @param {{ secureStore: object, clock: { now(): number } }} ctx
 * @param {string} owner
 * @param {{ chequeDate: string, beneficiary: string, amount: string, words: string, wordsLang: 'en'|'ar',
 *   templateName: string, chequeNo: string, note: string }} input
 * @returns {Promise<object>} the stored record
 */
export async function create(ctx, owner, input) {
  const now = new Date(ctx.clock.now()).toISOString();
  const item = normaliseRecord({
    ...input,
    id: newId(),
    rev: 1,
    status: 'printed',
    prev: null,
    createdAt: now,
    updatedAt: now,
    statusAt: { printed: now }
  });
  if (!item) throw new TypeError('Invalid record');
  await ctx.secureStore.updateJson(chequesPath(owner), (current) => {
    const items = itemsOf(current);
    if (items.length >= LIMITS.chequeRecordsMax) throw new HttpError(409, 'record_limit', { max: LIMITS.chequeRecordsMax });
    return { v: 1, items: [...items, item] };
  });
  return item;
}

/**
 * Changes the status, number or note of a record. `rev` must be the
 * record's current revision (409 conflict with the current record
 * otherwise). A status must be a step allowed from the current one
 * (400 invalid_input, field status); at most LIMITS.chequeScheduledMax
 * records can be Scheduled (409 scheduled_limit). Nothing is written when
 * nothing changes. The date, beneficiary and amount never change.
 * @param {{ secureStore: object, clock: { now(): number } }} ctx
 * @param {string} owner
 * @param {string} id
 * @param {{ rev: number, status?: string, chequeNo?: string, note?: string }} change
 * @returns {Promise<{ item: object, before: object, items: object[] }|null>} null when there is no such record
 */
export async function update(ctx, owner, id, change) {
  let out = null;
  await ctx.secureStore.updateJson(chequesPath(owner), (current) => {
    out = null;
    const items = itemsOf(current);
    const index = items.findIndex((i) => i.id === id);
    if (index === -1) return undefined;
    const before = items[index];
    if (before.rev !== change.rev) throw new HttpError(409, 'conflict', { current: before });
    const next = { ...before, statusAt: { ...before.statusAt } };
    const now = new Date(ctx.clock.now()).toISOString();
    if (change.status !== undefined && change.status !== before.status) {
      if (!canTransition(before.status, change.status, before.prev)) throw new HttpError(400, 'invalid_input', { field: 'status' });
      if (change.status === 'scheduled') {
        const scheduled = items.filter((i) => i.status === 'scheduled').length;
        if (scheduled >= LIMITS.chequeScheduledMax) {
          throw new HttpError(409, 'scheduled_limit', { max: LIMITS.chequeScheduledMax });
        }
      }
      // Cancelling remembers the status it came from, for the step back.
      next.prev = change.status === 'cancelled' ? before.status : null;
      next.status = change.status;
      next.statusAt[change.status] = now;
    }
    if (change.chequeNo !== undefined) next.chequeNo = change.chequeNo;
    if (change.note !== undefined) next.note = change.note;
    const changed = next.status !== before.status || next.chequeNo !== before.chequeNo || next.note !== before.note;
    if (!changed) {
      out = { item: before, before, items };
      return undefined;
    }
    next.rev = before.rev + 1;
    next.updatedAt = now;
    items[index] = next;
    out = { item: next, before, items };
    return { v: 1, items };
  });
  return out;
}

/**
 * Deletes one record.
 * @param {{ secureStore: object }} ctx
 * @param {string} owner
 * @param {string} id
 * @returns {Promise<boolean>} false when there is no such record
 */
export async function remove(ctx, owner, id) {
  let found = false;
  await ctx.secureStore.updateJson(chequesPath(owner), (current) => {
    const items = itemsOf(current);
    const kept = items.filter((i) => i.id !== id);
    found = kept.length !== items.length;
    return found ? { v: 1, items: kept } : undefined;
  });
  return found;
}

/**
 * Deletes an owner's records file (missing is not an error).
 * @param {{ secureStore: object }} ctx
 * @param {string} owner
 * @returns {Promise<void>}
 */
export async function removeAll(ctx, owner) {
  await ctx.secureStore.delete(chequesPath(owner));
}
