/*
 * fillmycheque - small API router with guards and error mapping
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { isId } from '../crypto/ids.js';
import { IntegrityError } from '../crypto/envelope.js';
import { MailUnavailableError } from '../mail/relay-client.js';
import { PreconditionFailedError, ServicePausedError, StoreUnavailableError } from '../storage/store.js';
import { monthOf, secondsToMonthEnd } from '../storage/usage.js';
import { DEFAULT_BODY_LIMIT, readJson } from './body.js';
import { checkOrigin, rejectUnknownFields } from './guards.js';
import { clientIp } from './ip-limit.js';
import { HttpError, Reply, sendError, sendJson } from './respond.js';
import { contentWritesAllowed, writeAllowanceFor } from './user-limit.js';

/**
 * Wraps the secure store for one request and counts the storage writes it
 * makes (writes, deletes and lists), so they can be charged to the account.
 */
function countingStore(secureStore, onWrite) {
  const counted = (fn) => async (...args) => {
    const out = await fn(...args);
    onWrite();
    return out;
  };
  return {
    ...secureStore,
    putJson: counted(secureStore.putJson),
    delete: counted(secureStore.delete),
    list: counted(secureStore.list),
    // updateJson writes through putJson of the wrapped store, so it is
    // counted here by its result.
    async updateJson(...args) {
      const out = await secureStore.updateJson(...args);
      if (out && out.changed) onWrite();
      return out;
    }
  };
}

const METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']);
const BODY_METHODS = new Set(['POST', 'PUT', 'PATCH']);

/**
 * The account a guard returned, as a limiter key: the user id for user
 * sessions, a fixed key for the single admin account. The admin key has its
 * own monthly allowance (adminWriteAllowance), larger than a user's. The
 * admin's own workspace is a separate key ('ws') with a user's allowance,
 * so workspace work and support work never use up each other's share.
 */
function principalOf(auth) {
  if (auth && auth.workspace === true) return 'ws';
  if (auth && auth.user && typeof auth.user.id === 'string') return 'u:' + auth.user.id;
  if (auth && auth.account) return 'admin';
  return null;
}

function compile(pattern) {
  if (!pattern.startsWith('/')) throw new TypeError('Route patterns start with /');
  return pattern.split('/').slice(1).map((segment) => {
    if (segment.startsWith(':')) return { param: segment.slice(1) };
    if (!/^[a-z0-9-]+$/.test(segment)) throw new TypeError('Invalid route segment: ' + segment);
    return { literal: segment };
  });
}

function match(compiled, segments) {
  if (compiled.length !== segments.length) return null;
  const params = {};
  for (let i = 0; i < compiled.length; i++) {
    const part = compiled[i];
    if (part.literal !== undefined) {
      if (part.literal !== segments[i]) return null;
    } else {
      params[part.param] = segments[i];
    }
  }
  return params;
}

/**
 * Splits a route ("templates/abc?x=1" or "/templates/abc") into path
 * segments and query parameters.
 * @param {string} route
 * @returns {{ segments: string[]|null, query: URLSearchParams }}
 */
export function parseRoute(route) {
  const text = String(route || '');
  const q = text.indexOf('?');
  const pathPart = (q === -1 ? text : text.slice(0, q)).replace(/^\/+/, '');
  const query = new URLSearchParams(q === -1 ? '' : text.slice(q + 1));
  if (pathPart.length > 512) return { segments: null, query };
  const segments = pathPart === '' ? [] : pathPart.split('/');
  if (segments.some((s) => s === '')) return { segments: null, query };
  return { segments, query };
}

