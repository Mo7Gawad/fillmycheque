/*
 * fillmycheque - text formatting for countdowns, durations, dates and emails
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { formatNumber, t } from './i18n.js';

export { formatNumber };

function wholeSeconds(seconds) {
  const n = Number(seconds);
  return Number.isFinite(n) && n > 0 ? Math.ceil(n) : 0;
}

/**
 * Countdown text "m:ss" (minutes are not capped: 75 minutes is "75:00").
 * @param {number} seconds remaining (rounded up, never negative)
 * @returns {string} e.g. "4:12", "0:05"
 */
export function formatCountdown(seconds) {
  const s = wholeSeconds(seconds);
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

/**
 * Short duration: "45 s", "12 min", "2 h", "1 h 5 min".
 * Minutes are rounded up so a wait is never under-stated.
 * @param {number} seconds
 * @returns {string}
 */
export function formatDuration(seconds) {
  const s = wholeSeconds(seconds);
  if (s < 60) return t('fmt.dur.s', { count: s });
  return formatMinutes(Math.ceil(s / 60));
}

/**
 * Short duration of whole minutes: "12 min", "2 h", "1 h 5 min".
 * The count picks the plural form, so Arabic reads "3 دقائق", not "3 دقيقة".
 * @param {number} minutes
 * @returns {string}
 */
export function formatMinutes(minutes) {
  const m = Math.max(0, Math.floor(Number(minutes) || 0));
  if (m < 60) return t('fmt.dur.min', { count: m });
  const hours = Math.floor(m / 60);
  const rest = m % 60;
  const h = { key: 'fmt.dur.h', args: { count: hours } };
  return rest ? t('fmt.dur.hMin', { h, min: { key: 'fmt.dur.min', args: { count: rest } } }) : t(h.key, h.args);
}

/**
 * Relative wait in words, as the design shows it: "in 12 min".
 * @param {number} seconds
 * @returns {string}
 */
export function formatIn(seconds) {
  return t('fmt.in', { time: formatDuration(seconds) });
}

/**
 * Long duration in words for sentences: "15 minutes", "1 minute",
 * "2 hours", "1 hour 5 minutes", "less than a minute".
 * @param {number} seconds
 * @returns {string}
 */
export function durationWords(seconds) {
  const s = wholeSeconds(seconds);
  if (s < 60) return t('fmt.words.underMinute');
  const minutes = Math.ceil(s / 60);
  const mins = (n) => t('fmt.words.minutes', { count: n });
  const hrs = (n) => t('fmt.words.hours', { count: n });
  if (minutes < 60) return mins(minutes);
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? t('fmt.words.hoursMinutes', { hours: hrs(hours), minutes: mins(rest) }) : hrs(hours);
}

/**
 * A wait in plain words for any length: durationWords below a day, whole
 * days from there ("1 day", "24 days"), rounded up.
 * @param {number} seconds
 * @returns {string}
 */
export function waitWords(seconds) {
  const s = wholeSeconds(seconds);
  if (s < 24 * 60 * 60) return durationWords(s);
  const days = Math.ceil(s / (24 * 60 * 60));
  return t('fmt.words.days', { count: days });
}

/**
 * Short date "7 Dec"; the year is added when it differs from `now`'s year.
 * Uses the browser's local time zone. The month is a word in every
 * language and the digits stay Western, so the date is never ambiguous.
 * @param {Date|string|number} value
 * @param {Date|number} [now]
 * @returns {string} empty for an invalid date
 */
export function formatDate(value, now = Date.now()) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const current = now instanceof Date ? now : new Date(now);
  const day = String(date.getDate());
  const month = t('fmt.month.' + date.getMonth());
  return date.getFullYear() === current.getFullYear()
    ? t('fmt.date.short', { day, month })
    : t('fmt.date.long', { day, month, year: String(date.getFullYear()) });
}

/**
 * Masks an email for display, like the server: first character of the name,
 * three dots, then the domain ("a•••@example.com").
 * @param {string} email
 * @returns {string}
 */
export function maskEmail(email) {
  const text = String(email || '').trim();
  const at = text.lastIndexOf('@');
  if (at < 1) return '•••';
  return [...text.slice(0, at)][0] + '•••' + text.slice(at);
}
