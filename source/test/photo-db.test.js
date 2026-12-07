/*
 * fillmycheque - tests for the device photo store: account deletion clears one account only
 * Copyright (c) 2026 Mohamed Abdelgawwad
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

/**
 * A small in-memory stand-in for the parts of IndexedDB photo-db.js uses:
 * open, get/put/delete and a cursor that can delete the current record.
 */
function fakeIndexedDb() {
  const data = new Map();
  const later = (fn) => setTimeout(fn, 0);
  function request(run) {
    const req = { result: undefined, error: null, onsuccess: null, onerror: null };
    later(() => {
      req.result = run();
      if (req.onsuccess) req.onsuccess();
    });
    return req;
  }
  function transaction() {
    const tx = { oncomplete: null, onerror: null, onabort: null };
    const done = () => later(() => {
      if (tx.oncomplete) tx.oncomplete();
    });
    tx.objectStore = () => ({
      get: (key) => request(() => data.get(key)),
      put: (value, key) => request(() => data.set(key, value)),
      delete: (key) => request(() => data.delete(key)),
      openCursor() {
        const keys = [...data.keys()];
        let at = 0;
        const req = { result: null, onsuccess: null, onerror: null };
        const step = () => later(() => {
          if (at >= keys.length) {
            req.result = null;
            if (req.onsuccess) req.onsuccess();
            done();
            return;
          }
          const key = keys[at++];
          req.result = {
            key,
            value: data.get(key),
            delete: () => data.delete(key),
            continue: step
          };
          if (req.onsuccess) req.onsuccess();
        });
        step();
        return req;
      }
    });
    return tx;
  }
  const db = { objectStoreNames: { contains: () => true }, transaction, onversionchange: null };
  return {
    data,
    open() {
      return request(() => db);
    }
  };
}

describe('device photos on account deletion', () => {
  it('removes the photos of the deleted account only', async () => {
    const idb = fakeIndexedDb();
    globalThis.window = { indexedDB: idb };
    globalThis.indexedDB = idb;
    const blob = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], { type: 'image/jpeg' });
    idb.data.set('t_mine1', { blob, owner: 'aaaaaaaaaaaaaaaa' });
    idb.data.set('t_mine2', { blob, owner: 'aaaaaaaaaaaaaaaa' });
    idb.data.set('t_other', { blob, owner: 'bbbbbbbbbbbbbbbb' });
    const photoDb = await import('../public/js/app/photo-db.js');
    assert.equal(await photoDb.clearOwner('aaaaaaaaaaaaaaaa'), 2);
    assert.deepEqual([...idb.data.keys()], ['t_other']);
    // An unknown account removes nothing.
    assert.equal(await photoDb.clearOwner('x'), 0);
    assert.equal(idb.data.size, 1);
    delete globalThis.window;
    delete globalThis.indexedDB;
  });
});
