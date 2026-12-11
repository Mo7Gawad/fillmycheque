/*
 * fillmycheque - admin support mode: view and fix a user's templates (/api/admin/support/*)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { LIMITS } from '../../public/js/shared/limits.js';
import { auditQuietly } from '../auth/admin-factors.js';
import { updateAdminCookie } from '../auth/admin-guard.js';
import { sendQuietlyToUser } from '../auth/user-account.js';
import { isId, newId } from '../crypto/ids.js';
import { invalidInput, requireLayout } from '../http/guards.js';
import { HttpError } from '../http/respond.js';
import { mailLang } from '../mail/lang.js';
import { contentWritesAllowed, writeAllowanceFor } from '../http/user-limit.js';
import * as activity from '../repo/activity.js';
import * as adminAccount from '../repo/admin-account.js';
import * as photos from '../repo/photos.js';
import * as templates from '../repo/templates.js';
import { monthOf } from '../storage/usage.js';
import { validCheque, validFields, validNote, validNudge, validTemplateName } from '../validate.js';
import { loadUser } from './admin-users.js';

const DAY = 24 * 60 * 60 * 1000;
// Views already recorded in this support session, kept in the sealed admin
// cookie so reloading a template does not write the audit log again.
const MAX_SEEN = 24;
const SEEN_RE = /^[tpx]:[A-Za-z0-9_-]{22}$/;
const LABELS = Object.freeze({
  date: 'Date',
  payee: 'Beneficiary',
  words1: 'Words line 1',
  words2: 'Words line 2',
  figures: 'Amount',
  nudge: 'Shift',
  cheque: 'Cheque'
});

function size(pt) {
  return pt === null ? 'auto' : String(pt) + ' pt';
}

/**
 * Describes a support change for the audit log and the user's activity,
 * in the coordinates the editor shows (stored value plus the scan offset),
 * in centimetres: for example "Amount X 13.99 cm → 13.79 cm; Date width
 * 5.2 cm → 4.9 cm; Shift Y 0 cm → 0.05 cm; Cheque Emirates NBD 19.5 × 9.5 cm,
 * middle → Other bank 18 × 8.5 cm, right". Values that look the same at
 * 0.01 cm are shown with 0.001 cm.
 * @param {{ fields: object, nudge: object, cheque?: object }} from
 * @param {{ fields: object, nudge: object, cheque?: object }} to
 * @returns {string|null} null when nothing changed
 */
export function supportDetail(from, to) {
  const parts = [];
  for (const key of templates.changedKeys(from, to)) {
    if (key === 'cheque') {
      parts.push(LABELS.cheque + ' ' + templates.chequeText(from.cheque) + ' → ' + templates.chequeText(to.cheque));
      continue;
    }
    if (key === 'nudge') {
      if (from.nudge.x !== to.nudge.x) parts.push('Shift X ' + templates.cmPair(from.nudge.x, to.nudge.x));
      if (from.nudge.y !== to.nudge.y) parts.push('Shift Y ' + templates.cmPair(from.nudge.y, to.nudge.y));
      continue;
    }
    const a = from.fields[key];
    const b = to.fields[key];
    if (a.x !== b.x) parts.push(LABELS[key] + ' X ' + templates.cmPair(a.x + LIMITS.scanDx, b.x + LIMITS.scanDx));
    if (a.y !== b.y) parts.push(LABELS[key] + ' Y ' + templates.cmPair(a.y + LIMITS.scanDy, b.y + LIMITS.scanDy));
    if (a.w !== b.w) parts.push(LABELS[key] + ' width ' + templates.cmPair(a.w, b.w));
    if (a.pt !== b.pt) parts.push(LABELS[key] + ' size ' + size(a.pt) + ' → ' + size(b.pt));
  }
  if (!parts.length) return null;
  const text = parts.join('; ');
  return text.length > 300 ? text.slice(0, 299) + '…' : text;
}

function nameKey(name) {
  return String(name).normalize('NFC').toLowerCase();
}

function cut(text, max) {
  return [...text].slice(0, max).join('').trimEnd();
}

/**
 * Picks the name of a new version: "<name> V2", then V3 and so on (a name
 * that already ends in "V<n>" continues from n + 1), shortened so the whole
 * name fits in 60 characters and unique among the user's templates.
 * @param {string} original
 * @param {{ name: string }[]} items the user's index items
 * @returns {string}
 */
