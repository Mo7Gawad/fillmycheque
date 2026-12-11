/*
 * fillmycheque - per-user templates (templates/<userId>/...)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { STANDARD_CHEQUE, formatCm, normaliseLayout } from '../../public/js/shared/cheque-geometry.js';
import { LIMITS } from '../../public/js/shared/limits.js';
import { isId, newId } from '../crypto/ids.js';
import { HttpError } from '../http/respond.js';
import { PreconditionFailedError, ServicePausedError, StoreUnavailableError } from '../storage/store.js';
import { validCheque, validFields, validNudge, validTemplateName } from '../validate.js';
import * as directory from './directory.js';

/** Field keys in display order, plus the whole-print nudge. */
export const FIELD_KEYS = Object.freeze(['date', 'payee', 'words1', 'words2', 'figures']);
const CHANGE_KEYS = Object.freeze([...FIELD_KEYS, 'nudge', 'cheque']);
const LABELS = Object.freeze({
  date: 'Date',
  payee: 'Beneficiary',
  words1: 'Amount in words',
  words2: 'Amount in words line 2',
  figures: 'Amount',
  nudge: 'Whole print',
  cheque: 'Cheque'
});
const SAVE_RETRIES = 3;

/**
 * A save based on an older revision, or a write that lost a race. Carries
 * what the client needs to offer "reload theirs" or "save mine as a copy".
 * Answers 409 { error: 'conflict', current: { rev, updatedAt, updatedBy } }.
 */
export class ConflictError extends HttpError {
  /**
   * @param {{ rev: number, updatedAt: string, updatedBy: string }} current
   */
  constructor(current) {
    super(409, 'conflict', { current: { rev: current.rev, updatedAt: current.updatedAt, updatedBy: current.updatedBy } });
    this.name = 'ConflictError';
  }
}

function userPrefix(userId) {
  if (!isId(userId)) throw new TypeError('Invalid user id');
  return 'templates/' + userId + '/';
}

function checkTemplateId(templateId) {
  if (!isId(templateId)) throw new TypeError('Invalid template id');
  return templateId;
}

/**
 * Path of a user's template index.
 * @param {string} userId
 * @returns {string}
 */
export function indexPath(userId) {
  return userPrefix(userId) + 'index.enc';
}

/**
 * Path of one template.
 * @param {string} userId
 * @param {string} templateId
 * @returns {string}
 */
export function templatePath(userId, templateId) {
  return userPrefix(userId) + checkTemplateId(templateId) + '.enc';
}

/**
 * Path of the version kept after an admin overwrite.
 * @param {string} userId
 * @param {string} templateId
 * @returns {string}
 */
export function prevPath(userId, templateId) {
  return userPrefix(userId) + checkTemplateId(templateId) + '.prev.enc';
}

/**
 * Path of a template's opt-in photo.
 * @param {string} userId
 * @param {string} templateId
 * @returns {string}
 */
export function photoPath(userId, templateId) {
  if (!isId(userId)) throw new TypeError('Invalid user id');
  return 'photos/' + userId + '/' + checkTemplateId(templateId) + '.enc';
}

function isoOrNull(value) {
  return typeof value === 'string' && Number.isFinite(Date.parse(value)) ? value : null;
}

function by(value) {
  return value === 'admin' ? 'admin' : 'user';
}

/**
 * Normalises an admin origin tag (SPEC 6.3.4); anything invalid gives null.
 * @param {unknown} origin
 * @returns {{ kind: 'added'|'edited', at: string|null, note: string|null, changed: string[], ack: boolean }|null}
 */
export function cleanOrigin(origin) {
  if (!origin || typeof origin !== 'object' || (origin.kind !== 'added' && origin.kind !== 'edited')) return null;
  const changed = Array.isArray(origin.changed) ? CHANGE_KEYS.filter((k) => origin.changed.includes(k)) : [];
  return {
    kind: origin.kind,
    at: isoOrNull(origin.at),
    note: typeof origin.note === 'string' && origin.note ? origin.note.slice(0, LIMITS.supportNoteMax) : null,
    changed,
    ack: origin.ack === true
  };
}

