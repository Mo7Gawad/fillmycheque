/*
 * fillmycheque - tests for the storage layer
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { mkdtemp, rm, readdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import { createClock } from '../server/clock.js';
import { createEnvelope } from '../server/crypto/envelope.js';
import { createKeyring } from '../server/crypto/keys.js';
import { createBlobStore, mapBlobError } from '../server/storage/blob-store.js';
import { createFileStore } from '../server/storage/file-store.js';
import { createMemoryStore } from '../server/storage/memory-store.js';
import { createSecureStore } from '../server/storage/secure-store.js';
import {
  PreconditionFailedError, ServicePausedError, StoreUnavailableError, isValidPathname
} from '../server/storage/store.js';
import { createUsageTracker, monthOf, usagePath } from '../server/storage/usage.js';

const envelope = createEnvelope(createKeyring({ dataKey: Buffer.alloc(32, 9), dataKeyId: 'k1' }));
const tempDirs = [];

after(async () => {
  for (const dir of tempDirs) await rm(dir, { recursive: true, force: true });
});

async function newFileStore() {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'fmc-store-'));
  tempDirs.push(dir);
  return { store: createFileStore({ root: dir }), dir };
}

describe('pathname validation', () => {
  it('accepts service paths and rejects traversal', () => {
    assert.ok(isValidPathname('users/abc.enc'));
    assert.ok(isValidPathname('templates/u_1-x/t1.prev.enc'));
    for (const bad of ['', 'users', '/users/a', 'users/../x', 'users/./x', 'Users/a', 'users/a/', 'users//a',
      'users/a b', 'users/.hidden', 'users/..', 'users\\a', 'users/a%2f', null]) {
      assert.equal(isValidPathname(bad), false, String(bad));
    }
  });
});

function storeContract(name, factory) {
  describe(name + ' store', () => {
    it('reads missing as null and writes with new etags', async () => {
      const { store } = await factory();
      assert.equal(await store.read('users/a.enc'), null);
      const w1 = await store.write('users/a.enc', 'one');
      const r1 = await store.read('users/a.enc');
      assert.equal(r1.text, 'one');
      assert.equal(r1.etag, w1.etag);
      const w2 = await store.write('users/a.enc', 'two');
      assert.notEqual(w2.etag, w1.etag);
    });

    it('honours createOnly', async () => {
      const { store } = await factory();
      await store.write('emails/x.enc', 'a', { createOnly: true });
      await assert.rejects(store.write('emails/x.enc', 'b', { createOnly: true }), PreconditionFailedError);
      assert.equal((await store.read('emails/x.enc')).text, 'a');
    });

    it('honours ifMatch on write and delete', async () => {
      const { store } = await factory();
      const { etag } = await store.write('users/b.enc', 'v1');
      await assert.rejects(store.write('users/b.enc', 'v2', { ifMatch: '"nope"' }), PreconditionFailedError);
      await assert.rejects(store.write('users/missing.enc', 'v2', { ifMatch: etag }), PreconditionFailedError);
      const w = await store.write('users/b.enc', 'v2', { ifMatch: etag });
      await assert.rejects(store.delete('users/b.enc', { ifMatch: etag }), PreconditionFailedError);
      await store.delete('users/b.enc', { ifMatch: w.etag });
      assert.equal(await store.read('users/b.enc'), null);
      await store.delete('users/b.enc');
    });

    it('lists by prefix with paging', async () => {
      const { store } = await factory();
      for (const n of ['c', 'a', 'b']) await store.write('audit/' + n + '.enc', n);
      await store.write('users/z.enc', 'z');
      const page1 = await store.list('audit/', { limit: 2 });
      assert.deepEqual(page1.items.map((i) => i.pathname), ['audit/a.enc', 'audit/b.enc']);
      assert.equal(page1.hasMore, true);
      const page2 = await store.list('audit/', { limit: 2, cursor: page1.cursor });
      assert.deepEqual(page2.items.map((i) => i.pathname), ['audit/c.enc']);
      assert.equal(page2.hasMore, false);
      assert.equal(page1.items[0].size, 1);
      assert.ok(!Number.isNaN(Date.parse(page1.items[0].uploadedAt)));
      const all = await store.list('');
      assert.equal(all.items.length, 4);
    });

    it('rejects invalid pathnames', async () => {
      const { store } = await factory();
      await assert.rejects(store.write('users/../../evil', 'x'), TypeError);
      await assert.rejects(store.read('../x'), TypeError);
    });
  });
}

storeContract('memory', async () => ({ store: createMemoryStore() }));
storeContract('file', newFileStore);

describe('file store specifics', () => {
  it('uses sha256 etags and leaves no temporary files', async () => {
    const { store, dir } = await newFileStore();
    const { etag } = await store.write('users/a.enc', 'hello');
    assert.equal(etag, '"2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824"');
    const files = await readdir(path.join(dir, 'users'));
    assert.deepEqual(files, ['a.enc']);
  });
  it('serialises concurrent conditional writes', async () => {
    const { store } = await newFileStore();
    const { etag } = await store.write('users/c.enc', 'base');
    const results = await Promise.allSettled([1, 2, 3, 4].map((n) => store.write('users/c.enc', 'v' + n, { ifMatch: etag })));
    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
    assert.ok(results.filter((r) => r.status === 'rejected').every((r) => r.reason instanceof PreconditionFailedError));
  });
});

describe('secure store', () => {
  it('encrypts values bound to the path', async () => {
    const raw = createMemoryStore();
    const secure = createSecureStore(raw, envelope);
    await secure.putJson('users/a.enc', { email: 'layla@example.net' });
    const stored = await raw.read('users/a.enc');
    assert.ok(!stored.text.includes('layla'));
    assert.deepEqual((await secure.getJson('users/a.enc')).value, { email: 'layla@example.net' });
    await raw.write('users/b.enc', stored.text);
    await assert.rejects(secure.getJson('users/b.enc'), { name: 'IntegrityError' });
  });

  it('updateJson creates, updates and skips', async () => {
    const secure = createSecureStore(createMemoryStore(), envelope);
    const created = await secure.updateJson('meta/x.enc', (cur) => ({ n: (cur ? cur.n : 0) + 1 }));
    assert.equal(created.value.n, 1);
    const updated = await secure.updateJson('meta/x.enc', (cur) => ({ n: cur.n + 1 }));
    assert.equal(updated.value.n, 2);
    const skipped = await secure.updateJson('meta/x.enc', () => undefined);
    assert.equal(skipped.changed, false);
    assert.equal(skipped.value.n, 2);
  });

  it('updateJson retries after a concurrent change', async () => {
    const raw = createMemoryStore();
    const secure = createSecureStore(raw, envelope);
    await secure.putJson('meta/c.enc', { n: 0, by: [] });
    let interfered = false;
    const result = await secure.updateJson('meta/c.enc', async (cur) => {
      if (!interfered) {
        interfered = true;
        // Another request writes between our read and our write.
        await secure.putJson('meta/c.enc', { n: 10, by: ['other'] });
      }
      return { n: cur.n + 1, by: [...cur.by, 'me'] };
    });
    assert.deepEqual(result.value, { n: 11, by: ['other', 'me'] });
    assert.deepEqual((await secure.getJson('meta/c.enc')).value, { n: 11, by: ['other', 'me'] });
  });

  it('updateJson gives up after the retry budget', async () => {
    const secure = createSecureStore(createMemoryStore(), envelope);
    await secure.putJson('meta/d.enc', { n: 0 });
    let calls = 0;
    await assert.rejects(secure.updateJson('meta/d.enc', async (cur) => {
      calls++;
      await secure.putJson('meta/d.enc', { n: cur.n + 100 });
      return { n: cur.n + 1 };
    }, { retries: 2 }), PreconditionFailedError);
    assert.equal(calls, 3);
  });

  it('updateJson uses createOnly when two requests create at once', async () => {
    const secure = createSecureStore(createMemoryStore(), envelope);
    let first = true;
    const result = await secure.updateJson('emails/e.enc', async (cur) => {
      if (first) {
        first = false;
        await secure.putJson('emails/e.enc', { userId: 'other' });
      }
      return cur ? undefined : { userId: 'me' };
    });
    assert.equal(result.changed, false);
    assert.deepEqual(result.value, { userId: 'other' });
  });

  it('calls the write hook for writes and deletes', async () => {
    let writes = 0;
    const secure = createSecureStore(createMemoryStore(), envelope, { onWrite: () => writes++ });
    await secure.putJson('meta/h.enc', { a: 1 });
    await secure.delete('meta/h.enc');
    assert.equal(writes, 2);
  });
});

describe('usage tracker', () => {
  it('flushes at most every 15 minutes and counts its own write', async () => {
    const clock = createClock(Date.UTC(2026, 11, 7));
    const secure = createSecureStore(createMemoryStore(), envelope);
    const usage = createUsageTracker({ secureStore: secure, clock });
    const month = monthOf(clock.now());
    assert.equal(month, '2026-12');
    usage.recordWrite();
    usage.recordWrite();
    await usage.afterRequest();
    assert.equal((await secure.getJson(usagePath(month))).value.writes, 3);
    usage.recordWrite();
    await usage.afterRequest();
    assert.equal((await secure.getJson(usagePath(month))).value.writes, 3);
    assert.equal(await usage.getApproxWrites(month), 4);
    clock.advance(15 * 60 * 1000);
    await usage.afterRequest();
    assert.equal((await secure.getJson(usagePath(month))).value.writes, 5);
  });

  it('swallows store failures', async () => {
    const clock = createClock(Date.UTC(2026, 11, 7));
    const failing = { read: async () => { throw new StoreUnavailableError(); } };
    const usage = createUsageTracker({ secureStore: createSecureStore(failing, envelope), clock });
    usage.recordWrite();
    await usage.afterRequest();
    assert.equal(await usage.getApproxWrites('2026-12'), 0);
  });
});

describe('blob store', () => {
  class BlobError extends Error {}
  class BlobPreconditionFailedError extends BlobError {}
  class BlobStoreSuspendedError extends BlobError {}
  class BlobServiceNotAvailable extends BlobError {}
  class BlobServiceRateLimited extends BlobError {}
  class BlobNotFoundError extends BlobError {}
  class BlobAccessError extends BlobError {}
  const errors = {
    BlobError, BlobPreconditionFailedError, BlobStoreSuspendedError, BlobServiceNotAvailable,
    BlobServiceRateLimited, BlobNotFoundError, BlobAccessError
  };

  function fakeSdk(overrides = {}) {
    const calls = [];
    return {
      calls,
      ...errors,
      put: async (pathname, body, opts) => {
        calls.push(['put', pathname, opts]);
        return { etag: '"e1"' };
      },
      get: async (pathname, opts) => {
        calls.push(['get', pathname, opts]);
        return {
          statusCode: 200,
          stream: new Response('{"x":1}').body,
          blob: { etag: '"e1"' }
        };
      },
      del: async (pathname, opts) => {
        calls.push(['del', pathname, opts]);
      },
      list: async (opts) => {
        calls.push(['list', opts]);
        return { blobs: [{ pathname: 'audit/a.enc', size: 3, uploadedAt: new Date(0) }], hasMore: true, cursor: 'c2' };
      },
      ...overrides
    };
  }

  it('passes private, fresh-read and concurrency options', async () => {
    const sdk = fakeSdk();
    const store = createBlobStore({ sdk });
    assert.deepEqual(await store.read('users/a.enc'), { text: '{"x":1}', etag: '"e1"' });
    await store.write('users/a.enc', 'x', { ifMatch: '"e0"' });
    await store.write('emails/b.enc', 'x', { createOnly: true });
    await store.delete('users/a.enc', { ifMatch: '"e1"' });
    const listed = await store.list('audit/', { limit: 5 });
    const [, , getOpts] = sdk.calls[0];
    assert.equal(getOpts.access, 'private');
    assert.equal(getOpts.useCache, false);
    const [, , put1] = sdk.calls[1];
    assert.equal(put1.access, 'private');
    assert.equal(put1.addRandomSuffix, false);
    assert.equal(put1.allowOverwrite, true);
    assert.equal(put1.ifMatch, '"e0"');
    assert.equal(put1.contentType, 'application/json');
    const [, , put2] = sdk.calls[2];
    assert.equal(put2.allowOverwrite, false);
    assert.equal(put2.ifMatch, undefined);
    assert.equal(sdk.calls[3][2].ifMatch, '"e1"');
    assert.deepEqual(listed, { items: [{ pathname: 'audit/a.enc', size: 3, uploadedAt: new Date(0).toISOString() }], cursor: 'c2', hasMore: true });
  });

  it('returns null for missing blobs and ignores missing deletes', async () => {
    const store = createBlobStore({
      sdk: fakeSdk({ get: async () => null, del: async () => { throw new BlobNotFoundError(); } })
    });
    assert.equal(await store.read('users/none.enc'), null);
    await store.delete('users/none.enc');
  });

  it('maps errors', () => {
    const sdk = fakeSdk();
    assert.ok(mapBlobError(new BlobPreconditionFailedError(), sdk).error instanceof PreconditionFailedError);
    assert.ok(mapBlobError(new BlobError('This blob already exists'), sdk).error instanceof PreconditionFailedError);
    assert.ok(mapBlobError(new BlobStoreSuspendedError(), sdk).error instanceof ServicePausedError);
    assert.ok(mapBlobError(new BlobError('Failed to fetch blob: 403 Forbidden'), sdk).error instanceof ServicePausedError);
    assert.ok(mapBlobError(new BlobServiceRateLimited(), sdk).error instanceof ServicePausedError);
    assert.equal(mapBlobError(new BlobServiceNotAvailable(), sdk).transient, true);
    assert.ok(mapBlobError(new Error('boom'), sdk).error instanceof StoreUnavailableError);
  });

  it('retries a transient failure once', async () => {
    let n = 0;
    const store = createBlobStore({
      sdk: fakeSdk({
        put: async () => {
          n++;
          if (n === 1) throw new BlobServiceNotAvailable();
          return { etag: '"ok"' };
        }
      })
    });
    assert.deepEqual(await store.write('users/a.enc', 'x'), { etag: '"ok"' });
    assert.equal(n, 2);

    let m = 0;
    const always = createBlobStore({
      sdk: fakeSdk({ put: async () => { m++; throw new BlobServiceNotAvailable(); } })
    });
    await assert.rejects(always.write('users/a.enc', 'x'), StoreUnavailableError);
    assert.equal(m, 2);
  });

  it('does not retry conditional writes or deletes after a transient failure', async () => {
    for (const opts of [{ ifMatch: '"e0"' }, { createOnly: true }]) {
      let n = 0;
      const store = createBlobStore({
        sdk: fakeSdk({ put: async () => { n++; throw new BlobServiceNotAvailable(); } })
      });
      await assert.rejects(store.write('users/a.enc', 'x', opts), StoreUnavailableError);
      assert.equal(n, 1, JSON.stringify(opts));
    }
    let d = 0;
    const store = createBlobStore({
      sdk: fakeSdk({ del: async () => { d++; throw new BlobServiceNotAvailable(); } })
    });
    await assert.rejects(store.delete('users/a.enc', { ifMatch: '"e0"' }), StoreUnavailableError);
    assert.equal(d, 1);
    assert.equal(process.env.VERCEL_BLOB_RETRIES, '0');
  });

  it('does not retry precondition failures', async () => {
    let n = 0;
    const store = createBlobStore({
      sdk: fakeSdk({ put: async () => { n++; throw new BlobPreconditionFailedError(); } })
    });
    await assert.rejects(store.write('users/a.enc', 'x', { ifMatch: '"x"' }), PreconditionFailedError);
    assert.equal(n, 1);
  });
});
