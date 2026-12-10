/*
 * fillmycheque - client for the signed Google Apps Script mail relay
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { DEFAULT_LANG, normaliseLang } from '../../public/js/shared/langs.js';
import { newId } from '../crypto/ids.js';
import { hmacHex } from '../crypto/mac.js';
import { isValidMail } from './templates.js';

/** The mail relay could not send (network, timeout, quota or refusal). */
export class MailUnavailableError extends Error {
  /** @param {string} [reason] short machine reason, never user data */
  constructor(reason) {
    super('Mail relay unavailable');
    this.name = 'MailUnavailableError';
    this.reason = reason || 'unavailable';
  }
}

const TIMEOUT_MS = 8000;
/** Largest relay reply read; a longer reply is not a relay answer. */
export const MAX_REPLY_BYTES = 8192;
/** The only host a user's own relay may redirect to (Apps Script content). */
export const GOOGLE_CONTENT_HOST = 'script.googleusercontent.com';

/**
 * Reads at most MAX_REPLY_BYTES of a reply; a longer one is bad_reply.
 * @param {Response} res
 * @returns {Promise<string>}
 */
async function readCapped(res) {
  if (!res.body || typeof res.body.getReader !== 'function') {
    const text = await res.text();
    if (Buffer.byteLength(text, 'utf8') > MAX_REPLY_BYTES) throw new MailUnavailableError('bad_reply');
    return text;
  }
  const reader = res.body.getReader();
  const parts = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_REPLY_BYTES) {
      try {
        await reader.cancel();
      } catch {
        // Nothing more is read either way.
      }
      throw new MailUnavailableError('bad_reply');
    }
    parts.push(Buffer.from(value));
  }
  return Buffer.concat(parts).toString('utf8');
}

/**
 * The checked target of a redirect from a user's own relay: only an https
 * URL on script.googleusercontent.com, without credentials or a port.
 * @param {string|null} location
 * @returns {string|null}
 */
export function googleRedirectTarget(location) {
  if (typeof location !== 'string' || !location || location.length > 4096) return null;
  let url;
  try {
    url = new URL(location);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.hostname !== GOOGLE_CONTENT_HOST || url.port || url.username || url.password) return null;
  return url.href;
}

/**
 * Builds the signed request body for the relay: `{ p, s }` where `p` is the
 * base64url payload JSON and `s` the hex HMAC-SHA256 of `p`.
 * @param {string} secret MAIL_RELAY_SECRET
 * @param {object} payload
 * @returns {string} JSON text
 */
export function signRelayRequest(secret, payload) {
  const p = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  return JSON.stringify({ p, s: hmacHex(Buffer.from(secret, 'utf8'), p) });
}

const isRedirect = (status) => status >= 300 && status < 400;

/**
 * Creates the relay client.
 *
 * `redirect: 'follow'` (default) is for the default relay, whose URL comes
 * from the server's configuration. `redirect: 'google'` is for a user's own
 * relay, whose URL a user typed: the POST does not follow redirects; only a
 * 302 or 303 to https://script.googleusercontent.com is followed, with one
 * GET that again follows nothing. Any other redirect fails with reason
 * 'redirect', so the server never fetches another host.
 * @param {{ url: string, secret: string, clock: { now(): number }, fetchImpl?: typeof fetch, timeoutMs?: number,
 *   redirect?: 'follow'|'google' }} options
 * @returns {{ send(template: string, to: string, data?: object, lang?: string, opts?: { timeoutMs?: number }): Promise<{ ok: true, remaining: number|null }>, quota(): Promise<{ ok: true, remaining: number|null }> }}
 */
export function createRelayClient({ url, secret, clock, fetchImpl = globalThis.fetch, timeoutMs = TIMEOUT_MS, redirect = 'follow' }) {
  const google = redirect === 'google';

  async function post(payload, signal) {
    try {
      return await fetchImpl(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: signRelayRequest(secret, payload),
        redirect: google ? 'manual' : 'follow',
        signal
      });
    } catch {
      throw new MailUnavailableError('network');
    }
  }

  async function followGoogle(res, signal) {
    if (!res || !isRedirect(res.status)) return res;
    const target = res.status === 302 || res.status === 303 ? googleRedirectTarget(res.headers.get('location')) : null;
    if (!target) throw new MailUnavailableError('redirect');
    let next;
    try {
      next = await fetchImpl(target, { method: 'GET', redirect: 'manual', signal });
    } catch {
      throw new MailUnavailableError('network');
    }
    if (next && isRedirect(next.status)) throw new MailUnavailableError('redirect');
    return next;
  }

  async function call(payload, callTimeoutMs = timeoutMs) {
    const signal = AbortSignal.timeout(callTimeoutMs);
    let res = await post(payload, signal);
    if (google) res = await followGoogle(res, signal);
    if (!res || !res.ok) throw new MailUnavailableError('http');
    let text;
    try {
      text = await readCapped(res);
    } catch (err) {
      if (err instanceof MailUnavailableError) throw err;
      throw new MailUnavailableError('network');
    }
    let reply;
    try {
      // A Google sign-in page (a web app not open to "Anyone") is HTML.
      if (/^\s*</.test(text)) throw new Error('html');
      reply = JSON.parse(text);
    } catch {
      throw new MailUnavailableError('bad_reply');
    }
    if (!reply || reply.ok !== true) {
      const reason = reply && typeof reply.error === 'string' && /^[a-z_]{1,20}$/.test(reply.error) ? reply.error : 'refused';
      throw new MailUnavailableError(reason);
    }
    return { ok: true, remaining: Number.isFinite(reply.remaining) ? reply.remaining : null };
  }

  return {
    /**
     * Sends one templated email. The recipient and data are never logged.
     * `lang` is sent only when it is not English, so an English email is
     * the same request as before languages existed. A relay that refuses
     * the language (an older Code.gs) gets one retry in English.
     * @param {string} template
     * @param {string} to
     * @param {object} [data]
     * @param {string} [lang] recipient's language
     * @param {{ timeoutMs?: number }} [opts] a shorter timeout for this call (the daily job)
     */
    async send(template, to, data = {}, lang = DEFAULT_LANG, opts = {}) {
      if (!isValidMail(template, data) || typeof to !== 'string' || to.length > 254) {
        throw new TypeError('Invalid mail request');
      }
      const base = { v: 1, ts: clock.now(), nonce: newId(), action: 'send', template, to, data };
      const ms = opts && Number.isFinite(opts.timeoutMs) && opts.timeoutMs > 0 ? Math.min(opts.timeoutMs, timeoutMs) : timeoutMs;
      const code = normaliseLang(lang);
      if (!code || code === DEFAULT_LANG) return call(base, ms);
      try {
        return await call({ ...base, lang: code }, ms);
      } catch (err) {
        if (!(err instanceof MailUnavailableError) || err.reason !== 'bad_request') throw err;
        return call({ ...base, ts: clock.now(), nonce: newId() }, ms);
      }
    },

    /** Asks the relay how many emails it can still send today. */
    async quota() {
      return call({ v: 1, ts: clock.now(), nonce: newId(), action: 'quota' });
    }
  };
}
