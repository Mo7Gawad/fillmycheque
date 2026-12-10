/*
 * fillmycheque - the email sender of an account (the `mail` field of users/<id>.enc and admin/account.enc)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { LIMITS } from '../../public/js/shared/limits.js';
import { isId } from '../crypto/ids.js';
import { HttpError } from '../http/respond.js';
import { validRelayUrl } from '../validate.js';

// Pure state changes only: the routes read and write the record. Every
// function returns a new `mail` object and never changes its argument.

const SECRET_RE = /^[A-Za-z0-9_-]{43}$/;
const MAC_RE = /^[0-9a-f]{64}$/;
const REASON_RE = /^[a-z_]{1,20}$/;
const DAY = 24 * 60 * 60 * 1000;

function isoOrNull(value) {
  return typeof value === 'string' && Number.isFinite(Date.parse(value)) ? value : null;
}

function iso(ms) {
  return new Date(ms).toISOString();
}

/**
 * The sender of an account that never chose one: the default sender.
 * @returns {{ mode: 'default', own: null, setup: null }}
 */
export function defaultMail() {
  return { mode: 'default', own: null, setup: null };
}

function cleanOwn(own) {
  if (!own || typeof own !== 'object') return null;
  const url = validRelayUrl(own.url);
  if (!url || typeof own.secret !== 'string' || !SECRET_RE.test(own.secret)) return null;
  return {
    url,
    secret: own.secret,
    since: isoOrNull(own.since),
    by: own.by === 'admin' ? 'admin' : 'user',
    failedAt: isoOrNull(own.failedAt),
    failReason: typeof own.failReason === 'string' && REASON_RE.test(own.failReason) ? own.failReason : null
  };
}

function cleanTest(test) {
  if (!test || typeof test !== 'object' || typeof test.mac !== 'string' || !MAC_RE.test(test.mac)) return null;
  const expiresAt = isoOrNull(test.expiresAt);
  if (!expiresAt) return null;
  return { mac: test.mac, expiresAt, tries: Number.isInteger(test.tries) && test.tries >= 0 ? test.tries : 0 };
}

function cleanSetup(setup) {
  if (!setup || typeof setup !== 'object' || !isId(setup.id)) return null;
  const secret = typeof setup.secret === 'string' && SECRET_RE.test(setup.secret) ? setup.secret : null;
  return {
    id: setup.id,
    secret,
    secretAt: secret ? isoOrNull(setup.secretAt) : null,
    url: setup.url === null || setup.url === undefined ? null : validRelayUrl(setup.url),
    test: cleanTest(setup.test),
    tests: Array.isArray(setup.tests) ? setup.tests.map(isoOrNull).filter(Boolean).slice(-LIMITS.senderTestsPerDay * 2) : [],
    startedAt: isoOrNull(setup.startedAt)
  };
}

/**
 * Normalises the `mail` field of an account (SPEC 6.3.1): which sender
 * sends its emails, the own sender while it is active, and a set-up in
 * progress. Anything unknown or malformed falls back to the default sender.
 * @param {unknown} mail
 * @returns {{ mode: 'default'|'own', own: object|null, setup: object|null }}
 */
export function cleanMail(mail) {
  if (!mail || typeof mail !== 'object') return defaultMail();
  const own = cleanOwn(mail.own);
  const setup = cleanSetup(mail.setup);
  const mode = mail.mode === 'own' && own ? 'own' : 'default';
  return { mode, own: mode === 'own' ? own : null, setup };
}

/**
 * Test sends of the last 24 hours.
 * @param {object|null} setup
 * @param {number} now
 * @returns {string[]}
 */
export function recentTests(setup, now) {
  const list = setup && Array.isArray(setup.tests) ? setup.tests : [];
  return list.filter((at) => {
    const t = Date.parse(at);
    return Number.isFinite(t) && t <= now && now - t < DAY;
  });
}

/**
 * Starts (or restarts) a set-up with a new secret. A working own sender is
 * kept until the new one is activated. Test sends of the last 24 hours are
 * kept, so a new secret does not give new tests.
 * @param {object} mail
 * @param {number} now
 * @param {{ id: string, secret: string }} fresh new set-up id and secret
 * @returns {object}
 */
