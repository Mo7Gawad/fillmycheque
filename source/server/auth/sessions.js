/*
 * fillmycheque - session, flow and admin cookies
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { LIMITS } from '../../public/js/shared/limits.js';
import { isId, newId } from '../crypto/ids.js';
import { clearCookie, parseCookies, setCookie } from '../http/cookies.js';

export const USER_FLOWS = Object.freeze(['signin', 'setup', 'setup_ok', 'reset', 'reset_ok', 'pwchange']);
export const ADMIN_STAGES = Object.freeze(['pw_ok', 'setup', 'reset_ok', 'replace']);

// Sealed flow payloads are padded to this many bytes (or the next multiple
// of FLOW_PAD_STEP for unusually long email domains), so every flow cookie
// has the same length whatever the account state.
export const FLOW_PAD = 512;
const FLOW_PAD_STEP = 64;

/**
 * Adds the filler field `p` so the JSON form of a flow payload has a fixed
 * byte length.
 * @param {object} payload changed in place
 */
export function padFlow(payload) {
  payload.p = '';
  const used = Buffer.byteLength(JSON.stringify(payload), 'utf8');
  const target = used <= FLOW_PAD ? FLOW_PAD : Math.ceil(used / FLOW_PAD_STEP) * FLOW_PAD_STEP;
  payload.p = 'x'.repeat(target - used);
}

function seconds(ms) {
  return Math.max(0, Math.ceil(ms / 1000));
}

function stringOrNull(value) {
  return typeof value === 'string' ? value : null;
}

/**
 * Creates a session list entry. The device label is derived from the user
 * agent by deviceLabel(); the raw user agent is never stored.
 * @param {string} sid
 * @param {string} device
 * @param {number|string} at time in ms or ISO string
 * @returns {{ sid: string, at: string, device: string }}
 */
export function newSessionEntry(sid, device, at) {
  const iso = typeof at === 'number' ? new Date(at).toISOString() : String(at);
  return { sid, at: iso, device: String(device || 'Unknown device').slice(0, 60) };
}

/**
 * Adds a session entry to a list: newest first, at most 10. Adding an 11th
 * drops the oldest, which signs that device out.
 * @param {Array<{ sid: string }>|undefined} list
 * @param {{ sid: string }} entry
 * @returns {Array<object>} a new list
 */
export function addSession(list, entry) {
  const rest = Array.isArray(list) ? list.filter((s) => s && s.sid !== entry.sid) : [];
  return [entry, ...rest].slice(0, LIMITS.maxSessions);
}

/**
 * Removes a session from a list.
 * @param {Array<{ sid: string }>|undefined} list
 * @param {string} sid
 * @returns {Array<object>}
 */
export function removeSession(list, sid) {
  return Array.isArray(list) ? list.filter((s) => s && s.sid !== sid) : [];
}

/**
 * Creates the cookie helpers bound to the configuration and the sealer.
 * Every cookie value is sealed (encrypted) and carries its own expiry.
 * @param {{ config: object, sealer: { sealToken: Function, openToken: Function } }} deps
 */
