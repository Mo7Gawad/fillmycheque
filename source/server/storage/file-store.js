/*
 * fillmycheque - local file store for development (source/.data/blob)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { createHash, randomBytes } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { PreconditionFailedError, StoreUnavailableError, assertPathname, isValidPrefix } from './store.js';

function etagOf(text) {
  return '"' + createHash('sha256').update(text, 'utf8').digest('hex') + '"';
}

async function readIfExists(file) {
  try {
    return await fs.readFile(file, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err;
  }
}

async function renameWithRetry(from, to) {
  // Windows can briefly refuse a rename while another handle is open.
  for (let attempt = 0; ; attempt++) {
    try {
      await fs.rename(from, to);
      return;
    } catch (err) {
      if (attempt >= 5 || (err.code !== 'EPERM' && err.code !== 'EBUSY' && err.code !== 'EACCES')) throw err;
      await new Promise((resolve) => setTimeout(resolve, 20 * (attempt + 1)));
    }
  }
}

/**
 * Creates a store that keeps each object as a file under `root`. Writes are
 * atomic (temporary file + rename) and serialised per pathname inside the
 * process; the ETag is the SHA-256 of the content. Pathnames are validated
 * before they are mapped to the file system, so traversal is impossible.
 * @param {{ root: string }} options
 * @returns {import('./store.js').Store}
 */
export function createFileStore({ root }) {
  const base = path.resolve(root);
  const locks = new Map();

  function fileFor(pathname) {
    assertPathname(pathname);
    const file = path.resolve(base, ...pathname.split('/'));
    if (!file.startsWith(base + path.sep)) throw new TypeError('Invalid storage pathname');
    return file;
  }

  async function withLock(key, fn) {
    const previous = locks.get(key) || Promise.resolve();
    let release;
    const current = new Promise((resolve) => {
      release = resolve;
    });
    const chained = previous.then(() => current);
    locks.set(key, chained);
    await previous;
    try {
      return await fn();
    } finally {
      release();
      if (locks.get(key) === chained) locks.delete(key);
    }
  }

  async function guard(fn) {
    try {
      return await fn();
    } catch (err) {
      if (err instanceof PreconditionFailedError || err instanceof TypeError) throw err;
      throw new StoreUnavailableError();
    }
  }

  async function walk(dir, prefixParts, out) {
    let entries;
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch (err) {
      if (err.code === 'ENOENT') return;
      throw err;
    }
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) await walk(full, [...prefixParts, entry.name], out);
      else if (entry.isFile()) out.push({ full, pathname: [...prefixParts, entry.name].join('/') });
    }
  }

  return {
    async read(pathname) {
      const file = fileFor(pathname);
      return guard(async () => {
        const text = await readIfExists(file);
        return text === null ? null : { text, etag: etagOf(text) };
      });
    },

    async write(pathname, text, opts = {}) {
      const file = fileFor(pathname);
      if (typeof text !== 'string') throw new TypeError('text must be a string');
      return guard(() => withLock(pathname, async () => {
        const current = await readIfExists(file);
        if (opts.createOnly && current !== null) throw new PreconditionFailedError();
        if (opts.ifMatch !== undefined && (current === null || etagOf(current) !== opts.ifMatch)) {
          throw new PreconditionFailedError();
        }
        await fs.mkdir(path.dirname(file), { recursive: true });
        const temp = path.join(path.dirname(file), '.tmp-' + randomBytes(8).toString('hex'));
        await fs.writeFile(temp, text, { encoding: 'utf8', mode: 0o600 });
        try {
          await renameWithRetry(temp, file);
        } catch (err) {
          await fs.rm(temp, { force: true });
          throw err;
        }
        return { etag: etagOf(text) };
      }));
    },

    async delete(pathname, opts = {}) {
      const file = fileFor(pathname);
      return guard(() => withLock(pathname, async () => {
        const current = await readIfExists(file);
        if (current === null) return;
        if (opts.ifMatch !== undefined && etagOf(current) !== opts.ifMatch) throw new PreconditionFailedError();
        await fs.rm(file, { force: true });
      }));
    },

    async list(prefix, opts = {}) {
      if (!isValidPrefix(prefix)) throw new TypeError('Invalid prefix');
      return guard(async () => {
        const all = [];
        await walk(base, [], all);
        const limit = Math.min(Math.max(Number(opts.limit) || 1000, 1), 1000);
        const start = opts.cursor ? Number(opts.cursor) || 0 : 0;
        const matching = all.filter((f) => f.pathname.startsWith(prefix)).sort((a, b) => (a.pathname < b.pathname ? -1 : 1));
        const slice = matching.slice(start, start + limit);
        const items = [];
        for (const f of slice) {
          const stat = await fs.stat(f.full);
          items.push({ pathname: f.pathname, size: stat.size, uploadedAt: stat.mtime.toISOString() });
        }
        const hasMore = start + limit < matching.length;
        return { items, cursor: hasMore ? String(start + limit) : undefined, hasMore };
      });
    }
  };
}
