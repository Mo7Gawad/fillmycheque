/*
 * fillmycheque - cheque records of the signed-in user or the admin's workspace (/api/cheques, /api/admin/workspace/cheques)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { daysUntil, isChequeStatus, normaliseAmount, uaeDay } from '../../public/js/shared/cheques.js';
import { LIMITS } from '../../public/js/shared/limits.js';
import { invalidInput } from '../http/guards.js';
import { HttpError, reply } from '../http/respond.js';
import * as chequeDue from '../repo/cheque-due.js';
import * as cheques from '../repo/cheques.js';
import { validBeneficiary, validChequeDate, validChequeNo, validNote, validTemplateName, validWords } from '../validate.js';

const CREATE_FIELDS = ['chequeDate', 'beneficiary', 'amount', 'words', 'wordsLang', 'templateName', 'chequeNo', 'note'];
const PATCH_FIELDS = ['rev', 'status', 'chequeNo', 'note'];

function notFound() {
  return new HttpError(404, 'not_found');
}

function optionalTemplateName(value) {
  if (value === undefined || value === null || value === '') return '';
  const name = validTemplateName(value);
  if (!name) invalidInput('templateName');
  return name;
}

function chequeNoOf(value) {
  const no = validChequeNo(value);
  if (no === null) invalidInput('chequeNo');
  return no;
}

function noteOf(value) {
  const note = validNote(value, LIMITS.chequeNoteMax);
  if (note === null) invalidInput('note');
  return note;
}

/**
 * Reads and checks a new record. Every field is checked again here, even
 * though the page checks them too.
 * @param {object} body
 * @param {string} today UAE day
 * @returns {object}
 */
function recordInput(body, today) {
  const chequeDate = validChequeDate(body.chequeDate, today);
  if (!chequeDate) invalidInput('chequeDate');
  const beneficiary = validBeneficiary(body.beneficiary);
  if (!beneficiary) invalidInput('beneficiary');
  const amount = normaliseAmount(body.amount);
  if (!amount) invalidInput('amount');
  const words = validWords(body.words);
  if (words === null) invalidInput('words');
  const wordsLang = body.wordsLang === undefined ? 'en' : body.wordsLang;
  if (wordsLang !== 'en' && wordsLang !== 'ar') invalidInput('wordsLang');
  return {
    chequeDate, beneficiary, amount, words, wordsLang,
    templateName: optionalTemplateName(body.templateName),
    chequeNo: chequeNoOf(body.chequeNo),
    note: noteOf(body.note)
  };
}

function handlers(kind) {
  return {
    async list(ctx) {
      const items = await cheques.list(ctx, ctx.auth.owner);
      return { items, limits: { max: LIMITS.chequeRecordsMax, scheduledMax: LIMITS.chequeScheduledMax } };
    },

    async create(ctx) {
      const input = recordInput(ctx.body, uaeDay(ctx.now));
      const item = await cheques.create(ctx, ctx.auth.owner, input);
      return reply(201, { item });
    },

    async update(ctx) {
      const { rev, status } = ctx.body;
      if (!Number.isInteger(rev) || rev < 1) invalidInput('rev');
      if (status !== undefined && !isChequeStatus(status)) invalidInput('status');
      const change = { rev, status };
      if (ctx.body.chequeNo !== undefined) change.chequeNo = chequeNoOf(ctx.body.chequeNo);
      if (ctx.body.note !== undefined) change.note = noteOf(ctx.body.note);
      const out = await cheques.update(ctx, ctx.auth.owner, ctx.params.id, change);
      if (!out) throw notFound();
      const { item, before, items } = out;
      const today = uaeDay(ctx.now);
      // A cheque that becomes Scheduled with a date still to come goes into
      // the reminder index (tried twice). The record is already saved: when
      // the index cannot be written the answer says so (reminders: false),
      // and the page tells the user to move the cheque back and schedule it
      // again.
      if (item.status === 'scheduled' && before.status !== 'scheduled' && daysUntil(item.chequeDate, today) > 0) {
        const entry = { o: ctx.auth.owner, k: kind, r: item.id, d: item.chequeDate };
        const opts = { today, liveIds: items.map((i) => i.id) };
        for (let attempt = 1; attempt <= 2; attempt++) {
          try {
            await chequeDue.upsert(ctx, entry, opts);
            break;
          } catch (err) {
            ctx.log.warn('cheque_due_failed', { attempt, error: err && err.name ? err.name : 'Error' });
            if (attempt === 2) return { item, reminders: false };
          }
        }
      }
      return { item };
    },

    async remove(ctx) {
      if (!(await cheques.remove(ctx, ctx.auth.owner, ctx.params.id))) throw notFound();
      return { ok: true };
    }
  };
}

/**
 * Registers one set of cheque record routes (SPEC 9.11) under `prefix`,
 * guarded by `auth`. Every route works only on the records of the owner of
 * the session (`ctx.auth.owner`), so an id of someone else's record
 * answers 404. Writes are limited per account (429 rate_limited) and by
 * the content share of the monthly write budget (503 service_paused).
 * Records are the owner's own data: no audit or activity entry is made.
 * @param {{ add: Function }} router
 * @param {{ prefix: string, auth: string, kind: 'u'|'w' }} options kind: reminder recipient (user or admin)
 */
export function registerChequeRoutes(router, { prefix, auth, kind }) {
  const h = handlers(kind);
  const WRITE = { auth, userRateGroup: 'writes', writeBudget: 'content' };
  const READ = { auth, userRateGroup: 'reads' };
  router.add('GET', prefix, h.list, READ);
  router.add('POST', prefix, h.create, { ...WRITE, fields: CREATE_FIELDS });
  router.add('PATCH', prefix + '/:id', h.update, { ...WRITE, fields: PATCH_FIELDS });
  router.add('DELETE', prefix + '/:id', h.remove, WRITE);
}

/**
 * Registers the cheque record routes of users (/cheques) and of the
 * admin's own workspace (/admin/workspace/cheques).
 * @param {{ add: Function }} router
 */
export function registerRoutes(router) {
  registerChequeRoutes(router, { prefix: '/cheques', auth: 'user', kind: 'u' });
  registerChequeRoutes(router, { prefix: '/admin/workspace/cheques', auth: 'adminWorkspace', kind: 'w' });
}
