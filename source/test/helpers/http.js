/*
 * fillmycheque - test helper: in-process HTTP calls and a cookie jar
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { Readable } from 'node:stream';

/** Stores cookies from Set-Cookie headers and sends them back. */
export class CookieJar {
  constructor() {
    this.cookies = new Map();
  }

  /**
   * Applies Set-Cookie headers from a response.
   * @param {string[]|string|undefined} setCookie
   */
  store(setCookie) {
    if (!setCookie) return;
    const list = Array.isArray(setCookie) ? setCookie : [setCookie];
    for (const cookie of list) {
      const [pair, ...attrs] = String(cookie).split(';').map((s) => s.trim());
      const eq = pair.indexOf('=');
      const name = pair.slice(0, eq);
      const value = pair.slice(eq + 1);
      const maxAge = attrs.find((a) => /^max-age=/i.test(a));
      if (value === '' || (maxAge && Number(maxAge.split('=')[1]) <= 0)) this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
  }

  /** @returns {string} Cookie header value */
  header() {
    return [...this.cookies].map(([k, v]) => k + '=' + v).join('; ');
  }

  /** @param {string} name */
  get(name) {
    return this.cookies.get(name);
  }

  /** @param {string} name @param {string} value */
  set(name, value) {
    this.cookies.set(name, value);
  }
}

/**
 * Creates a mock request: a readable stream with method, url and headers.
 * @param {{ method?: string, path?: string, headers?: Record<string, string>, body?: Buffer|string, ip?: string }} options
 */
export function mockRequest({ method = 'GET', path = '/', headers = {}, body, ip = '203.0.113.7' }) {
  const chunks = body === undefined ? [] : [Buffer.isBuffer(body) ? body : Buffer.from(body)];
  const req = Readable.from(chunks);
  req.method = method;
  req.url = path;
  req.headers = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
  req.socket = { remoteAddress: ip };
  return req;
}

/** Creates a mock response that records status, headers and body. */
export function mockResponse() {
  const headers = new Map();
  let resolveDone;
  const res = {
    statusCode: 200,
    headersSent: false,
    writableEnded: false,
    body: '',
    done: new Promise((resolve) => {
      resolveDone = resolve;
    }),
    setHeader(name, value) {
      headers.set(name.toLowerCase(), value);
    },
    getHeader(name) {
      return headers.get(name.toLowerCase());
    },
    hasHeader(name) {
      return headers.has(name.toLowerCase());
    },
    removeHeader(name) {
      headers.delete(name.toLowerCase());
    },
    getHeaders() {
      return Object.fromEntries(headers);
    },
    writeHead(status, extra) {
      res.statusCode = status;
      if (extra) for (const [k, v] of Object.entries(extra)) res.setHeader(k, v);
      res.headersSent = true;
    },
    end(chunk) {
      if (chunk) res.body += Buffer.isBuffer(chunk) ? chunk.toString('utf8') : String(chunk);
      res.headersSent = true;
      res.writableEnded = true;
      resolveDone();
    }
  };
  return res;
}

/**
 * Calls the app in process like the dev server would.
 * By default sends Origin = APP_ORIGIN and, with a body, a JSON content type.
 * @param {Function} app
 * @param {{ method?: string, path: string, body?: unknown, rawBody?: string|Buffer, headers?: Record<string, string>, jar?: CookieJar, origin?: string|null, ip?: string }} options
 * @returns {Promise<{ status: number, headers: Record<string, any>, json: any, text: string, cookies: string[] }>}
 */
export async function call(app, options) {
  const method = options.method || 'GET';
  const headers = { origin: 'http://localhost:3000', ...(options.headers || {}) };
  if (options.origin === null) delete headers.origin;
  else if (options.origin) headers.origin = options.origin;
  let body;
  if (options.rawBody !== undefined) body = options.rawBody;
  else if (options.body !== undefined) {
    body = JSON.stringify(options.body);
    if (!Object.keys(headers).some((k) => k.toLowerCase() === 'content-type')) headers['content-type'] = 'application/json';
  }
  if (options.jar) {
    const cookie = options.jar.header();
    if (cookie) headers.cookie = cookie;
  }
  const req = mockRequest({ method, path: options.path, headers, body, ip: options.ip });
  const res = mockResponse();
  const route = options.path.replace(/^\/api\/?/, '');
  await app(req, res, route);
  const setCookie = res.getHeader('set-cookie');
  const cookies = setCookie === undefined ? [] : Array.isArray(setCookie) ? setCookie : [setCookie];
  if (options.jar) options.jar.store(cookies);
  let json = null;
  try {
    json = res.body ? JSON.parse(res.body) : null;
  } catch {
    json = null;
  }
  return { status: res.statusCode, headers: res.getHeaders(), json, text: res.body, cookies };
}
