/*
 * fillmycheque - sealed cookie tokens (AES-256-GCM under SESSION_KEY)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const ALG = 'aes-256-gcm';
const IV_LEN = 12;
const TAG_LEN = 16;
const TOKEN_RE = /^[A-Za-z0-9_-]{40,4096}$/;

function aadFor(name) {
  return Buffer.from('fillmycheque|cookie|' + name, 'utf8');
}

/**
 * Creates sealing helpers for cookie values. Values are encrypted, not only
 * signed, so a cookie reveals nothing about its content; the cookie name is
 * bound through the AAD so a value cannot be moved to another cookie.
 * @param {Buffer} sessionKey 32-byte SESSION_KEY
 * @returns {{ sealToken(name: string, payload: object): string, openToken(name: string, value: unknown, now: number): object|null }}
 */
export function createSealer(sessionKey) {
  return {
    sealToken(name, payload) {
      if (!payload || typeof payload.exp !== 'number') {
        throw new TypeError('payload.exp is required');
      }
      const iv = randomBytes(IV_LEN);
      const cipher = createCipheriv(ALG, sessionKey, iv, { authTagLength: TAG_LEN });
      cipher.setAAD(aadFor(name));
      const ct = Buffer.concat([cipher.update(JSON.stringify(payload), 'utf8'), cipher.final()]);
      return Buffer.concat([iv, ct, cipher.getAuthTag()]).toString('base64url');
    },

    openToken(name, value, now) {
      if (typeof value !== 'string' || !TOKEN_RE.test(value)) return null;
      try {
        const raw = Buffer.from(value, 'base64url');
        if (raw.length < IV_LEN + TAG_LEN + 2) return null;
        const decipher = createDecipheriv(ALG, sessionKey, raw.subarray(0, IV_LEN), { authTagLength: TAG_LEN });
        decipher.setAAD(aadFor(name));
        decipher.setAuthTag(raw.subarray(raw.length - TAG_LEN));
        const plain = Buffer.concat([decipher.update(raw.subarray(IV_LEN, raw.length - TAG_LEN)), decipher.final()]);
        const payload = JSON.parse(plain.toString('utf8'));
        if (!payload || typeof payload !== 'object' || typeof payload.exp !== 'number') return null;
        if (!(payload.exp > now)) return null;
        return payload;
      } catch {
        return null;
      }
    }
  };
}
