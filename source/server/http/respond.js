/*
 * fillmycheque - JSON responses and HTTP errors
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

/**
 * An error that maps directly to an API error response:
 * `{ "error": code, ...extra }` with the given status.
 */
export class HttpError extends Error {
  /**
   * @param {number} status
   * @param {string} code
   * @param {object} [extra] extra response fields (retryAfter, triesLeft, field, current)
   */
  constructor(status, code, extra) {
    super(code);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
    this.extra = extra || null;
  }
}

/** A handler result with an explicit status and optional headers. */
export class Reply {
  /**
   * @param {number} status
   * @param {object} body
   * @param {Record<string, string>} [headers]
   */
  constructor(status, body, headers) {
    this.status = status;
    this.body = body;
    this.headers = headers || null;
  }
}

/**
 * Builds a handler result with a status other than 200.
 * @param {number} status
 * @param {object} body
 * @param {Record<string, string>} [headers]
 * @returns {Reply}
 */
export function reply(status, body, headers) {
  return new Reply(status, body, headers);
}

/**
 * Sends a JSON response with the standard API headers. Set-Cookie headers
 * already on the response are kept.
 * @param {import('node:http').ServerResponse} res
 * @param {number} status
 * @param {object} obj
 * @param {Record<string, string>} [extraHeaders]
 */
export function sendJson(res, status, obj, extraHeaders) {
  if (res.headersSent || res.writableEnded) return;
  const body = JSON.stringify(obj);
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (extraHeaders) {
    for (const [name, value] of Object.entries(extraHeaders)) res.setHeader(name, value);
  }
  res.setHeader('Content-Length', Buffer.byteLength(body));
  res.end(body);
}

/**
 * Sends an API error `{ error: code, ...extra }`. A retryAfter extra also
 * sets the Retry-After header.
 * @param {import('node:http').ServerResponse} res
 * @param {number} status
 * @param {string} code
 * @param {object} [extra]
 */
export function sendError(res, status, code, extra) {
  const body = { error: code, ...(extra || {}) };
  const headers = {};
  if (typeof body.retryAfter === 'number') headers['Retry-After'] = String(Math.max(0, Math.ceil(body.retryAfter)));
  sendJson(res, status, body, headers);
}