export function nextVersionName(original, items) {
  const taken = new Set(items.map((i) => nameKey(i.name)));
  const m = /^(.*\S)\s+V(\d{1,4})$/.exec(original);
  const base = m ? m[1] : original;
  for (let n = m ? Number(m[2]) + 1 : 2; n < 10000; n++) {
    const suffix = ' V' + n;
    const name = cut(base, LIMITS.templateNameMax - suffix.length) + suffix;
    if (!taken.has(nameKey(name))) return name;
  }
  // More versions than the template cap allows; the create step refuses it.
  return cut(base, LIMITS.templateNameMax);
}

function supportNotStarted() {
  return new HttpError(403, 'support_not_started');
}

/**
 * The support context of this request. It must be named by the admin cookie
 * and match the copy kept with this admin session on the server (same user
 * and same support session id); ending support, starting it for another
 * user or removing the user clears the server copy, so an older copy of the
 * cookie stops working at once. `notified` comes from the server copy.
 */
function currentSupport(ctx) {
  const sup = ctx.auth.session.sup;
  if (!sup || typeof sup !== 'object' || !isId(sup.uid) || !isId(sup.id)) return null;
  const stored = adminAccount.supportOf(ctx.auth.account, ctx.auth.session.sid);
  if (!stored || stored.uid !== sup.uid || stored.id !== sup.id) return null;
  const seen = Array.isArray(sup.v) ? sup.v.filter((k) => typeof k === 'string' && SEEN_RE.test(k)).slice(-MAX_SEEN) : [];
  return { uid: sup.uid, id: sup.id, notified: stored.notified, v: seen };
}

/** The support context named by the cookie alone (used only to end it). */
function cookieSupport(ctx) {
  const sup = ctx.auth.session.sup;
  return sup && typeof sup === 'object' && isId(sup.uid) && isId(sup.id) ? { uid: sup.uid, id: sup.id } : null;
}

/**
 * Records a support view at most once per session and view key. Views are
 * reads, so when the month's content write budget or the admin's own
 * monthly share is used up (or the usage meter cannot be read) nothing is
 * written and the view still works. Only the first view, which writes the
 * audit entry, counts toward the admin's per-minute write limit; reloading
 * an already recorded view does not.
 * @param {object} ctx
 * @param {{ v: string[] }} sup
 * @param {string} key 't:<id>' template, 'p:<id>' photo, 'x:<id>' refused photo
 * @param {() => Promise<void>} write
 */
async function recordViewOnce(ctx, sup, key, write) {
  if (sup.v.includes(key)) return;
  if (ctx.usage) {
    const month = monthOf(ctx.now);
    let approx;
    let used = 0;
    try {
      approx = await ctx.usage.getApproxWrites(month);
      if (ctx.principal && typeof ctx.usage.getAccountWrites === 'function') {
        used = await ctx.usage.getAccountWrites(month, ctx.principal);
      }
    } catch {
      approx = Infinity;
    }
    if (!contentWritesAllowed(approx)) return;
    if (ctx.principal && used >= writeAllowanceFor(ctx.principal, ctx.config && ctx.config.maxUsers)) return;
  }
  if (ctx.userLimiter && ctx.principal) {
    // The view is refused rather than shown without its audit entry.
    const limited = ctx.userLimiter.check(ctx.principal, 'writes');
    if (!limited.ok) throw new HttpError(429, 'rate_limited', { retryAfter: limited.retryAfter });
  }
  await write();
  updateAdminCookie(ctx, ctx.res, { sup: { ...sup, v: [...sup.v, key].slice(-MAX_SEEN) } });
}

/**
 * Requires support mode for the user in the path (403 support_not_started
 * otherwise) and reads that user fresh, so permission changes the user
 * makes while the admin is working apply at once.
 */
/**
 * The admin's own workspace is never a support target: it has no user
 * file, and this check keeps it so even if one were ever created.
 */
function notWorkspace(ctx, uid) {
  if (ctx.auth.account.workspaceId && uid === ctx.auth.account.workspaceId) throw new HttpError(404, 'not_found');
}

async function requireSupport(ctx) {
  notWorkspace(ctx, ctx.params.uid);
  const sup = currentSupport(ctx);
  if (!sup || sup.uid !== ctx.params.uid) throw supportNotStarted();
  const { user } = await loadUser(ctx, sup.uid);
  if (user.status === 'pending') throw supportNotStarted();
  // A blocked user's templates are not opened or changed in support mode.
  if (user.status !== 'active') throw new HttpError(409, 'invalid_state');
  return { sup, user };
}

async function loadTemplate(ctx, userId, templateId) {
  const found = await templates.getTemplate(ctx, userId, templateId);
  if (!found) throw new HttpError(404, 'not_found');
  return found;
}

