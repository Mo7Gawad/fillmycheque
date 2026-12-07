/*
 * fillmycheque - test helper: a memory store with network-like delays
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { createMemoryStore } from '../../server/storage/memory-store.js';

function pause(min, max) {
  if (max <= 0) return Promise.resolve();
  const ms = min + Math.floor(Math.random() * (max - min + 1));
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Wraps a memory store so every call waits a few milliseconds before and
 * after it runs, as calls to the Blob store do. Parallel requests then
 * interleave their reads and writes the way they would in production.
 * Counts writes, deletes, reads and lists. `store.delay` can be changed
 * at any time (for example no delay while a test sets up its accounts).
 * @param {{ min?: number, max?: number }} [opts] delay range in ms
 * @returns {object} store
 */
export function slowStore({ min = 2, max = 12 } = {}) {
  const inner = createMemoryStore();
  const store = {
    delay: { min, max },
    writes: 0,
    deletes: 0,
    reads: 0,
    lists: 0,
    async read(p) {
      await pause(store.delay.min, store.delay.max);
      store.reads += 1;
      const out = await inner.read(p);
      await pause(store.delay.min, store.delay.max);
      return out;
    },
    async list(p, o) {
      await pause(store.delay.min, store.delay.max);
      store.lists += 1;
      return inner.list(p, o);
    },
    async write(p, text, opts) {
      await pause(store.delay.min, store.delay.max);
      const out = await inner.write(p, text, opts);
      store.writes += 1;
      await pause(store.delay.min, store.delay.max);
      return out;
    },
    async delete(p, opts) {
      await pause(store.delay.min, store.delay.max);
      await inner.delete(p, opts);
      store.deletes += 1;
    },
    size: () => inner.size(),
    dump: () => inner.dump()
  };
  return store;
}
