/*
 * fillmycheque - cookie parsing and serialisation
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { bestMatch, normaliseLang } from '../../public/js/shared/langs.js';

// Set by the pages (not HttpOnly) when a language is picked; read for emails.
const LANG_COOKIE = 'fmc_lang';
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

/**
 * The language picked on the pages (the `fmc_lang` cookie), or null.
 * @param {import('node:http').IncomingMessage|undefined} req
 * @returns {string|null}
 */
export function pickedLang(req) {
  const value = req && req.headers ? parseCookies(req.headers.cookie)[LANG_COOKIE] : undefined;
  // A cookie set by an earlier version (ar-AE, ar-EG) reads as ar.
  return normaliseLang(value);
}

/**
 * The language a request asks for: the `fmc_lang` cookie the pages set when
 * a language is picked, else the best match of Accept-Language, else null.
 * Only codes from the fixed list are ever returned.
 * @param {import('node:http').IncomingMessage|undefined} req
 * @returns {string|null}
 */
export function requestLang(req) {
  const headers = req && req.headers ? req.headers : {};
  const picked = pickedLang(req);
  if (picked) return picked;
  const accept = typeof headers['accept-language'] === 'string' ? headers['accept-language'].slice(0, 512) : '';
  if (!accept) return null;
  const tags = accept.split(',')
    .map((part, i) => {
      const [tag, ...params] = part.trim().split(';');
      const q = params.map((p) => p.trim()).find((p) => p.startsWith('q='));
      const weight = q ? Number(q.slice(2)) : 1;
      return { tag: tag.trim(), weight: Number.isFinite(weight) ? weight : 0, i };
    })
    .filter((x) => x.tag && x.tag !== '*' && x.weight > 0)
    .sort((a, b) => b.weight - a.weight || a.i - b.i)
    .map((x) => x.tag);
  return tags.length ? bestMatch(tags) : null;
}
