/*
 * fillmycheque - admin's own workspace: templates, photos and print reports (/api/admin/workspace/*)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { LIMITS } from '../../public/js/shared/limits.js';
import { writeAllowanceFor } from '../http/user-limit.js';
import { monthOf, secondsToMonthEnd } from '../storage/usage.js';
import { registerTemplateRoutes } from './templates.js';

/** Limiter and meter key of the admin's own workspace. */
export const WORKSPACE_PRINCIPAL = 'ws';

function iso(ms) {
  return new Date(ms).toISOString();
}

/** How much of the workspace's monthly save allowance is used; null when unknown. */
async function saveAllowance(ctx) {
  if (!ctx.usage || typeof ctx.usage.getAccountWrites !== 'function') return null;
  try {
    const limit = writeAllowanceFor(WORKSPACE_PRINCIPAL, ctx.config && ctx.config.maxUsers);
    const used = Math.min(await ctx.usage.getAccountWrites(monthOf(ctx.now), WORKSPACE_PRINCIPAL), limit);
    return { used, limit, retryAfter: secondsToMonthEnd(ctx.now) };
  } catch {
    return null;
  }
}

/**
 * The workspace as the print page expects GET /api/me, plus the admin
 * session times so the page can warn before the session ends. The id is
 * the workspace id: the page uses it only to keep device data apart.
 */
async function getMe(ctx) {
  const { account, session, owner } = ctx.auth;
  return {
    id: owner,
    email: account.email,
    name: account.name,
    perms: { editPositions: true, photo: true },
    sessions: [],
    activityUnread: 0,
    saveAllowance: await saveAllowance(ctx),
    workspace: true,
    sessionEndsAt: iso(session.exp),
    idleEndsAt: iso(session.la + LIMITS.adminIdleTtl)
  };
}

/**
 * Registers the admin workspace routes (SPEC 9.8). They need an admin
 * session (the 'adminWorkspace' guard: every check of the admin guard plus
 * the workspace id) and work only in templates/<workspaceId>/ and
 * photos/<workspaceId>/. They never read or change support mode, and the
 * workspace has no user file, directory entry or email, so it is not a
 * user and does not count toward MAX_USERS. Writes use the 'ws' allowance
 * (one user's share) and stop at the content share of the budget.
 * @param {{ add: Function }} router
 */
export function registerRoutes(router) {
  router.add('GET', '/admin/workspace/me', getMe, { auth: 'adminWorkspace', userRateGroup: 'reads' });
  registerTemplateRoutes(router, { prefix: '/admin/workspace/templates', auth: 'adminWorkspace', workspace: true });
}
