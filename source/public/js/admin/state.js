/*
 * fillmycheque - admin console session state: API calls, activity and code freshness
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { api } from '../lib/api.js';
import { LIMITS } from '../shared/limits.js';

const state = {
  // Difference between the server clock and this browser's clock (ms).
  offset: 0,
  sessionEndsAt: 0,
  lastActivity: Date.now(),
  lastCodeAt: 0,
  listeners: new Set()
};

/**
 * Current time on the server's clock, as far as the browser can tell.
 * @returns {number} ms
 */
export function serverNow() {
  return Date.now() + state.offset;
}

/**
 * Takes the session times from GET /api/admin/me. The idle end is the last
 * activity plus 30 minutes on the server's clock, which also gives the
 * difference between the two clocks.
 * @param {{ sessionEndsAt?: string, idleEndsAt?: string, lastCodeAt?: string|null }} me
 */
export function applyMe(me) {
  const idleEnds = Date.parse(me.idleEndsAt);
  if (Number.isFinite(idleEnds)) state.offset = idleEnds - LIMITS.adminIdleTtl - Date.now();
  const ends = Date.parse(me.sessionEndsAt);
  state.sessionEndsAt = Number.isFinite(ends) ? ends : 0;
  const code = Date.parse(me.lastCodeAt);
  if (Number.isFinite(code)) state.lastCodeAt = code;
  markActivity();
}

/**
 * Records that the server saw this session just now (it moves the idle
 * timeout on every admin request).
 */
export function markActivity() {
  state.lastActivity = Date.now();
  for (const fn of state.listeners) fn();
}

/**
 * Records a freshly accepted authenticator code (sign-in or step-up).
 */
export function markCode() {
  state.lastCodeAt = serverNow();
}

/**
 * Registers a function called after every recorded activity.
 * @param {() => void} fn
 * @returns {() => void} removes it again
 */
export function onActivity(fn) {
  state.listeners.add(fn);
  return () => state.listeners.delete(fn);
}

/**
 * Session timings for the top bar and the idle warning.
 * @returns {{ endsIn: number, idleFor: number, idleLeft: number, codeAgeMinutes: number|null }} all in ms except the minutes
 */
export function sessionTimes() {
  const now = serverNow();
  const idleFor = Date.now() - state.lastActivity;
  return {
    endsIn: state.sessionEndsAt ? state.sessionEndsAt - now : Infinity,
    idleFor,
    idleLeft: LIMITS.adminIdleTtl - idleFor,
    codeAgeMinutes: state.lastCodeAt ? Math.max(0, Math.floor((now - state.lastCodeAt) / 60000)) : null
  };
}

/**
 * Calls the API and records the activity when the server answered for this
 * session (anything except offline and signed out).
 * @param {'GET'|'POST'|'PUT'|'PATCH'|'DELETE'} method
 * @param {string} path
 * @param {unknown} [body]
 * @returns {Promise<any>}
 */
export async function call(method, path, body) {
  try {
    const answer = await api(method, path, body);
    markActivity();
    return answer;
  } catch (err) {
    if (err && err.status && err.status !== 401) markActivity();
    throw err;
  }
}

/**
 * Text for the time left in the session: "3 h 12 min", "8 min", "under a minute".
 * @param {number} ms
 * @returns {string}
 */
export function sessionLeftText(ms) {
  if (!Number.isFinite(ms)) return '';
  const minutes = Math.floor(Math.max(0, ms) / 60000);
  if (minutes < 1) return 'under a minute';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return m + ' min';
  return h + ' h ' + String(m).padStart(2, '0') + ' min';
}
