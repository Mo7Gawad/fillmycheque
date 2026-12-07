/*
 * fillmycheque - user session guard
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { HttpError } from '../http/respond.js';
import { normaliseUser } from '../repo/users.js';
import { validateUserSession } from './sessions.js';

/**
 * Requires a valid user session (SPEC 7.2): sealed cookie not expired, user
 * record read fresh, account active, same session version and session id
 * still listed. Any failure clears the cookie and answers
 * 401 signed_out, so blocked, removed, expired and revoked look the same.
 * @param {{ sessions: object, secureStore: object, clock: { now(): number } }} ctx
 * @param {import('node:http').IncomingMessage} req
 * @param {import('node:http').ServerResponse} res
 * @returns {Promise<{ user: object, etag: string, session: object }>}
 */
export async function requireUser(ctx, req, res) {
  const found = await validateUserSession(ctx, req);
  if (!found) {
    ctx.sessions.clear(res, 'session');
    throw new HttpError(401, 'signed_out');
  }
  return { user: normaliseUser(found.user), etag: found.etag, session: found.session };
}

/**
 * Registers the 'user' guard on the router so routes can declare
 * `{ auth: 'user' }`; the result is available as `ctx.auth`.
 * @param {{ guard: Function }} router
 */
export function registerUserGuard(router) {
  router.guard('user', (ctx) => requireUser(ctx, ctx.req, ctx.res));
}