export function startSetup(mail, now, fresh) {
  const current = cleanMail(mail);
  if (!isId(fresh.id) || !SECRET_RE.test(fresh.secret)) throw new TypeError('Invalid set-up');
  return {
    ...current,
    setup: {
      id: fresh.id,
      secret: fresh.secret,
      secretAt: iso(now),
      url: null,
      test: null,
      tests: recentTests(current.setup, now),
      startedAt: current.setup && current.setup.startedAt ? current.setup.startedAt : iso(now)
    }
  };
}

function setupIncomplete() {
  return new HttpError(409, 'setup_incomplete');
}

/**
 * Saves the web app URL of the set-up. A test code sent before no longer
 * works.
 * @param {object} mail
 * @param {string} url validated with validRelayUrl
 * @returns {object}
 */
export function setUrl(mail, url) {
  const current = cleanMail(mail);
  if (!current.setup || !current.setup.secret) throw setupIncomplete();
  if (!validRelayUrl(url)) throw new TypeError('Invalid relay URL');
  return { ...current, setup: { ...current.setup, url, test: null } };
}

/**
 * Checks that a test code may be sent now: the set-up has its secret and
 * URL, and fewer than LIMITS.senderTestsPerDay tests were sent in 24 hours.
 * Throws 409 setup_incomplete or 429 too_many_tests.
 * @param {object} mail
 * @param {number} now
 * @returns {{ id: string, url: string, secret: string }} the set-up to test
 */
export function assertCanTest(mail, now) {
  const current = cleanMail(mail);
  const setup = current.setup;
  if (!setup || !setup.secret || !setup.url) throw setupIncomplete();
  const recent = recentTests(setup, now);
  if (recent.length >= LIMITS.senderTestsPerDay) {
    const oldest = Math.min(...recent.map((at) => Date.parse(at)));
    throw new HttpError(429, 'too_many_tests', { retryAfter: Math.max(1, Math.ceil((oldest + DAY - now) / 1000)) });
  }
  return { id: setup.id, url: setup.url, secret: setup.secret };
}

/**
 * Records a test code that was just sent through the set-up's sender.
 * Throws 409 conflict when the set-up changed meanwhile.
 * @param {object} mail
 * @param {number} now
 * @param {string} setupId the set-up the code was sent for
 * @param {string} mac keyed hash of the code (see testMacInput)
 * @returns {object}
 */
export function issueTest(mail, now, setupId, mac) {
  const current = cleanMail(mail);
  const setup = current.setup;
  if (!setup || setup.id !== setupId || !setup.url || !setup.secret) throw new HttpError(409, 'conflict');
  return {
    ...current,
    setup: {
      ...setup,
      test: { mac, expiresAt: iso(now + LIMITS.senderTestTtl), tries: 0 },
      tests: [...recentTests(setup, now), iso(now)]
    }
  };
}

/**
 * The text whose keyed hash (OTP_KEY) is stored for a test code. The
 * owner key is the user id, or 'admin' for the admin's own account.
 * @param {string} ownerKey
 * @param {string} setupId
 * @param {string} code
 * @returns {string}
 */
export function testMacInput(ownerKey, setupId, code) {
  return 'sender|' + ownerKey + '|' + setupId + '|' + code;
}

/**
 * Checks a test code. A right code activates the set-up as the account's
 * sender (the set-up slot moves to `own`, mode becomes 'own'). A wrong
 * code uses one try; after the last try the code is cancelled.
 * @param {object} mail
 * @param {number} now
 * @param {(setupId: string) => boolean} matches true when the typed code fits the stored hash
 * @param {'user'|'admin'} by who activated it
 * @returns {{ mail: object|undefined, result: 'ok'|'bad'|'expired'|'cancelled', triesLeft: number }}
 *   mail is undefined when nothing changes
 */
