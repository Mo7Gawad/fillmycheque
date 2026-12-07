/*
 * fillmycheque - storage interface and storage errors
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

/**
 * @typedef {{ text: string, etag: string } | null} ReadResult
 *
 * @typedef {object} Store
 * @property {(pathname: string) => Promise<ReadResult>} read
 *   Reads an object, always fresh (never from a cache). Missing gives null.
 * @property {(pathname: string, text: string, opts?: { ifMatch?: string, createOnly?: boolean }) => Promise<{ etag: string }>} write
 *   Writes an object. `ifMatch` requires the current ETag to match;
 *   `createOnly` requires the object not to exist. Either failing throws
 *   PreconditionFailedError. Conditional writes are never retried, so a
 *   PreconditionFailedError that follows a StoreUnavailableError for the
 *   same object may mean the earlier write landed: re-read before retrying.
 * @property {(pathname: string, opts?: { ifMatch?: string }) => Promise<void>} delete
 *   Deletes an object; a missing object is not an error.
 * @property {(prefix: string, opts?: { cursor?: string, limit?: number }) => Promise<{ items: { pathname: string, size: number, uploadedAt: string }[], cursor?: string, hasMore: boolean }>} list
 *   Lists objects by pathname prefix in pathname order.
 */

/** The object changed since it was read, or already exists for a create-only write. */
export class PreconditionFailedError extends Error {
  constructor() {
    super('Precondition failed');
    this.name = 'PreconditionFailedError';
  }
}

/** The store is suspended or over its free quota; writes are paused. */
export class ServicePausedError extends Error {
  constructor() {
    super('Storage is paused');
    this.name = 'ServicePausedError';
  }
}

/** The store could not be reached or failed in an unexpected way. */
export class StoreUnavailableError extends Error {
  constructor() {
    super('Storage is unavailable');
    this.name = 'StoreUnavailableError';
  }
}

const PATHNAME_RE = /^[a-z]+(\/[A-Za-z0-9_.-]+)+$/;

/**
 * Checks a storage pathname: a lower-case top folder followed by one or more
 * segments of safe characters. Segments may not start with a dot, which rules
 * out "." and ".." and hidden temporary files.
 * @param {unknown} pathname
 * @returns {boolean}
 */
export function isValidPathname(pathname) {
  if (typeof pathname !== 'string' || pathname.length > 300 || !PATHNAME_RE.test(pathname)) return false;
  return pathname.split('/').every((segment) => !segment.startsWith('.'));
}

/**
 * Throws a TypeError for an invalid pathname. Pathnames are built by the
 * server from random ids, so an invalid one is a programming error.
 * @param {unknown} pathname
 */
export function assertPathname(pathname) {
  if (!isValidPathname(pathname)) throw new TypeError('Invalid storage pathname');
}

/**
 * Checks a list prefix: empty, or a valid pathname start.
 * @param {unknown} prefix
 * @returns {boolean}
 */
export function isValidPrefix(prefix) {
  return typeof prefix === 'string' && prefix.length <= 300 && /^([a-z]+(\/[A-Za-z0-9_.-]*)*)?$/.test(prefix);
}
