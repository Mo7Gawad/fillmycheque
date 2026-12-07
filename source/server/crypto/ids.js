/*
 * fillmycheque - random identifiers
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { randomBytes } from 'node:crypto';

const ID_RE = /^[A-Za-z0-9_-]{22}$/;

/**
 * Creates a new random identifier: 16 random bytes as base64url (22 chars).
 * Used for users, templates, sessions, flows and audit suffixes.
 * @returns {string}
 */
export function newId() {
  return randomBytes(16).toString('base64url');
}

/**
 * Tells whether a value is a well-formed identifier from newId().
 * @param {unknown} value
 * @returns {boolean}
 */
export function isId(value) {
  return typeof value === 'string' && ID_RE.test(value);
}

/**
 * Creates a random base64url string of the requested length.
 * @param {number} length number of characters (1-64)
 * @returns {string}
 */
export function randomToken(length) {
  const bytes = randomBytes(Math.ceil((length * 3) / 4) + 1);
  return bytes.toString('base64url').slice(0, length);
}
