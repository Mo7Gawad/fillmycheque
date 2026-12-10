/*
 * fillmycheque - cheque records: statuses, steps and reminder days (used by the browser and the server)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { LIMITS } from './limits.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const ISO_DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
/** Largest amount a record accepts (same as the cheque form). */
export const AMOUNT_MAX = 999999999999.99;

/** Every status of a record, in the order of the normal life of a cheque. */
export const CHEQUE_STATUSES = Object.freeze(['printed', 'scheduled', 'cashed', 'cancelled']);

// The normal next step of each status.
const NEXT = Object.freeze({ printed: 'scheduled', scheduled: 'cashed' });
// The one step back that corrects a mis-click (cancelled goes back to `prev`).
const BACK = Object.freeze({ scheduled: 'printed', cashed: 'scheduled' });

/**
 * Tells whether a value is one of the record statuses.
 * @param {unknown} status
 * @returns {boolean}
 */
export function isChequeStatus(status) {
  return typeof status === 'string' && CHEQUE_STATUSES.includes(status);
}

/**
 * The normal next status: printed -> scheduled -> cashed. Cashed and
 * cancelled have none.
 * @param {string} status
 * @returns {string|null}
 */
export function nextStatus(status) {
  return Object.prototype.hasOwnProperty.call(NEXT, status) ? NEXT[status] : null;
}

/**
 * The status one step back, used to correct a mis-click: cashed ->
 * scheduled, scheduled -> printed, cancelled -> the status it was cancelled
 * from. Printed has none.
 * @param {{ status: string, prev?: string|null }} item
 * @returns {string|null}
 */
export function backTarget(item) {
  if (!item) return null;
  if (item.status === 'cancelled') return item.prev === 'printed' || item.prev === 'scheduled' ? item.prev : null;
  return Object.prototype.hasOwnProperty.call(BACK, item.status) ? BACK[item.status] : null;
}

/**
 * Tells whether a record may move from one status to another: the next
 * step, cancelling from printed or scheduled, or one step back.
 * @param {string} from current status
 * @param {string} to wanted status
 * @param {string|null} [prev] status before the record was cancelled
 * @returns {boolean}
 */
export function canTransition(from, to, prev = null) {
  if (!isChequeStatus(from) || !isChequeStatus(to) || from === to) return false;
  if (nextStatus(from) === to) return true;
  if (to === 'cancelled') return from === 'printed' || from === 'scheduled';
  return backTarget({ status: from, prev }) === to;
}

/**
 * The calendar day in the UAE (UTC+4, no daylight saving) of a time.
 * @param {number} ms
 * @returns {string} yyyy-mm-dd
 */
export function uaeDay(ms) {
  return new Date(ms + LIMITS.uaeOffsetMs).toISOString().slice(0, 10);
}

/**
 * Reads a yyyy-mm-dd day as midnight UTC, or NaN when it is not a real day.
 * @param {unknown} day
 * @returns {number}
 */
export function dayMs(day) {
  const m = ISO_DAY_RE.exec(typeof day === 'string' ? day : '');
  if (!m) return NaN;
  const ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return new Date(ms).toISOString().slice(0, 10) === day ? ms : NaN;
}

/**
 * Whole days from `today` to the cheque date (negative once it has passed).
 * @param {string} chequeDate yyyy-mm-dd
 * @param {string} today yyyy-mm-dd
 * @returns {number} NaN for a malformed day
 */
export function daysUntil(chequeDate, today) {
  return Math.round((dayMs(chequeDate) - dayMs(today)) / DAY_MS);
}

/**
 * The reminder that applies today: 10 (from 10 to 4 days before), 3 (3 or
 * 2 days before), 1 (the day before), or null (more than 10 days left, or
 * the cheque date has come). The stage only goes down as time passes, so
 * a reminder is due when the stage is lower than the last one handled.
 * @param {string} chequeDate yyyy-mm-dd
 * @param {string} today yyyy-mm-dd
 * @returns {10|3|1|null}
 */
export function reminderStage(chequeDate, today) {
  const left = daysUntil(chequeDate, today);
  if (!Number.isFinite(left) || left <= 0) return null;
  if (left === 1) return 1;
  if (left <= 3) return 3;
  if (left <= 10) return 10;
  return null;
}

/**
 * The days a scheduled cheque gets its reminder emails.
 * @param {string} chequeDate yyyy-mm-dd
 * @returns {{ stage: number, day: string }[]} empty for a malformed date
 */
export function reminderDates(chequeDate) {
  const base = dayMs(chequeDate);
  if (!Number.isFinite(base)) return [];
  return LIMITS.reminderStages.map((stage) => ({ stage, day: new Date(base - stage * DAY_MS).toISOString().slice(0, 10) }));
}

/**
 * Normalises an amount as the cheque form reads it ("1,500.5" ->
 * "1500.50"): digits with at most two decimals, commas ignored, more than
 * zero and at most 999,999,999,999.99.
 * @param {unknown} text
 * @returns {string|null}
 */
export function normaliseAmount(text) {
  if (typeof text !== 'string' || text.length > 40) return null;
  const s = text.replace(/,/g, '').trim();
  const m = /^(\d{1,15})(?:\.(\d{1,2}))?$/.exec(s);
  if (!m) return null;
  const whole = m[1].replace(/^0+(?=\d)/, '');
  const fils = (m[2] || '').padEnd(2, '0');
  if (whole.length > 12) return null;
  const out = whole + '.' + fils;
  const value = Number(out);
  return value > 0 && value <= AMOUNT_MAX ? out : null;
}

/**
 * An amount with thousands separators and two decimals, in Western digits
 * ("1500.50" -> "1,500.50").
 * @param {string} amount as normaliseAmount returns it
 * @returns {string}
 */
export function groupAmount(amount) {
  const [whole, fils = '00'] = String(amount).split('.');
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '.' + fils;
}

/**
 * A yyyy-mm-dd day written as on the cheque: DD-MM-YYYY.
 * @param {string} day
 * @returns {string}
 */
export function chequeDateText(day) {
  const m = ISO_DAY_RE.exec(String(day));
  return m ? m[3] + '-' + m[2] + '-' + m[1] : '';
}