/**
 * Writes the audit event and the user's activity item for one support
 * action. Both are records of an action that already happened, so a
 * failure is logged (ids only) and does not fail the request.
 */
async function record(ctx, user, event, item, opts = {}) {
  await auditQuietly(ctx, { userId: user.id, userEmail: user.email, ...event });
  if (!item) return;
  try {
    await activity.append(ctx, user.id, { action: event.action, templateId: event.templateId || null, ...item }, opts);
  } catch (err) {
    ctx.log.warn('activity_failed', { uid: user.id, error: err && err.name ? err.name : 'Error' });
  }
}

/**
 * Sends the one "your template was changed" email of a support session and
 * marks the session as notified in the admin cookie. When the relay fails,
 * the next change of the session tries again.
 */
async function notifyOnce(ctx, sup, user, templateName, note) {
  if (sup.notified) return;
  const sent = await sendQuietlyToUser(ctx, user, 'support_change', { templateName, note: note || '' }, mailLang(ctx, user.lang));
  if (!sent) return;
  // Kept on the server, so a replayed cookie cannot send the email again.
  try {
    await adminAccount.setSupport(ctx, ctx.auth.session.sid, { uid: sup.uid, id: sup.id, notified: true });
  } catch (err) {
    ctx.log.warn('support_state_failed', { uid: user.id, error: err && err.name ? err.name : 'Error' });
  }
  updateAdminCookie(ctx, ctx.res, { sup: { ...ctx.auth.session.sup, notified: true } });
}

/** Validates the optional admin note (0-200 plain characters); empty gives null. */
function supportNote(value) {
  const note = validNote(value, LIMITS.supportNoteMax);
  if (note === null) invalidInput('note');
  return note || null;
}

async function start(ctx) {
  notWorkspace(ctx, ctx.params.uid);
  const { user } = await loadUser(ctx, ctx.params.uid);
  // Only active accounts: pending requests have no templates, and blocked
  // users are not helped (nor emailed) until they are unblocked.
  if (user.status !== 'active') throw new HttpError(409, 'invalid_state');
  const previous = currentSupport(ctx);
  if (previous && previous.uid !== user.id) {
    await auditQuietly(ctx, { action: 'support.ended', userId: previous.uid, detail: 'Ended by starting support for another user' });
  }
  const sup = { uid: user.id, id: newId(), notified: false };
  // The server copy replaces any earlier support session of this admin session.
  await adminAccount.setSupport(ctx, ctx.auth.session.sid, sup, { from: { account: ctx.auth.account, etag: ctx.auth.etag } });
  updateAdminCookie(ctx, ctx.res, { sup });
  await record(ctx, user,
    { action: 'support.started', detail: 'Fresh authenticator code used' },
    { detail: 'The admin opened your templates to help you' });
  const { index } = await templates.getIndex(ctx, user.id);
  return {
    user: { id: user.id, email: user.email, name: user.name, status: user.status, perms: { ...user.perms } },
    items: index.items
  };
}

async function end(ctx) {
  const sup = currentSupport(ctx);
  // Cleared on the server first: copies of the cookie stop working too.
  if (sup || cookieSupport(ctx) || adminAccount.supportOf(ctx.auth.account, ctx.auth.session.sid)) {
    await adminAccount.setSupport(ctx, ctx.auth.session.sid, null, { from: { account: ctx.auth.account, etag: ctx.auth.etag } });
  }
  updateAdminCookie(ctx, ctx.res, { sup: null });
  if (sup) {
    // The user may have been removed meanwhile; the event is still kept.
    const found = await loadUser(ctx, sup.uid).catch(() => null);
    const user = found ? found.user : { id: sup.uid, email: null };
    await record(ctx, user, { action: 'support.ended', detail: 'Support session ended' },
      found ? { detail: 'The admin finished helping with your templates' } : null);
  }
  return { ok: true };
}

async function viewTemplate(ctx) {
  requireLayout(ctx);
  const { sup, user } = await requireSupport(ctx);
  const { template } = await loadTemplate(ctx, user.id, ctx.params.tid);
  await recordViewOnce(ctx, sup, 't:' + template.id, () => record(ctx, user,
    { action: 'support.viewed_template', templateId: template.id, templateName: template.name, detail: 'Opened in support mode' },
    { templateName: template.name, detail: 'Viewed template "' + template.name + '"' }));
  return { template: templates.publicTemplate(template) };
}

