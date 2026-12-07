/*
 * fillmycheque - base32 encoding (RFC 4648 alphabet, no padding)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/**
 * Encodes bytes as base32 without padding.
 * @param {Buffer|Uint8Array} bytes
 * @returns {string}
 */
export function encode(bytes) {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

/**
 * Decodes base32 text. Case, spaces, dashes and padding are ignored.
 * @param {unknown} text
 * @returns {Buffer|null} the bytes, or null when the text is not base32
 */
export function decode(text) {
  if (typeof text !== 'string') return null;
  const clean = text.toUpperCase().replace(/[\s-]+/g, '').replace(/=+$/, '');
  if (!/^[A-Z2-7]*$/.test(clean)) return null;
  let bits = 0;
  let value = 0;
  const out = [];
  for (const ch of clean) {
    value = ((value << 5) | ALPHABET.indexOf(ch)) & 0xffff;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}