export function createSessionHelpers({ config, sealer }) {
  const names = config.cookieNames;

  function issue(res, name, payload, maxAgeMs) {
    setCookie(res, config, name, sealer.sealToken(name, payload), seconds(maxAgeMs));
  }

  function read(req, name, now) {
    const cookies = parseCookies(req.headers.cookie);
    return sealer.openToken(name, cookies[name], now);
  }

  return {
    names,

    /**
     * Issues the user session cookie (7 days absolute).
     * @param {import('node:http').ServerResponse} res
     * @param {{ id: string, sessionVersion: number }} user
     * @param {string} sid
     * @param {number} now
     */
    issueUserSession(res, user, sid, now) {
      const payload = { k: 'u', uid: user.id, sid, ver: user.sessionVersion, iat: now, exp: now + LIMITS.userSessionTtl };
      issue(res, names.session, payload, LIMITS.userSessionTtl);
      return payload;
    },

    /**
     * Reads and checks the user session cookie (shape and expiry only; the
     * stored record is checked by validateUserSession).
     * @param {import('node:http').IncomingMessage} req
     * @param {number} now
     * @returns {{ k: 'u', uid: string, sid: string, ver: number, iat: number, exp: number }|null}
     */
    readUserSession(req, now) {
      const p = read(req, names.session, now);
      if (!p || p.k !== 'u' || !isId(p.uid) || !isId(p.sid) || !Number.isInteger(p.ver)) return null;
      return p;
    },

    /**
     * Issues the user flow cookie that links the steps of sign-in, setup,
     * reset and password change (10 minutes).
     *
     * Every flow cookie has the same fields and is padded to the same size
     * before sealing, so its length never shows whether the email belongs to
     * an account. Flows without an account (`uid: null`) carry a random
     * stand-in id and the kind `s`; real flows carry the kind `r`. All flows
     * carry `t` (wrong tries), `ca` (code time, ms), `s` (send times, ms) and
     * `ia` (flow start, ms).
     * @param {import('node:http').ServerResponse} res
     * @param {{ flow: string, flowId: string, uid: string|null, em: string, t?: number, ca?: number, s?: number[], ia?: number, ph?: string }} flow
     * @param {number} now
     */
    issueFlow(res, flow, now) {
      if (!USER_FLOWS.includes(flow.flow)) throw new TypeError('Unknown flow');
      const real = isId(flow.uid);
      const payload = {
        flow: flow.flow,
        flowId: flow.flowId,
        k: real ? 'r' : 's',
        uid: real ? flow.uid : newId(),
        em: flow.em,
        exp: now + LIMITS.flowTtl,
        t: Number.isInteger(flow.t) && flow.t >= 0 ? flow.t : 0,
        ca: Number.isFinite(flow.ca) ? flow.ca : now,
        s: (Array.isArray(flow.s) ? flow.s.filter(Number.isFinite) : [now]).slice(-LIMITS.codesPerDay),
        ia: Number.isFinite(flow.ia) ? flow.ia : now
      };
      // Account fingerprint, set on setup_ok and reset_ok, and on signin (reached
      // only with the right password). Never on setup or reset start flows,
      // which a stranger can reach with only an email address.
      if (typeof flow.ph === 'string') payload.ph = flow.ph;
      padFlow(payload);
      issue(res, names.flow, payload, LIMITS.flowTtl);
      return payload;
    },

    /**
     * Reads the user flow cookie, optionally requiring one of the given flows.
     * Flows without an account come back with `uid: null`.
     * @param {import('node:http').IncomingMessage} req
     * @param {number} now
     * @param {string[]} [flows]
     */
    readFlow(req, now, flows) {
      const p = read(req, names.flow, now);
      if (!p || !USER_FLOWS.includes(p.flow) || !isId(p.flowId)) return null;
      if ((p.k !== 'r' && p.k !== 's') || !isId(p.uid)) return null;
      if (flows && !flows.includes(p.flow)) return null;
      const out = { flow: p.flow, flowId: p.flowId, uid: p.k === 'r' ? p.uid : null, em: stringOrNull(p.em), exp: p.exp };
      if (Number.isInteger(p.t) && p.t >= 0) out.t = p.t;
      if (Number.isFinite(p.ca)) out.ca = p.ca;
      if (Array.isArray(p.s)) out.s = p.s.filter(Number.isFinite).slice(-LIMITS.codesPerDay);
      if (Number.isFinite(p.ia)) out.ia = p.ia;
      if (typeof p.ph === 'string') out.ph = p.ph;
      return out;
    },

    /**
     * Issues a new admin session: 4 hours absolute, 30 minutes idle.
     * @param {import('node:http').ServerResponse} res
     * @param {{ sid: string, ver: number, sf?: number, sup?: object|null }} session
     * @param {number} now
     */
    issueAdminSession(res, session, now) {
      const payload = {
        k: 'a', sid: session.sid, ver: session.ver, iat: now, exp: now + LIMITS.adminSessionTtl,
        la: now, sf: session.sf || 0, sup: session.sup || null
      };
      issue(res, names.admin, payload, LIMITS.adminSessionTtl);
      return payload;
    },

    /**
     * Reads the admin session cookie; fails when expired or idle too long.
     * @param {import('node:http').IncomingMessage} req
     * @param {number} now
     */
    readAdminSession(req, now) {
      const p = read(req, names.admin, now);
      if (!p || p.k !== 'a' || !isId(p.sid) || !Number.isInteger(p.ver)) return null;
      if (typeof p.la !== 'number' || now - p.la > LIMITS.adminIdleTtl) return null;
      return p;
    },

    /**
     * Re-issues the admin cookie with a new last-activity time (sliding idle
     * timeout); the absolute expiry never moves. `changes` may update `sf`
     * (step-up time) and `sup` (support mode).
     * @param {import('node:http').ServerResponse} res
     * @param {object} payload current payload from readAdminSession
     * @param {number} now
     * @param {{ sf?: number, sup?: object|null }} [changes]
     */
    touchAdminSession(res, payload, now, changes = {}) {
      const next = { ...payload, ...changes, la: now };
      issue(res, names.admin, next, payload.exp - now);
      return next;
    },

    /**
     * Issues the admin step cookie between sign-in steps: 5 minutes after the
     * password (`pw_ok`), 10 minutes to choose a new password after a
     * forgotten one (`reset_ok`), 15 minutes to scan a QR code (`setup`,
     * `replace`).
     * @param {import('node:http').ServerResponse} res
     * @param {string} stage
     * @param {number} now
     * @param {object} [extra] small extra fields (no secrets)
     */
    issueAdminStep(res, stage, now, extra = {}) {
      if (!ADMIN_STAGES.includes(stage)) throw new TypeError('Unknown stage');
      const ttl = stage === 'setup' || stage === 'replace' ? LIMITS.adminSetupStepTtl
        : stage === 'reset_ok' ? LIMITS.adminResetStepTtl : LIMITS.adminStepTtl;
      const payload = { ...extra, stage, exp: now + ttl };
      issue(res, names.adminStep, payload, ttl);
      return payload;
    },

    /**
     * Reads the admin step cookie, optionally requiring one of the stages.
     * @param {import('node:http').IncomingMessage} req
     * @param {number} now
     * @param {string[]} [stages]
     */
    readAdminStep(req, now, stages) {
      const p = read(req, names.adminStep, now);
      if (!p || !ADMIN_STAGES.includes(p.stage)) return null;
      if (stages && !stages.includes(p.stage)) return null;
      return p;
    },

    /**
     * Clears one of the cookies: 'session', 'flow', 'admin' or 'adminStep'.
     * @param {import('node:http').ServerResponse} res
     * @param {'session'|'flow'|'admin'|'adminStep'} kind
     */
    clear(res, kind) {
      clearCookie(res, config, names[kind]);
    }
  };
}

/**
 * Generic user session check used by the user guard: opens the cookie, reads
 * the user record fresh and requires an active account, the same session
 * version and the session id still in the list.
 * @param {{ sessions: ReturnType<typeof createSessionHelpers>, secureStore: object, clock: { now(): number } }} ctx
 * @param {import('node:http').IncomingMessage} req
 * @returns {Promise<{ user: object, etag: string, session: object }|null>}
 */
export async function validateUserSession(ctx, req) {
  const now = ctx.clock.now();
  const session = ctx.sessions.readUserSession(req, now);
  if (!session) return null;
  const record = await ctx.secureStore.getJson('users/' + session.uid + '.enc');
  if (!record) return null;
  const user = record.value;
  if (!user || user.id !== session.uid || user.status !== 'active') return null;
  if (user.sessionVersion !== session.ver) return null;
  if (!Array.isArray(user.sessions) || !user.sessions.some((s) => s && s.sid === session.sid)) return null;
  return { user, etag: record.etag, session };
}
