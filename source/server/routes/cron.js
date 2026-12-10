/*
 * fillmycheque - daily job: admin digest, purges and directory reconcile (/api/cron/daily)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { randomBytes } from 'node:crypto';
import { chequeDateText, daysUntil, groupAmount, reminderStage, uaeDay } from '../../public/js/shared/cheques.js';
import { LIMITS } from '../../public/js/shared/limits.js';
import { envelopeKeyId } from '../crypto/envelope.js';
import { hmacHex, safeEqualHex } from '../crypto/mac.js';
import { isId } from '../crypto/ids.js';
import { HttpError } from '../http/respond.js';
import { deliverToAdmin, deliverToUser } from '../mail/deliver.js';
import { mailLang } from '../mail/lang.js';
import { MailUnavailableError } from '../mail/relay-client.js';
import * as adminAccount from '../repo/admin-account.js';
import { sweepMonth } from '../repo/analytics.js';
import * as audit from '../repo/audit.js';
import * as chequeDue from '../repo/cheque-due.js';
import * as cheques from '../repo/cheques.js';
import * as directory from '../repo/directory.js';
import * as emailIndex from '../repo/email-index.js';
import { claimDigestDay, getCronState, releaseDigestDay, updateCronState } from '../repo/meta.js';
import { isStale, otpPath } from '../repo/otp.js';
import { clearExpiredPrevUntil, getIndex } from '../repo/templates.js';
import { getUser, userPath } from '../repo/users.js';
import { PreconditionFailedError } from '../storage/store.js';
import { monthOf } from '../storage/usage.js';

const DAY = 24 * 60 * 60 * 1000;
/** Pending access requests are dropped after this age. */
export const PENDING_MAX_AGE = 30 * DAY;
/** Audit events are kept this long. */
export const AUDIT_MAX_AGE = 400 * DAY;
// The monthly usage files (meta/usage-<yyyy-mm>.enc, which also hold the
// analytics) are never purged: their history is kept for good (SPEC 9.10).
// Parallel store calls per batch: keeps the job well inside the function time.
const BATCH = 10;
const LIST_PAGE = 1000;
/**
 * No new batch starts after this much wall time, leaving room inside the
 * 10 s function limit to record the run. Work left over is picked up by the
 * next daily run, since every step only acts on what is still due.
 */
export const TIME_BUDGET_MS = 8000;

const USER_RE = /^users\/([A-Za-z0-9_-]{22})\.enc$/;
const OTP_RE = /^otp\/([A-Za-z0-9_-]{22})\.enc$/;
const PREV_RE = /^templates\/([A-Za-z0-9_-]{22})\/([A-Za-z0-9_-]{22})\.prev\.enc$/;
const OWNER_RE = /^(?:templates|photos)\/([A-Za-z0-9_-]{22})\/[A-Za-z0-9_.-]+$|^(?:activity|cheques)\/([A-Za-z0-9_-]{22})\.enc$/;

// The secret is compared through an HMAC under a per-instance key, so the
// comparison takes the same time whatever the length of the presented value.
const COMPARE_KEY = randomBytes(32);

/**
 * Checks the `Authorization: Bearer <CRON_SECRET>` header in constant time.
 * @param {string|undefined} header
 * @param {string} secret
 * @returns {boolean}
 */
export function isCronAuthorized(header, secret) {
  if (typeof secret !== 'string' || secret.length < 16) return false;
  const m = /^Bearer (\S{1,512})$/.exec(typeof header === 'string' ? header : '');
  const presented = m ? m[1] : '';
  const ok = safeEqualHex(hmacHex(COMPARE_KEY, presented), hmacHex(COMPARE_KEY, secret));
  return ok && presented !== '';
}

function errName(err) {
  return err && typeof err.name === 'string' ? err.name : 'Error';
}

/** Thrown inside a step when the time budget has run out. */
class OutOfTimeError extends Error {
  constructor() {
    super('out of time');
    this.name = 'OutOfTimeError';
  }
}

/**
 * Thrown inside a step that cannot safely run now (it is left for the next
 * run, and the run is reported as partial).
 */
class StepSkippedError extends Error {
  constructor() {
    super('skipped');
    this.name = 'StepSkippedError';
  }
}

/**
 * Builds the run's time budget from real elapsed time (not the app clock,
 * which tests move by hand).
 * @param {number} budgetMs
 * @param {() => number} [nowMs]
 */
