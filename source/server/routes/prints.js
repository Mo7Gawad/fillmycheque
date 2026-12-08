/*
 * fillmycheque - print reports: completed print dialogs per day, counts only (/api/prints)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { LIMITS } from '../../public/js/shared/limits.js';
import { invalidInput } from '../http/guards.js';
import { writeAllowanceFor } from '../http/user-limit.js';
import { monthOf } from '../storage/usage.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isCount(value) {
  return Number.isInteger(value) && value >= 0 && value <= LIMITS.printReportMax;
}

/**
 * Checks a print report body: `days` is a list of 1 to 7 entries
 * { day: 'yyyy-mm-dd', r, t }, each day today or one of the 6 UTC days
 * before, no day twice, and r and t whole numbers from 0 to
 * LIMITS.printReportMax. Anything else answers 400 invalid_input. Nothing
 * else is accepted, so no cheque content can ever be sent here. Days of
 * an earlier month are accepted only on the first UTC day of a month (a
 * late report); later they are ignored, so a report never costs a write to
 * a closed month's file.
 * @param {unknown} days
 * @param {number} now
 * @returns {{ day: string, r: number, t: number }[]}
 */
export function parseReport(days, now) {
  if (!Array.isArray(days) || days.length < 1 || days.length > LIMITS.printReportDays) invalidInput('days');
  const allowed = new Set();
  for (let i = 0; i < LIMITS.printReportDays; i++) allowed.add(new Date(now - i * DAY_MS).toISOString().slice(0, 10));
  const seen = new Set();
  const out = [];
  const today = new Date(now).toISOString();
  const thisMonth = today.slice(0, 7);
  const firstDay = today.slice(8, 10) === '01';
  for (const entry of days) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) invalidInput('days');
    const keys = Object.keys(entry);
    if (keys.some((k) => k !== 'day' && k !== 'r' && k !== 't')) invalidInput('days');
    const { day, r, t } = entry;
    if (typeof day !== 'string' || !DATE_RE.test(day) || !allowed.has(day) || seen.has(day)) invalidInput('days');
    if (!isCount(r) || !isCount(t)) invalidInput('days');
    seen.add(day);
    if (day.slice(0, 7) !== thisMonth && !firstDay) continue;
    if (r + t > 0) out.push({ day, r, t });
  }
  return out;
}

/**
 * Tells whether a report may be flushed to storage at once for the limiter
 * principal: it still has immediate flushes left today in this instance and
 * its monthly write allowance is not used up (the flush write is charged to
 * it). Otherwise the report waits for the next normal flush.
 * @param {object} ctx
 * @returns {Promise<string|null>} the principal to charge, or null
 */
async function instantCharge(ctx) {
  const principal = ctx.principal;
  const usage = ctx.usage;
  if (!principal || typeof usage.canFlushReport !== 'function' || !usage.canFlushReport(principal)) return null;
  if (typeof usage.getAccountWrites !== 'function') return null;
  try {
    const used = await usage.getAccountWrites(monthOf(ctx.now), principal);
    return used < writeAllowanceFor(principal, ctx.config && ctx.config.maxUsers) ? principal : null;
  } catch {
    return null;
  }
}

/**
 * Builds the handler of a report route.
 * @param {(ctx: object) => string} keyOf analytics key of the signed-in account
 */
function reportHandler(keyOf) {
  return async (ctx) => {
    const days = parseReport(ctx.body.days, ctx.now);
    if (days.length && ctx.usage && typeof ctx.usage.recordPrints === 'function') {
      ctx.usage.recordPrints(keyOf(ctx), days, await instantCharge(ctx));
    }
    return { ok: true };
  };
}

/**
 * Registers the print report routes (SPEC 9.9). The page reports how many
 * print dialogs completed after its Print and Test print buttons, per UTC
 * day; the counts are buffered by the usage meter (no write of their own)
 * and capped per account and day when stored. A user session reports for
 * the user; the admin's own workspace reports under 'admin', apart from
 * the users. Both need the same-origin check of every POST and the
 * 'reports' per-account limit. The workspace route uses the
 * 'adminWorkspaceReport' guard, which never extends the admin session's
 * idle time (a report is sent without an admin action).
 * @param {{ add: Function }} router
 */
export function registerRoutes(router) {
  const opts = { userRateGroup: 'reports', fields: ['days'], bodyLimit: 4096 };
  router.add('POST', '/prints', reportHandler((ctx) => 'u:' + ctx.auth.user.id), { ...opts, auth: 'user' });
  router.add('POST', '/admin/workspace/prints', reportHandler(() => 'admin'), { ...opts, auth: 'adminWorkspaceReport' });
}
