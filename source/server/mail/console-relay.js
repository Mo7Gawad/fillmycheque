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
