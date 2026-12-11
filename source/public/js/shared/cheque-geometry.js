/*
 * fillmycheque - cheque size, placement on A4 and measures (used by the browser and the server)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { toWesternDigits } from './langs.js';
import { LIMITS } from './limits.js';

/** A4 portrait page in mm. */
export const A4 = Object.freeze({ w: 210, h: 297 });

/** Banks a template can be set up for: Emirates NBD (known layout) or measured by the user. */
export const BANKS = Object.freeze(['enbd', 'other']);

/** Where the cheque sits across the A4 page. */
export const PLACES = Object.freeze(['middle', 'right', 'left']);

/** The Emirates NBD cheque in mm. */
export const ENBD = Object.freeze({ bank: 'enbd', w: 195, h: 95 });

/** The cheque of a template stored before cheque setup existed, and of new templates by default. */
export const STANDARD_CHEQUE = Object.freeze({ bank: 'enbd', w: 195, h: 95, place: 'middle' });

/** Where the cheque sat on the page before placements existed (V1). */
export const LEGACY_PAGE = Object.freeze({ x: 10.55, y: 0.35 });

/** LEGACY_PAGE minus the Middle position of a 195 mm cheque at the page top. */
export const LEGACY_SHIFT = Object.freeze({ x: 3.05, y: 0.35 });

/** Field keys in display order. */
export const FIELD_KEYS = Object.freeze(['date', 'payee', 'words1', 'words2', 'figures']);

/** V1 field widths in mm (the room each text may use on the Emirates NBD cheque). */
export const DEFAULT_WIDTHS = Object.freeze({ date: 52, payee: 144, words1: 96, words2: 113, figures: 37 });

/** V1 field anchors on the Emirates NBD cheque (mm from the scan's top-left; y is the baseline). */
export const ENBD_POSITIONS = Object.freeze({
  date: Object.freeze({ x: 120.0, y: 26.1 }),
  payee: Object.freeze({ x: 18.5, y: 35.6 }),
  words1: Object.freeze({ x: 14.5, y: 45.6 }),
  words2: Object.freeze({ x: 3.5, y: 55.6 }),
  figures: Object.freeze({ x: 136.5, y: 54.4 })
});

/** Measure wizard: text inset inside a box (date, amount in figures). */
export const BOX_PAD_X = 1.5;
export const BOX_PAD_Y = 1.5;
/** Measure wizard: how far the baseline sits above a measured line. */
export const LINE_LIFT = 0;
/** Printers cannot print this close to the paper's edge (mm). */
export const EDGE_WARN_MM = LIMITS.edgeWarnMm;

/** Fields measured as boxes (left edge, bottom line, width); the others are lines. */
export const BOX_FIELDS = Object.freeze(['date', 'figures']);

const SCAN_DX = LIMITS.scanDx;
const SCAN_DY = LIMITS.scanDy;
const MIN_LENGTH_MM = 10;

/**
 * Rounds to 0.01 (never -0).
 * @param {number} v
 * @returns {number}
 */
export function round2(v) {
  const out = Number((Math.round(v * 100) / 100).toFixed(2));
  return Object.is(out, -0) ? 0 : out;
}

function isNum(v) {
  return typeof v === 'number' && Number.isFinite(v);
}

function hasExactly(obj, keys) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return false;
  const own = Object.keys(obj);
  return own.length === keys.length && keys.every((k) => Object.prototype.hasOwnProperty.call(obj, k));
}

/**
 * Top-left corner of the cheque on the A4 page in mm. Middle centres it,
 * Right puts it against the right edge, Left against the left edge; the top
 * edge is always at the top of the page (printers feed by the leading edge).
 * An unknown place counts as Middle.
 * @param {{ w: number, place?: string }} cheque
 * @returns {{ x: number, y: number }}
 */
export function chequeOnPage(cheque) {
  const w = cheque && isNum(cheque.w) ? cheque.w : STANDARD_CHEQUE.w;
  const place = cheque && PLACES.includes(cheque.place) ? cheque.place : 'middle';
  if (place === 'right') return { x: A4.w - w, y: 0 };
  if (place === 'left') return { x: 0, y: 0 };
  return { x: (A4.w - w) / 2, y: 0 };
}

/**
 * Millimetres to centimetres.
 * @param {number} mm
 * @returns {number}
 */
export function mmToCm(mm) {
  return mm / 10;
}

/**
 * Centimetres to millimetres, rounded to 0.01 mm.
 * @param {number} cm
 * @returns {number}
 */
export function cmToMm(cm) {
  return round2(cm * 10);
}

/**
 * A length stored in mm as centimetres with a fixed number of decimals,
 * Western digits always ("-0.00" is shown as "0.00").
 * @param {number} mm
 * @param {number} decimals
 * @returns {string}
 */
