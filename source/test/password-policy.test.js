/*
 * fillmycheque - tests for the shared password policy
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { COMMON_PASSWORDS } from '../public/js/shared/common-passwords.js';
import { checkPassword } from '../public/js/shared/password-policy.js';

describe('password policy', () => {
  it('has a list of at least 500 lower-case common passwords', () => {
    assert.ok(COMMON_PASSWORDS.size >= 500);
    for (const p of COMMON_PASSWORDS) assert.equal(p, p.toLowerCase());
  });

  it('enforces length 10-128 in code points', () => {
    assert.equal(checkPassword('Tq7#mzLp2', 'a@b.cc').rules.length, false);
    assert.equal(checkPassword('Tq7#mzLp2x', 'a@b.cc').rules.length, true);
    assert.equal(checkPassword('x'.repeat(128), 'a@b.cc').rules.length, true);
    assert.equal(checkPassword('x'.repeat(129), 'a@b.cc').rules.length, false);
    // Ten emoji are ten characters even though they are 20 UTF-16 units.
    assert.equal(checkPassword('\u{1F600}'.repeat(10), 'a@b.cc').rules.length, true);
    assert.equal(checkPassword('\u{1F600}'.repeat(9), 'a@b.cc').rules.length, false);
  });

  it('rejects common passwords, also with trailing digits and symbols', () => {
    for (const p of ['password123', 'Password123!', 'qwertyuiop', 'IloveYou2026!!', 'Welcome2026', 'Dubai@2026', 'cheque12345']) {
      const r = checkPassword(p, 'someone@example.com');
      assert.equal(r.rules.notCommon, false, p);
      assert.equal(r.ok, false, p);
    }
    assert.equal(checkPassword('maple-violin-orbit', 'someone@example.com').rules.notCommon, true);
  });

  it('rejects passwords containing the email name', () => {
    const r = checkPassword('Layla-Tq7#mzLp2', 'layla.noor@example.net');
    assert.equal(r.rules.noEmailName, false);
    assert.equal(checkPassword('LAYLANOOR-xx-77', 'layla.noor@example.net').rules.noEmailName, false);
    assert.equal(checkPassword('Tq7#mzLp2-xyz', 'layla.noor@example.net').rules.noEmailName, true);
    // Short local parts (fewer than 3 letters) are not checked.
    assert.equal(checkPassword('ab-Tq7#mzLp2', 'ab@example.net').rules.noEmailName, true);
    assert.equal(checkPassword('Tq7#mzLp2-xyz').rules.noEmailName, true);
  });

  it('rates strength with text labels', () => {
    const weak = checkPassword('password123', 'a@b.cc');
    assert.equal(weak.label, 'Weak');
    assert.ok(weak.strength <= 1);
    const fair = checkPassword('maplevioli', 'a@b.cc');
    assert.equal(fair.ok, true);
    assert.equal(fair.label, 'Weak');
    const good = checkPassword('Maple violin 7', 'a@b.cc');
    assert.equal(good.ok, true);
    assert.ok(['Good', 'Strong'].includes(good.label));
    const strong = checkPassword('Maple-violin-orbit-77', 'a@b.cc');
    assert.equal(strong.label, 'Strong');
    assert.equal(strong.strength, 4);
    assert.equal(checkPassword('', 'a@b.cc').strength, 0);
    assert.equal(checkPassword(undefined).ok, false);
  });
});