function makeBudget(budgetMs, nowMs = () => performance.now()) {
  const start = nowMs();
  const end = start + budgetMs;
  return {
    left: () => nowMs() < end,
    /** Time used since the run started. */
    used: () => nowMs() - start,
    check() {
      if (nowMs() >= end) throw new OutOfTimeError();
    }
  };
}

async function inBatches(run, items, fn) {
  for (let i = 0; i < items.length; i += BATCH) {
    run.budget.check();
    await Promise.all(items.slice(i, i + BATCH).map(fn));
  }
}

async function listNames(ctx, run, prefix) {
  const names = [];
  let cursor;
  do {
    run.budget.check();
    const page = await ctx.secureStore.list(prefix, { cursor, limit: LIST_PAGE });
    for (const item of page.items) names.push(item.pathname);
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return names;
}

/** Deletes only while the object is still the version read (missing is fine). */
async function deleteIfUnchanged(ctx, pathname, etag) {
  try {
    await ctx.secureStore.delete(pathname, { ifMatch: etag });
    return true;
  } catch (err) {
    if (err instanceof PreconditionFailedError) return false;
    throw err;
  }
}

/** The admin record for the digest (language and sender); null when it cannot be read. */
async function adminForDigest(ctx) {
  try {
    const found = await adminAccount.get(ctx);
    return found ? found.account : null;
  } catch {
    return null;
  }
}

/**
 * Step 1: one summary email to the admin when access requests are waiting.
 * Only counts are sent; never names, emails or notes.
 * @returns {Promise<boolean>} whether the digest was sent
 */
async function sendDigest(ctx, dir, now) {
  const pending = dir.users.filter((e) => e.status === 'pending');
  if (!pending.length) return false;
  // At most one digest per UTC day, even when two runs overlap: the day is
  // claimed with a conditional write before anything is sent.
  const nowIso = new Date(now).toISOString();
  const { claimed, previous } = await claimDigestDay(ctx, nowIso);
  if (!claimed) return false;
  const since = previous ? Date.parse(previous) : -Infinity;
  const newCount = pending.filter((e) => {
    const created = Date.parse(e.createdAt);
    return !Number.isFinite(created) || created > since;
  }).length;
  const count = Math.min(pending.length, 1000);
  try {
    const account = await adminForDigest(ctx);
    // Through the admin's own sender when it is active (no fallback).
    await deliverToAdmin(ctx, 'admin_digest', { count, newCount: Math.min(newCount, count) },
      mailLang(ctx, account ? account.lang : null), account ? { account } : {});
  } catch (err) {
    // Give the day back so the next run tries again.
    try {
      await releaseDigestDay(ctx, nowIso, previous);
    } catch (releaseErr) {
      ctx.log.warn('cron_digest_release_failed', { error: errName(releaseErr) });
    }
    throw err;
  }
  try {
    await audit.append(ctx, {
      actor: 'system',
      action: 'system.digest',
      detail: 'Daily summary sent: ' + count + ' pending, ' + newCount + ' new'
    });
  } catch (err) {
    ctx.log.warn('audit_write_failed', { error: errName(err) });
  }
  return true;
}

/**
 * Reads, for one owner, who receives its reminders and its records.
 * Returns `{ drop: true }` when the owner no longer exists, `{ skip: true }`
 * when it cannot get emails now (a blocked user), else the recipient.
 */
async function reminderOwner(ctx, owner, kind) {
  if (kind === 'w') {
    const found = await adminAccount.get(ctx);
    if (!found || found.account.workspaceId !== owner) return { drop: true };
    if (!adminAccount.isActive(found.account)) return { skip: true };
    const items = await cheques.list(ctx, owner);
    return { kind, user: null, account: found.account, lang: mailLang(ctx, found.account.lang), items };
  }
  const found = await getUser(ctx, owner);
  if (!found) return { drop: true };
  if (found.user.status !== 'active') return { skip: true };
  const items = await cheques.list(ctx, owner);
  return { kind, user: found.user, lang: mailLang(ctx, found.user.lang), items };
}

/** The email of one reminder: the template and its data. */
function reminderMail(record, stage, today, kind) {
  const data = {
    chequeDate: chequeDateText(record.chequeDate),
    beneficiary: record.beneficiary,
    amount: groupAmount(record.amount),
    chequeNo: record.chequeNo,
    place: kind === 'w' ? 'ws' : 'app'
  };
  if (stage === 1) return { template: 'cheque_due_tomorrow', data };
  return { template: 'cheque_due_soon', data: { days: daysUntil(record.chequeDate, today), ...data } };
}

/**
 * Chooses the reminders of one run, in turns across the owners: each
 * owner's oldest cheque first, then each owner's second, and so on, so no
 * single account can fill every place while others wait (an account alone
 * still gets every place). Returned oldest cheque date first.
 * @param {{ e: { o: string, d: string }, stage: number }[]} due sorted by cheque date
 * @param {number} max places in the run
 * @returns {{ e: object, stage: number }[]}
 */
export function pickReminders(due, max) {
  const byOwner = new Map();
  for (const item of due) {
    if (!byOwner.has(item.e.o)) byOwner.set(item.e.o, []);
    byOwner.get(item.e.o).push(item);
  }
  const queues = [...byOwner.values()];
  const picks = [];
  for (let round = 0; picks.length < max && picks.length < due.length; round++) {
    for (const queue of queues) {
      if (picks.length >= max) break;
      if (round < queue.length) picks.push(queue[round]);
    }
  }
  return picks.sort((a, b) => (a.e.d < b.e.d ? -1 : a.e.d > b.e.d ? 1 : 0));
}

/** True when the owner's own sender failed within the last day. */
function ownerFailing(owner, now) {
  const record = owner.kind === 'w' ? owner.account : owner.user;
  const own = record && record.mail && record.mail.mode === 'own' ? record.mail.own : null;
  const at = own && own.failedAt ? Date.parse(own.failedAt) : NaN;
  return Number.isFinite(at) && at <= now && now - at < LIMITS.senderFailNoteEvery;
}

/**
 * Step 'reminders' (SPEC 11): reminder emails for cheques marked Scheduled,
 * 10, 3 and 1 day before the cheque date (UAE days). Reads only the due
 * index on a day with nothing due (no write). Otherwise, oldest cheque date
 * first and at most LIMITS.remindersPerRun emails, taken in turns across the
 * owners (pickReminders): reads each owner and its
 * records once (in batches), drops entries whose owner or record is gone
 * or whose date has come, marks the stage of records that are no longer
 * Scheduled as handled without an email, claims the reminders with one write, sends them, and gives back
 * the ones that failed or were not tried with one more write. After the
 * default sender says its daily quota is used, no more default sends are
 * tried in this run. No new batch starts after LIMITS.reminderStepBudgetMs
 * of the run. Each reminder stage is sent at most once per record.
 */
async function sendReminders(ctx, run, now) {
  const out = run.reminders;
  const today = uaeDay(now);
  const { items } = await chequeDue.read(ctx);
  const expired = items.filter((e) => !(daysUntil(e.d, today) > 0));
  const due = items
    .map((e) => ({ e, stage: reminderStage(e.d, today) }))
    .filter(({ e, stage }) => stage !== null && (e.s === null || stage < e.s))
    .sort((a, b) => (a.e.d < b.e.d ? -1 : a.e.d > b.e.d ? 1 : 0));
  const drop = new Set(expired.map(chequeDue.entryKey));
  if (!due.length) {
    if (drop.size) await chequeDue.claim(ctx, [], { today, drop });
    out.dropped += drop.size;
    return;
  }
  const picks = pickReminders(due, LIMITS.remindersPerRun);
  out.carried += due.length - picks.length;
  const stepOk = () => run.budget.left() && run.budget.used() < LIMITS.reminderStepBudgetMs;

  // Owners and their records, a few in parallel.
  const owners = new Map();
  for (const { e } of picks) if (!owners.has(e.o)) owners.set(e.o, e.k);
  const ownerList = [...owners];
  const found = new Map();
  for (let i = 0; i < ownerList.length; i += LIMITS.reminderBatch) {
    if (!stepOk()) break;
    const batch = ownerList.slice(i, i + LIMITS.reminderBatch);
    const results = await Promise.all(batch.map(([o, k]) => reminderOwner(ctx, o, k)));
    batch.forEach(([o], j) => found.set(o, results[j]));
  }
  const confirmed = [];
  const handled = [];
  for (const pick of picks) {
    const owner = found.get(pick.e.o);
    if (!owner || owner.skip) {
      // Not read in time, or cannot get emails now: tried again later.
      out.carried += 1;
      continue;
    }
    if (owner.drop) {
      drop.add(chequeDue.entryKey(pick.e));
      continue;
    }
    const record = owner.items.find((r) => r.id === pick.e.r);
    if (!record) {
      drop.add(chequeDue.entryKey(pick.e));
      continue;
    }
    // Moved back to Printed, cashed or cancelled: no email, but the stage
    // is marked as handled in the same write, so the entry stops taking a
    // place in the next runs until its next stage (and a cheque scheduled
    // again never gets a stage twice).
    if (record.status !== 'scheduled') {
      handled.push(pick);
      continue;
    }
    confirmed.push({ ...pick, owner, record });
  }
  // Owners whose own sender failed lately are tried last, so they do not
  // take the places of the others when time or the quota runs out.
  confirmed.sort((a, b) => Number(ownerFailing(a.owner, now)) - Number(ownerFailing(b.owner, now)));
  // A deleted owner's other entries go too.
  for (const e of items) {
    const owner = found.get(e.o);
    if (owner && owner.drop) drop.add(chequeDue.entryKey(e));
  }

  const toClaim = [...confirmed, ...handled].map((c) => ({ o: c.e.o, r: c.e.r, stage: c.stage }));
  const claimed = toClaim.length || drop.size
    ? await chequeDue.claim(ctx, toClaim, { today, drop })
    : [];
  out.dropped += drop.size;
  out.skipped += handled.length;
  const claimedKeys = new Set(claimed.map(chequeDue.entryKey));
  const toSend = confirmed.filter((c) => claimedKeys.has(chequeDue.entryKey(c.e)));

  const giveBack = [];
  let quotaUsed = false;
  for (let i = 0; i < toSend.length; i += LIMITS.reminderBatch) {
    const batch = toSend.slice(i, i + LIMITS.reminderBatch);
    if (!stepOk() || quotaUsed) {
      giveBack.push(...batch);
      out.carried += batch.length;
      continue;
    }
    const results = await Promise.allSettled(batch.map((c) => {
      const { template, data } = reminderMail(c.record, c.stage, today, c.owner.kind);
      const opts = { timeoutMs: LIMITS.reminderSendTimeoutMs };
      return c.owner.kind === 'w'
        ? deliverToAdmin(ctx, template, data, c.owner.lang, { ...opts, account: c.owner.account })
        : deliverToUser(ctx, c.owner.user, template, data, c.owner.lang, opts);
    }));
    results.forEach((r, j) => {
      if (r.status === 'fulfilled') {
        out.sent += 1;
        return;
      }
      out.failed += 1;
      giveBack.push(batch[j]);
      const err = r.reason;
      // The default sender's daily quota is used: stop for today.
      if (err instanceof MailUnavailableError && err.reason === 'quota' && err.own !== true) quotaUsed = true;
      ctx.log.warn('cron_reminder_failed', { error: err instanceof MailUnavailableError ? err.reason : errName(err) });
    });
  }
  if (giveBack.length) {
    const byKey = new Map(claimed.map((c) => [chequeDue.entryKey(c), c]));
    await chequeDue.release(ctx, giveBack.map((c) => byKey.get(chequeDue.entryKey(c.e))));
  }
}

/**
 * True when a user record is an access request that never became an
 * account: still pending, or blocked before it was ever approved.
 */
function isOpenRequest(user) {
  return user.status === 'pending' || (user.status === 'blocked' && !user.approvedAt);
}

/**
 * Step 2: access requests older than 30 days are removed, including requests
 * that were blocked before approval, so request data is never kept longer.
 */
async function purgePending(ctx, run, dir, now) {
  const old = dir.users.filter((e) => {
    const created = Date.parse(e.createdAt);
    const request = e.status === 'pending' || directory.isBlockedRequest(e);
    return request && Number.isFinite(created) && now - created > PENDING_MAX_AGE;
  });
  for (const entry of old) {
    run.budget.check();
    // The user file is the source of truth: check it again before deleting.
    const found = await getUser(ctx, entry.id);
    if (!found) {
      await directory.removeEntry(ctx, entry.id);
      continue;
    }
    const { user, etag } = found;
    const created = Date.parse(user.createdAt);
    if (!isOpenRequest(user) || !Number.isFinite(created) || now - created <= PENDING_MAX_AGE) continue;
    // Conditional on the record just read, so an approval in between wins.
    if (!await deleteIfUnchanged(ctx, userPath(user.id), etag)) continue;
    await emailIndex.release(ctx, user.email, user.id);
    await ctx.secureStore.delete(otpPath(user.id));
    await directory.removeEntry(ctx, user.id);
    run.purged.pending += 1;
  }
}

/** Step 3: versions kept after an admin overwrite expire after 30 days. */
async function purgePrevious(ctx, run, now) {
  const names = (await listNames(ctx, run, 'templates/')).filter((p) => PREV_RE.test(p));
  await inBatches(run, names, async (pathname) => {
    const [, userId, templateId] = PREV_RE.exec(pathname);
    const record = await ctx.secureStore.getJson(pathname);
    if (!record) return;
    const kept = Date.parse(record.value && record.value.keptUntil);
    if (Number.isFinite(kept) && kept > now) return;
    if (!await deleteIfUnchanged(ctx, pathname, record.etag)) return;
    run.purged.prev += 1;
    await clearExpiredPrevUntil(ctx, userId, templateId, now);
  });
}

/** Step 4: code records with nothing outstanding and no sends in 24 hours. */
async function purgeCodes(ctx, run, now) {
  const names = (await listNames(ctx, run, 'otp/')).filter((p) => OTP_RE.test(p));
  await inBatches(run, names, async (pathname) => {
    const record = await ctx.secureStore.getJson(pathname);
    if (!record || !isStale(record.value, now)) return;
    if (await deleteIfUnchanged(ctx, pathname, record.etag)) run.purged.otp += 1;
  });
}

/** Step 5: audit events older than 400 days, found by file name alone. */
async function purgeAudit(ctx, run, now) {
  const oldest = audit.invertedTime(now - AUDIT_MAX_AGE);
  const names = (await listNames(ctx, run, 'audit/')).filter((p) => {
    const parts = audit.parseAuditPath(p);
    // A larger inverted time means an older event.
    return parts !== null && parts.inv > oldest;
  });
  await inBatches(run, names, async (pathname) => {
    await ctx.secureStore.delete(pathname);
    run.purged.audit += 1;
  });
}

/**
 * Step 6: content left behind by a deleted account (a template saved while
 * the account was being deleted). Files under templates/<id>/ and
 * photos/<id>/ whose user file no longer exists are removed; the user is
 * read again first, so an account created after the listing is never touched.
 * The admin's own workspace (SPEC 9.8) has no user file: the admin record is
 * read after the listing (its id is written before any workspace file), and
 * when it cannot be read nothing is deleted and the step is skipped.
 */
async function purgeOrphans(ctx, run) {
  const users = new Set();
  for (const pathname of await listNames(ctx, run, 'users/')) {
    const m = USER_RE.exec(pathname);
    if (m) users.add(m[1]);
  }
  run.userIds = new Set(users);
  const byUser = new Map();
  for (const prefix of ['templates/', 'photos/', 'activity/', 'cheques/']) {
    for (const pathname of await listNames(ctx, run, prefix)) {
      const m = OWNER_RE.exec(pathname);
      const owner = m ? m[1] || m[2] : null;
      if (!owner || users.has(owner)) continue;
      if (!byUser.has(owner)) byUser.set(owner, []);
      byUser.get(owner).push(pathname);
    }
  }
  if (!byUser.size) return;
  let admin;
  try {
    admin = await adminAccount.get(ctx);
  } catch (err) {
    ctx.log.warn('orphans_admin_unreadable', { error: errName(err) });
    throw new StepSkippedError();
  }
  if (admin && admin.account.workspaceId) byUser.delete(admin.account.workspaceId);
  for (const [userId, names] of byUser) {
    run.budget.check();
    if (await getUser(ctx, userId)) continue;
    await inBatches(run, names, async (pathname) => {
      await ctx.secureStore.delete(pathname);
      run.purged.orphans += 1;
    });
  }
}

/**
 * Step 'stats' (first run of each UTC month): anonymises, in the previous
 * and the current month's usage files, analytics entries of users that no
 * longer exist. It catches counts another instance flushed after a
 * deletion. Uses the user ids listed by an earlier step of this run (no
 * extra list); without them it is skipped. An id missing from that list is
 * checked with its user file before it is anonymised, so an account created
 * during the run is never touched. A few reads and at most 2 writes.
 */
async function sweepStats(ctx, run, now) {
  const month = monthOf(now);
  const state = await getCronState(ctx);
  if (state.statsMonth === month) return;
  if (!run.userIds) throw new StepSkippedError();
  const d = new Date(now);
  const previous = monthOf(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1));
  for (const m of [previous, month]) {
    run.budget.check();
    run.anonymised = (run.anonymised || 0) + await sweepMonth(ctx, m, run.userIds);
  }
  // Saved with the run's own state write at the end (no extra write).
  run.statsMonth = month;
}

