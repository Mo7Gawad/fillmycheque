/*
 * fillmycheque - encrypted storage envelope (AES-256-GCM, per-object data keys)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

/** Thrown when a stored object cannot be decrypted or parsed. */
export class IntegrityError extends Error {
  /** @param {string} [pathname] */
  constructor(pathname) {
    super('Stored object failed the integrity check');
    this.name = 'IntegrityError';
    this.pathname = pathname || null;
  }
}

const ALG = 'aes-256-gcm';
const IV_LEN = 12;
const TAG_LEN = 16;

function aadFor(pathname) {
  return Buffer.from('fillmycheque|v1|' + pathname, 'utf8');
}

function encrypt(key, plaintext, aad) {
  const iv = randomBytes(IV_LEN);
  const cipher = createCipheriv(ALG, key, iv, { authTagLength: TAG_LEN });
  cipher.setAAD(aad);
  const ct = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  return { iv, ct, tag: cipher.getAuthTag() };
}

function decrypt(key, iv, ct, tag, aad) {
  // Fixed lengths: a stored object with a short tag would make forgery cheaper.
  if (iv.length !== IV_LEN || tag.length !== TAG_LEN) throw new Error('bad iv or tag length');
  const decipher = createDecipheriv(ALG, key, iv, { authTagLength: TAG_LEN });
  decipher.setAAD(aad);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ct), decipher.final()]);
}

function b64(value) {
  if (typeof value !== 'string') throw new Error('bad field');
  return Buffer.from(value, 'base64');
}

/**
 * Creates the envelope used for every stored object. Each object gets its own
 * random data key, wrapped by the master key; both layers are bound to the
 * object's pathname through the AAD, so a file copied to another path fails.
 * @param {{ currentId: string, current: Buffer, get(id: string): Buffer|null }} keyring
 * @returns {{ seal(pathname: string, obj: unknown): string, open(pathname: string, text: string): any }}
 */
export function createEnvelope(keyring) {
  return {
    seal(pathname, obj) {
      const aad = aadFor(pathname);
      const dek = randomBytes(32);
      const data = encrypt(dek, Buffer.from(JSON.stringify(obj), 'utf8'), aad);
      const wrap = encrypt(keyring.current, dek, aad);
      dek.fill(0);
      return JSON.stringify({
        v: 1,
        kid: keyring.currentId,
        wiv: wrap.iv.toString('base64'),
        wk: wrap.ct.toString('base64'),
        wtag: wrap.tag.toString('base64'),
        iv: data.iv.toString('base64'),
        ct: data.ct.toString('base64'),
        tag: data.tag.toString('base64')
      });
    },

    open(pathname, text) {
      try {
        const env = JSON.parse(text);
        if (!env || env.v !== 1 || typeof env.kid !== 'string') throw new Error('bad envelope');
        const master = keyring.get(env.kid);
        if (!master) throw new Error('unknown key id');
        const aad = aadFor(pathname);
        const dek = decrypt(master, b64(env.wiv), b64(env.wk), b64(env.wtag), aad);
        if (dek.length !== 32) throw new Error('bad data key');
        const plain = decrypt(dek, b64(env.iv), b64(env.ct), b64(env.tag), aad);
        dek.fill(0);
        return JSON.parse(plain.toString('utf8'));
      } catch {
        throw new IntegrityError(pathname);
      }
    }
  };
}

/**
 * Reports the key id an envelope was sealed with, without decrypting it.
 * Used to find objects still sealed under a previous master key.
 * @param {string} text
 * @returns {string|null}
 */
export function envelopeKeyId(text) {
  try {
    const env = JSON.parse(text);
    return env && typeof env.kid === 'string' ? env.kid : null;
  } catch {
    return null;
  }
}
