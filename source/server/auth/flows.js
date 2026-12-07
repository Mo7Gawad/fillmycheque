/*
 * fillmycheque - user flow cookie helpers (sign-in, setup, reset, password change)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { LIMITS } from '../../public/js/shared/limits.js';
import { newId } from '../crypto/ids.js';
import { HttpError } from '../http/respond.js';
import { canSend, perDayFor } from './otp-limits.js';

/** Code purpose behind each flow step. */
export const FLOW_PURPOSE = Object.freeze({
  signin: 'signin',
  setup: 'setup',
  setup_ok: 'setup',
  reset: 'reset',
  reset_ok: 'reset',
  pwchange: 'pwchange'
});

/**
 * Starts a new flow: issues the sealed flow cookie (10 minutes) with a new
 * flow id. Every flow keeps the same small state in the cookie (wrong
 * tries, code time, send times, start time), so flows without an account
 * (`uid: null`) answer, and look, exactly like a real account's.
 * @param {{ sessions: object }} ctx
 * @param {import('node:http').ServerResponse} res
 * @param {{ flow: string, uid: string|null, em: string, flowId?: string, ph?: string }} flow flowId defaults
 *   to a new id; ph is the account fingerprint of a sign-in flow
 * @param {number} now
 * @returns {{ flow: string, flowId: string, uid: string|null, em: string, exp: number }}
 */
export function startFlow(ctx, res, { flow, uid, em, flowId, ph }, now) {
  const payload = { flow, flowId: flowId || newId(), uid: uid || null, em, t: 0, ca: now, s: [now], ia: now };
  if (typeof ph === 'string') payload.ph = ph;
  return ctx.sessions.issueFlow(res, payload, now);
}

/**
 * Moves a flow to its next step (for example setup to setup_ok), keeping the
 * same flow id and account.
 * @param {{ sessions: object }} ctx
 * @param {import('node:http').ServerResponse} res
 * @param {object} current flow from readFlowOrFail
 * @param {string} nextFlow
 * @param {number} now
 * @param {object} [changes] flow-state changes
 */
export function advanceFlow(ctx, res, current, nextFlow, now, changes = {}) {
  return ctx.sessions.issueFlow(res, { ...current, ...changes, flow: nextFlow }, now);
}

/**
 * Reads the flow cookie and requires one of the given flow types. A missing,
 * tampered, expired or other-type cookie answers 410 flow_expired so the
 * page starts again.
 * @param {{ sessions: object }} ctx
 * @param {import('node:http').IncomingMessage} req
 * @param {string[]} flows
 * @param {number} now
 * @returns {{ flow: string, flowId: string, uid: string|null, em: string|null, exp: number, t?: number, ca?: number, s?: number[] }}
 */
export function readFlowOrFail(ctx, req, flows, now) {
  const flow = ctx.sessions.readFlow(req, now, flows);
  if (!flow) throw new HttpError(410, 'flow_expired');
  return flow;
}

/**
 * Clears the flow cookie.
 * @param {{ sessions: object }} ctx
 * @param {import('node:http').ServerResponse} res
 */
export function clearFlow(ctx, res) {
  ctx.sessions.clear(res, 'flow');
}

/**
 * Re-issues the flow cookie after a wrong code, the same way for real and
 * shadow flows: one more wrong try, and on the last try the code time is
 * moved into the past so the code counts as used up.
 * @param {{ sessions: object }} ctx
 * @param {import('node:http').ServerResponse} res
 * @param {object} flow
 * @param {number} now
 * @param {boolean} cancelled true when this wrong try used the code up
 */
export function markWrongCode(ctx, res, flow, now, cancelled) {
  const tries = Math.min((flow.t || 0) + 1, LIMITS.codeMaxTries);
  const changes = cancelled ? { t: LIMITS.codeMaxTries, ca: now - LIMITS.codeTtl } : { t: tries };
  ctx.sessions.issueFlow(res, { ...flow, ...changes }, now);
}

/**
 * Re-issues the flow cookie after a new code was asked for: tries reset,
 * new code time and one more send time. Used for real and shadow flows.
 * @param {{ sessions: object }} ctx
 * @param {import('node:http').ServerResponse} res
 * @param {object} flow
 * @param {number} now
 */
export function markCodeResent(ctx, res, flow, now) {
  const sends = Array.isArray(flow.s) ? flow.s : [];
  ctx.sessions.issueFlow(res, { ...flow, t: 0, ca: now, s: [...sends, now] }, now);
}

/**
 * Checks a code for a flow that has no account. It always fails, the same
 * way a real code would: bad_code with decreasing tries, then
 * code_cancelled on the 5th, code_expired after 5 minutes. The tries live
 * in the re-issued cookie; nothing is stored.
 * @param {{ sessions: object }} ctx
 * @param {import('node:http').ServerResponse} res
 * @param {object} flow
 * @param {number} now
 * @returns {never}
 */
export function failShadowCode(ctx, res, flow, now) {
  const codeAt = Number.isFinite(flow.ca) ? flow.ca : 0;
  if (codeAt < 0 || now - codeAt >= LIMITS.codeTtl || (flow.t || 0) >= LIMITS.codeMaxTries) {
    throw new HttpError(410, 'code_expired');
  }
  const tries = (flow.t || 0) + 1;
  if (tries >= LIMITS.codeMaxTries) {
    // The shadow code is used up, like a real cancelled code.
    markWrongCode(ctx, res, flow, now, true);
    throw new HttpError(410, 'code_cancelled');
  }
  markWrongCode(ctx, res, flow, now, false);
  throw new HttpError(401, 'bad_code', { triesLeft: LIMITS.codeMaxTries - tries });
}

/**
 * Resends a code for a flow that has no account: applies the same sending
 * limits as a real account (for the flow's purpose) to the send times kept
 * in the cookie, then re-issues the cookie as if a new code had been sent.
 * @param {{ sessions: object }} ctx
 * @param {import('node:http').ServerResponse} res
 * @param {object} flow
 * @param {number} now
 */
export function resendShadowCode(ctx, res, flow, now) {
  const sends = Array.isArray(flow.s) ? flow.s : [];
  const allowed = canSend(sends, now, perDayFor(FLOW_PURPOSE[flow.flow]));
  if (!allowed.ok) throw new HttpError(429, allowed.error, { retryAfter: allowed.retryAfter });
  markCodeResent(ctx, res, flow, now);
}

/**
 * The standard success body for a step that sent a code.
 * @param {object} [extra]
 * @returns {{ ok: true, expiresIn: number, resendIn: number }}
 */
export function codeSentBody(extra = {}) {
  return { ok: true, ...extra, expiresIn: LIMITS.codeTtlSeconds, resendIn: LIMITS.resendWaitSeconds };
}