async function viewPhoto(ctx) {
  const { sup, user } = await requireSupport(ctx);
  if (!user.perms.photo) {
    // Refused before anything of the photo is read.
    if (isId(ctx.params.tid)) {
      await recordViewOnce(ctx, sup, 'x:' + ctx.params.tid, () => auditQuietly(ctx, {
        action: 'support.viewed_template', userId: user.id, userEmail: user.email,
        templateId: ctx.params.tid, detail: 'Photo not loaded (not allowed)'
      }));
    }
    throw new HttpError(403, 'photo_not_allowed');
  }
  const { template } = await loadTemplate(ctx, user.id, ctx.params.tid);
  const photo = await photos.get(ctx, user.id, template.id);
  if (!photo) throw new HttpError(404, 'not_found');
  await recordViewOnce(ctx, sup, 'p:' + template.id, () => record(ctx, user,
    { action: 'support.viewed_photo', templateId: template.id, templateName: template.name, detail: 'Cheque photo viewed' },
    { templateName: template.name, detail: 'Viewed the cheque photo of "' + template.name + '"' }));
  return photo;
}

async function replacePhoto(ctx) {
  const { sup, user } = await requireSupport(ctx);
  if (!user.perms.photo) throw new HttpError(403, 'photo_not_allowed');
  const note = supportNote(ctx.body.note);
  const { template, etag } = await loadTemplate(ctx, user.id, ctx.params.tid);
  // Only a photo the user chose to keep in their account can be replaced:
  // uploading one would override their "keep on this device" choice. The
  // write is conditional on the template just read, so a change by the user
  // in between answers 409 conflict instead of turning the photo online.
  if (!template.photoOnline) throw new HttpError(409, 'photo_not_online');
  const out = await photos.replaceOnline(ctx, user.id, template.id, ctx.body.data, etag);
  await record(ctx, user,
    { action: 'support.replaced_photo', templateId: template.id, templateName: template.name, detail: 'Cheque photo replaced', note },
    { templateName: template.name, note, detail: 'Replaced the cheque photo of "' + template.name + '"' });
  await notifyOnce(ctx, sup, user, template.name, note);
  return { ok: true, bytes: out.bytes };
}

function saveInput(body) {
  const mode = body.mode === undefined ? 'new' : body.mode;
  if (mode !== 'new' && mode !== 'overwrite') invalidInput('mode');
  if (body.confirmOverwrite !== undefined && typeof body.confirmOverwrite !== 'boolean') invalidInput('confirmOverwrite');
  if (body.baseRev !== undefined && (!Number.isInteger(body.baseRev) || body.baseRev < 1)) invalidInput('baseRev');
  const fields = validFields(body.fields);
  if (!fields) invalidInput('fields');
  const nudge = validNudge(body.nudge);
  if (!nudge) invalidInput('nudge');
  // Absent: the source template's cheque is kept.
  let cheque;
  if (body.cheque !== undefined) {
    cheque = validCheque(body.cheque);
    if (!cheque) invalidInput('cheque');
  }
  let name;
  if (body.name !== undefined) {
    name = validTemplateName(body.name);
    if (!name) invalidInput('name');
  }
  return { mode, confirm: body.confirmOverwrite === true, baseRev: body.baseRev, fields, nudge, cheque, name, note: supportNote(body.note) };
}

async function restorePrevious(ctx, userId, templateId, before) {
  const pathname = templates.prevPath(userId, templateId);
  try {
    if (before) await ctx.secureStore.putJson(pathname, before.value);
    else await ctx.secureStore.delete(pathname);
  } catch (err) {
    ctx.log.warn('prev_restore_failed', { uid: userId, tid: templateId, error: err && err.name ? err.name : 'Error' });
  }
}

async function saveNew(ctx, user, source, input, origin) {
  const { index } = await templates.getIndex(ctx, user.id);
  const name = input.name || nextVersionName(source.name, index.items);
  // A new version always starts "not ready": the user confirms it with a test print.
  return templates.createTemplate(ctx, user.id, {
    name, fields: input.fields, nudge: input.nudge, cheque: input.cheque || source.cheque, ready: false, origin, updatedBy: 'admin'
  });
}

/**
 * Overwrites a template after keeping the current version for 30 days, so
 * the user can revert it. When the save fails (a user save in between gives
 * 409 conflict) the kept copy that was there before is put back.
 */
