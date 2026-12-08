/*
 * fillmycheque - Vercel Blob store (private) implementing the Store interface
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import * as blobSdk from '@vercel/blob';
import {
  PreconditionFailedError,
  ServicePausedError,
  StoreUnavailableError,
  assertPathname,
  isValidPrefix
} from './store.js';

const OP_TIMEOUT_MS = 6000;

/** Drops a weak-validator prefix (W/) so the ETag can be used with ifMatch. */
export function strongEtag(etag) {
  return typeof etag === 'string' ? etag.replace(/^W\//, '') : etag;
}

function isInstance(err, sdk, name) {
  const cls = sdk[name];
  return typeof cls === 'function' && err instanceof cls;
}

/**
 * Maps an error from the Blob SDK to the store error classes.
 * @param {unknown} err
 * @param {object} sdk the Blob SDK module (injectable for tests)
 * @returns {{ error: Error, transient: boolean }}
 */
export function mapBlobError(err, sdk = blobSdk) {
  const message = err && typeof err.message === 'string' ? err.message : '';
  if (isInstance(err, sdk, 'BlobPreconditionFailedError') || /already exists/i.test(message)) {
    return { error: new PreconditionFailedError(), transient: false };
  }
  if (isInstance(err, sdk, 'BlobStoreSuspendedError') || isInstance(err, sdk, 'BlobAccessError') ||
      /Failed to fetch blob: 403\b/.test(message)) {
    return { error: new ServicePausedError(), transient: false };
  }
  if (isInstance(err, sdk, 'BlobServiceRateLimited') || /Failed to fetch blob: 429\b/.test(message)) {
    return { error: new ServicePausedError(), transient: true };
  }
  if (isInstance(err, sdk, 'BlobServiceNotAvailable') || /Failed to fetch blob: 5\d\d\b/.test(message)) {
    return { error: new StoreUnavailableError(), transient: true };
  }
  return { error: new StoreUnavailableError(), transient: false };
}

/**
 * Creates the production store on a private Vercel Blob store. Reads bypass
 * the CDN cache; writes use ETag preconditions for optimistic concurrency.
 * Transient failures are retried once, except for conditional writes
 * (`ifMatch`/`createOnly`): if one landed but its response was lost, a retry
 * would fail its own precondition and report a conflict for a write that
 * succeeded, so the caller gets the original error and re-reads instead.
 * The SDK's internal retries are turned off (VERCEL_BLOB_RETRIES=0 unless
 * set explicitly) for the same reason; the option is process-wide only.
 * @param {{ token?: string, sdk?: object, timeoutMs?: number }} [options]
 * @returns {import('./store.js').Store}
 */
export function createBlobStore(options = {}) {
  const sdk = options.sdk || blobSdk;
  const timeoutMs = options.timeoutMs || OP_TIMEOUT_MS;
  const auth = options.token ? { token: options.token } : {};
  if (process.env.VERCEL_BLOB_RETRIES === undefined) process.env.VERCEL_BLOB_RETRIES = '0';

  async function run(fn, { retry = true } = {}) {
    for (let attempt = 0; ; attempt++) {
      try {
        return await fn(AbortSignal.timeout(timeoutMs));
      } catch (err) {
        const mapped = mapBlobError(err, sdk);
        if (!retry || !mapped.transient || attempt >= 1) throw mapped.error;
      }
    }
  }

  return {
    async read(pathname) {
      assertPathname(pathname);
      return run(async (abortSignal) => {
        // Ask for the stored bytes uncompressed: a compressed answer can carry a
        // different ETag, which then never matches as an ifMatch condition.
        const result = await sdk.get(pathname, {
          access: 'private', useCache: false, abortSignal, headers: { 'accept-encoding': 'identity' }, ...auth
        });
        if (!result || result.statusCode !== 200 || !result.stream) return null;
        const text = await new Response(result.stream).text();
        return { text, etag: strongEtag(result.blob.etag) };
      });
    },

    async write(pathname, text, opts = {}) {
      assertPathname(pathname);
      if (typeof text !== 'string') throw new TypeError('text must be a string');
      if (opts.createOnly && opts.ifMatch !== undefined) throw new TypeError('createOnly and ifMatch are exclusive');
      return run(async (abortSignal) => {
        const putOptions = {
          access: 'private',
          addRandomSuffix: false,
          allowOverwrite: !opts.createOnly,
          contentType: 'application/json',
          cacheControlMaxAge: 60,
          abortSignal,
          ...auth
        };
        if (opts.ifMatch !== undefined) putOptions.ifMatch = opts.ifMatch;
        const result = await sdk.put(pathname, text, putOptions);
        return { etag: result.etag };
      }, { retry: !opts.createOnly && opts.ifMatch === undefined }).catch((err) => {
        // Name the file and the kind of condition for the conflict log.
        if (err instanceof PreconditionFailedError) {
          err.pathname = pathname;
          err.mode = opts.createOnly ? 'create_only' : 'if_match';
        }
        throw err;
      });
    },

    async delete(pathname, opts = {}) {
      assertPathname(pathname);
      await run(async (abortSignal) => {
        try {
          const delOptions = { abortSignal, ...auth };
          if (opts.ifMatch !== undefined) delOptions.ifMatch = opts.ifMatch;
          await sdk.del(pathname, delOptions);
        } catch (err) {
          if (isInstance(err, sdk, 'BlobNotFoundError')) return;
          throw err;
        }
      }, { retry: opts.ifMatch === undefined });
    },

    async list(prefix, opts = {}) {
      if (!isValidPrefix(prefix)) throw new TypeError('Invalid prefix');
      return run(async (abortSignal) => {
        const listOptions = { prefix, limit: Math.min(Math.max(Number(opts.limit) || 1000, 1), 1000), abortSignal, ...auth };
        if (opts.cursor) listOptions.cursor = opts.cursor;
        const result = await sdk.list(listOptions);
        return {
          items: result.blobs.map((b) => ({
            pathname: b.pathname,
            size: b.size,
            uploadedAt: new Date(b.uploadedAt).toISOString()
          })),
          cursor: result.hasMore ? result.cursor : undefined,
          hasMore: Boolean(result.hasMore)
        };
      });
    }
  };
}
