/*
 * fillmycheque - encrypted JSON storage on top of any Store
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { PreconditionFailedError } from './store.js';

/**
 * Wraps a store with the encryption envelope. Values are JSON objects; each is
 * sealed with a key bound to its pathname.
 *
 * @param {import('./store.js').Store} store raw store
 * @param {{ seal(pathname: string, obj: unknown): string, open(pathname: string, text: string): any }} envelope
 * @param {{ onWrite?: () => void, onRead?: () => void }} [hooks] onWrite is called after every
 *   successful write, delete or list (the operations billed as advanced), onRead after every read
 * @returns {{
 *   getJson(pathname: string): Promise<{ value: any, etag: string }|null>,
 *   putJson(pathname: string, value: unknown, opts?: { ifMatch?: string, createOnly?: boolean }): Promise<{ etag: string }>,
 *   updateJson(pathname: string, mutate: (current: any|null) => any, opts?: { retries?: number }): Promise<{ value: any, etag: string|null, changed: boolean }>,
 *   delete(pathname: string, opts?: { ifMatch?: string }): Promise<void>,
 *   list(prefix: string, opts?: { cursor?: string, limit?: number }): Promise<object>,
 *   raw: import('./store.js').Store
 * }}
 */
export function createSecureStore(store, envelope, hooks = {}) {
  const onWrite = typeof hooks.onWrite === 'function' ? hooks.onWrite : () => {};
  const onRead = typeof hooks.onRead === 'function' ? hooks.onRead : () => {};

  async function getJson(pathname) {
    const result = await store.read(pathname);
    onRead();
    if (!result) return null;
    return { value: envelope.open(pathname, result.text), etag: result.etag };
  }

  async function putJson(pathname, value, opts = {}) {
    const result = await store.write(pathname, envelope.seal(pathname, value), opts);
    onWrite();
    return result;
  }

  /**
   * Read-modify-write with optimistic concurrency: reads fresh, lets `mutate`
   * build the new value, writes with ifMatch (or createOnly when missing) and
   * retries on a concurrent change. `mutate` may return undefined to skip
   * the write. It may be called more than once, so it must not have side
   * effects outside the value it returns.
   */
  async function updateJson(pathname, mutate, opts = {}) {
    const retries = opts.retries === undefined ? 3 : opts.retries;
    for (let attempt = 0; ; attempt++) {
      const current = await getJson(pathname);
      const next = await mutate(current ? structuredClone(current.value) : null);
      if (next === undefined) {
        return { value: current ? current.value : null, etag: current ? current.etag : null, changed: false };
      }
      try {
        const writeOpts = current ? { ifMatch: current.etag } : { createOnly: true };
        const { etag } = await putJson(pathname, next, writeOpts);
        return { value: next, etag, changed: true };
      } catch (err) {
        if (!(err instanceof PreconditionFailedError) || attempt >= retries) throw err;
      }
    }
  }

  async function remove(pathname, opts = {}) {
    await store.delete(pathname, opts);
    onWrite();
  }

  return {
    getJson,
    putJson,
    updateJson,
    delete: remove,
    async list(prefix, opts) {
      const page = await store.list(prefix, opts);
      onWrite();
      return page;
    },
    raw: store
  };
}