function cleanItem(item) {
  return {
    id: item.id,
    name: String(item.name),
    createdAt: isoOrNull(item.createdAt),
    updatedAt: isoOrNull(item.updatedAt),
    updatedBy: by(item.updatedBy),
    rev: Number.isInteger(item.rev) && item.rev > 0 ? item.rev : 1,
    origin: cleanOrigin(item.origin),
    prevUntil: isoOrNull(item.prevUntil),
    photoOnline: item.photoOnline === true
  };
}

function cleanIndex(value) {
  const items = value && Array.isArray(value.items) ? value.items.filter((i) => i && isId(i.id)) : [];
  return { v: 1, items: items.map(cleanItem) };
}

/**
 * Normalises a stored template to SPEC 6.3.5 (version 2). Positions are
 * validated again so a damaged file can never reach the print engine. A
 * template stored before cheque setup (version 1, no `cheque`) is read as
 * the Emirates NBD cheque at the Middle with the old page offset moved into
 * its shift, so it prints on the same spot (normaliseLayout). Nothing is
 * written here: the normalised record is stored by the next write that
 * happens anyway.
 * @param {object} t
 * @returns {object}
 */
export function cleanTemplate(t) {
  const fields = validFields(t.fields);
  const nudge = validNudge(t.nudge);
  if (!fields || !nudge || !isId(t.id)) throw new TypeError('Stored template is malformed');
  const hasCheque = t.cheque !== undefined && t.cheque !== null;
  if (hasCheque && !validCheque(t.cheque)) throw new TypeError('Stored template is malformed');
  const layout = normaliseLayout({ fields, nudge, cheque: t.cheque, ready: t.ready });
  if (!validNudge(layout.nudge)) throw new TypeError('Stored template is malformed');
  return {
    v: 2,
    id: t.id,
    name: String(t.name),
    cheque: layout.cheque,
    fields: layout.fields,
    nudge: layout.nudge,
    ready: layout.ready,
    rev: Number.isInteger(t.rev) && t.rev > 0 ? t.rev : 1,
    createdAt: isoOrNull(t.createdAt),
    updatedAt: isoOrNull(t.updatedAt),
    updatedBy: by(t.updatedBy),
    origin: cleanOrigin(t.origin),
    photoOnline: t.photoOnline === true
  };
}

function itemFromTemplate(t, prevUntil = null) {
  return {
    id: t.id,
    name: t.name,
    createdAt: t.createdAt,
    updatedAt: t.updatedAt,
    updatedBy: t.updatedBy,
    rev: t.rev,
    origin: t.origin,
    prevUntil,
    photoOnline: t.photoOnline
  };
}

/**
 * The template as sent to the browser (no storage version marker).
 * @param {object} t template record
 * @returns {object}
 */
export function publicTemplate(t) {
  const { v, ...rest } = t;
  return structuredClone(rest);
}

function nameKey(name) {
  return String(name).normalize('NFC').toLowerCase();
}

function nameTaken(index, name, exceptId) {
  const key = nameKey(name);
  return index.items.some((i) => i.id !== exceptId && nameKey(i.name) === key);
}

function checkCanAdd(index, name) {
  if (index.items.length >= LIMITS.maxTemplatesPerUser) throw new HttpError(409, 'template_limit');
  if (nameTaken(index, name)) throw new HttpError(409, 'name_taken');
}

function sameNumber(a, b) {
  return (a === null && b === null) || a === b;
}

/**
 * True when two cheques differ in bank, size or placement. A missing
 * cheque on either side counts as unchanged.
 * @param {object|undefined} a
 * @param {object|undefined} b
 * @returns {boolean}
 */
export function chequeChanged(a, b) {
  if (!a || !b) return false;
  return a.bank !== b.bank || a.w !== b.w || a.h !== b.h || a.place !== b.place;
}

