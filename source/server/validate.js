/*
 * fillmycheque - input validation and normalisation
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { DEFAULT_WIDTHS, validCheque } from '../public/js/shared/cheque-geometry.js';
import { LIMITS } from '../public/js/shared/limits.js';

export { validCheque };

const EMAIL_RE = /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[^\s@<>(),;:"]{2,}$/;
/**
 * Characters refused in any stored or emailed text: C0/C1 controls, line and
 * paragraph separators, zero-width and bidi controls (U+061C, U+200B-200F,
 * U+202A-202E, U+2060-2064, U+2066-2069, U+FEFF), and characters that show
 * as nothing or as a blank: soft hyphen U+00AD, combining grapheme joiner
 * U+034F, Hangul fillers U+115F, U+1160, U+3164, U+FFA0, Khmer vowel
 * inherents U+17B4-17B5, Mongolian selectors U+180B-180F, Braille blank
 * U+2800, variation selectors U+FE00-FE0F and U+E0100-E01EF, musical
 * formatting U+1D173-1D17A and tag characters U+E0000-E007F. Any of them can
 * make a name look different (or empty) to the admin or in an email than it
 * really is.
 */
export const CONTROL_RE = /[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u2028-\u202e\u2060-\u2064\u2066-\u2069\u2800\u3164\ufe00-\ufe0f\ufeff\uffa0\u{1d173}-\u{1d17a}\u{e0000}-\u{e007f}\u{e0100}-\u{e01ef}]/u;
// A surrogate half without its partner (not valid Unicode text).
const LONE_SURROGATE_RE = /[\ud800-\udbff](?![\udc00-\udfff])|(?:^|[^\ud800-\udbff])[\udc00-\udfff]/;
// Long runs of combining marks pile up into unreadable text ("Zalgo").
const MARK_RUN_RE = /\p{M}{4,}/u;
// A name must show at least one letter or digit.
const VISIBLE_RE = /[\p{L}\p{N}]/u;
const FIELD_KEYS = ['date', 'payee', 'words1', 'words2', 'figures'];

function codePoints(text) {
  return [...text].length;
}

function round(value, step) {
  return Math.round(value / step) * step;
}

function round2(value) {
  return Number(round(value, 0.01).toFixed(2));
}

function isNum(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function sameKeys(obj, keys) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return false;
  const own = Object.keys(obj);
  return own.length === keys.length && keys.every((k) => Object.prototype.hasOwnProperty.call(obj, k));
}

/**
 * Validates and normalises an email address (trimmed, NFC, lower-case,
 * 3-254 characters, simple syntax check, single address).
 * @param {unknown} input
 * @returns {string|null}
 */
export function validEmail(input) {
  if (typeof input !== 'string' || input.length > 320) return null;
  const email = input.trim().normalize('NFC').toLowerCase();
  if (email.length < LIMITS.emailMin || email.length > LIMITS.emailMax) return null;
  if (CONTROL_RE.test(email) || !EMAIL_RE.test(email)) return null;
  return email;
}

/**
 * Normalises free text: NFC, trimmed, inner whitespace collapsed to one
 * space. Returns null when the text contains control characters or is
 * longer than `max` code points.
 * @param {unknown} input
 * @param {number} max
 * @returns {string|null}
 */
function cleanText(input, max) {
  if (typeof input !== 'string' || input.length > max * 4 + 16) return null;
  if (LONE_SURROGATE_RE.test(input)) return null;
  const text = input.normalize('NFC').replace(/[\t\r\n]+/g, ' ');
  if (CONTROL_RE.test(text) || MARK_RUN_RE.test(text)) return null;
  const collapsed = text.trim().replace(/\s+/g, ' ');
  return codePoints(collapsed) <= max ? collapsed : null;
}

/**
 * Tells whether text is safe to show and to send in an email: no refused
 * character, valid Unicode, no long runs of combining marks. Used by the
 * mail template checks as well.
 * @param {string} text
 * @returns {boolean}
 */
export function isPlainText(text) {
  return typeof text === 'string' && !CONTROL_RE.test(text) && !LONE_SURROGATE_RE.test(text) && !MARK_RUN_RE.test(text);
}

/**
 * Validates a person's name: 1-60 characters after normalisation, with at
 * least one letter or digit.
 * @param {unknown} input
 * @returns {string|null}
 */
export function validName(input) {
  const name = cleanText(input, LIMITS.nameMax);
  return name && VISIBLE_RE.test(name) ? name : null;
}

/**
 * Validates an optional note (may be empty). Undefined and null give ''.
 * @param {unknown} input
 * @param {number} max maximum characters
 * @returns {string|null} the note, or null when invalid
 */
export function validNote(input, max) {
  if (input === undefined || input === null) return '';
  return cleanText(input, max);
}