export function verifyTest(mail, now, matches, by) {
  const current = cleanMail(mail);
  const setup = current.setup;
  const test = setup && setup.test;
  if (!setup || !test || !setup.url || !setup.secret) return { mail: undefined, result: 'cancelled', triesLeft: 0 };
  if (Date.parse(test.expiresAt) <= now) {
    return { mail: { ...current, setup: { ...setup, test: null } }, result: 'expired', triesLeft: 0 };
  }
  if (test.tries >= LIMITS.senderTestTries) {
    return { mail: { ...current, setup: { ...setup, test: null } }, result: 'cancelled', triesLeft: 0 };
  }
  if (matches(test.mac)) {
    return {
      mail: {
        mode: 'own',
        own: { url: setup.url, secret: setup.secret, since: iso(now), by: by === 'admin' ? 'admin' : 'user', failedAt: null, failReason: null },
        setup: null
      },
      result: 'ok',
      triesLeft: 0
    };
  }
  const tries = test.tries + 1;
  const left = LIMITS.senderTestTries - tries;
  if (left <= 0) return { mail: { ...current, setup: { ...setup, test: null } }, result: 'cancelled', triesLeft: 0 };
  return { mail: { ...current, setup: { ...setup, test: { ...test, tries } } }, result: 'bad', triesLeft: left };
}

/**
 * Switches back to the default sender ('all') or drops only the set-up in
 * progress ('setup'). Returns undefined when nothing changes.
 * @param {object} mail
 * @param {'all'|'setup'} scope
 * @returns {object|undefined}
 */
export function resetMail(mail, scope) {
  const current = cleanMail(mail);
  if (scope === 'setup') return current.setup ? { ...current, setup: null } : undefined;
  return current.mode === 'default' && !current.own && !current.setup ? undefined : defaultMail();
}

/**
 * Notes a failure of the own sender, at most once per
 * LIMITS.senderFailNoteEvery. Returns undefined when nothing changes.
 * @param {object} mail
 * @param {number} now
 * @param {string} reason short machine reason
 * @returns {object|undefined}
 */
export function noteFailure(mail, now, reason) {
  const current = cleanMail(mail);
  if (current.mode !== 'own') return undefined;
  const last = Date.parse(current.own.failedAt);
  if (Number.isFinite(last) && last <= now && now - last < LIMITS.senderFailNoteEvery) return undefined;
  const why = typeof reason === 'string' && REASON_RE.test(reason) ? reason : 'refused';
  return { ...current, own: { ...current.own, failedAt: iso(now), failReason: why } };
}

/**
 * Clears a noted failure after a send that worked. Returns undefined when
 * there is nothing to clear.
 * @param {object} mail
 * @returns {object|undefined}
 */
export function clearFailure(mail) {
  const current = cleanMail(mail);
  if (current.mode !== 'own' || !current.own.failedAt) return undefined;
  return { ...current, own: { ...current.own, failedAt: null, failReason: null } };
}

/**
 * A short, harmless hint of a web app URL: the first 6 and last 4
 * characters of its id.
 * @param {string|null} url
 * @returns {string|null}
 */
export function urlHint(url) {
  const m = /\/s\/([A-Za-z0-9_-]+)\/exec$/.exec(String(url || ''));
  if (!m) return null;
  return m[1].slice(0, 6) + '…' + m[1].slice(-4);
}

/**
 * Where a set-up stands: 'url' (the secret exists, the URL is missing),
 * 'test' (a test code can be sent) or 'verify' (a test code is waiting).
 * @param {object|null} setup
 * @param {number} now
 * @returns {'url'|'test'|'verify'|null}
 */
export function setupStep(setup, now) {
  if (!setup || !setup.secret) return null;
  if (!setup.url) return 'url';
  if (setup.test && Date.parse(setup.test.expiresAt) > now && setup.test.tries < LIMITS.senderTestTries) return 'verify';
  return 'test';
}

/**
 * The sender state shown to the account holder or the admin. It never
 * holds a secret or a full URL.
 * @param {object} mail
 * @param {string} email the address the sender sends to
 * @param {number} now
 * @returns {object}
 */
export function senderView(mail, email, now) {
  const current = cleanMail(mail);
  const own = current.own;
  const setup = current.setup;
  const test = setup && setup.test;
  const step = setupStep(setup, now);
  return {
    mode: current.mode,
    own: own ? { since: own.since, by: own.by, urlHint: urlHint(own.url), failedAt: own.failedAt, failReason: own.failReason } : null,
    setup: step ? {
      step,
      secretAt: setup.secretAt,
      urlHint: urlHint(setup.url),
      testExpiresAt: step === 'verify' ? test.expiresAt : null,
      testsLeft: Math.max(0, LIMITS.senderTestsPerDay - recentTests(setup, now).length)
    } : null,
    email
  };
}