/**
 * Lists the keys (five fields, 'nudge' and 'cheque') whose positions,
 * widths, sizes or cheque differ. Both sides are normalised records.
 * @param {{ fields: object, nudge: object, cheque?: object }} from
 * @param {{ fields: object, nudge: object, cheque?: object }} to
 * @returns {string[]}
 */
export function changedKeys(from, to) {
  const out = [];
  for (const key of FIELD_KEYS) {
    const a = from.fields[key];
    const b = to.fields[key];
    if (a.x !== b.x || a.y !== b.y || !sameNumber(a.w, b.w) || !sameNumber(a.pt, b.pt)) out.push(key);
  }
  if (from.nudge.x !== to.nudge.x || from.nudge.y !== to.nudge.y) out.push('nudge');
  if (chequeChanged(from.cheque, to.cheque)) out.push('cheque');
  return out;
}

/**
 * A stored length (mm) in the audit style: centimetres with up to two
 * decimals, trailing zeros dropped ("13.8", "5.2", "0"). Three decimals
 * keep 0.01 mm steps apart when asked.
 * @param {number} value mm
 * @param {2|3} [decimals]
 * @returns {string}
 */
export function cmText(value, decimals = 2) {
  return formatCm(value, decimals).replace(/0+$/, '').replace(/\.$/, '');
}

/**
 * A change of a length in the audit style: "13.8 cm → 14 cm". Two values
 * that look the same at 0.01 cm are shown with 0.001 cm.
 * @param {number} a mm
 * @param {number} b mm
 * @returns {string}
 */
export function cmPair(a, b) {
  const same = cmText(a) === cmText(b);
  const show = (v) => cmText(v, same ? 3 : 2) + ' cm';
  return show(a) + ' → ' + show(b);
}

/**
 * The cheque in the audit style: "Emirates NBD 19.5 × 9.5 cm, middle".
 * @param {{ bank: string, w: number, h: number, place: string }} c
 * @returns {string}
 */
export function chequeText(c) {
  return (c.bank === 'enbd' ? 'Emirates NBD ' : 'Other bank ') + cmText(c.w) + ' × ' + cmText(c.h) + ' cm, ' + c.place;
}

function size(pt) {
  return pt === null ? 'auto' : String(pt);
}

/**
 * Describes the position changes for the audit log and activity list, in
 * the coordinates the position editor shows (stored value plus the scan
 * offset, so the text matches the support-mode entries), in centimetres,
 * for example "Amount X 13.99 cm → 13.79 cm". At most 300 characters.
 * @param {{ fields: object, nudge: object }} from
 * @param {{ fields: object, nudge: object }} to
 * @returns {string|null} null when nothing changed
 */
export function describeChanges(from, to) {
  const parts = [];
  for (const key of changedKeys(from, to)) {
    if (key === 'cheque') {
      parts.push(LABELS.cheque + ' ' + chequeText(from.cheque) + ' → ' + chequeText(to.cheque));
      continue;
    }
    const a = key === 'nudge' ? from.nudge : from.fields[key];
    const b = key === 'nudge' ? to.nudge : to.fields[key];
    const dx = key === 'nudge' ? 0 : LIMITS.scanDx;
    const dy = key === 'nudge' ? 0 : LIMITS.scanDy;
    if (a.x !== b.x) parts.push(LABELS[key] + ' X ' + cmPair(a.x + dx, b.x + dx));
    if (a.y !== b.y) parts.push(LABELS[key] + ' Y ' + cmPair(a.y + dy, b.y + dy));
    if (key !== 'nudge' && !sameNumber(a.w, b.w)) parts.push(LABELS[key] + ' width ' + cmPair(a.w, b.w));
    if (key !== 'nudge' && !sameNumber(a.pt, b.pt)) parts.push(LABELS[key] + ' size ' + size(a.pt) + ' → ' + size(b.pt));
  }
  if (!parts.length) return null;
  const text = parts.join('; ');
  return text.length > 300 ? text.slice(0, 299) + '…' : text;
}