/** Every prefix that holds stored objects, for the re-seal step. */
export const STORED_PREFIXES = Object.freeze([
  'users/', 'emails/', 'otp/', 'templates/', 'photos/', 'activity/', 'cheques/', 'audit/', 'admin/', 'meta/'
]);
/** At most this many objects are re-sealed per run (write budget). */
export const RESEAL_PER_RUN = 300;

/**
 * Step 8 (only while DATA_KEY_PREVIOUS is set): re-seals objects still
 * sealed under the previous key with the current DATA_KEY, so the previous
 * key can be removed. Each object is read raw, opened, sealed again and
 * written back only if it is unchanged (ifMatch). At most RESEAL_PER_RUN
 * objects per run, and none once the month's writes pass the lockout share
 * of the budget; the next run continues. The count of objects per key id is
 * returned and logged, so the operator knows when no object needs the
 * previous key any more (`remaining: 0`).
 */
async function resealObjects(ctx, run) {
  if (!ctx.config.keys.dataKeyPrevious) return;
  const current = ctx.config.keys.dataKeyId;
  const reseal = { keys: {}, resealed: 0, remaining: 0 };
  run.reseal = reseal;
  let budgetOk = true;
  if (ctx.usage) {
    const approx = await ctx.usage.getApproxWrites(monthOf(ctx.clock.now()));
    budgetOk = approx < LIMITS.blobWriteLimit * LIMITS.lockWriteBudgetShare;
  }
  const bump = (kid, n) => {
    reseal.keys[kid] = (reseal.keys[kid] || 0) + n;
  };
  for (const prefix of STORED_PREFIXES) {
    const names = await listNames(ctx, run, prefix);
    await inBatches(run, names, async (pathname) => {
      const raw = await ctx.store.read(pathname);
      if (!raw) return;
      const kid = envelopeKeyId(raw.text) || 'unknown';
      if (kid === current || !budgetOk || reseal.resealed >= RESEAL_PER_RUN) {
        bump(kid, 1);
        return;
      }
      reseal.resealed += 1;
      try {
        const value = ctx.envelope.open(pathname, raw.text);
        await ctx.secureStore.putJson(pathname, value, { ifMatch: raw.etag });
        bump(current, 1);
      } catch (err) {
        // Changed meanwhile (it was saved under the current key) or unreadable.
        reseal.resealed -= 1;
        if (!(err instanceof PreconditionFailedError)) ctx.log.warn('cron_reseal_failed', { path: pathname, error: errName(err) });
        bump(err instanceof PreconditionFailedError ? current : kid, 1);
      }
    });
  }
  reseal.remaining = Object.entries(reseal.keys).filter(([kid]) => kid !== current).reduce((sum, [, n]) => sum + n, 0);
  for (const [kid, count] of Object.entries(reseal.keys)) ctx.log.info('cron_reseal', { kid, count });
}