async function overwrite(ctx, user, found, input, origin) {
  const source = found.template;
  if (source.rev !== input.baseRev) throw new templates.ConflictError(source);
  const keptUntil = new Date(ctx.now + LIMITS.prevKeptFor).toISOString();
  const { index } = await templates.getIndex(ctx, user.id);
  const item = index.items.find((i) => i.id === source.id) || null;
  const before = await ctx.secureStore.getJson(templates.prevPath(user.id, source.id));
  await templates.keepPrevious(ctx, user.id, source.id, source, item, keptUntil);
  let saved;
  try {
    saved = await templates.saveTemplate(ctx, user.id, source.id, {
      baseRev: input.baseRev, name: input.name, fields: input.fields, nudge: input.nudge, cheque: input.cheque,
      updatedBy: 'admin', origin, prevUntil: keptUntil
    });
  } catch (err) {
    await restorePrevious(ctx, user.id, source.id, before);
    throw err;
  }
  if (!saved) {
    await restorePrevious(ctx, user.id, source.id, before);
    throw new HttpError(404, 'not_found');
  }
  return saved;
}

async function save(ctx) {
  requireLayout(ctx);
  const { sup, user } = await requireSupport(ctx);
  if (!user.perms.editPositions) throw new HttpError(403, 'edit_not_allowed');
  const input = saveInput(ctx.body);
  if (input.mode === 'overwrite') {
    if (!input.confirm) throw new HttpError(400, 'confirm_required');
    if (input.baseRev === undefined) invalidInput('baseRev');
  }
  const found = await loadTemplate(ctx, user.id, ctx.params.tid);
  const source = found.template;
  const target = { fields: input.fields, nudge: input.nudge, cheque: input.cheque || source.cheque };
  const changed = templates.changedKeys(source, target);
  const detail = supportDetail(source, target) || 'No position changes';
  const origin = {
    kind: input.mode === 'new' ? 'added' : 'edited',
    at: new Date(ctx.now).toISOString(),
    note: input.note,
    changed,
    ack: false
  };

  let saved;
  if (input.mode === 'new') {
    saved = await saveNew(ctx, user, source, input, origin);
    await record(ctx, user,
      { action: 'support.saved_new', templateId: saved.id, templateName: saved.name, detail: 'From "' + source.name + '": ' + detail, note: input.note },
      { templateName: saved.name, note: input.note, detail: 'Added as a new template from "' + source.name + '": ' + detail, revertable: false });
  } else {
    saved = await overwrite(ctx, user, found, input, origin);
    await record(ctx, user,
      { action: 'support.overwrote', templateId: saved.id, templateName: saved.name, detail, note: input.note },
      { templateName: saved.name, note: input.note, detail, revertable: true },
      // Only the newest overwrite can be reverted: its copy replaced older ones.
      { settleTemplate: saved.id });
  }
  await notifyOnce(ctx, sup, user, saved.name, input.note);
  return { template: templates.publicTemplate(saved) };
}

/**
 * Registers the support-mode routes (SPEC 9.6). Starting needs a fresh
 * authenticator code; every other route needs an admin session whose
 * support context names the user in the path (403 support_not_started).
 * The user's two permissions are checked on the server for every request:
 * photo routes need `perms.photo`, saves need `perms.editPositions`.
 * @param {{ add: Function }} router
 */
export function registerRoutes(router) {
  const ADMIN = { auth: 'admin' };
  // Writes to the user's content follow the same per-minute and per-day
  // limits as the user's own template saves. Their storage writes are
  // charged to the admin's own monthly share (adminWriteAllowance), never
  // to the user's.
  const WRITE = { ...ADMIN, userRateGroup: 'writes', writeBudget: 'content' };
  router.add('POST', '/admin/support/:uid/start', start, { auth: 'adminFresh', fields: [] });
  router.add('POST', '/admin/support/end', end, { ...ADMIN, fields: [] });
  // Views are reads: they use the admin's read limit. Each view is recorded
  // once per support session (only while the budget allows); that first
  // audit write alone takes one step of the write limit and is charged to
  // the admin's monthly share.
  const VIEW = { ...ADMIN, userRateGroup: 'reads', chargeWrites: true };
  router.add('GET', '/admin/support/:uid/templates/:tid', viewTemplate, VIEW);
  router.add('GET', '/admin/support/:uid/templates/:tid/photo', viewPhoto, VIEW);
  router.add('PUT', '/admin/support/:uid/templates/:tid/photo', replacePhoto, {
    ...WRITE, fields: ['data', 'note'], bodyLimit: LIMITS.photoBodyLimit
  });
  router.add('POST', '/admin/support/:uid/templates/:tid/save', save, {
    ...WRITE, fields: ['mode', 'confirmOverwrite', 'baseRev', 'fields', 'nudge', 'cheque', 'name', 'note']
  });
}
