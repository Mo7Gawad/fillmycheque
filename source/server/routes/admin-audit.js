/*
 * fillmycheque - admin audit log page data (/api/admin/audit)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { invalidInput } from '../http/guards.js';
import * as audit from '../repo/audit.js';

function daysParam(query) {
  const text = query.get('days');
  if (text === null || text === '') return 30;
  if (!/^\d{1,3}$/.test(text)) invalidInput('days');
  return Number(text);
}

/**
 * Lists audit events, 20 per page, newest first. Filters: `user` (user
 * id), `action` (an action name such as "support.saved_new"), `days`
 * (1-365, default 30) and `cursor` from the previous page. Invalid
 * filters answer 400 invalid_input.
 */
async function listAudit(ctx) {
  const out = await audit.list(ctx, {
    user: ctx.query.get('user') || null,
    action: ctx.query.get('action') || null,
    days: daysParam(ctx.query),
    cursor: ctx.query.get('cursor') || null
  });
  return {
    items: out.items.map((e) => ({
      id: e.id,
      at: e.at,
      action: e.action,
      actor: e.actor,
      userId: e.userId,
      userEmail: e.userEmail,
      templateName: e.templateName,
      detail: e.detail,
      note: e.note
    })),
    cursor: out.cursor
  };
}

/**
 * Registers the audit log route (SPEC 9.6). Admin session required.
 * @param {{ add: Function }} router
 */
export function registerRoutes(router) {
  router.add('GET', '/admin/audit', listAudit, { auth: 'admin' });
}