/** Step 7: makes the directory match the user files. */
async function reconcileDirectory(ctx, run) {
  const ids = new Set();
  for (const pathname of await listNames(ctx, run, 'users/')) {
    const m = USER_RE.exec(pathname);
    if (m && isId(m[1])) ids.add(m[1]);
  }
  run.userIds = new Set(ids);
  const dir = await directory.get(ctx);
  const listed = new Set(dir.users.map((e) => e.id));
  const missing = [...ids].filter((id) => !listed.has(id));
  const extra = dir.users.map((e) => e.id).filter((id) => !ids.has(id));
  for (const id of missing) {
    run.budget.check();
    const found = await getUser(ctx, id);
    if (!found) continue;
    const { index } = await getIndex(ctx, id);
    await directory.upsertEntry(ctx, directory.entryFromUser(found.user, { templates: index.items.length }));
    run.reconciled.added += 1;
  }
  for (const id of extra) {
    run.budget.check();
    // A user created after the listing is not removed: read it first.
    if (await getUser(ctx, id)) continue;
    await directory.removeEntry(ctx, id);
    run.reconciled.removed += 1;
  }
}

/**
 * Runs the daily job (SPEC 11). Every step catches its own errors, so one
 * failure does not stop the others; `ok` is false when any step failed or
 * the time budget ran out (`partial`). Work left over is done by the next run.
 * @param {object} ctx app context with secureStore, mail, config, log, clock
 * @param {{ budgetMs?: number, elapsedMs?: () => number }} [options] time budget
 *   (real time, not the app clock); `elapsedMs` is for tests
 * @returns {Promise<{ ok: boolean, partial: boolean, digest: boolean,
 *   purged: { pending: number, prev: number, otp: number, audit: number },
 *   reconciled: { added: number, removed: number },
 *   reminders: { sent: number, failed: number, carried: number, dropped: number, skipped: number } }>}
 */
