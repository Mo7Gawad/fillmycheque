/*
 * fillmycheque - which language an email is sent in
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { DEFAULT_LANG, normaliseLang } from '../../public/js/shared/langs.js';
import { requestLang } from '../http/cookies.js';

/**
 * Picks the language of an email to its recipient.
 *
 * An email the recipient asked for from a signed-in page (`self: true`)
 * follows the language of that page. Every other email, including the ones
 * anybody can trigger by typing an address (sign-in codes, lockout notices)
 * or that the admin triggers, uses only the language stored with the
 * recipient's account, so a stranger cannot choose it. Without a stored
 * language the email is in English.
 * @param {object} ctx route context (ctx.req)
 * @param {string|null|undefined} stored the recipient's stored language
 * @param {{ self?: boolean }} [opts]
 * @returns {string}
 */
export function mailLang(ctx, stored, opts = {}) {
  if (opts.self) {
    const asked = requestLang(ctx && ctx.req);
    if (normaliseLang(asked)) return normaliseLang(asked);
  }
  // A language stored by an earlier version (ar-AE, ar-EG) is sent as ar.
  return normaliseLang(stored) || DEFAULT_LANG;
}
