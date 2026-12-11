/*
 * fillmycheque - test helper: accounts, sign-in and store write counting
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import * as directory from '../../server/repo/directory.js';
import * as emailIndex from '../../server/repo/email-index.js';
import { createUser, updateUser } from '../../server/repo/users.js';
import { createMemoryStore } from '../../server/storage/memory-store.js';
import { makeApp } from './app.js';
import { CookieJar, call } from './http.js';

/** A password that passes the policy for the test addresses. */
export const GOOD_PASSWORD = 'Tangerine-Orbit-42';

let ipCounter = 0;

/**
 * Wraps a memory store and counts writes and deletes, so tests can prove
 * that a request changed nothing.
 * @returns {object} store with `writes` and `deletes` counters
 */
export function countingStore() {
  const inner = createMemoryStore();
  const store = {
    writes: 0,
    deletes: 0,
    read: (p) => inner.read(p),
    list: (p, o) => inner.list(p, o),
    async write(p, text, opts) {
      const out = await inner.write(p, text, opts);
      store.writes += 1;
      return out;
    },
    async delete(p, opts) {
      await inner.delete(p, opts);
      store.deletes += 1;
    },
    size: () => inner.size(),
    dump: () => inner.dump()
  };
  return store;
}

/**
 * Builds an app on a counting store.
 * @param {object} [options] passed to makeApp
 */
export function makeAuthApp(options = {}) {
  return makeApp({ store: countingStore(), ...options });
}

/**
 * Calls the API from a fresh client IP each time, so the per-IP limiter does
 * not interfere with tests that make many calls. Sends the page layout
 * header (X-Layout: 2) like the current pages; `extra.layout: false` leaves
 * it out (a page loaded before the cheque setup layout).
 * @param {Function} app
 * @param {string} method
 * @param {string} path
 * @param {unknown} [body]
 * @param {CookieJar} [jar]
 * @param {object} [extra] more call() options, plus `layout: false`
 */
export function api(app, method, path, body, jar, extra = {}) {
  ipCounter = (ipCounter + 1) % 60000;
  const ip = '10.' + Math.floor(ipCounter / 250) + '.' + (ipCounter % 250) + '.9';
  const { layout = true, ...rest } = extra;
  const headers = { ...(layout ? { 'x-layout': '2' } : {}), ...(rest.headers || {}) };
  return call(app, { method, path, body, jar, ip, ...rest, headers });
}

/**
 * Creates an account directly through the repositories.
 * @param {object} ctx app context
 * @param {{ email: string, name?: string, status?: string, password?: string|null }} input
 * @returns {Promise<object>} the user record
 */
export async function addUser(ctx, { email, name = 'Layla Noor', status = 'active', password = GOOD_PASSWORD }) {
  const { user } = await createUser(ctx, { email, name, status, invited: status === 'active' });
  await emailIndex.claim(ctx, email, user.id);
  let saved = user;
  if (password) {
    const hash = await ctx.passwords.hashPassword(password);
    const out = await updateUser(ctx, user.id, (u) => ({ ...u, passwordHash: hash, passwordChangedAt: new Date(ctx.clock.now()).toISOString() }));
    saved = out.user;
  }
  await directory.upsertEntry(ctx, directory.entryFromUser(saved, { templates: 0 }));
  // Flush the usage meter now so it does not write during the test itself.
  await ctx.usage.flush();
  return saved;
}

/**
 * Returns the code from the newest captured email with this template.
 * @param {{ captured: object[] }} mail
 * @param {string} template
 * @returns {string|undefined}
 */
export function lastCode(mail, template) {
  const found = [...mail.captured].reverse().find((m) => m.template === template);
  return found ? found.data.code : undefined;
}

/**
 * Returns a 6-digit code different from the given one.
 * @param {string} code
 * @returns {string}
 */
export function wrongCode(code) {
  return code === '000000' ? '111111' : '000000';
}

/**
 * Signs a user in through the API (password, then the emailed code).
 * @param {{ app: Function, mail: object }} t
 * @param {string} email
 * @param {string} [password]
 * @param {{ userAgent?: string }} [opts]
 * @returns {Promise<CookieJar>} jar holding the session cookie
 */
export async function signIn(t, email, password = GOOD_PASSWORD, opts = {}) {
  const jar = new CookieJar();
  const headers = opts.userAgent ? { 'user-agent': opts.userAgent } : {};
  const first = await api(t.app, 'POST', '/api/auth/signin', { email, password }, jar, { headers });
  if (first.status !== 200) throw new Error('sign-in step 1 failed: ' + first.status + ' ' + first.text);
  const second = await api(t.app, 'POST', '/api/auth/verify', { code: lastCode(t.mail, 'signin_code') }, jar, { headers });
  if (second.status !== 200) throw new Error('sign-in step 2 failed: ' + second.status + ' ' + second.text);
  return jar;
}