// The "Added by admin" badge starts with a warning sign; a template name
// cannot, so a name never passes for the badge.
const BADGE_LIKE_RE = /^[\u26a0\u2757\u203c\u2049]/;

/**
 * Validates a template name: 1-60 characters after normalisation, at least
 * one letter or digit, and not starting with a warning sign (which would
 * imitate the "Added by admin" badge).
 * @param {unknown} input
 * @returns {string|null}
 */
export function validTemplateName(input) {
  const name = cleanText(input, LIMITS.templateNameMax);
  return name && VISIBLE_RE.test(name) && !BADGE_LIKE_RE.test(name) ? name : null;
}

function validField(field, key) {
  if (!field || typeof field !== 'object' || Array.isArray(field)) return null;
  const keys = Object.keys(field);
  if (keys.some((k) => k !== 'x' && k !== 'y' && k !== 'w' && k !== 'pt')) return null;
  const { x, y } = field;
  const pt = field.pt === undefined ? null : field.pt;
  if (!isNum(x) || x < LIMITS.fieldXMin || x > LIMITS.fieldXMax) return null;
  if (!isNum(y) || y < LIMITS.fieldYMin || y > LIMITS.fieldYMax) return null;
  if (field.w !== undefined && (!isNum(field.w) || field.w < LIMITS.fieldWMin || field.w > LIMITS.fieldWMax)) return null;
  if (pt !== null && (!isNum(pt) || pt < LIMITS.ptMin || pt > LIMITS.ptMax)) return null;
  return {
    x: round2(x),
    y: round2(y),
    // Fields stored before widths existed use the V1 width.
    w: field.w === undefined ? DEFAULT_WIDTHS[key] : round2(field.w),
    // Line 2 of the amount in words always follows line 1's size (as in V1).
    pt: key === 'words2' || pt === null ? null : Number(round(pt, 0.25).toFixed(2))
  };
}

/**
 * Validates template field positions: exactly the five V1 fields, each with
 * x in [-20, 215] and y in [-20, 125] rounded to 0.01 mm, an optional width
 * w in [5, 210] rounded to 0.01 mm (absent gives the V1 width), pt null or
 * in [6, 16] rounded to 0.25; words2.pt is always null.
 * @param {unknown} input
 * @returns {Record<string, { x: number, y: number, w: number, pt: number|null }>|null}
 */
export function validFields(input) {
  if (!sameKeys(input, FIELD_KEYS)) return null;
  const out = {};
  for (const key of FIELD_KEYS) {
    const field = validField(input[key], key);
    if (!field) return null;
    out[key] = field;
  }
  return out;
}

/**
 * Validates the whole-print nudge: x and y in [-25, 25], rounded to 0.01 mm.
 * @param {unknown} input
 * @returns {{ x: number, y: number }|null}
 */
export function validNudge(input) {
  if (!sameKeys(input, ['x', 'y'])) return null;
  const { x, y } = input;
  if (!isNum(x) || !isNum(y)) return null;
  if (Math.abs(x) > LIMITS.nudgeMax || Math.abs(y) > LIMITS.nudgeMax) return null;
  return { x: round2(x), y: round2(y) };
}

/**
 * Validates the optional "printer ready" flag of a template body.
 * @param {unknown} input
 * @returns {boolean|undefined|null} undefined when absent, null when invalid
 */
export function validReady(input) {
  if (input === undefined) return undefined;
  return isBool(input) ? input : null;
}

// Start-of-frame markers (baseline, progressive, lossless...; not DHT C4,
// JPG C8 or DAC CC).
function isFrameMarker(m) {
  return m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc;
}

/**
 * Walks the marker segments of a JPEG: SOI first, every segment with a
 * valid length inside the file, a frame header (SOF) before the first scan
 * (SOS), entropy-coded data only after a scan, and EOI as the very last two
 * bytes. Bytes that merely start with FF D8 FF and end with FF D9 (for
 * example an HTML page wrapped in two markers) are refused.
 * @param {Buffer} bytes
 * @returns {boolean}
 */
