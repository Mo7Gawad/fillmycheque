/*
 * fillmycheque - tests for the shared cheque record rules: statuses, steps, UAE days and reminder stages
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  AMOUNT_MAX, CHEQUE_STATUSES, backTarget, canTransition, chequeDateText, daysUntil, groupAmount, nextStatus, normaliseAmount,
  reminderDates, reminderStage, uaeDay
} from '../public/js/shared/cheques.js';
import { LIMITS } from '../public/js/shared/limits.js';
import { validBeneficiary, validChequeDate, validChequeNo, validWords } from '../server/validate.js';

describe('cheque statuses', () => {
  it('lists the statuses in order', () => {
    assert.deepEqual([...CHEQUE_STATUSES], ['printed', 'scheduled', 'cashed', 'cancelled']);
    assert.equal(Object.isFrozen(CHEQUE_STATUSES), true);
    assert.equal(nextStatus('printed'), 'scheduled');
    assert.equal(nextStatus('scheduled'), 'cashed');
    assert.equal(nextStatus('cashed'), null);
    assert.equal(nextStatus('cancelled'), null);
    assert.equal(nextStatus('toString'), null);
  });

  it('allows exactly the next step, cancelling and one step back', () => {
    const allowed = new Set([
      'printed>scheduled', 'scheduled>cashed',
      'printed>cancelled', 'scheduled>cancelled',
      'scheduled>printed', 'cashed>scheduled'
    ]);
    for (const from of CHEQUE_STATUSES) {
      for (const to of CHEQUE_STATUSES) {
        if (from === 'cancelled') continue;
        assert.equal(canTransition(from, to, null), allowed.has(from + '>' + to), from + '>' + to);
      }
    }
    // Cancelled goes back only to the status it came from.
    assert.equal(canTransition('cancelled', 'printed', 'printed'), true);
    assert.equal(canTransition('cancelled', 'scheduled', 'printed'), false);
    assert.equal(canTransition('cancelled', 'scheduled', 'scheduled'), true);
    assert.equal(canTransition('cancelled', 'printed', 'scheduled'), false);
    assert.equal(canTransition('cancelled', 'cashed', 'scheduled'), false);
    assert.equal(canTransition('cancelled', 'printed', null), false);
    assert.equal(canTransition('cancelled', 'printed', 'cashed'), false);
    // Two steps at once or unknown names are refused.
    assert.equal(canTransition('printed', 'cashed'), false);
    assert.equal(canTransition('cashed', 'printed'), false);
    assert.equal(canTransition('cashed', 'cancelled'), false);
    assert.equal(canTransition('printed', 'void'), false);
    assert.equal(canTransition('void', 'printed'), false);
  });

  it('names the step back of each record', () => {
    assert.equal(backTarget({ status: 'printed' }), null);
    assert.equal(backTarget({ status: 'scheduled' }), 'printed');
    assert.equal(backTarget({ status: 'cashed' }), 'scheduled');
    assert.equal(backTarget({ status: 'cancelled', prev: 'scheduled' }), 'scheduled');
    assert.equal(backTarget({ status: 'cancelled', prev: 'printed' }), 'printed');
    assert.equal(backTarget({ status: 'cancelled', prev: null }), null);
    assert.equal(backTarget(null), null);
  });
});

describe('UAE days and reminders', () => {
  it('uses UTC+4 for the calendar day, across midnight', () => {
    assert.equal(LIMITS.uaeOffsetMs, 4 * 60 * 60 * 1000);
    assert.equal(uaeDay(Date.UTC(2026, 11, 9, 19, 59)), '2026-12-09');
    assert.equal(uaeDay(Date.UTC(2026, 11, 9, 20, 0)), '2026-12-10');
    assert.equal(uaeDay(Date.UTC(2026, 11, 31, 21)), '2027-01-01');
    // The daily job runs at 05:00 UTC, 09:00 in the UAE.
    assert.equal(uaeDay(Date.UTC(2026, 11, 10, 5)), '2026-12-10');
  });

  it('counts whole days between two days', () => {
    assert.equal(daysUntil('2026-12-24', '2026-12-14'), 10);
    assert.equal(daysUntil('2027-01-02', '2026-12-30'), 3);
    assert.equal(daysUntil('2026-03-01', '2026-02-28'), 1);
    assert.equal(daysUntil('2028-03-01', '2028-02-28'), 2);
    assert.equal(daysUntil('2026-12-01', '2026-12-02'), -1);
    assert.ok(Number.isNaN(daysUntil('2026-02-30', '2026-02-01')));
    assert.ok(Number.isNaN(daysUntil('soon', '2026-02-01')));
  });

  it('gives the stage that applies on a day', () => {
    const today = '2026-12-10';
    const day = (n) => new Date(Date.UTC(2026, 11, 10 + n)).toISOString().slice(0, 10);
    const expected = { 11: null, 10: 10, 9: 10, 4: 10, 3: 3, 2: 3, 1: 1, 0: null, '-1': null };
    for (const [left, stage] of Object.entries(expected)) assert.equal(reminderStage(day(Number(left)), today), stage, left);
    assert.equal(reminderStage('bad', today), null);
  });

  it('lists the reminder days of a cheque date', () => {
    assert.deepEqual(reminderDates('2026-12-24'), [
      { stage: 10, day: '2026-12-14' }, { stage: 3, day: '2026-12-21' }, { stage: 1, day: '2026-12-23' }
    ]);
    assert.deepEqual(reminderDates('2027-01-02'), [
      { stage: 10, day: '2026-12-23' }, { stage: 3, day: '2026-12-30' }, { stage: 1, day: '2027-01-01' }
    ]);
    assert.deepEqual(reminderDates('nope'), []);
  });
});

describe('amounts and dates of records', () => {
  it('normalises amounts like the cheque form', () => {
    assert.equal(normaliseAmount('1500.5'), '1500.50');
    assert.equal(normaliseAmount(' 1,500.50 '), '1500.50');
    assert.equal(normaliseAmount('0007'), '7.00');
    assert.equal(normaliseAmount('0.01'), '0.01');
    assert.equal(normaliseAmount('999999999999.99'), '999999999999.99');
    assert.equal(Number(normaliseAmount('999999999999.99')), AMOUNT_MAX);
    for (const bad of ['', '0', '0.00', '-5', '1.234', '1e3', '12.', '.5', 'abc', '1000000000000', '١٥٠٠', null, 15, '9'.repeat(50)]) {
      assert.equal(normaliseAmount(bad), null, String(bad));
    }
  });

  it('writes amounts and dates for emails', () => {
    assert.equal(groupAmount('1500.50'), '1,500.50');
    assert.equal(groupAmount('7.00'), '7.00');
    assert.equal(groupAmount('999999999999.99'), '999,999,999,999.99');
    assert.equal(chequeDateText('2026-12-24'), '24-12-2026');
    assert.equal(chequeDateText('x'), '');
  });
});

describe('record validation (server)', () => {
  it('accepts cheque dates from two years before to five years after today', () => {
    const today = '2026-12-10';
    assert.equal(validChequeDate('2026-12-24', today), '2026-12-24');
    assert.equal(validChequeDate('2024-12-10', today), '2024-12-10');
    assert.equal(validChequeDate('2024-12-09', today), null);
    assert.equal(validChequeDate('2031-12-10', today), '2031-12-10');
    assert.equal(validChequeDate('2031-12-11', today), null);
    for (const bad of ['2026-02-30', '24-12-2026', '2026-1-2', '', null, 20261224]) {
      assert.equal(validChequeDate(bad, today), null, String(bad));
    }
  });

  it('checks the beneficiary, number and words', () => {
    assert.equal(validBeneficiary('  Layla   Noor '), 'Layla Noor');
    assert.equal(validBeneficiary('شركة النور للتجارة'), 'شركة النور للتجارة');
    assert.equal(validBeneficiary('x'.repeat(200)), 'x'.repeat(200));
    for (const bad of ['', '   ', 'x'.repeat(201), 'Lay‮la', 'a\u0000b', '---', 42]) assert.equal(validBeneficiary(bad), null, String(bad));
    assert.equal(validChequeNo(undefined), '');
    assert.equal(validChequeNo(' 000123 '), '000123');
    assert.equal(validChequeNo('AB-12'), 'AB-12');
    for (const bad of ['no 1', 'x'.repeat(21), '١٢', 'a/b', 5]) assert.equal(validChequeNo(bad), null, String(bad));
    assert.equal(validWords(undefined), '');
    assert.equal(validWords('One Thousand Dirhams Only'), 'One Thousand Dirhams Only');
    assert.equal(validWords('x'.repeat(301)), null);
    assert.equal(validWords('a​b'), null);
  });
});
