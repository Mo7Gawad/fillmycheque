/*
 * fillmycheque - development mail relay that prints emails to the console
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { maskEmail } from '../validate.js';
import { MailUnavailableError } from './relay-client.js';
import { PRIORITY_TEMPLATES, isValidMail } from './templates.js';

const RESERVE = 10;

/**
 * Creates the console relay used by the dev server and tests. It applies the
 * same template checks and quota reserve as the real relay, prints each
 * email marked "[dev mail]" (never available on Vercel) and keeps every
 * message in `captured` so tests can read the codes.
 * @param {{ out?: (line: string) => void, remaining?: number, silent?: boolean }} [options]
 * @returns {{ send: Function, quota: Function, captured: object[], remaining: number, fail: boolean }}
 */
export function createConsoleRelay(options = {}) {
  const out = options.out || ((line) => process.stdout.write(line + '\n'));
  const relay = {
    captured: [],
    remaining: options.remaining === undefined ? 100 : options.remaining,
    /** Set to true in tests to simulate an unreachable relay. */
    fail: false,

    async send(template, to, data = {}, lang = 'en') {
      if (!isValidMail(template, data) || typeof to !== 'string') throw new TypeError('Invalid mail request');
      if (relay.fail) throw new MailUnavailableError('network');
      if (!PRIORITY_TEMPLATES.has(template) && relay.remaining <= RESERVE) throw new MailUnavailableError('quota');
      if (relay.remaining <= 0) throw new MailUnavailableError('quota');
      relay.remaining -= 1;
      // English emails are recorded as before; other languages add `lang`.
      relay.captured.push(lang && lang !== 'en' ? { template, to, data: { ...data }, lang } : { template, to, data: { ...data } });
      if (!options.silent) out('[dev mail] ' + template + (lang && lang !== 'en' ? ' (' + lang + ')' : '') + ' to ' + maskEmail(to) + ' data=' + JSON.stringify(data));
      return { ok: true, remaining: relay.remaining };
    },

    async quota() {
      if (relay.fail) throw new MailUnavailableError('network');
      return { ok: true, remaining: relay.remaining };
    }
  };
  return relay;
}

/**
 * Creates the stand-in for users' own email senders, used by the dev
 * server and tests instead of calling Apps Script web apps. The returned
 * `factory(url, secret)` is the app's `userRelayFactory`. Every email is
 * kept in `captured` (with the web app URL) and printed as
 * "[dev mail own]". Setting `fail` to a reason (or `failFor[url]`) makes
 * the sends fail with that reason.
 * @param {{ out?: (line: string) => void, silent?: boolean }} [options]
 * @returns {{ factory: (url: string, secret: string) => { send: Function, quota: Function }, captured: object[],
 *   fail: string|null, failFor: Record<string, string>, calls: number }}
 */
export function createConsoleOwnRelays(options = {}) {
  const out = options.out || ((line) => process.stdout.write(line + '\n'));
  const relays = {
    captured: [],
    fail: null,
    failFor: {},
    calls: 0,
    factory(url, secret) {
      return {
        async send(template, to, data = {}, lang = 'en') {
          if (!isValidMail(template, data) || typeof to !== 'string') throw new TypeError('Invalid mail request');
          relays.calls += 1;
          const reason = Object.hasOwn(relays.failFor, url) ? relays.failFor[url] : relays.fail;
          if (reason) throw new MailUnavailableError(reason);
          relays.captured.push({ url, secret, template, to, data: { ...data }, lang: lang || 'en' });
          if (!options.silent) out('[dev mail own] ' + template + (lang && lang !== 'en' ? ' (' + lang + ')' : '') + ' to ' + maskEmail(to) + ' data=' + JSON.stringify(data));
          return { ok: true, remaining: null };
        },
        async quota() {
          return { ok: true, remaining: null };
        }
      };
    }
  };
  return relays;
}