/**
 * Turns a failed index update into the error the request answers with.
 * The template file is already written at that point, so the failure is
 * logged (ids only) and reported as 503 store_unavailable.
 */
function indexFailure(ctx, err, userId, templateId) {
  if (err instanceof HttpError || err instanceof ServicePausedError) return err;
  ctx.log.error('template_index_failed', { uid: userId, tid: templateId, error: err && err.name ? err.name : 'Error' });
  return new StoreUnavailableError();
}

async function syncCount(ctx, userId, count) {
  try {
    await directory.setTemplateCount(ctx, userId, count);
  } catch (err) {
    // The directory is a cache; the daily job repairs it.
    ctx.log.warn('directory_update_failed', { uid: userId, error: err && err.name ? err.name : 'Error' });
  }
}

async function discard(ctx, pathname) {
  try {
    await ctx.secureStore.delete(pathname);
  } catch {
    // Left for the daily job; the index never pointed at it.
  }
}

/**
 * Reads a user's template index fresh. A missing file gives an empty list.
 * @param {{ secureStore: object }} ctx
 * @param {string} userId
 * @returns {Promise<{ index: { v: 1, items: object[] }, etag: string|null }>}
 */
export async function getIndex(ctx, userId) {
  const record = await ctx.secureStore.getJson(indexPath(userId));
  return { index: cleanIndex(record ? record.value : null), etag: record ? record.etag : null };
}

/**
 * Reads one template fresh. The path is built from the owner's id, so an
 * id belonging to someone else is simply not found.
 * @param {{ secureStore: object }} ctx
 * @param {string} userId
 * @param {string} templateId
 * @returns {Promise<{ template: object, etag: string }|null>}
 */
export async function getTemplate(ctx, userId, templateId) {
  if (!isId(templateId)) return null;
  const record = await ctx.secureStore.getJson(templatePath(userId, templateId));
  if (!record || !record.value || record.value.id !== templateId) return null;
  return { template: cleanTemplate(record.value), etag: record.etag };
}

/**
 * Updates (or restores) the index item of a template after its file was
 * written. `extra.prevUntil` replaces the stored value when given.
 */
async function writeIndexItem(ctx, userId, t, extra = {}) {
  try {
    await ctx.secureStore.updateJson(indexPath(userId), (current) => {
      const index = cleanIndex(current);
      const at = index.items.findIndex((i) => i.id === t.id);
      const before = at === -1 ? null : index.items[at];
      const next = {
        ...itemFromTemplate(t, before ? before.prevUntil : null),
        createdAt: before && before.createdAt ? before.createdAt : t.createdAt
      };
      if (extra.prevUntil !== undefined) next.prevUntil = isoOrNull(extra.prevUntil);
      if (before && JSON.stringify(before) === JSON.stringify(next)) return undefined;
      if (at === -1) index.items.push(next);
      else index.items[at] = next;
      return index;
    });
  } catch (err) {
    throw indexFailure(ctx, err, userId, t.id);
  }
}

/**
 * Creates a template: checks the limit of 20 and that the name is not
 * already used (case-insensitive), writes the template (create-only), then
 * adds it to the index (with retries). When the index update fails the new
 * file is removed again and the request answers 503.
 * @param {{ secureStore: object, clock: { now(): number }, log: object }} ctx
 * @param {string} userId
 * @param {{ name: string, fields: object, nudge: object, cheque?: object, ready?: boolean, origin?: object|null,
 *   updatedBy?: 'user'|'admin' }} input `cheque` absent gives the standard cheque; `ready` defaults to false
 * @param {{ directory?: boolean }} [opts] directory: false skips the user
 *   directory's template count (the admin's own workspace has no entry)
 * @returns {Promise<object>} the template record
 */
