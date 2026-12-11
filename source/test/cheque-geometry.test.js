/*
 * fillmycheque - tests for the shared cheque geometry (placement, cm units, legacy normalisation, measures)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  A4, BOX_PAD_X, BOX_PAD_Y, DEFAULT_WIDTHS, EDGE_WARN_MM, ENBD, FIELD_KEYS, LEGACY_PAGE, LEGACY_SHIFT, LINE_LIFT,
  STANDARD_CHEQUE, checkMeasures, chequeOnPage, cmToMm, enbdFields, fieldsFromMeasures, formatCm, measuresFromFields,
  mmToCm, normaliseLayout, parseCm, round2, validCheque
} from '../public/js/shared/cheque-geometry.js';
import { LIMITS } from '../public/js/shared/limits.js';
import { CHEQUE_ON_PAGE_X, CHEQUE_ON_PAGE_Y, DEFAULT_FIELDS, SCAN_DX, SCAN_DY } from '../public/js/app/cheque.js';

function legacyFields() {
  const out = {};
  for (const k of FIELD_KEYS) out[k] = { x: DEFAULT_FIELDS[k].x, y: DEFAULT_FIELDS[k].y, pt: null };
  return out;
}

describe('cheque geometry: placement on A4', () => {
  it('puts the cheque at the middle, right or left, top edge at the top of the page', () => {
    const cases = [[195, 7.5, 15, 0], [210, 0, 0, 0], [100, 55, 110, 0]];
    for (const [w, middle, right, left] of cases) {
      assert.deepEqual(chequeOnPage({ w, h: 95, place: 'middle' }), { x: middle, y: 0 }, 'middle ' + w);
      assert.deepEqual(chequeOnPage({ w, h: 95, place: 'right' }), { x: right, y: 0 }, 'right ' + w);
      assert.deepEqual(chequeOnPage({ w, h: 95, place: 'left' }), { x: left, y: 0 }, 'left ' + w);
    }
    // An unknown place counts as Middle.
    assert.deepEqual(chequeOnPage({ w: 195, h: 95, place: 'top' }), { x: 7.5, y: 0 });
    assert.equal(A4.w, 210);
    assert.equal(A4.h, 297);
  });

  it('keeps the old page offset as LEGACY_PAGE and LEGACY_SHIFT as the difference to Middle', () => {
    assert.equal(CHEQUE_ON_PAGE_X, 10.55);
    assert.equal(CHEQUE_ON_PAGE_Y, 0.35);
    assert.deepEqual({ ...LEGACY_PAGE }, { x: CHEQUE_ON_PAGE_X, y: CHEQUE_ON_PAGE_Y });
    const middle = chequeOnPage(STANDARD_CHEQUE);
    assert.equal(LEGACY_SHIFT.x, round2(LEGACY_PAGE.x - middle.x));
    assert.equal(LEGACY_SHIFT.y, round2(LEGACY_PAGE.y - middle.y));
    assert.deepEqual({ ...ENBD }, { bank: 'enbd', w: 195, h: 95 });
  });

  it('keeps the V1 field anchors and widths in the engine', () => {
    for (const k of FIELD_KEYS) assert.equal(DEFAULT_FIELDS[k].w, DEFAULT_WIDTHS[k]);
    assert.deepEqual(enbdFields().date, { x: 120, y: 26.1, w: 52, pt: null });
    assert.deepEqual(enbdFields().figures, { x: 136.5, y: 54.4, w: 37, pt: null });
    assert.equal(SCAN_DX, LIMITS.scanDx);
    assert.equal(SCAN_DY, LIMITS.scanDy);
  });
});

describe('cheque geometry: cm and mm', () => {
  it('converts and rounds', () => {
    assert.equal(mmToCm(195), 19.5);
    assert.equal(cmToMm(19.5), 195);
    assert.equal(cmToMm(1.234), 12.34);
    assert.equal(cmToMm(0.0001), 0);
    assert.equal(round2(-0.001), 0);
    assert.ok(!Object.is(round2(-0.001), -0));
  });

  it('formats with fixed decimals and Western digits', () => {
    assert.equal(formatCm(195, 1), '19.5');
    assert.equal(formatCm(123.95, 2), '12.40');
    assert.equal(formatCm(-0.01, 2), '0.00');
    assert.equal(formatCm(-0.4, 1), '0.0');
    assert.equal(formatCm(-3.05, 2), '-0.31');
    assert.equal(formatCm(0, 1), '0.0');
  });

  it('reads typed centimetres', () => {
    assert.equal(parseCm('4.5'), 45);
    assert.equal(parseCm(' 19.5 '), 195);
    assert.equal(parseCm('٤٫٥'), 45);
    assert.equal(parseCm('۱۲٫۳'), 123);
    assert.equal(parseCm('4,5'), 45);
    assert.equal(parseCm('.5'), 5);
    assert.equal(parseCm('5.'), 50);
    assert.equal(parseCm('-0.31'), -3.1);
    assert.equal(parseCm('-0'), 0);
    assert.equal(parseCm('1.234'), 12.34);
    for (const bad of ['', ' ', '.', '-', 'abc', '1.2.3', '1e2', '1234', '1.2345', '+1', '1 2', null, undefined, {}]) {
      assert.equal(parseCm(bad), null, JSON.stringify(bad));
    }
  });
});

describe('cheque geometry: validCheque', () => {
  it('accepts the size limits and both enums', () => {
    for (const [w, h] of [[100, 50], [210, 120], [195, 95]]) {
      assert.deepEqual(validCheque({ bank: 'other', w, h, place: 'left' }), { bank: 'other', w, h, place: 'left' });
    }
    assert.deepEqual(validCheque({ bank: 'enbd', w: 180.456, h: 85.554, place: 'right' }),
      { bank: 'enbd', w: 180.46, h: 85.55, place: 'right' });
  });

  it('refuses anything else', () => {
    const good = { bank: 'enbd', w: 195, h: 95, place: 'middle' };
    const bad = [
      { ...good, w: 99.99 }, { ...good, w: 210.01 }, { ...good, h: 49.99 }, { ...good, h: 120.01 },
      { ...good, bank: 'hsbc' }, { ...good, place: 'top' }, { ...good, w: '195' }, { ...good, h: Number.NaN },
      { ...good, extra: 1 }, { bank: 'enbd', w: 195, h: 95 }, null, [], 'enbd'
    ];
    for (const value of bad) assert.equal(validCheque(value), null, JSON.stringify(value));
  });
});

describe('cheque geometry: legacy normalisation', () => {
  it('reads a template without a cheque as Emirates NBD at the Middle with the old offset in its shift', () => {
    const out = normaliseLayout({ fields: legacyFields(), nudge: { x: -0.37, y: 0.5 } });
    assert.equal(out.legacy, true);
    assert.deepEqual(out.cheque, { ...STANDARD_CHEQUE });
    assert.deepEqual(out.nudge, { x: 2.68, y: 0.85 });
    assert.equal(out.ready, true);
    for (const k of FIELD_KEYS) assert.equal(out.fields[k].w, DEFAULT_WIDTHS[k]);
  });

  it('prints every legacy field on exactly the same spot (x and y)', () => {
    for (const n of [-20, -0.37, 0, 0.5, 19.99, 20]) {
      const out = normaliseLayout({ fields: legacyFields(), nudge: { x: n, y: n } });
      const page = chequeOnPage(out.cheque);
      for (const k of FIELD_KEYS) {
        const f = DEFAULT_FIELDS[k];
        const oldX = LEGACY_PAGE.x + f.x + SCAN_DX + n;
        const oldY = LEGACY_PAGE.y + f.y + SCAN_DY + n;
        const newX = page.x + out.fields[k].x + SCAN_DX + out.nudge.x;
        const newY = page.y + out.fields[k].y + SCAN_DY + out.nudge.y;
        assert.ok(Math.abs(oldX - newX) < 1e-9, k + ' x ' + n);
        assert.ok(Math.abs(oldY - newY) < 1e-9, k + ' y ' + n);
      }
      // Still within the shift limits.
      assert.ok(Math.abs(out.nudge.x) <= LIMITS.nudgeMax && Math.abs(out.nudge.y) <= LIMITS.nudgeMax);
    }
  });

  it('is idempotent and keeps a current template as it is', () => {
    const once = normaliseLayout({ fields: legacyFields(), nudge: { x: 20, y: -1 } });
    const twice = normaliseLayout(once);
    assert.equal(twice.legacy, false);
    assert.deepEqual(twice.cheque, once.cheque);
    assert.deepEqual(twice.nudge, once.nudge);
    assert.deepEqual(twice.fields, once.fields);
    assert.equal(twice.ready, true);
    assert.deepEqual(once.nudge, { x: 23.05, y: -0.65 });

    const fields = enbdFields();
    fields.date.w = 40;
    const v2 = normaliseLayout({ fields, nudge: { x: 1, y: 2 }, cheque: { bank: 'other', w: 180, h: 85, place: 'right' }, ready: false });
    assert.equal(v2.legacy, false);
    assert.deepEqual(v2.nudge, { x: 1, y: 2 });
    assert.equal(v2.ready, false);
    assert.equal(v2.fields.date.w, 40);
    assert.deepEqual(v2.cheque, { bank: 'other', w: 180, h: 85, place: 'right' });
    // Only ready === true counts.
    assert.equal(normaliseLayout({ ...v2, ready: 'yes' }).ready, false);
  });

  it('gives an invalid stored width the V1 width', () => {
    const fields = legacyFields();
    fields.payee.w = 2;
    fields.words2.w = '90';
    const out = normaliseLayout({ fields, nudge: { x: 0, y: 0 }, cheque: { ...STANDARD_CHEQUE } });
    assert.equal(out.fields.payee.w, DEFAULT_WIDTHS.payee);
    assert.equal(out.fields.words2.w, DEFAULT_WIDTHS.words2);
  });
});

describe('cheque geometry: measures', () => {
  it('round-trips fields and measures', () => {
    const fields = enbdFields();
    const m = measuresFromFields(fields);
    assert.deepEqual(fieldsFromMeasures(m), fields);
    // Boxes: the text sits inside; lines: the baseline sits on the line.
    assert.equal(m.date.left, round2(120 + SCAN_DX - BOX_PAD_X));
    assert.equal(m.date.bottom, round2(26.1 + SCAN_DY + BOX_PAD_Y));
    assert.equal(m.date.width, 52 + 2 * BOX_PAD_X);
    assert.equal(m.payee.line, round2(35.6 + SCAN_DY + LINE_LIFT));
    assert.equal(m.payee.length, 144);

    const other = {
      date: { left: 140, bottom: 15, width: 40 },
      payee: { left: 15, line: 30, length: 150 },
      words1: { left: 20, line: 40, length: 120 },
      words2: { left: 8, line: 50, length: 110 },
      figures: { left: 145, bottom: 55, width: 35 }
    };
    const f = fieldsFromMeasures(other);
    assert.deepEqual(f.date, { x: round2(140 + BOX_PAD_X - SCAN_DX), y: round2(15 - BOX_PAD_Y - SCAN_DY), w: 37, pt: null });
    assert.deepEqual(f.words2, { x: round2(8 - SCAN_DX), y: round2(50 - SCAN_DY), w: 110, pt: null });
    for (const k of FIELD_KEYS) assert.equal(f[k].pt, null);
    assert.deepEqual(measuresFromFields(f), other);
  });

  it('gives the Emirates NBD fields from the Emirates NBD measures within 0.01 mm', () => {
    const back = fieldsFromMeasures(measuresFromFields(enbdFields()));
    for (const k of FIELD_KEYS) {
      for (const axis of ['x', 'y', 'w']) assert.ok(Math.abs(back[k][axis] - enbdFields()[k][axis]) <= 0.01, k + axis);
    }
    const { errors, warnings } = checkMeasures(ENBD, measuresFromFields(enbdFields()));
    assert.deepEqual(errors, []);
    assert.deepEqual(warnings, []);
  });

  it('refuses a cheque size outside the limits', () => {
    assert.deepEqual(checkMeasures({ w: 99, h: 95 }, {}).errors.map((e) => [e.key, e.code]), [['w', 'size']]);
    assert.deepEqual(checkMeasures({ w: 195, h: 121 }, {}).errors.map((e) => [e.key, e.code]), [['h', 'size']]);
    assert.deepEqual(checkMeasures({ w: Number.NaN, h: 95 }, {}).errors.map((e) => [e.key, e.code]), [['w', 'number']]);
    assert.deepEqual(checkMeasures({ w: 100, h: 50 }, {}).errors, []);
  });

  it('refuses measures past the cheque or too short', () => {
    const cheque = { w: 180, h: 80 };
    const codes = (m) => checkMeasures(cheque, m).errors.map((e) => e.key + ':' + e.code);
    assert.deepEqual(codes({ date: { left: -1, bottom: 20, width: 30 } }), ['date.left:outside']);
    assert.deepEqual(codes({ date: { left: 181, bottom: 20, width: 30 } }), ['date.left:outside']);
    assert.deepEqual(codes({ payee: { left: 10, line: 0, length: 30 } }), ['payee.line:outside']);
    assert.deepEqual(codes({ payee: { left: 10, line: 81, length: 30 } }), ['payee.line:outside']);
    assert.deepEqual(codes({ words1: { left: 10, line: 40, length: 9.99 } }), ['words1.length:short']);
    assert.deepEqual(codes({ figures: { left: 150, bottom: 60, width: 31 } }), ['figures.width:outside']);
    assert.deepEqual(codes({ figures: { left: 150, bottom: 60, width: Number.NaN } }), ['figures.width:number']);
    const outside = checkMeasures(cheque, { date: { left: 181, bottom: 20, width: 30 } }).errors[0];
    assert.equal(outside.max, 180);
  });

  it('warns about measures within 0.5 cm of an edge', () => {
    const cheque = { w: 180, h: 80 };
    const keys = (m) => checkMeasures(cheque, m).warnings.map((w) => w.key);
    assert.equal(EDGE_WARN_MM, 5);
    assert.deepEqual(keys({ words2: { left: 4.9, line: 40, length: 100 } }), ['words2.left']);
    assert.deepEqual(keys({ words2: { left: 5, line: 40, length: 100 } }), []);
    assert.deepEqual(keys({ figures: { left: 140, bottom: 40, width: 36 } }), ['figures.width']);
    assert.deepEqual(keys({ figures: { left: 140, bottom: 76, width: 30 } }), ['figures.bottom']);
    assert.deepEqual(keys({ payee: { left: 10, line: 3, length: 50 } }), ['payee.line']);
    // Warnings never block.
    assert.deepEqual(checkMeasures(cheque, { words2: { left: 1, line: 79, length: 100 } }).errors, []);
  });
});
