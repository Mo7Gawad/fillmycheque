/*
 * fillmycheque - tests: − / + steps of number fields
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stepNumber } from '../public/js/lib/number-field.js';

function field(value, attrs = {}, placeholder = '') {
  const events = [];
  return {
    value, placeholder, readOnly: false, disabled: false, events,
    getAttribute: (name) => (name in attrs ? attrs[name] : null),
    dispatchEvent: (e) => { events.push(e.type); return true; }
  };
}

test('steps up and down by the step and fires input and change', () => {
  const f = field('10', { step: '0.1' });
  assert.equal(stepNumber(f, 1), true);
  assert.equal(f.value, '10.1');
  assert.deepEqual(f.events, ['input', 'change']);
  stepNumber(f, -1);
  stepNumber(f, -1);
  assert.equal(f.value, '9.9');
});

test('keeps within min and max and reports no change at the limit', () => {
  const f = field('19.5', { step: '0.5', min: '-20', max: '20' });
  assert.equal(stepNumber(f, 1), true);
  assert.equal(f.value, '20');
  assert.equal(stepNumber(f, 1), false);
  assert.equal(f.value, '20');
  const g = field('-20', { step: '0.5', min: '-20', max: '20' });
  assert.equal(stepNumber(g, -1), false);
});

test('an empty field starts from a numeric placeholder, otherwise from 0', () => {
  const pt = field('', { step: '0.25', min: '6', max: '16' }, '11');
  stepNumber(pt, 1);
  assert.equal(pt.value, '11.25');
  const auto = field('', { step: '0.5' }, 'auto');
  stepNumber(auto, -1);
  assert.equal(auto.value, '-0.5');
});

test('does nothing while read-only or disabled', () => {
  const f = field('5', { step: '1' });
  f.readOnly = true;
  assert.equal(stepNumber(f, 1), false);
  f.readOnly = false;
  f.disabled = true;
  assert.equal(stepNumber(f, 1), false);
  assert.equal(f.value, '5');
  assert.deepEqual(f.events, []);
});
