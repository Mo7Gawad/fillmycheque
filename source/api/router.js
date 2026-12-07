/*
 * fillmycheque - the single serverless function; serves every /api route
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { createApp } from '../server/app.js';
import { buildProductionDeps } from '../server/deps.js';

let app = null;

// A route that matches nothing, so the router answers 404 not_found.
const NO_ROUTE = '//';
const ROUTER_PATH = '/api/router';

/**
 * Tells whether a route taken from __route is plain: no query or fragment
 * of its own, no backslash, no percent escapes, no "." or ".." segments.
 * @param {string} route
 * @returns {boolean}
 */
function plainRoute(route) {
  if (/[?#\\%]/.test(route)) return false;
  return !route.split('/').some((s) => s === '.' || s === '..');
}

/**
 * Works out the API route for a request. vercel.json rewrites /api/<path> to
 * /api/router?__route=<path>; the parameter is removed so handlers never see
 * it. Without the parameter the route is the path after /api/.
 *
 * __route is honoured only on the function path itself (/api/router), or
 * when it names the same route as the path (the rewrite may keep the
 * original path), so a request path can never be overridden by a query
 * parameter. Values carrying their own query string, escapes, backslashes
 * or dot segments, a repeated __route and URLs that cannot be parsed all
 * give a route that answers 404.
 * @param {string} url request URL (path and query)
 * @returns {{ route: string, search: string }}
 */
export function resolveRoute(url) {
  let parsed;
  try {
    parsed = new URL(url || '/', 'http://localhost');
  } catch {
    return { route: NO_ROUTE, search: '' };
  }
  const params = parsed.searchParams;
  const fromPath = parsed.pathname.replace(/^\/api\/?/, '');
  let route;
  if (params.has('__route')) {
    const values = params.getAll('__route');
    params.delete('__route');
    // More than one value means the caller added its own; refuse to guess.
    if (values.length !== 1 || !plainRoute(values[0])) return { route: NO_ROUTE, search: '' };
    route = values[0].replace(/^\/+/, '');
    if (parsed.pathname !== ROUTER_PATH && route !== fromPath) return { route: NO_ROUTE, search: '' };
  } else {
    route = fromPath;
  }
  const search = params.toString();
  return { route, search: search ? '?' + search : '' };
}

/**
 * Vercel Node.js function entry point. The app is built once per instance.
 * @param {import('node:http').IncomingMessage} req
 * @param {import('node:http').ServerResponse} res
 */
export default async function handler(req, res) {
  if (!app) app = createApp(buildProductionDeps());
  let resolved;
  try {
    resolved = resolveRoute(req.url);
  } catch {
    resolved = { route: NO_ROUTE, search: '' };
  }
  const { route, search } = resolved;
  // Handlers read the query from req.url, so present the clean form.
  req.url = '/api/' + route + search;
  await app(req, res, route + search);
}