/**
 * Creates the router.
 *
 * Routes are added with `add(method, pattern, handler, opts)`:
 * - `pattern` like '/templates/:id/photo'; every parameter must be an id
 *   from newId(), otherwise the route answers 404;
 * - `opts.auth`: name of a guard registered with `guard(name, fn)`; the
 *   guard returns the principal (put on `ctx.auth`) or throws an HttpError;
 * - `opts.fields`: allowed top-level body fields (others give 400);
 * - `opts.bodyLimit`: maximum body size in bytes (default 64 KB);
 * - `opts.rateGroup`: per-IP limiter group ('auth' or 'default');
 * - `opts.userRateGroup`: per-account limiter group ('writes', 'reads' or
 *   'reports'),
 *   checked after the guard; needs `opts.auth`. Storage writes made by a
 *   'writes' route are charged to the account in the usage meter;
 * - `opts.writeBudget`: 'content' for routes that write templates, photos
 *   or other non-essential data; they answer 503 service_paused once the
 *   month's writes pass LIMITS.contentWriteBudgetShare of the budget, and
 *   429 rate_limited once the account has used its monthly allowance
 *   (writeAllowanceFor; the answer then carries `scope: 'month'`). Their
 *   successful answers carry `X-Write-Allowance: <used>/<allowance>` so the
 *   page can warn before the allowance runs out;
 * - `opts.chargeWrites`: charge the storage writes of a route that is not in
 *   the 'writes' group to the account anyway (support views, whose first
 *   view writes an audit entry);
 * - `opts.origin`: set false only for routes that are not called by pages
 *   (the cron route, which is GET and uses its own secret).
 *
 * Routes with a guard check the session before the body is read, so a
 * request without a valid session never costs a large body read.
 *
 * Handlers receive `ctx` (shared app context plus req, res, params, query,
 * body, auth, now) and return a plain object (200 JSON), a Reply from
 * reply(), or nothing when they already sent the response.
 *
 * @param {{ config: object, log: object, clock: { now(): number }, ipLimiter?: object, userLimiter?: object }} deps
 * @returns {{ add: Function, guard: Function, handle: Function, routes: object[] }}
 */
