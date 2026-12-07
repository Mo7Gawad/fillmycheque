/*
 * fillmycheque - test helper: admin account, sessions and step-up
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { decode } from '../../server/crypto/base32.js';
import { stepAt, totpAt } from '../../server/crypto/totp.js';
import { CookieJar } from './http.js';
import { addUser, api, makeAuthApp } from './auth.js';

const SEC = 1000;
export const MIN = 60 * SEC;
export const ADMIN_EMAIL = 'admin@example.test';
const TOKEN = 'test-setup-token-0123456789abcdefghijkl';
const ADMIN_PASSWORD = 'Copper-Lantern-Harbour-77';

/**
 * Moves to the next 30-second step and returns its authenticator code
 * (codes are single use).
 * @param {{ clock: object }} t
 * @param {string} secret base32
 * @returns {string}
 */
export function nextCode(t, secret) {
  t.clock.advance(30 * SEC);
  return totpAt(decode(secret), stepAt(t.clock.now()));
}

/**
 * Runs the first admin setup on an app and returns the signed-in admin jar
 * (fresh step-up from the setup code) and the authenticator secret.
 * @param {{ app: Function, clock: object }} t
 * @returns {Promise<{ jar: CookieJar, secret: string }>}
 */
export async function setupAdmin(t) {
  const jar = new CookieJar();
  const start = await api(t.app, 'POST', '/api/admin/setup/start', { token: TOKEN, email: ADMIN_EMAIL, password: ADMIN_PASSWORD }, jar);
  if (start.status !== 200) throw new Error('admin setup failed: ' + start.status + ' ' + start.text);
  const code = totpAt(decode(start.json.secret), stepAt(t.clock.now()));
  const confirm = await api(t.app, 'POST', '/api/admin/setup/confirm', { code }, jar);
  if (confirm.status !== 200) throw new Error('admin confirm failed: ' + confirm.status + ' ' + confirm.text);
  return { jar, secret: start.json.secret };
}

/**
 * Builds an app (counting store) with a signed-in admin.
 * @param {object} [options] passed to makeAuthApp
 */
export async function setupAdminApp(options) {
  const t = makeAuthApp(options);
  const admin = await setupAdmin(t);
  return { ...t, admin };
}

/**
 * Confirms a fresh authenticator code for the admin session (step-up).
 * @param {object} t result of setupAdminApp
 */
export async function stepUp(t) {
  const res = await api(t.app, 'POST', '/api/admin/stepup', { code: nextCode(t, t.admin.secret) }, t.admin.jar);
  if (res.status !== 200) throw new Error('step-up failed: ' + res.status + ' ' + res.text);
}

/**
 * Calls the API as the admin.
 * @param {object} t
 * @param {string} method
 * @param {string} path
 * @param {unknown} [body]
 */
export function adminApi(t, method, path, body) {
  return api(t.app, method, path, body, t.admin.jar);
}

/**
 * Adds a pending access request directly through the repositories.
 * @param {object} t
 * @param {string} email
 * @param {string} [name]
 */
export function addPending(t, email, name = 'Pending Person') {
  return addUser(t.ctx, { email, name, status: 'pending', password: null });
}

/**
 * Reads the audit events stored so far, oldest first.
 * @param {object} t
 * @returns {Promise<object[]>}
 */
export async function auditEvents(t) {
  const names = [...t.store.dump().keys()].filter((p) => p.startsWith('audit/')).sort().reverse();
  const out = [];
  for (const p of names) out.push((await t.ctx.secureStore.getJson(p)).value);
  return out;
}

/**
 * Returns the newest stored audit event with this action, or undefined.
 * Events written in the same millisecond have no order, so tests look
 * events up by action.
 * @param {object} t
 * @param {string} action
 * @returns {Promise<object|undefined>}
 */
export async function lastAudit(t, action) {
  return (await auditEvents(t)).filter((e) => e.action === action).at(-1);
}
