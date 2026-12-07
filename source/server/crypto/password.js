/*
 * fillmycheque - password hashing (HMAC pepper + scrypt)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

const DEFAULT_N = 32768;
const R = 8;
const P = 1;
const KEY_LEN = 32;
const MAX_MEM = 64 * 1024 * 1024;
// Inputs longer than this cannot be valid passwords (policy max is 128 code
// points); they are still hashed so the timing stays the same.
const MAX_INPUT = 1024;

function scryptAsync(input, salt, n, r, p) {
  return new Promise((resolve, reject) => {
    scrypt(input, salt, KEY_LEN, { N: n, r, p, maxmem: MAX_MEM }, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
}

function isPowerOfTwo(n) {
  return Number.isInteger(n) && n > 1 && (n & (n - 1)) === 0;
}

/**
 * Creates the password hasher.
 * @param {{ pepper: Buffer, scryptN?: number }} options
 * @returns {{
 *   hashPassword(plain: string): Promise<string>,
 *   verifyPassword(plain: string, stored: string): Promise<boolean>,
 *   dummyVerify(plain: string): Promise<false>
 * }}
 */
export function createPasswordHasher({ pepper, scryptN = DEFAULT_N }) {
  if (!isPowerOfTwo(scryptN)) throw new TypeError('scryptN must be a power of two');

  function pre(plain) {
    const text = String(plain).normalize('NFC');
    return createHmac('sha256', pepper).update(text, 'utf8').digest();
  }

  async function hashPassword(plain) {
    const salt = randomBytes(16);
    const hash = await scryptAsync(pre(plain), salt, scryptN, R, P);
    return ['scrypt', 'v1', scryptN, R, P, salt.toString('base64'), hash.toString('base64')].join('$');
  }

  async function verifyPassword(plain, stored) {
    if (typeof plain !== 'string' || typeof stored !== 'string') return false;
    const parts = stored.split('$');
    if (parts.length !== 7 || parts[0] !== 'scrypt' || parts[1] !== 'v1') return false;
    const n = Number(parts[2]);
    const r = Number(parts[3]);
    const p = Number(parts[4]);
    // Bound the stored parameters so a damaged record cannot exhaust memory.
    if (!isPowerOfTwo(n) || n < 1024 || n > 1048576) return false;
    if (!Number.isInteger(r) || r < 1 || r > 16 || !Number.isInteger(p) || p < 1 || p > 4) return false;
    const salt = Buffer.from(parts[5], 'base64');
    const expected = Buffer.from(parts[6], 'base64');
    if (salt.length !== 16 || expected.length !== KEY_LEN) return false;
    let actual;
    try {
      actual = await scryptAsync(pre(plain), salt, n, r, p);
    } catch {
      return false;
    }
    const same = timingSafeEqual(actual, expected);
    return same && plain.length <= MAX_INPUT;
  }

  // Computed once at creation so the first unknown-email attempt costs one
  // scrypt, the same as a known email. A failure here resurfaces on await.
  const dummyReady = hashPassword('dummy-password-for-timing');
  dummyReady.catch(() => {});

  async function dummyVerify(plain) {
    const dummyHash = await dummyReady;
    await verifyPassword(typeof plain === 'string' ? plain : '', dummyHash);
    return false;
  }

  return { hashPassword, verifyPassword, dummyVerify };
}
