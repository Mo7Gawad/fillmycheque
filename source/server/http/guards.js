/*
 * fillmycheque - request guards (origin check, unknown fields)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { HttpError } from './respond.js';

const SAFE_METHODS = new Set(['GET', 'HEAD']);

/**
 * Checks that a state-changing request comes from the app's own pages:
 * Origin must equal APP_ORIGIN and, when present, Sec-Fetch-Site must be
 * same-origin. Safe methods pass. Throws 403 bad_origin otherwise.
 * @param {import('node:http').IncomingMessage} req
 * @param {{ appOrigin: string }} config
 */
export function checkOrigin(req, config) {
  if (SAFE_METHODS.has(req.method)) return;
  const origin = req.headers.origin;
  if (typeof origin !== 'string' || origin !== config.appOrigin) throw new HttpError(403, 'bad_origin');
  const site = req.headers['sec-fetch-site'];
  if (site !== undefined && site !== 'same-origin') throw new HttpError(403, 'bad_origin');
}

/**
 * Rejects bodies with top-level fields outside the allowed list.
 * Throws 400 invalid_input with the first unknown field name.
 * @param {Record<string, unknown>} body
 * @param {string[]} allowed
 */
export function rejectUnknownFields(body, allowed) {
  const set = new Set(allowed);
  for (const key of Object.keys(body)) {
    if (!set.has(key)) throw new HttpError(400, 'invalid_input', { field: key.slice(0, 40) });
  }
}

/**
 * Throws 400 invalid_input for a field.
 * @param {string} field
 * @returns {never}
 */
export function invalidInput(field) {
  throw new HttpError(400, 'invalid_input', { field });
}

/** Layout version the current pages send in the X-Layout header. */
export const LAYOUT_VERSION = '2';

/**
 * Refuses template reads and writes from a page loaded before the cheque
 * setup layout (SPEC 7.3): such a page would print the shift at the old
 * page offset and save without the cheque. Throws 409 reload_required
 * unless the X-Layout header is exactly "2". A correctness gate for stale
 * pages, not a security control.
 * @param {{ req: import('node:http').IncomingMessage }} ctx
 */
export function requireLayout(ctx) {
  const value = ctx.req && ctx.req.headers ? ctx.req.headers['x-layout'] : undefined;
  if (value !== LAYOUT_VERSION) throw new HttpError(409, 'reload_required');
}
