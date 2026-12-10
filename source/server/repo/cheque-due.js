/*
 * fillmycheque - reminder due index: which scheduled cheques may need a reminder (meta/cheque-due.enc)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { dayMs, daysUntil } from '../../public/js/shared/cheques.js';
import { LIMITS } from '../../public/js/shared/limits.js';
import { isId } from '../crypto/ids.js';

/** One file for every owner: ids, dates and the last reminder handled, never cheque details. */
export const DUE_PATH = 'meta/cheque-due.enc';

const STAGES = new Set(LIMITS.reminderStages);

/**
 * Normalises one index entry: `o` owner id, `k` 'u' (user) or 'w' (the
 * admin's workspace), `r` record id, `d` cheque date, `s` last reminder
 * stage handled (10, 3, 1) or null.
 * @param {object} e
 * @returns {{ o: string, k: 'u'|'w', r: string, d: string, s: number|null }|null}
 */
export function cleanEntry(e) {
  if (!e || typeof e !== 'object' || !isId(e.o) || !isId(e.r)) return null;
  if (e.k !== 'u' && e.k !== 'w') return null;
  if (!Number.isFinite(dayMs(e.d))) return null;
  return { o: e.o, k: e.k, r: e.r, d: e.d, s: STAGES.has(e.s) ? e.s : null };
}

function entriesOf(value) {
  const items = value && Array.isArray(value.items) ? value.items : [];
  return items.map(cleanEntry).filter(Boolean);
}

/**
 * The key of an entry (owner and record).
 * @param {{ o: string, r: string }} e
 * @returns {string}
 */
export function entryKey(e) {
  return e.o + '/' + e.r;
}

/**
 * Reads the index. A missing file gives no entries.
 * @param {{ secureStore: object }} ctx
 * @returns {Promise<{ v: number, items: object[] }>}
 */
export async function read(ctx) {
  const record = await ctx.secureStore.getJson(DUE_PATH);
  return { v: 1, items: entriesOf(record ? record.value : null) };
}

/**
 * Adds a scheduled cheque to the index, or keeps its entry (and the last
 * reminder handled) when it is already there, so a cheque moved back and
 * scheduled again never gets the same reminder twice. In the same write,
 * entries whose cheque date has come and entries of this owner whose
 * record no longer exists are dropped. Nothing is written when nothing
 * changes.
 * @param {{ secureStore: object }} ctx
 * @param {{ o: string, k: 'u'|'w', r: string, d: string }} entry
 * @param {{ today: string, liveIds?: Iterable<string> }} opts today's UAE day; ids of the owner's records
 * @returns {Promise<boolean>} whether the index was written
 */
export async function upsert(ctx, entry, { today, liveIds }) {
  const clean = cleanEntry({ ...entry, s: null });
  if (!clean) throw new TypeError('Invalid index entry');
  const live = liveIds ? new Set(liveIds) : null;
  const out = await ctx.secureStore.updateJson(DUE_PATH, (current) => {
    const items = entriesOf(current);
    const kept = items.filter((e) => daysUntil(e.d, today) > 0 && !(live && e.o === clean.o && !live.has(e.r)));
    const found = kept.find((e) => e.o === clean.o && e.r === clean.r);
    if (found && found.d === clean.d && found.k === clean.k && kept.length === items.length) return undefined;
    if (found) {
      found.d = clean.d;
      found.k = clean.k;
    } else {
      kept.push(clean);
    }
    return { v: 1, items: kept };
  });
  return out.changed;
}

/**
 * Removes every entry of an owner (account deletion). One write, and only
 * when the owner has entries.
 * @param {{ secureStore: object }} ctx
 * @param {string} ownerId
 * @returns {Promise<boolean>} whether the index was written
 */
export async function removeOwner(ctx, ownerId) {
  const out = await ctx.secureStore.updateJson(DUE_PATH, (current) => {
    const items = entriesOf(current);
    const kept = items.filter((e) => e.o !== ownerId);
    return kept.length === items.length ? undefined : { v: 1, items: kept };
  });
  return out.changed;
}

/**
 * Marks the picked reminders as handled and drops entries in one
 * conditional write, before anything is sent (so two runs never send the
 * same reminder). A pick is claimed only while its entry still exists and
 * its stage is still due (lower than the stage handled). Entries whose
 * cheque date has come are dropped too.
 * @param {{ secureStore: object }} ctx
 * @param {{ o: string, r: string, stage: number }[]} picks
 * @param {{ today: string, drop?: Iterable<string> }} opts drop: entry keys to remove
 * @returns {Promise<{ o: string, r: string, stage: number, prevS: number|null }[]>} the picks claimed
 */
export async function claim(ctx, picks, { today, drop = [] }) {
  const dropped = new Set(drop);
  let claimed = [];
  await ctx.secureStore.updateJson(DUE_PATH, (current) => {
    claimed = [];
    const items = entriesOf(current);
    const kept = items.filter((e) => daysUntil(e.d, today) > 0 && !dropped.has(entryKey(e)));
    const byKey = new Map(kept.map((e) => [entryKey(e), e]));
    for (const pick of picks) {
      const e = byKey.get(entryKey(pick));
      if (!e || (e.s !== null && pick.stage >= e.s)) continue;
      claimed.push({ o: e.o, r: e.r, stage: pick.stage, prevS: e.s });
      e.s = pick.stage;
    }
    if (!claimed.length && kept.length === items.length) return undefined;
    return { v: 1, items: kept };
  });
  return claimed;
}

/**
 * Gives claimed reminders back after a failed or skipped send, so the next
 * run tries again while the stage still applies. An entry is restored only
 * while it still holds the claimed stage. One write, only when needed.
 * @param {{ secureStore: object }} ctx
 * @param {{ o: string, r: string, stage: number, prevS: number|null }[]} failed
 * @returns {Promise<boolean>} whether the index was written
 */
export async function release(ctx, failed) {
  if (!failed.length) return false;
  const byKey = new Map(failed.map((f) => [entryKey(f), f]));
  const out = await ctx.secureStore.updateJson(DUE_PATH, (current) => {
    const items = entriesOf(current);
    let changed = false;
    for (const e of items) {
      const f = byKey.get(entryKey(e));
      if (f && e.s === f.stage) {
        e.s = f.prevS;
        changed = true;
      }
    }
    return changed ? { v: 1, items } : undefined;
  });
  return out.changed;
}