export async function createTemplate(ctx, userId, input, opts = {}) {
  const name = validTemplateName(input.name);
  const fields = validFields(input.fields);
  const nudge = validNudge(input.nudge);
  const cheque = input.cheque === undefined ? { ...STANDARD_CHEQUE } : validCheque(input.cheque);
  if (!name || !fields || !nudge || !cheque) throw new TypeError('Template input must be validated first');
  const { index } = await getIndex(ctx, userId);
  checkCanAdd(index, name);

  const nowIso = new Date(ctx.clock.now()).toISOString();
  const template = {
    v: 2,
    id: newId(),
    name,
    cheque,
    fields,
    nudge,
    ready: input.ready === true,
    rev: 1,
    createdAt: nowIso,
    updatedAt: nowIso,
    updatedBy: by(input.updatedBy),
    origin: cleanOrigin(input.origin),
    photoOnline: false
  };
  await ctx.secureStore.putJson(templatePath(userId, template.id), template, { createOnly: true });

  let count = 0;
  try {
    await ctx.secureStore.updateJson(indexPath(userId), (current) => {
      const fresh = cleanIndex(current);
      // Checked again: another request may have added a template meanwhile.
      checkCanAdd(fresh, name);
      fresh.items.push(itemFromTemplate(template));
      count = fresh.items.length;
      return fresh;
    });
  } catch (err) {
    await discard(ctx, templatePath(userId, template.id));
    throw indexFailure(ctx, err, userId, template.id);
  }
  if (opts.directory !== false) await syncCount(ctx, userId, count);
  return template;
}

/**
 * Saves new positions (and optionally a new name and cheque) on top of
 * revision `baseRev`. The template is read fresh; a different rev, or a write that
 * loses the ETag race to a real save, gives ConflictError. Every save that
 * writes adds one to `rev`; a user save identical to the stored template
 * writes nothing and returns it unchanged.
 *
 * Badge rule (SPEC 6.3.4): when `origin` is not given (a user save), a save
 * that changes positions clears the admin tag; a save without changes keeps
 * it, marked as seen. Admin saves pass the new `origin` explicitly and may
 * set `prevUntil` for the index. A changed cheque counts as a position
 * change.
 *
 * Ready rule: `ready: true` marks the template ready in the same write;
 * otherwise a changed cheque (bank, size or placement) clears it and any
 * other change keeps it.
 *
 * @param {{ secureStore: object, clock: { now(): number }, log: object }} ctx
 * @param {string} userId
 * @param {string} templateId
 * @param {{ baseRev: number, name?: string, fields: object, nudge: object, cheque?: object, ready?: boolean,
 *   updatedBy?: 'user'|'admin', origin?: object|null, prevUntil?: string|null }} input `cheque` absent keeps the stored one
 * @returns {Promise<object|null>} the saved template, or null when it does not exist
 */