export function formatCm(mm, decimals) {
  if (decimals > 3) return (mm / 10).toFixed(decimals);
  // Counted in whole hundredths of a mm, so 123.95 mm shows as 12.40 cm
  // (12.395.toFixed(2) would give 12.39), halves rounded away from zero.
  const hundredths = Math.round(Math.abs(mm) * 100);
  const units = Math.round(hundredths / 10 ** (3 - decimals));
  const text = (units / 10 ** decimals).toFixed(decimals);
  return mm < 0 && units !== 0 ? '-' + text : text;
}

const CM_RE = /^-?\d{0,3}(\.\d{0,3})?$/;

/**
 * Reads a length typed in centimetres (Arabic-Indic digits, "٫" and ","
 * accepted as the decimal separator) and returns it in mm, or null when it
 * is not a number.
 * @param {unknown} text
 * @returns {number|null}
 */
export function parseCm(text) {
  if (typeof text !== 'string' && typeof text !== 'number') return null;
  const value = toWesternDigits(String(text)).trim().replace(/[٫,]/g, '.');
  if (!CM_RE.test(value) || !/\d/.test(value)) return null;
  const cm = Number(value);
  return Number.isFinite(cm) ? cmToMm(cm) : null;
}

/**
 * Validates a template's cheque: exactly bank, w, h and place; the bank and
 * place from their lists; width and height in mm within the limits, rounded
 * to 0.01 mm.
 * @param {unknown} input
 * @returns {{ bank: string, w: number, h: number, place: string }|null}
 */
export function validCheque(input) {
  if (!hasExactly(input, ['bank', 'w', 'h', 'place'])) return null;
  const { bank, w, h, place } = input;
  if (!BANKS.includes(bank) || !PLACES.includes(place)) return null;
  if (!isNum(w) || w < LIMITS.chequeWMin || w > LIMITS.chequeWMax) return null;
  if (!isNum(h) || h < LIMITS.chequeHMin || h > LIMITS.chequeHMax) return null;
  return { bank, w: round2(w), h: round2(h), place };
}

/**
 * A stored field width when it is valid, else the V1 width of that field.
 * @param {string} key
 * @param {unknown} w
 * @returns {number}
 */
export function fieldWidth(key, w) {
  return isNum(w) && w >= LIMITS.fieldWMin && w <= LIMITS.fieldWMax ? round2(w) : DEFAULT_WIDTHS[key];
}

/**
 * Brings a template's layout to the current shape. A template stored
 * before cheque setup (no valid cheque) is the Emirates NBD cheque at the
 * Middle, with the old page offset moved into its shift so it prints on
 * exactly the same spot as before, and it counts as ready. Every field gets
 * a width (the stored one when valid, else the V1 width). Running it again
 * on its own result changes nothing.
 * @param {{ fields: object, nudge: { x: number, y: number }, cheque?: unknown, ready?: unknown }} t
 * @returns {{ cheque: object, fields: object, nudge: { x: number, y: number }, ready: boolean, legacy: boolean }}
 */
export function normaliseLayout(t) {
  const cheque = validCheque(t.cheque);
  const fields = {};
  for (const k of FIELD_KEYS) {
    const f = t.fields[k];
    fields[k] = { x: f.x, y: f.y, w: fieldWidth(k, f.w), pt: f.pt === undefined ? null : f.pt };
  }
  if (cheque) return { cheque, fields, nudge: { x: t.nudge.x, y: t.nudge.y }, ready: t.ready === true, legacy: false };
  return {
    cheque: { ...STANDARD_CHEQUE },
    fields,
    nudge: { x: round2(t.nudge.x + LEGACY_SHIFT.x), y: round2(t.nudge.y + LEGACY_SHIFT.y) },
    ready: true,
    legacy: true
  };
}

/**
 * The Emirates NBD field positions with the V1 widths and auto sizes.
 * @returns {Record<string, { x: number, y: number, w: number, pt: null }>}
 */
export function enbdFields() {
  const out = {};
  for (const k of FIELD_KEYS) out[k] = { x: ENBD_POSITIONS[k].x, y: ENBD_POSITIONS[k].y, w: DEFAULT_WIDTHS[k], pt: null };
  return out;
}

/**
 * Turns wizard measures (mm from the cheque's left and top edges) into
 * stored field positions. Boxes: the text starts BOX_PAD_X inside the box
 * and its baseline sits BOX_PAD_Y above the bottom line; lines: the
 * baseline sits on the line. Stored values keep the scan offset convention.
 * Every size goes back to auto.
 * @param {Record<string, { left: number, bottom?: number, width?: number, line?: number, length?: number }>} m
 * @returns {Record<string, { x: number, y: number, w: number, pt: null }>}
 */