export function createRouter({ config, log, clock, ipLimiter, userLimiter }) {
  const routes = [];
  const guards = new Map();

  function add(method, pattern, handler, opts = {}) {
    if (!METHODS.has(method)) throw new TypeError('Unsupported method ' + method);
    if (typeof handler !== 'function') throw new TypeError('Handler must be a function');
    if ((opts.userRateGroup || opts.writeBudget) && !opts.auth) {
      throw new TypeError('Per-account limits need a guarded route');
    }
    routes.push({ method, pattern, compiled: compile(pattern), handler, opts });
  }

  function guard(name, fn) {
    guards.set(name, fn);
  }

  function sendFailure(res, err, info) {
    if (err instanceof HttpError) {
      // Refused codes and flows are logged (code only) to trace sign-in problems.
      if (err.status === 410 || err.status === 409) log.warn('refused', { ...info, status: err.status, error: err.code });
      sendError(res, err.status, err.code, err.extra || undefined);
      return err.status;
    }
    if (err instanceof PreconditionFailedError) {
      log.warn('conflict', { ...info, path: err.pathname || undefined, error: err.mode || undefined });
      sendError(res, 409, 'conflict');
      return 409;
    }
    if (err instanceof ServicePausedError) {
      log.warn('service_paused', info);
      sendError(res, 503, 'service_paused');
      return 503;
    }
    if (err instanceof StoreUnavailableError) {
      log.error('store_unavailable', info);
      sendError(res, 503, 'store_unavailable');
      return 503;
    }
    if (err instanceof MailUnavailableError && err.own === true) {
      // The account's own sender failed (OwnMailError); there is no
      // fallback to the default sender (SPEC 9.12).
      log.warn('own_mail_failed', { ...info, error: err.reason });
      sendError(res, 503, 'own_mail_failed');
      return 503;
    }
    if (err instanceof MailUnavailableError) {
      log.warn('mail_unavailable', { ...info, error: err.reason });
      sendError(res, 503, 'mail_unavailable');
      return 503;
    }
    if (err instanceof IntegrityError) {
      log.error('integrity_failure', { ...info, path: err.pathname || undefined });
      sendError(res, 500, 'server_error');
      return 500;
    }
    log.error('unexpected_error', info, err);
    sendError(res, 500, 'server_error');
    return 500;
  }

  /**
   * Handles one API request.
   * @param {import('node:http').IncomingMessage} req
   * @param {import('node:http').ServerResponse} res
   * @param {string} route path after /api/ (may include a query string)
   * @param {object} [appCtx] shared context passed to guards and handlers
   */
  async function handle(req, res, route, appCtx = {}) {
    const started = clock.now();
    const method = String(req.method || 'GET').toUpperCase();
    const { segments, query } = parseRoute(route);
    const info = { route: '(none)', method };

    try {
      if (!segments) throw new HttpError(404, 'not_found');
      const candidates = [];
      for (const r of routes) {
        const params = match(r.compiled, segments);
        if (params) candidates.push({ r, params });
      }
      if (!candidates.length) throw new HttpError(404, 'not_found');
      const lookup = method === 'HEAD' ? 'GET' : method;
      const found = candidates.find((c) => c.r.method === lookup);
      if (!found) {
        const allow = [...new Set(candidates.map((c) => c.r.method))].join(', ');
        res.setHeader('Allow', allow);
        throw new HttpError(405, 'method_not_allowed');
      }
      const { r, params } = found;
      info.route = r.pattern;
      for (const value of Object.values(params)) {
        if (!isId(value)) throw new HttpError(404, 'not_found');
      }

      if (ipLimiter) {
        const ip = clientIp(req, { trustProxy: Boolean(config && config.isProduction) });
        const limited = ipLimiter.check(ip, r.opts.rateGroup || 'default');
        if (!limited.ok) throw new HttpError(429, 'rate_limited', { retryAfter: limited.retryAfter });
      }
      if (r.opts.origin !== false) checkOrigin(req, config);

      const ctx = { ...appCtx, req, res, params, query, body: {}, auth: null, now: clock.now() };
      // Guards read only cookies, so they run before the body is read.
      if (r.opts.auth) {
        const fn = guards.get(r.opts.auth);
        if (!fn) throw new Error('Unknown guard');
        ctx.auth = await fn(ctx);
      }
      if (r.opts.userRateGroup && userLimiter) {
        const principal = principalOf(ctx.auth);
        if (!principal) throw new Error('Guard returned no account');
        const limited = userLimiter.check(principal, r.opts.userRateGroup);
        if (!limited.ok) throw new HttpError(429, 'rate_limited', { retryAfter: limited.retryAfter });
      }
      const principal = r.opts.userRateGroup ? principalOf(ctx.auth) : null;
      ctx.principal = principal;
      let allowance = null;
      if (r.opts.writeBudget === 'content' && appCtx.usage) {
        const month = monthOf(ctx.now);
        const approx = await appCtx.usage.getApproxWrites(month);
        if (!contentWritesAllowed(approx)) throw new ServicePausedError();
        if (principal && typeof appCtx.usage.getAccountWrites === 'function') {
          const used = await appCtx.usage.getAccountWrites(month, principal);
          allowance = { used, limit: writeAllowanceFor(principal, config && config.maxUsers) };
          if (used >= allowance.limit) {
            throw new HttpError(429, 'rate_limited', { retryAfter: secondsToMonthEnd(ctx.now), scope: 'month' });
          }
        }
      }
      let written = 0;
      const charged = r.opts.userRateGroup === 'writes' || r.opts.chargeWrites === true;
      if (principal && charged && appCtx.secureStore && appCtx.usage) {
        ctx.secureStore = countingStore(appCtx.secureStore, () => {
          written += 1;
        });
      }

      if (BODY_METHODS.has(method) && r.opts.body !== false) {
        ctx.body = await readJson(req, { limit: r.opts.bodyLimit || DEFAULT_BODY_LIMIT });
        if (r.opts.fields) rejectUnknownFields(ctx.body, r.opts.fields);
      }

      let result;
      try {
        result = await r.handler(ctx);
      } finally {
        if (written > 0 && typeof appCtx.usage.recordAccountWrites === 'function') {
          appCtx.usage.recordAccountWrites(principal, written);
        }
      }
      if (allowance && !res.headersSent) {
        res.setHeader('X-Write-Allowance', Math.min(allowance.used + written, allowance.limit) + '/' + allowance.limit);
      }
      if (!res.headersSent && !res.writableEnded) {
        if (result instanceof Reply) sendJson(res, result.status, result.body, result.headers || undefined);
        else sendJson(res, 200, result === undefined ? { ok: true } : result);
      }
      info.status = res.statusCode;
    } catch (err) {
      info.status = sendFailure(res, err, info);
    }
    info.ms = clock.now() - started;
    if (info.status >= 500) log.warn('request_failed', info);
    return info;
  }

  return { add, guard, handle, routes };
}
