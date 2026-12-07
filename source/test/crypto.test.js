/*
 * fillmycheque - tests for the cryptography modules
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { decode, encode } from '../server/crypto/base32.js';
import {
  isOtpCode, newOtpCode, newRecoveryCodes, normaliseRecoveryCode, otpMac, recoveryMac, RECOVERY_ALPHABET
} from '../server/crypto/codes.js';
import { IntegrityError, createEnvelope, envelopeKeyId } from '../server/crypto/envelope.js';
import { isId, newId, randomToken } from '../server/crypto/ids.js';
import { createKeyring, decodeKey, parsePreviousKey } from '../server/crypto/keys.js';
import { emailMac, hmacHex, normaliseEmail, safeEqualHex } from '../server/crypto/mac.js';
import { createPasswordHasher } from '../server/crypto/password.js';
import { createSealer } from '../server/crypto/seal.js';
import { formatManualKey, generateSecret, otpauthUri, totpAt, verifyTotp } from '../server/crypto/totp.js';

const K1 = Buffer.alloc(32, 1);
const K2 = Buffer.alloc(32, 2);

describe('ids', () => {
  it('creates 22-character base64url ids', () => {
    const a = newId();
    assert.equal(a.length, 22);
    assert.ok(isId(a));
    assert.notEqual(a, newId());
  });
  it('rejects malformed ids', () => {
    for (const bad of ['', 'short', 'a'.repeat(23), 'a'.repeat(21) + '/', null, 42, '../../etc/passwd/xxxxx']) {
      assert.equal(isId(bad), false);
    }
  });
  it('creates random tokens of a given length', () => {
    assert.match(randomToken(6), /^[A-Za-z0-9_-]{6}$/);
  });
});

describe('mac', () => {
  it('computes HMAC-SHA256 hex', () => {
    assert.equal(hmacHex(Buffer.from('key'), 'The quick brown fox jumps over the lazy dog'),
      'f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8');
  });
  it('compares safely', () => {
    assert.equal(safeEqualHex('abcd', 'abcd'), true);
    assert.equal(safeEqualHex('abcd', 'abce'), false);
    assert.equal(safeEqualHex('abcd', 'abc'), false);
    assert.equal(safeEqualHex('', ''), false);
    assert.equal(safeEqualHex(null, 'a'), false);
  });
  it('normalises emails and builds the index key', () => {
    assert.equal(normaliseEmail('  Layla@Example.NET '), 'layla@example.net');
    assert.equal(emailMac(K1, 'Layla@example.net '), emailMac(K1, 'layla@example.net'));
    assert.notEqual(emailMac(K1, 'a@b.cc'), emailMac(K2, 'a@b.cc'));
    assert.match(emailMac(K1, 'a@b.cc'), /^[0-9a-f]{64}$/);
  });
});

describe('keys', () => {
  it('decodes exactly 32-byte keys', () => {
    assert.ok(decodeKey(K1.toString('base64')));
    assert.equal(decodeKey(Buffer.alloc(16).toString('base64')), null);
    assert.equal(decodeKey('not base64!'), null);
    assert.equal(decodeKey(undefined), null);
  });
  it('parses the previous key', () => {
    const p = parsePreviousKey('k0:' + K2.toString('base64'));
    assert.equal(p.id, 'k0');
    assert.ok(p.key.equals(K2));
    assert.equal(parsePreviousKey('K0:' + K2.toString('base64')), null);
    assert.equal(parsePreviousKey(K2.toString('base64')), null);
  });
});

describe('envelope', () => {
  const env = createEnvelope(createKeyring({ dataKey: K1, dataKeyId: 'k1' }));

  it('round trips an object', () => {
    const value = { a: 1, name: 'Layla', nested: { x: [1, 2] } };
    const text = env.seal('users/abc.enc', value);
    assert.deepEqual(env.open('users/abc.enc', text), value);
    const parsed = JSON.parse(text);
    assert.equal(parsed.v, 1);
    assert.equal(parsed.kid, 'k1');
    assert.ok(!text.includes('Layla'));
  });

  it('detects tampering', () => {
    const text = env.seal('users/abc.enc', { a: 1 });
    const parsed = JSON.parse(text);
    const ct = Buffer.from(parsed.ct, 'base64');
    ct[0] ^= 1;
    parsed.ct = ct.toString('base64');
    assert.throws(() => env.open('users/abc.enc', JSON.stringify(parsed)), IntegrityError);
    const tag = JSON.parse(text);
    tag.wtag = Buffer.alloc(16).toString('base64');
    assert.throws(() => env.open('users/abc.enc', JSON.stringify(tag)), IntegrityError);
    assert.throws(() => env.open('users/abc.enc', 'not json'), IntegrityError);
  });

  it('rejects truncated auth tags and wrong IV lengths', () => {
    const text = env.seal('users/abc.enc', { a: 1 });
    // A GCM tag prefix verifies unless the tag length is pinned to 16 bytes.
    for (const field of ['wtag', 'tag']) {
      const parsed = JSON.parse(text);
      parsed[field] = Buffer.from(parsed[field], 'base64').subarray(0, 4).toString('base64');
      assert.throws(() => env.open('users/abc.enc', JSON.stringify(parsed)), IntegrityError, field);
    }
    for (const field of ['wiv', 'iv']) {
      const parsed = JSON.parse(text);
      parsed[field] = Buffer.concat([Buffer.from(parsed[field], 'base64'), Buffer.alloc(4)]).toString('base64');
      assert.throws(() => env.open('users/abc.enc', JSON.stringify(parsed)), IntegrityError, field);
    }
    assert.deepEqual(env.open('users/abc.enc', text), { a: 1 });
  });

  it('fails when the object is moved to another path', () => {
    const text = env.seal('templates/userA/t1.enc', { a: 1 });
    assert.throws(() => env.open('templates/userB/t1.enc', text), (err) => {
      assert.ok(err instanceof IntegrityError);
      assert.equal(err.pathname, 'templates/userB/t1.enc');
      return true;
    });
  });

  it('opens objects sealed under the previous key after rotation', () => {
    const old = createEnvelope(createKeyring({ dataKey: K1, dataKeyId: 'k1' }));
    const text = old.seal('users/abc.enc', { a: 1 });
    const rotated = createEnvelope(createKeyring({ dataKey: K2, dataKeyId: 'k2', dataKeyPrevious: { id: 'k1', key: K1 } }));
    assert.deepEqual(rotated.open('users/abc.enc', text), { a: 1 });
    assert.equal(envelopeKeyId(rotated.seal('users/abc.enc', { a: 1 })), 'k2');
    const noPrev = createEnvelope(createKeyring({ dataKey: K2, dataKeyId: 'k2' }));
    assert.throws(() => noPrev.open('users/abc.enc', text), IntegrityError);
  });
});

describe('sealed tokens', () => {
  const sealer = createSealer(K1);
  const now = 1_000_000;

  it('round trips and expires', () => {
    const token = sealer.sealToken('fmc_s', { uid: 'x', exp: now + 1000 });
    assert.match(token, /^[A-Za-z0-9_-]+$/);
    assert.deepEqual(sealer.openToken('fmc_s', token, now), { uid: 'x', exp: now + 1000 });
    assert.equal(sealer.openToken('fmc_s', token, now + 1000), null);
  });
  it('is bound to the cookie name', () => {
    const token = sealer.sealToken('fmc_s', { exp: now + 1000 });
    assert.equal(sealer.openToken('fmc_a', token, now), null);
  });
  it('rejects tampered values and other keys', () => {
    const token = sealer.sealToken('fmc_s', { exp: now + 1000 });
    const raw = Buffer.from(token, 'base64url');
    raw[15] ^= 1;
    assert.equal(sealer.openToken('fmc_s', raw.toString('base64url'), now), null);
    assert.equal(createSealer(K2).openToken('fmc_s', token, now), null);
    assert.equal(sealer.openToken('fmc_s', '', now), null);
    assert.equal(sealer.openToken('fmc_s', undefined, now), null);
    assert.equal(sealer.openToken('fmc_s', 'a.b', now), null);
  });
  it('requires an expiry', () => {
    assert.throws(() => sealer.sealToken('fmc_s', { a: 1 }));
  });
});

describe('passwords', () => {
  const hasher = createPasswordHasher({ pepper: K1, scryptN: 1024 });

  it('hashes and verifies', async () => {
    const stored = await hasher.hashPassword('correct horse battery');
    assert.match(stored, /^scrypt\$v1\$1024\$8\$1\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$/);
    assert.equal(await hasher.verifyPassword('correct horse battery', stored), true);
    assert.equal(await hasher.verifyPassword('correct horse batterY', stored), false);
    assert.notEqual(await hasher.hashPassword('correct horse battery'), stored);
  });
  it('normalises to NFC before hashing', async () => {
    const stored = await hasher.hashPassword('café-password');
    assert.equal(await hasher.verifyPassword('café-password', stored), true);
  });
  it('depends on the pepper', async () => {
    const stored = await hasher.hashPassword('correct horse battery');
    const other = createPasswordHasher({ pepper: K2, scryptN: 1024 });
    assert.equal(await other.verifyPassword('correct horse battery', stored), false);
  });
  it('rejects damaged or hostile stored values', async () => {
    assert.equal(await hasher.verifyPassword('x', 'scrypt$v1$1073741824$8$1$AAAA$AAAA'), false);
    assert.equal(await hasher.verifyPassword('x', 'bcrypt$whatever'), false);
    assert.equal(await hasher.verifyPassword('x', null), false);
  });
  it('dummy verify always fails and runs scrypt', async () => {
    assert.equal(await hasher.dummyVerify('anything at all'), false);
    assert.equal(await hasher.dummyVerify(undefined), false);
  });
});

describe('email and recovery codes', () => {
  it('creates 6-digit codes', () => {
    for (let i = 0; i < 50; i++) assert.ok(isOtpCode(newOtpCode()));
    assert.equal(isOtpCode('12345'), false);
    assert.equal(isOtpCode('12345a'), false);
  });
  it('binds code MACs to user, purpose and flow', () => {
    const base = otpMac(K1, 'u1', 'signin', 'f1', '123456');
    assert.match(base, /^[0-9a-f]{64}$/);
    assert.notEqual(base, otpMac(K1, 'u2', 'signin', 'f1', '123456'));
    assert.notEqual(base, otpMac(K1, 'u1', 'reset', 'f1', '123456'));
    assert.notEqual(base, otpMac(K1, 'u1', 'signin', 'f2', '123456'));
    assert.notEqual(base, otpMac(K1, 'u1', 'signin', 'f1', '123457'));
  });
  it('creates 10 distinct recovery codes in the right alphabet', () => {
    const codes = newRecoveryCodes(10);
    assert.equal(codes.length, 10);
    assert.equal(new Set(codes).size, 10);
    const re = new RegExp('^[' + RECOVERY_ALPHABET + ']{4}-[' + RECOVERY_ALPHABET + ']{4}$');
    for (const c of codes) assert.match(c, re);
    assert.ok(!/[01OILU]/.test(RECOVERY_ALPHABET));
  });
  it('normalises typed recovery codes', () => {
    assert.equal(normaliseRecoveryCode('abcd-efgh'), 'ABCD-EFGH');
    assert.equal(normaliseRecoveryCode(' abcd efgh '), 'ABCD-EFGH');
    assert.equal(normaliseRecoveryCode('ABCDEFGH'), 'ABCD-EFGH');
    assert.equal(normaliseRecoveryCode('AB-CD-EF-GH'), 'ABCD-EFGH');
    assert.equal(normaliseRecoveryCode('ABCD-EFG0'), null);
    assert.equal(normaliseRecoveryCode('ABCD-EFGHJ'), null);
    assert.equal(normaliseRecoveryCode(12345678), null);
    assert.equal(recoveryMac(K1, 'ABCD-EFGH'), recoveryMac(K1, normaliseRecoveryCode('abcd efgh')));
  });
});

describe('base32', () => {
  it('matches RFC 4648 vectors (without padding)', () => {
    const vectors = [['', ''], ['f', 'MY'], ['fo', 'MZXQ'], ['foo', 'MZXW6'], ['foob', 'MZXW6YQ'],
      ['fooba', 'MZXW6YTB'], ['foobar', 'MZXW6YTBOI']];
    for (const [plain, b32] of vectors) {
      assert.equal(encode(Buffer.from(plain)), b32);
      assert.equal(decode(b32).toString(), plain);
    }
  });
  it('round trips random bytes and accepts spaced lower-case input', () => {
    const bytes = Buffer.from([0, 255, 1, 128, 77, 3, 9, 200, 33, 17, 250]);
    const text = encode(bytes);
    assert.ok(decode(text).equals(bytes));
    assert.ok(decode(text.toLowerCase().replace(/(.{4})/g, '$1 ')).equals(bytes));
    assert.equal(decode('MZXW6===').toString(), 'foo');
    assert.equal(decode('MZ1W'), null);
  });
});

describe('totp', () => {
  const secret = Buffer.from('12345678901234567890');

  it('passes the RFC 6238 SHA-1 test vectors', () => {
    const vectors = [[59, '94287082'], [1111111109, '07081804'], [1111111111, '14050471'],
      [1234567890, '89005924'], [2000000000, '69279037']];
    for (const [t, code] of vectors) {
      const step = Math.floor(t / 30);
      assert.equal(totpAt(secret, step, 8), code);
      assert.equal(totpAt(secret, step), code.slice(-6));
    }
  });

  it('accepts the previous, current and next step only', () => {
    const now = 1111111111 * 1000;
    const step = Math.floor(now / 30000);
    for (const delta of [-1, 0, 1]) {
      const r = verifyTotp(secret, totpAt(secret, step + delta), now, 0);
      assert.equal(r.ok, true);
      assert.equal(r.step, step + delta);
    }
    for (const delta of [-2, 2]) assert.equal(verifyTotp(secret, totpAt(secret, step + delta), now, 0).ok, false);
  });

  it('rejects replays and older steps', () => {
    const now = 1234567890 * 1000;
    const step = Math.floor(now / 30000);
    const code = totpAt(secret, step);
    const first = verifyTotp(secret, code, now, 0);
    assert.equal(first.ok, true);
    assert.equal(verifyTotp(secret, code, now, first.step).ok, false);
    assert.equal(verifyTotp(secret, totpAt(secret, step - 1), now, first.step).ok, false);
    assert.equal(verifyTotp(secret, totpAt(secret, step + 1), now, first.step).ok, true);
  });

  it('rejects malformed codes', () => {
    for (const bad of ['', '12345', '1234567', 'abcdef', null, 123456]) {
      assert.equal(verifyTotp(secret, bad, 0, 0).ok, false);
    }
  });

  it('generates secrets and the otpauth URI', () => {
    const b32 = generateSecret();
    assert.equal(decode(b32).length, 20);
    assert.equal(b32.length, 32);
    assert.equal(otpauthUri('JBSWY3DPEHPK3PXP'),
      'otpauth://totp/fillmycheque:admin?secret=JBSWY3DPEHPK3PXP&issuer=fillmycheque&algorithm=SHA1&digits=6&period=30');
    assert.equal(formatManualKey('JBSWY3DPEHPK3PXP'), 'JBSW Y3DP EHPK 3PXP');
  });
});
