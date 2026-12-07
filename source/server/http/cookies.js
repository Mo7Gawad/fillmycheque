/*
 * fillmycheque - cookie parsing and serialisation
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

const NAME_RE = /^[A-Za-z0-9_-]+$/;
const VALUE_RE = /^[A-Za-z0-9_-]*$/;

/**
 * Parses a Cookie header. When a name appears more than once the first value
 * wins (browsers send the most specific cookie first).
 * @param {string|undefined} header
 * @returns {Record<string, string>}
 */
export function parseCookies(header) {
  const out = Object.create(null);
  if (typeof header !== 'string' || header.length > 8192) return out;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq < 1) continue;
    const name = part.slice(0, eq).trim();
    const value = part.slice(eq + 1).trim();
    if (!(name in out)) out[name] = value;
  }
  return out;
}

/**
 * Builds a Set-Cookie value. Cookies are always HttpOnly, SameSite=Strict and
 * Path=/; Secure is added unless `secure` is false (local development only).
 * @param {string} name
 * @param {string} value sealed token (base64url) or '' to clear
 * @param {{ maxAge: number, secure?: boolean }} options maxAge in seconds
 * @returns {string}
 */
export function serializeCookie(name, value, { maxAge, secure = true }) {
  if (!NAME_RE.test(name)) throw new TypeError('Invalid cookie name');
  if (!VALUE_RE.test(value)) throw new TypeError('Invalid cookie value');
  const parts = [name + '=' + value, 'Path=/', 'Max-Age=' + Math.max(0, Math.floor(maxAge)), 'HttpOnly', 'SameSite=Strict'];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

/**
 * Appends a Set-Cookie header, keeping cookies already set on the response.
 * A later cookie with the same name replaces an earlier one.
 * @param {import('node:http').ServerResponse} res
 * @param {string} cookie serialised cookie
 */
export function appendSetCookie(res, cookie) {
  const name = cookie.slice(0, cookie.indexOf('='));
  const existing = res.getHeader('Set-Cookie');
  const list = existing === undefined ? [] : Array.isArray(existing) ? existing.map(String) : [String(existing)];
  const kept = list.filter((c) => c.slice(0, c.indexOf('=')) !== name);
  kept.push(cookie);
  res.setHeader('Set-Cookie', kept);
}

/**
 * Sets a cookie on the response using the configured security flags.
 * @param {import('node:http').ServerResponse} res
 * @param {{ cookieSecure: boolean }} config
 * @param {string} name
 * @param {string} value
 * @param {number} maxAge seconds
 */
export function setCookie(res, config, name, value, maxAge) {
  appendSetCookie(res, serializeCookie(name, value, { maxAge, secure: config.cookieSecure }));
}

/**
 * Clears a cookie on the response.
 * @param {import('node:http').ServerResponse} res
 * @param {{ cookieSecure: boolean }} config
 * @param {string} name
 */
export function clearCookie(res, config, name) {
  appendSetCookie(res, serializeCookie(name, '', { maxAge: 0, secure: config.cookieSecure }));
}