export async function saveTemplate(ctx, userId, templateId, input) {
  const fields = validFields(input.fields);
  const nudge = validNudge(input.nudge);
  const name = input.name === undefined ? undefined : validTemplateName(input.name);
  const cheque = input.cheque === undefined ? undefined : validCheque(input.cheque);
  if (!fields || !nudge || name === null || cheque === null || !Number.isInteger(input.baseRev)) {
    throw new TypeError('Template input must be validated first');
  }

  let saved = null;
  let nameChecked = false;
  for (let attempt = 0; !saved; attempt++) {
    const current = await getTemplate(ctx, userId, templateId);
    if (!current) return null;
    const t = current.template;
    if (t.rev !== input.baseRev) throw new ConflictError(t);

    const newName = name === undefined ? t.name : name;
    if (!nameChecked && nameKey(newName) !== nameKey(t.name)) {
      const { index } = await getIndex(ctx, userId);
      if (nameTaken(index, newName, templateId)) throw new HttpError(409, 'name_taken');
      nameChecked = true;
    }

    const newCheque = cheque === undefined ? t.cheque : cheque;
    const moved = changedKeys(t, { fields, nudge, cheque: newCheque }).length > 0;
    const ready = input.ready === true ? true : (chequeChanged(t.cheque, newCheque) ? false : t.ready);
    // A user save that changes nothing (same name, positions, cheque and
    // ready flag, and no unseen admin tag to mark) costs no write and keeps
    // the revision. A legacy file stays as it is and is normalised again on
    // the next read, with the same result.
    if (input.origin === undefined && !moved && newName === t.name && ready === t.ready && (!t.origin || t.origin.ack)) {
      return t;
    }

    let origin;
    if (input.origin !== undefined) origin = cleanOrigin(input.origin);
    else if (!t.origin) origin = null;
    else origin = moved ? null : { ...t.origin, ack: true };

    const next = {
      ...t,
      name: newName,
      cheque: newCheque,
      fields,
      nudge,
      ready,
      rev: t.rev + 1,
      updatedAt: new Date(ctx.clock.now()).toISOString(),
      updatedBy: by(input.updatedBy),
      origin
    };
    try {
      await ctx.secureStore.putJson(templatePath(userId, templateId), next, { ifMatch: current.etag });
      saved = next;
    } catch (err) {
      if (!(err instanceof PreconditionFailedError)) throw err;
      // Only a flag (photo, banner) may have changed: the next pass re-reads
      // and either retries on the same rev or reports the real conflict.
      if (attempt >= SAVE_RETRIES) {
        const latest = await getTemplate(ctx, userId, templateId);
        throw new ConflictError(latest ? latest.template : t);
      }
    }
  }
  await writeIndexItem(ctx, userId, saved, input.prevUntil === undefined ? {} : { prevUntil: input.prevUntil });
  return saved;
}

/**
 * Keeps a copy of a template before an admin overwrite (SPEC 6.3.6),
 * replacing any older copy.
 * @param {{ secureStore: object }} ctx
 * @param {string} userId
 * @param {string} templateId
 * @param {object} template the template as it was
 * @param {object|null} indexItem its index item as it was
 * @param {string} keptUntil ISO time after which revert is no longer offered
 * @returns {Promise<void>}
 */
export async function keepPrevious(ctx, userId, templateId, template, indexItem, keptUntil) {
  if (!isoOrNull(keptUntil)) throw new TypeError('keptUntil must be an ISO time');
  await ctx.secureStore.putJson(prevPath(userId, templateId), {
    v: 1,
    template: cleanTemplate(template),
    indexItem: indexItem && isId(indexItem.id) ? cleanItem(indexItem) : null,
    keptUntil
  });
}

/**
 * Reads the kept previous version when it exists and has not expired.
 * @param {{ secureStore: object, clock: { now(): number } }} ctx
 * @param {string} userId
 * @param {string} templateId
 * @returns {Promise<{ template: object, indexItem: object|null, keptUntil: string }|null>}
 */
export async function getPrevious(ctx, userId, templateId) {
  if (!isId(templateId)) return null;
  const record = await ctx.secureStore.getJson(prevPath(userId, templateId));
  const value = record && record.value;
  if (!value || !value.template || !isoOrNull(value.keptUntil)) return null;
  if (Date.parse(value.keptUntil) <= ctx.clock.now()) return null;
  return { template: cleanTemplate(value.template), indexItem: value.indexItem || null, keptUntil: value.keptUntil };
}

/**
 * Restores the version kept before an admin overwrite: its name (unless
 * another template now uses it), cheque, positions, nudge and ready flag come back as a new
 * revision saved by the user, the admin tag is cleared, the kept copy is
 * deleted and `prevUntil` is cleared.
 * @param {{ secureStore: object, clock: { now(): number }, log: object }} ctx
 * @param {string} userId
 * @param {string} templateId
 * @returns {Promise<{ template: object, replaced: object }|null>} null when there is nothing to revert
 */
