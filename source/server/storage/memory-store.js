/*
 * fillmycheque - in-memory store for tests and local development
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { PreconditionFailedError, assertPathname, isValidPrefix } from './store.js';

/**
 * Creates an in-memory store implementing the Store interface. ETags are
 * incrementing counters, so every write produces a new ETag.
 * @param {{ clock?: { now(): number } }} [options]
 * @returns {import('./store.js').Store & { size(): number, dump(): Map<string, object> }}
 */
export function createMemoryStore(options = {}) {
  const now = () => (options.clock ? options.clock.now() : Date.now());
  const objects = new Map();
  let counter = 0;

  return {
    async read(pathname) {
      assertPathname(pathname);
      const obj = objects.get(pathname);
      return obj ? { text: obj.text, etag: obj.etag } : null;
    },

    async write(pathname, text, opts = {}) {
      assertPathname(pathname);
      if (typeof text !== 'string') throw new TypeError('text must be a string');
      const existing = objects.get(pathname);
      if (opts.createOnly && existing) throw new PreconditionFailedError();
      if (opts.ifMatch !== undefined && (!existing || existing.etag !== opts.ifMatch)) {
        throw new PreconditionFailedError();
      }
      counter += 1;
      const etag = '"m' + counter + '"';
      objects.set(pathname, { text, etag, uploadedAt: new Date(now()).toISOString() });
      return { etag };
    },

    async delete(pathname, opts = {}) {
      assertPathname(pathname);
      const existing = objects.get(pathname);
      if (!existing) return;
      if (opts.ifMatch !== undefined && existing.etag !== opts.ifMatch) throw new PreconditionFailedError();
      objects.delete(pathname);
    },

    async list(prefix, opts = {}) {
      if (!isValidPrefix(prefix)) throw new TypeError('Invalid prefix');
      const limit = Math.min(Math.max(Number(opts.limit) || 1000, 1), 1000);
      const start = opts.cursor ? Number(opts.cursor) : 0;
      const names = [...objects.keys()].filter((p) => p.startsWith(prefix)).sort();
      const slice = names.slice(start, start + limit);
      const hasMore = start + limit < names.length;
      return {
        items: slice.map((pathname) => {
          const obj = objects.get(pathname);
          return { pathname, size: Buffer.byteLength(obj.text), uploadedAt: obj.uploadedAt };
        }),
        cursor: hasMore ? String(start + limit) : undefined,
        hasMore
      };
    },

    /** Number of stored objects (tests). */
    size() {
      return objects.size;
    },

    /** Raw access for tests. */
    dump() {
      return objects;
    }
  };
}