export async function runDaily(ctx, options = {}) {
  const now = ctx.clock.now();
  const failed = [];
  const run = {
    budget: makeBudget(options.budgetMs === undefined ? TIME_BUDGET_MS : options.budgetMs, options.elapsedMs),
    purged: { pending: 0, prev: 0, otp: 0, audit: 0, orphans: 0 },
    reconciled: { added: 0, removed: 0 },
    reminders: { sent: 0, failed: 0, carried: 0, dropped: 0, skipped: 0 }
  };
  const skipped = [];
  let digest = false;

  async function step(name, fn) {
    if (!run.budget.left()) {
      skipped.push(name);
      return;
    }
    try {
      await fn();
    } catch (err) {
      if (err instanceof OutOfTimeError || err instanceof StepSkippedError) {
        skipped.push(name);
        return;
      }
      failed.push(name);
      ctx.log.warn('cron_step_failed', { route: name, error: errName(err) });
    }
  }

  let dir = null;
  await step('directory', async () => {
    dir = await directory.get(ctx);
  });

  if (dir) {
    await step('digest', async () => {
      digest = await sendDigest(ctx, dir, now);
    });
  }
  await step('reminders', () => sendReminders(ctx, run, now));
  if (dir) await step('pending', () => purgePending(ctx, run, dir, now));
  await step('prev', () => purgePrevious(ctx, run, now));
  await step('otp', () => purgeCodes(ctx, run, now));
  await step('audit', () => purgeAudit(ctx, run, now));
  await step('orphans', () => purgeOrphans(ctx, run));
  await step('reconcile', () => reconcileDirectory(ctx, run));
  await step('stats', () => sweepStats(ctx, run, now));
  await step('reseal', () => resealObjects(ctx, run));

  // Recording the run is short and always attempted, even past the budget.
  const partial = skipped.length > 0;
  if (partial) ctx.log.warn('cron_partial', { route: skipped.join(',') });
  try {
    const patch = { lastRunAt: new Date(now).toISOString() };
    if (run.statsMonth) patch.statsMonth = run.statsMonth;
    await updateCronState(ctx, patch);
  } catch (err) {
    failed.push('meta');
    ctx.log.warn('cron_step_failed', { route: 'meta', error: errName(err) });
  }

  const { purged, reconciled, reseal } = run;
  const total = purged.pending + purged.prev + purged.otp + purged.audit + purged.orphans;
  if (total > 0) {
    try {
      await audit.append(ctx, {
        actor: 'system',
        action: 'system.purge',
        detail: 'Daily clean-up: ' + purged.pending + ' pending requests, ' + purged.prev + ' kept versions, '
          + purged.otp + ' code records, ' + purged.audit + ' audit events, ' + purged.orphans + ' files of deleted accounts'
      });
    } catch (err) {
      failed.push('audit_log');
      ctx.log.warn('cron_step_failed', { route: 'audit_log', error: errName(err) });
    }
  }
  ctx.log.info('cron_done', { count: total, error: failed.length ? failed.join(',') : undefined });
  const out = { ok: failed.length === 0 && !partial, partial, digest, purged, reconciled, reminders: run.reminders };
  // Only while a previous data key is configured.
  if (reseal) out.reseal = reseal;
  return out;
}

/**
 * Registers GET /api/cron/daily. Vercel Cron calls it with
 * `Authorization: Bearer <CRON_SECRET>`; anything else answers 401. There is
 * no Origin check because the caller is not a page.
 * @param {{ add: Function }} router
 */
export function registerRoutes(router) {
  router.add('GET', '/cron/daily', async (ctx) => {
    if (!isCronAuthorized(ctx.req.headers.authorization, ctx.config.cronSecret)) {
      throw new HttpError(401, 'unauthorized');
    }
    return runDaily(ctx);
  }, { origin: false });
}