export async function revert(ctx, userId, templateId, opts = {}) {
  const prev = await getPrevious(ctx, userId, templateId);
  if (!prev) return null;
  const current = await getTemplate(ctx, userId, templateId);
  if (!current) return null;
  const t = current.template;
  // The page sends the revision it showed: a save made since (another tab)
  // is not replaced without warning.
  if (opts.baseRev !== undefined && opts.baseRev !== t.rev) throw new ConflictError(t);

  let name = prev.template.name;
  if (nameKey(name) !== nameKey(t.name)) {
    const { index } = await getIndex(ctx, userId);
    if (nameTaken(index, name, templateId)) name = t.name;
  }
  const next = {
    ...t,
    name,
    cheque: prev.template.cheque,
    fields: prev.template.fields,
    nudge: prev.template.nudge,
    ready: prev.template.ready,
    rev: t.rev + 1,
    updatedAt: new Date(ctx.clock.now()).toISOString(),
    updatedBy: 'user',
    origin: null
  };
  try {
    await ctx.secureStore.putJson(templatePath(userId, templateId), next, { ifMatch: current.etag });
  } catch (err) {
    if (!(err instanceof PreconditionFailedError)) throw err;
    const latest = await getTemplate(ctx, userId, templateId);
    throw new ConflictError(latest ? latest.template : t);
  }
  await writeIndexItem(ctx, userId, next, { prevUntil: null });
  await ctx.secureStore.delete(prevPath(userId, templateId));
  return { template: next, replaced: t };
}

/**
 * Marks the admin tag as seen in the template and its index item, which
 * hides the banner on every device. Does not change `rev`.
 * @param {{ secureStore: object, log: object }} ctx
 * @param {string} userId
 * @param {string} templateId
 * @returns {Promise<boolean>} false when the template does not exist
 */
export async function ack(ctx, userId, templateId) {
  if (!isId(templateId)) return false;
  const out = await ctx.secureStore.updateJson(templatePath(userId, templateId), (value) => {
    if (!value || value.id !== templateId) return undefined;
    const t = cleanTemplate(value);
    if (!t.origin || t.origin.ack) return undefined;
    t.origin = { ...t.origin, ack: true };
    return t;
  });
  if (!out.value || out.value.id !== templateId) return false;
  try {
    await ctx.secureStore.updateJson(indexPath(userId), (current) => {
      const index = cleanIndex(current);
      const item = index.items.find((i) => i.id === templateId);
      if (!item || !item.origin || item.origin.ack) return undefined;
      item.origin = { ...item.origin, ack: true };
      return index;
    });
  } catch (err) {
    throw indexFailure(ctx, err, userId, templateId);
  }
  return true;
}

/**
 * Marks a template "printer ready" after the user confirmed a test print.
 * Only the template file is written (no `rev` change, the index is not
 * touched); a template that is already ready is not written at all.
 * @param {{ secureStore: object }} ctx
 * @param {string} userId
 * @param {string} templateId
 * @returns {Promise<boolean|undefined>} true when written, undefined when
 *   it was already ready, false when the template does not exist
 */
export async function markReady(ctx, userId, templateId) {
  if (!isId(templateId)) return false;
  const out = await ctx.secureStore.updateJson(templatePath(userId, templateId), (value) => {
    if (!value || value.id !== templateId) return undefined;
    const t = cleanTemplate(value);
    if (t.ready) return undefined;
    t.ready = true;
    return t;
  });
  if (!out.value || out.value.id !== templateId) return false;
  return out.changed ? true : undefined;
}

/**
 * Sets the "photo kept online" flag in the template and its index item.
 * Does not change `rev`.
 * @param {{ secureStore: object, log: object }} ctx
 * @param {string} userId
 * @param {string} templateId
 * @param {boolean} online
 * @returns {Promise<boolean>} false when the template does not exist
 */
