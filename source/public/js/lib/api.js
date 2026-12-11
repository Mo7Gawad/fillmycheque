/*
 * fillmycheque - JSON client for the /api routes
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

/**
 * Error raised for every failed API call. `error` is the server's code
 * (or 'offline' / 'server_error' when the server could not be reached or
 * answered something unexpected); the other fields are copied from the
 * answer when present.
 */
export class ApiError extends Error {
  /**
   * @param {number} status HTTP status (0 when offline)
   * @param {{ error?: string, retryAfter?: number, triesLeft?: number, field?: string, rules?: object, current?: unknown }} [body]
   */
  constructor(status, body = {}) {
    const code = typeof body.error === 'string' ? body.error : 'server_error';
    super(code);
    this.name = 'ApiError';
    this.status = status;
    this.error = code;
    this.retryAfter = Number.isFinite(body.retryAfter) ? body.retryAfter : undefined;
    this.triesLeft = Number.isFinite(body.triesLeft) ? body.triesLeft : undefined;
    this.field = typeof body.field === 'string' ? body.field : undefined;
    this.rules = body.rules && typeof body.rules === 'object' ? body.rules : undefined;
    this.current = body.current;
    // 'month' when the account's monthly save allowance is used up.
    this.scope = body.scope === 'month' ? 'month' : undefined;
  }
}

/** Template layout version sent with every request (X-Layout header). */
export const LAYOUT_VERSION = '2';

const hooks = { onSignedOut: null, onPaused: null, onAllowance: null, onAnswer: null };

/**
 * Registers page-wide reactions: `onSignedOut` runs on 401 signed_out,
 * `onPaused` on 503 service_paused and `onAllowance` whenever an answer
 * tells how much of the account's monthly save allowance is used
 * (X-Write-Allowance on saves, or 429 with scope 'month'). `onAnswer` runs
 * with the path whenever the server answered (anything except offline and
 * 401), which pages with an idle timeout use as activity. Errors are still
 * thrown to the caller.
 * @param {{ onSignedOut?: (err: ApiError) => void, onPaused?: (err: ApiError) => void,
 *   onAllowance?: (info: { used: number, limit: number, retryAfter?: number }) => void,
 *   onAnswer?: (path: string) => void }} handlers
 */
export function setApiHooks(handlers) {
  if ('onSignedOut' in handlers) hooks.onSignedOut = handlers.onSignedOut || null;
  if ('onPaused' in handlers) hooks.onPaused = handlers.onPaused || null;
  if ('onAllowance' in handlers) hooks.onAllowance = handlers.onAllowance || null;
  if ('onAnswer' in handlers) hooks.onAnswer = handlers.onAnswer || null;
}

/**
 * Reads the X-Write-Allowance header ("<used>/<allowance>").
 * @param {string|null} value
 * @returns {{ used: number, limit: number }|null}
 */
export function parseAllowance(value) {
  const m = /^(\d{1,9})\/(\d{1,9})$/.exec(String(value || '').trim());
  if (!m) return null;
  const limit = Number(m[2]);
  return limit > 0 ? { used: Math.min(Number(m[1]), limit), limit } : null;
}

function retryAfterHeader(res) {
  const value = Number(res.headers.get('retry-after'));
  return Number.isFinite(value) && value > 0 ? value : undefined;
}

/**
 * Calls the API on the same origin with JSON in and out.
 * @param {'GET'|'POST'|'PUT'|'PATCH'|'DELETE'} method
 * @param {string} path e.g. '/api/auth/signin'
 * @param {unknown} [body] sent as JSON for methods other than GET
 * @param {{ keepalive?: boolean, quiet?: boolean }} [opts] `keepalive` lets the
 *   request finish while the page closes (small bodies only); `quiet` skips
 *   the page-wide hooks (background reports that must not change the page)
 * @returns {Promise<any>} parsed JSON answer
 * @throws {ApiError}
 */
export async function api(method, path, body, opts = {}) {
  const init = {
    method,
    credentials: 'same-origin',
    cache: 'no-store',
    // The layout version of this page (SPEC 7.3): the server answers 409
    // reload_required to pages loaded before the current cheque layout.
    headers: { Accept: 'application/json', 'X-Layout': LAYOUT_VERSION }
  };
  if (opts.keepalive) init.keepalive = true;
  const on = opts.quiet ? {} : hooks;
  if (method !== 'GET' && method !== 'HEAD') {
    init.headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body === undefined ? {} : body);
  }

  let res;
  try {
    res = await fetch(path, init);
  } catch {
    throw new ApiError(0, { error: 'offline' });
  }

  if (res.status !== 401 && on.onAnswer) on.onAnswer(path);

  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (res.ok) {
    if (data === null) throw new ApiError(res.status, { error: 'server_error' });
    const allowance = parseAllowance(res.headers.get('x-write-allowance'));
    if (allowance && on.onAllowance) on.onAllowance(allowance);
    return data;
  }

  const err = new ApiError(res.status, data && typeof data === 'object' ? data : { error: 'server_error' });
  if (err.retryAfter === undefined) err.retryAfter = retryAfterHeader(res);
  if (err.status === 401 && err.error === 'signed_out' && on.onSignedOut) on.onSignedOut(err);
  if (err.status === 503 && err.error === 'service_paused' && on.onPaused) on.onPaused(err);
  if (err.status === 429 && err.scope === 'month' && on.onAllowance) {
    on.onAllowance({ used: 1, limit: 1, retryAfter: err.retryAfter });
  }
  throw err;
}
