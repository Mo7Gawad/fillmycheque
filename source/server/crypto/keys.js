/*
 * fillmycheque - key decoding and the data keyring
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { randomBytes } from 'node:crypto';

export const KEY_BYTES = 32;
const B64_RE = /^[A-Za-z0-9+/]+={0,2}$/;
const KEY_ID_RE = /^[a-z0-9]{1,8}$/;

/**
 * Decodes a base64 key and checks that it is exactly 32 bytes.
 * @param {unknown} text
 * @returns {Buffer|null} the key, or null when missing or malformed
 */
export function decodeKey(text) {
  if (typeof text !== 'string') return null;
  const trimmed = text.trim();
  if (!B64_RE.test(trimmed) || trimmed.length % 4 !== 0) return null;
  const buf = Buffer.from(trimmed, 'base64');
  return buf.length === KEY_BYTES ? buf : null;
}

/**
 * Tells whether a value is a valid key id (DATA_KEY_ID format).
 * @param {unknown} id
 * @returns {boolean}
 */
export function isKeyId(id) {
  return typeof id === 'string' && KEY_ID_RE.test(id);
}

/**
 * Parses DATA_KEY_PREVIOUS ("<id>:<base64 key>").
 * @param {unknown} text
 * @returns {{ id: string, key: Buffer }|null}
 */
export function parsePreviousKey(text) {
  if (typeof text !== 'string') return null;
  const at = text.indexOf(':');
  if (at < 1) return null;
  const id = text.slice(0, at).trim();
  const key = decodeKey(text.slice(at + 1));
  if (!isKeyId(id) || !key) return null;
  return { id, key };
}

/**
 * Generates a new random 32-byte key (development only).
 * @returns {Buffer}
 */
export function generateKey() {
  return randomBytes(KEY_BYTES);
}

/**
 * Builds the keyring used by the storage envelope: the current master key
 * plus an optional decrypt-only previous key for rotation.
 * @param {{ dataKey: Buffer, dataKeyId: string, dataKeyPrevious?: { id: string, key: Buffer }|null }} keys
 * @returns {{ currentId: string, current: Buffer, get(id: string): Buffer|null }}
 */
export function createKeyring(keys) {
  const map = new Map([[keys.dataKeyId, keys.dataKey]]);
  if (keys.dataKeyPrevious && !map.has(keys.dataKeyPrevious.id)) {
    map.set(keys.dataKeyPrevious.id, keys.dataKeyPrevious.key);
  }
  return {
    currentId: keys.dataKeyId,
    current: keys.dataKey,
    get(id) {
      return map.get(id) || null;
    }
  };
}
