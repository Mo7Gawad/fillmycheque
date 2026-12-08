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

/**
 * Creates the relay client.
 * @param {{ url: string, secret: string, clock: { now(): number }, fetchImpl?: typeof fetch, timeoutMs?: number }} options
 * @returns {{ send(template: string, to: string, data?: object, lang?: string): Promise<{ ok: true, remaining: number|null }>, quota(): Promise<{ ok: true, remaining: number|null }> }}
 */
export function createRelayClient({ url, secret, clock, fetchImpl = globalThis.fetch, timeoutMs = TIMEOUT_MS }) {
  async function call(payload) {
    let res;
    try {
      res = await fetchImpl(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: signRelayRequest(secret, payload),
        redirect: 'follow',
        signal: AbortSignal.timeout(timeoutMs)
      });
    } catch {
      throw new MailUnavailableError('network');
    }
    if (!res || !res.ok) throw new MailUnavailableError('http');
    let reply;
    try {
      reply = JSON.parse(await res.text());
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
     */
    async send(template, to, data = {}, lang = DEFAULT_LANG) {
      if (!isValidMail(template, data) || typeof to !== 'string' || to.length > 254) {
        throw new TypeError('Invalid mail request');
      }
      const base = { v: 1, ts: clock.now(), nonce: newId(), action: 'send', template, to, data };
      const code = normaliseLang(lang);
      if (!code || code === DEFAULT_LANG) return call(base);
      try {
        return await call({ ...base, lang: code });
      } catch (err) {
        if (!(err instanceof MailUnavailableError) || err.reason !== 'bad_request') throw err;
        return call({ ...base, ts: clock.now(), nonce: newId() });
      }
    },

    /** Asks the relay how many emails it can still send today. */
    async quota() {
      return call({ v: 1, ts: clock.now(), nonce: newId(), action: 'quota' });
    }
  };
}