export function isWellFormedJpeg(bytes) {
  const n = bytes.length;
  if (n < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return false;
  let i = 2;
  let frame = false;
  let scans = 0;
  while (i < n) {
    if (bytes[i] !== 0xff) return false;
    // Fill bytes before a marker.
    while (i < n && bytes[i] === 0xff) i++;
    if (i >= n) return false;
    const marker = bytes[i++];
    if (marker === 0xd9) return i === n && frame && scans > 0;
    if (marker === 0x00 || marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) return false;
    if (i + 2 > n) return false;
    const length = (bytes[i] << 8) | bytes[i + 1];
    if (length < 2 || i + length > n) return false;
    if (isFrameMarker(marker)) frame = true;
    i += length;
    if (marker !== 0xda) continue;
    if (!frame) return false;
    scans++;
    // Entropy-coded data: FF is followed by 00 (stuffed) or a restart marker.
    while (i < n) {
      if (bytes[i] !== 0xff) {
        i++;
        continue;
      }
      const next = bytes[i + 1];
      if (next === 0x00 || (next >= 0xd0 && next <= 0xd7)) {
        i += 2;
        continue;
      }
      break;
    }
  }
  return false;
}

/**
 * Validates a base64 JPEG: strict base64, decoded size at most `maxBytes`,
 * and a well-formed marker structure (see isWellFormedJpeg).
 * @param {unknown} data
 * @param {number} [maxBytes]
 * @returns {Buffer|null} the decoded bytes
 */
export function validBase64Jpeg(data, maxBytes = LIMITS.photoMaxBytes) {
  if (typeof data !== 'string' || data.length === 0 || data.length % 4 !== 0) return null;
  if (data.length > Math.ceil(maxBytes / 3) * 4) return null;
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(data)) return null;
  const bytes = Buffer.from(data, 'base64');
  if (bytes.length < 4 || bytes.length > maxBytes) return null;
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) return null;
  if (bytes[bytes.length - 2] !== 0xff || bytes[bytes.length - 1] !== 0xd9) return null;
  return isWellFormedJpeg(bytes) ? bytes : null;
}

/**
 * Validates a boolean.
 * @param {unknown} value
 * @returns {boolean}
 */
export function isBool(value) {
  return value === true || value === false;
}

/**
 * Masks an email for display: first character of the local part, then
 * bullets, then the domain ("a•••@example.com").
 * @param {string} email
 * @returns {string}
 */
export function maskEmail(email) {
  const text = String(email);
  const at = text.lastIndexOf('@');
  if (at < 1) return '•••';
  return [...text.slice(0, at)][0] + '•••' + text.slice(at);
}

/**
 * Validates the date of a cheque record: a real yyyy-mm-dd day from two
 * years before `today` to five years after it.
 * @param {unknown} input
 * @param {string} today yyyy-mm-dd (UAE day)
 * @returns {string|null}
 */
export function validChequeDate(input, today) {
  if (typeof input !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(input)) return null;
  const [y, m, d] = input.split('-').map(Number);
  const ms = Date.UTC(y, m - 1, d);
  if (new Date(ms).toISOString().slice(0, 10) !== input) return null;
  const year = Number(today.slice(0, 4));
  const min = String(year - 2).padStart(4, '0') + today.slice(4);
  const max = String(year + 5).padStart(4, '0') + today.slice(4);
  return input >= min && input <= max ? input : null;
}

/**
 * Validates a beneficiary name as printed: 1-200 characters of plain text
 * after normalisation, with at least one letter or digit.
 * @param {unknown} input
 * @returns {string|null}
 */
export function validBeneficiary(input) {
  const name = cleanText(input, LIMITS.beneficiaryMax);
  return name && VISIBLE_RE.test(name) ? name : null;
}

/**
 * Validates an optional cheque number: up to 20 letters, digits and
 * dashes. Undefined and null give ''.
 * @param {unknown} input
 * @returns {string|null}
 */
export function validChequeNo(input) {
  if (input === undefined || input === null) return '';
  if (typeof input !== 'string') return null;
  const text = input.trim();
  return text.length <= LIMITS.chequeNoMax && /^[A-Za-z0-9-]*$/.test(text) ? text : null;
}

/**
 * Validates the amount in words of a record (may be empty when the amount
 * was not printed): plain text of at most 300 characters.
 * @param {unknown} input
 * @returns {string|null}
 */
export function validWords(input) {
  if (input === undefined || input === null) return '';
  return cleanText(input, LIMITS.chequeWordsMax);
}

const RELAY_URL_RE = /^https:\/\/script\.google\.com\/(?:macros\/s|a\/macros\/[a-z0-9.-]{1,253}\/s)\/[A-Za-z0-9_-]{20,200}\/exec$/;

/**
 * Validates the web app URL of a user's own mail sender (SPEC 10.5): only
 * `https://script.google.com/macros/s/<id>/exec`, or the Google Workspace
 * form `https://script.google.com/a/macros/<domain>/s/<id>/exec`. No query,
 * fragment, port or credentials, so the server can never be pointed at
 * another host. Surrounding spaces are removed.
 * @param {unknown} input
 * @returns {string|null}
 */
export function validRelayUrl(input) {
  if (typeof input !== 'string') return null;
  const text = input.trim();
  if (!text || text.length > LIMITS.senderUrlMax || !RELAY_URL_RE.test(text)) return null;
  let url;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  // The pattern already rules these out; the parsed URL is checked as well.
  if (url.protocol !== 'https:' || url.hostname !== 'script.google.com' || url.port || url.username ||
    url.password || url.search || url.hash || url.href !== text) return null;
  return text;
}
