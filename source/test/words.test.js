/*
 * fillmycheque - tests: amount to words matches the offline tool (V1)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { amountKey, amountWords, customActive, effectiveWords, parseAmount, toWords, under1000 } from '../public/js/app/words.js';
import { runV1 } from './fixtures/v1-engine.js';

const v1 = runV1({ ctx: { font: '', measureText: () => ({ width: 0 }) } });

const EXPECTED = {
  '0.01': 'One Fils Only',
  1: 'One Dirham Only',
  2: 'Two Dirhams Only',
  11: 'Eleven Dirhams Only',
  20: 'Twenty Dirhams Only',
  21: 'Twenty-One Dirhams Only',
  100: 'One Hundred Dirhams Only',
  101: 'One Hundred and One Dirhams Only',
  1000: 'One Thousand Dirhams Only',
  1001: 'One Thousand and One Dirhams Only',
  '1500.50': 'One Thousand Five Hundred Dirhams and Fifty Fils Only',
  1000000: 'One Million Dirhams Only',
  '1234567.89': 'One Million Two Hundred and Thirty-Four Thousand Five Hundred and Sixty-Seven Dirhams and Eighty-Nine Fils Only'
};

describe('amount in words', () => {
  it('matches the expected wording and V1 for each sample amount', () => {
    for (const [amount, words] of Object.entries(EXPECTED)) {
      const a = parseAmount(String(amount));
      assert.ok(a, amount);
      assert.equal(amountWords(a), words, amount);
      assert.equal(amountWords(a), v1.amountWords(String(amount)), amount + ' vs V1');
    }
  });

  it('matches V1 over a wide range of amounts', () => {
    const samples = ['0.5', '0.99', '7', '19', '99', '110', '999', '1010', '12000', '100000', '1000001', '20000000.20',
      '999999999.99', '1000000000', '4294967295.01', '1,500', '  42.1  '];
    for (let n = 1; n < 2500; n += 7) samples.push(String(n) + '.' + String(n % 100).padStart(2, '0'));
    for (const s of samples) {
      const a = parseAmount(s);
      assert.equal(a ? amountWords(a) : null, v1.amountWords(s), s);
    }
  });

  it('reads amounts like V1', () => {
    assert.deepEqual(parseAmount('1,500.5'), { dh: 1500, fils: 50 });
    assert.deepEqual(parseAmount('0.05'), { dh: 0, fils: 5 });
    assert.equal(parseAmount('0'), null);
    assert.equal(parseAmount('0.00'), null);
    assert.equal(parseAmount('1.234'), null);
    assert.equal(parseAmount('-5'), null);
    assert.equal(parseAmount('1e3'), null);
    assert.equal(parseAmount(''), null);
    assert.equal(parseAmount(undefined), null);
  });

  it('has the V1 helpers', () => {
    assert.equal(under1000(0), '');
    assert.equal(under1000(305), 'Three Hundred and Five');
    assert.equal(toWords(0), 'Zero');
    assert.equal(toWords(2000050), 'Two Million and Fifty');
  });
});

describe('edited wording', () => {
  const custom = { amount: '1500.50', text: 'Fifteen Hundred Dirhams and Fifty Fils Only' };

  it('applies only while the amount is unchanged', () => {
    assert.equal(amountKey(' 1,500.50 '), '1500.50');
    assert.equal(customActive(custom, '1,500.50'), true);
    assert.equal(customActive(custom, '1500.5'), false);
    assert.equal(customActive(custom, ''), false);
    assert.equal(customActive(null, '1500.50'), false);
    assert.equal(effectiveWords(custom, '1500.50', parseAmount('1500.50')), custom.text);
    assert.equal(effectiveWords(custom, '1500.5', parseAmount('1500.5')), 'One Thousand Five Hundred Dirhams and Fifty Fils Only');
  });
});
