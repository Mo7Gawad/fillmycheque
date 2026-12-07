/*
 * fillmycheque - HMAC helpers and constant-time comparison
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Computes HMAC-SHA256 of a message and returns it as lower-case hex.
 * @param {Buffer} key
 * @param {string} message
 * @returns {string}
 */
export function hmacHex(key, message) {
  return createHmac('sha256', key).update(message, 'utf8').digest('hex');
}

/**
 * Compares two hex strings in constant time. Returns false when either value
 * is not a string or the lengths differ (length is not secret here: all MACs
 * compared by the service have a fixed length).
 * @param {unknown} a
 * @param {unknown} b
 * @returns {boolean}
 */
export function safeEqualHex(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const ba = Buffer.from(a, 'utf8');
  const bb = Buffer.from(b, 'utf8');
  if (ba.length !== bb.length || ba.length === 0) return false;
  return timingSafeEqual(ba, bb);
}

/**
 * Normalises an email address for comparison and indexing:
 * trimmed, Unicode NFC and lower-case.
 * @param {string} email
 * @returns {string}
 */
export function normaliseEmail(email) {
  return String(email).trim().normalize('NFC').toLowerCase();
}

/**
 * Computes the email index key used as the file name of the email index
 * entry, so stored paths never contain an email address.
 * @param {Buffer} indexKey INDEX_KEY
 * @param {string} email
 * @returns {string} 64 hex characters
 */
export function emailMac(indexKey, email) {
  return hmacHex(indexKey, 'email:' + normaliseEmail(email));
}