export async function setPhotoFlag(ctx, userId, templateId, online) {
  if (!isId(templateId)) return false;
  const out = await ctx.secureStore.updateJson(templatePath(userId, templateId), (value) => {
    if (!value || value.id !== templateId) return undefined;
    const t = cleanTemplate(value);
    if (t.photoOnline === online) return undefined;
    t.photoOnline = online;
    return t;
  });
  if (!out.value || out.value.id !== templateId) return false;
  try {
    await ctx.secureStore.updateJson(indexPath(userId), (current) => {
      const index = cleanIndex(current);
      const item = index.items.find((i) => i.id === templateId);
      if (!item || item.photoOnline === online) return undefined;
      item.photoOnline = online;
      return index;
    });
  } catch (err) {
    throw indexFailure(ctx, err, userId, templateId);
  }
  return true;
}

/**
 * Deletes a template with its kept previous version and its photo, and
 * removes it from the index.
 * @param {{ secureStore: object, log: object }} ctx
 * @param {string} userId
 * @param {string} templateId
 * @param {{ directory?: boolean }} [opts] directory: false skips the user
 *   directory's template count (the admin's own workspace has no entry)
 * @returns {Promise<boolean>} false when the user has no such template
 */
export async function deleteTemplate(ctx, userId, templateId, opts = {}) {
  if (!isId(templateId)) return false;
  const [found, { index }] = await Promise.all([getTemplate(ctx, userId, templateId), getIndex(ctx, userId)]);
  if (!found && !index.items.some((i) => i.id === templateId)) return false;
  await Promise.all([
    ctx.secureStore.delete(prevPath(userId, templateId)),
    ctx.secureStore.delete(photoPath(userId, templateId))
  ]);
  await ctx.secureStore.delete(templatePath(userId, templateId));
  let count = index.items.length;
  try {
    const out = await ctx.secureStore.updateJson(indexPath(userId), (current) => {
      const fresh = cleanIndex(current);
      const items = fresh.items.filter((i) => i.id !== templateId);
      count = items.length;
      if (items.length === fresh.items.length) return undefined;
      return { v: 1, items };
    });
    count = cleanIndex(out.value).items.length;
  } catch (err) {
    throw indexFailure(ctx, err, userId, templateId);
  }
  if (opts.directory !== false) await syncCount(ctx, userId, count);
  return true;
}

async function listAll(ctx, prefix) {
  const names = [];
  let cursor;
  do {
    const page = await ctx.secureStore.list(prefix, { cursor, limit: 1000 });
    for (const item of page.items) names.push(item.pathname);
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return names;
}

/**
 * Deletes every template, kept version, index and photo of a user (used
 * when an account is deleted or removed). Names are listed first and
 * deleted afterwards, so deleting does not disturb the listing.
 * @param {{ secureStore: object }} ctx
 * @param {string} userId
 * @returns {Promise<number>} number of objects deleted
 */
export async function deleteAllForUser(ctx, userId) {
  const prefixes = [userPrefix(userId), 'photos/' + userId + '/'];
  let deleted = 0;
  for (const prefix of prefixes) {
    const names = await listAll(ctx, prefix);
    // Small batches keep the number of parallel store calls modest.
    for (let i = 0; i < names.length; i += 10) {
      await Promise.all(names.slice(i, i + 10).map((p) => ctx.secureStore.delete(p)));
    }
    deleted += names.length;
  }
  return deleted;
}

/**
 * Clears `prevUntil` of one index item once its kept version has expired
 * (used by the daily job). A newer overwrite in between set a later time,
 * which is left alone.
 * @param {{ secureStore: object }} ctx
 * @param {string} userId
 * @param {string} templateId
 * @param {number} now ms
 * @returns {Promise<boolean>} true when the index was written
 */
export async function clearExpiredPrevUntil(ctx, userId, templateId, now) {
  checkTemplateId(templateId);
  const out = await ctx.secureStore.updateJson(indexPath(userId), (current) => {
    if (!current) return undefined;
    const index = cleanIndex(current);
    const item = index.items.find((i) => i.id === templateId);
    if (!item || !item.prevUntil || Date.parse(item.prevUntil) > now) return undefined;
    item.prevUntil = null;
    return index;
  });
  return out.changed;
}
