/*
 * fillmycheque - admin session guard and step-up freshness
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { LIMITS } from '../../public/js/shared/limits.js';
import { HttpError } from '../http/respond.js';
import * as adminAccount from '../repo/admin-account.js';

/**
 * Requires a valid admin session (SPEC 7.2): sealed cookie not expired
 * (4 hours absolute), used within the last 30 minutes, admin record read
 * fresh with a confirmed authenticator, the configured ADMIN_EMAIL, the same
 * session version and the session id still listed.
 *
 * On success the cookie is re-issued with a new last-activity time (the
 * absolute expiry never moves). Any failure clears the cookie and answers
 * 401 signed_out. With `fresh`, the last authenticator code must be at most
 * 10 minutes old, otherwise 403 stepup_required. With `slide: false` the
 * cookie is left as it is, so the request does not count as activity.
 *
 * @param {{ sessions: object, secureStore: object, config: object, clock: { now(): number } }} ctx
 * @param {import('node:http').IncomingMessage} req
 * @param {import('node:http').ServerResponse} res
 * @param {{ fresh?: boolean, slide?: boolean }} [opts]
 * @returns {Promise<{ account: object, etag: string, session: object }>}
 */
export async function requireAdmin(ctx, req, res, opts = {}) {
  const now = ctx.clock.now();
  const fail = () => {
    ctx.sessions.clear(res, 'admin');
    return new HttpError(401, 'signed_out');
  };
  const payload = ctx.sessions.readAdminSession(req, now);
  if (!payload || !(payload.exp > now)) throw fail();
  const found = await adminAccount.get(ctx);
  if (!found) throw fail();
  const { account } = found;
  if (!adminAccount.isActive(account) || account.email !== ctx.config.adminEmail) throw fail();
  if (account.sessionVersion !== payload.ver) throw fail();
  if (!account.sessions.some((s) => s.sid === payload.sid)) throw fail();

  const session = opts.slide === false ? payload : ctx.sessions.touchAdminSession(res, payload, now);
  if (opts.fresh && !isFresh(session, now)) throw new HttpError(403, 'stepup_required');
  return { account, etag: found.etag, session };
}

/**
 * Tells whether the last authenticator code of a session is recent enough
 * for [fresh] routes (10 minutes).
 * @param {{ sf?: number }} session admin cookie payload
 * @param {number} now
 * @returns {boolean}
 */
export function isFresh(session, now) {
  return typeof session.sf === 'number' && session.sf > 0 && now - session.sf <= LIMITS.stepUpFreshFor;
}

/**
 * Re-issues the admin cookie of the current request with changed step-up
 * time (`sf`) or support mode (`sup`). Updates `ctx.auth.session` too, so
 * later code in the same request sees the new values.
 * @param {{ sessions: object, clock: { now(): number }, auth: { session: object } }} ctx
 * @param {import('node:http').ServerResponse} res
 * @param {{ sf?: number, sup?: object|null }} changes
 * @returns {object} the new cookie payload
 */
export function updateAdminCookie(ctx, res, changes) {
  const allowed = {};
  if ('sf' in changes) allowed.sf = changes.sf;
  if ('sup' in changes) allowed.sup = changes.sup;
  const next = ctx.sessions.touchAdminSession(res, ctx.auth.session, ctx.clock.now(), allowed);
  ctx.auth.session = next;
  return next;
}

/**
 * Requires a valid admin session (all of requireAdmin) and returns the
 * admin's own workspace as the owner of the request (SPEC 9.8). The
 * workspace id is created on first use. `workspace: true` makes the router
 * charge the work to the 'ws' principal, apart from support mode.
 * @param {object} ctx
 * @param {import('node:http').IncomingMessage} req
 * @param {import('node:http').ServerResponse} res
 * @param {{ slide?: boolean }} [opts] slide: false leaves the idle time as it is
 * @returns {Promise<{ account: object, etag: string, session: object, owner: string, workspace: true }>}
 */
export async function requireAdminWorkspace(ctx, req, res, opts = {}) {
  const auth = await requireAdmin(ctx, req, res, { slide: opts.slide });
  const { workspaceId, account, etag } = await adminAccount.ensureWorkspaceId(ctx, { account: auth.account, etag: auth.etag });
  return { account, etag, session: auth.session, owner: workspaceId, workspace: true };
}

/**
 * Registers the 'admin', 'adminFresh', 'adminWorkspace' and
 * 'adminWorkspaceReport' guards on the router, so routes can declare
 * `{ auth: 'admin' }`, `{ auth: 'adminFresh' }` ([fresh] routes),
 * `{ auth: 'adminWorkspace' }` (the admin's own templates and photos) or
 * `{ auth: 'adminWorkspaceReport' }` (workspace print reports, which never
 * extend the idle time).
 * @param {{ guard: Function }} router
 */
export function registerAdminGuard(router) {
  router.guard('admin', (ctx) => requireAdmin(ctx, ctx.req, ctx.res));
  router.guard('adminFresh', (ctx) => requireAdmin(ctx, ctx.req, ctx.res, { fresh: true }));
  router.guard('adminWorkspace', (ctx) => requireAdminWorkspace(ctx, ctx.req, ctx.res));
  router.guard('adminWorkspaceReport', (ctx) => requireAdminWorkspace(ctx, ctx.req, ctx.res, { slide: false }));
}
