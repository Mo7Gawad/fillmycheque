/*
 * fillmycheque - edge cases of the cheque setup: cm/mm round trips, placement on A4 for every width, legacy shift range and the arrows, wizard measures without drift
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  A4, LEGACY_PAGE, PLACES, chequeOnPage, enbdFields, fieldsFromMeasures, formatCm, measuresFromFields, normaliseLayout,
  parseCm, round2
} from '../public/js/shared/cheque-geometry.js';
import { LIMITS } from '../public/js/shared/limits.js';
import { canMove, moveNudge } from '../public/js/app/setup.js';
import { rangeText, storedFromCm } from '../public/js/app/positions.js';
import { validNudge } from '../server/validate.js';

describe('cm and mm round trips', () => {
  it('reads back every 0.1 mm value shown with two decimals, from -30 cm to 30 cm', () => {
    for (let i = -3000; i <= 3000; i++) {
      const mm = i / 10;
      assert.equal(parseCm(formatCm(mm, 2)), mm, String(mm));
    }
  });

  it('reads back every whole mm shown with one decimal (the wizard), up to 21 cm', () => {
    for (let mm = 0; mm <= 210; mm++) assert.equal(parseCm(formatCm(mm, 1)), mm, String(mm));
  });
});

describe('placement on A4 for every cheque width', () => {
  it('keeps the cheque on the page for widths 100 to 210 mm, every placement', () => {
    for (let i = LIMITS.chequeWMin * 100; i <= LIMITS.chequeWMax * 100; i++) {
      const w = i / 100;
      const middle = chequeOnPage({ w, place: 'middle' });
      assert.ok(Math.abs(middle.x - (A4.w - w - middle.x)) < 1e-9, 'middle centred at ' + w);
      for (const place of PLACES) {
        const { x, y } = chequeOnPage({ w, place });
        assert.equal(y, 0);
        assert.ok(x >= 0 && x + w <= A4.w + 1e-9, place + ' at ' + w);
      }
    }
  });
});

describe('legacy shift after normalisation', () => {
  it('prints on the same spot for every stored shift from -20 to 20 mm (0.01 steps), within the shift limit', () => {
    for (let i = -2000; i <= 2000; i++) {
      const n = i / 100;
      const L = normaliseLayout({ fields: enbdFields(), nudge: { x: n, y: n } });
      const at = chequeOnPage(L.cheque);
      assert.ok(Math.abs(at.x + L.nudge.x - (LEGACY_PAGE.x + n)) < 1e-9, 'x ' + n);
      assert.ok(Math.abs(at.y + L.nudge.y - (LEGACY_PAGE.y + n)) < 1e-9, 'y ' + n);
      assert.ok(validNudge(L.nudge), 'valid ' + n);
    }
  });

  it('lets the adjust arrows reach the limit exactly from a legacy shift, and stop there', () => {
    const L = normaliseLayout({ fields: enbdFields(), nudge: { x: 20, y: -20 } });
    let nudge = L.nudge;
    for (let i = 0; i < 10; i++) nudge = moveNudge(nudge, 'right').nudge;
    assert.equal(nudge.x, LIMITS.nudgeMax);
    assert.equal(canMove(nudge, 'right'), false);
    assert.equal(canMove(nudge, 'left'), true);
    for (let i = 0; i < 60; i++) nudge = moveNudge(nudge, 'up').nudge;
    assert.equal(nudge.y, -LIMITS.nudgeMax);
    assert.equal(canMove(nudge, 'up'), false);
    assert.ok(validNudge(nudge));
  });
});

describe('measure wizard without drift', () => {
  it('gives the same fields after any number of wizard runs on whole-mm measures', () => {
    const m = {
      date: { left: 120, bottom: 28, width: 50 },
      payee: { left: 20, line: 36, length: 140 },
      words1: { left: 15, line: 46, length: 95 },
      words2: { left: 5, line: 56, length: 110 },
      figures: { left: 140, bottom: 56, width: 40 }
    };
    const first = fieldsFromMeasures(m);
    let fields = first;
    for (let i = 0; i < 5; i++) fields = fieldsFromMeasures(measuresFromFields(fields));
    assert.deepEqual(fields, first);
    assert.deepEqual(measuresFromFields(first), m);
  });
});

describe('position range messages match what is accepted', () => {
  // The message shows the stored range plus the scan offset rounded inward
  // to 0.01 cm, so typing the number the message gives is accepted.
  it('accepts the smallest and largest X and Y the message names', () => {
    for (const axis of ['x', 'y']) {
      const [min, max] = rangeText(axis).match(/-?\d+(\.\d+)?/g);
      assert.notEqual(storedFromCm(axis, min), null, axis + ' min ' + min);
      assert.notEqual(storedFromCm(axis, max), null, axis + ' max ' + max);
    }
  });

  it('accepts the width limits the message names', () => {
    const [min, max] = rangeText('w').match(/\d+(\.\d+)?/g);
    assert.equal(round2(storedFromCm('w', min)), LIMITS.fieldWMin);
    assert.equal(round2(storedFromCm('w', max)), LIMITS.fieldWMax);
  });
});