export function fieldsFromMeasures(m) {
  const out = {};
  for (const k of FIELD_KEYS) {
    const v = m[k];
    if (BOX_FIELDS.includes(k)) {
      out[k] = {
        x: round2(v.left + BOX_PAD_X - SCAN_DX),
        y: round2(v.bottom - BOX_PAD_Y - SCAN_DY),
        w: round2(v.width - 2 * BOX_PAD_X),
        pt: null
      };
    } else {
      out[k] = { x: round2(v.left - SCAN_DX), y: round2(v.line - LINE_LIFT - SCAN_DY), w: round2(v.length), pt: null };
    }
  }
  return out;
}

/**
 * The inverse of fieldsFromMeasures: wizard measures from stored fields.
 * @param {Record<string, { x: number, y: number, w?: number }>} fields
 * @returns {Record<string, object>}
 */
export function measuresFromFields(fields) {
  const out = {};
  for (const k of FIELD_KEYS) {
    const f = fields[k];
    const w = fieldWidth(k, f.w);
    if (BOX_FIELDS.includes(k)) {
      out[k] = {
        left: round2(f.x + SCAN_DX - BOX_PAD_X),
        bottom: round2(f.y + SCAN_DY + BOX_PAD_Y),
        width: round2(w + 2 * BOX_PAD_X)
      };
    } else {
      out[k] = { left: round2(f.x + SCAN_DX), line: round2(f.y + SCAN_DY + LINE_LIFT), length: round2(w) };
    }
  }
  return out;
}

/**
 * Checks wizard measures against the cheque. Errors block the step; warnings
 * (a measure within EDGE_WARN_MM of an edge, where most printers cannot
 * print) do not. Keys are 'w', 'h' or '<field>.<measure>'. Only the fields
 * present in `m` are checked, so a step can check its own field.
 * @param {{ w: number, h: number }} cheque
 * @param {Record<string, object>} m
 * @returns {{ errors: Array<{ key: string, code: 'size'|'number'|'outside'|'short', min?: number, max?: number }>,
 *   warnings: Array<{ key: string }> }}
 */
export function checkMeasures(cheque, m) {
  const errors = [];
  const warnings = [];
  const { w, h } = cheque;
  const sizeOk = isNum(w) && isNum(h) && w >= LIMITS.chequeWMin && w <= LIMITS.chequeWMax &&
    h >= LIMITS.chequeHMin && h <= LIMITS.chequeHMax;
  if (!isNum(w) || w < LIMITS.chequeWMin || w > LIMITS.chequeWMax) {
    errors.push({ key: 'w', code: isNum(w) ? 'size' : 'number', min: LIMITS.chequeWMin, max: LIMITS.chequeWMax });
  }
  if (!isNum(h) || h < LIMITS.chequeHMin || h > LIMITS.chequeHMax) {
    errors.push({ key: 'h', code: isNum(h) ? 'size' : 'number', min: LIMITS.chequeHMin, max: LIMITS.chequeHMax });
  }
  if (!sizeOk) return { errors, warnings };
  const near = (v, edge) => v < EDGE_WARN_MM || edge - v < EDGE_WARN_MM;

  for (const k of FIELD_KEYS) {
    const v = m && m[k];
    if (!v) continue;
    const box = BOX_FIELDS.includes(k);
    const downKey = box ? 'bottom' : 'line';
    const sizeKey = box ? 'width' : 'length';
    const left = v.left;
    const down = v[downKey];
    const len = v[sizeKey];
    let bad = false;
    for (const [name, value] of [['left', left], [downKey, down], [sizeKey, len]]) {
      if (!isNum(value)) {
        errors.push({ key: k + '.' + name, code: 'number' });
        bad = true;
      }
    }
    if (bad) continue;
    if (left < 0 || left > w) errors.push({ key: k + '.left', code: 'outside', max: w });
    if (down <= 0 || down > h) errors.push({ key: k + '.' + downKey, code: 'outside', max: h });
    if (len < MIN_LENGTH_MM) errors.push({ key: k + '.' + sizeKey, code: 'short', min: MIN_LENGTH_MM });
    else if (left >= 0 && left <= w && left + len > w) errors.push({ key: k + '.' + sizeKey, code: 'outside', max: w });
    if (left >= 0 && left <= w && near(left, w)) warnings.push({ key: k + '.left' });
    if (left + len <= w && len >= MIN_LENGTH_MM && near(left + len, w)) warnings.push({ key: k + '.' + sizeKey });
    if (down > 0 && down <= h && near(down, h)) warnings.push({ key: k + '.' + downKey });
  }
  return { errors, warnings };
}
