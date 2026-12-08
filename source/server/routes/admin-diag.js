/*
 * fillmycheque - temporary storage consistency check (/api/admin/diag/blob)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 *
 * Admin only. Writes, reads and overwrites one test file under diag/ and
 * reports whether reads return the latest content and whether the ETag of
 * a read is accepted as an ifMatch condition. Returns timings and ETags
 * only; no user data is touched. To be removed once the check is done.
 */

import * as blob from '@vercel/blob';

const PATH = 'diag/consistency-check.json';
const WRITE = { access: 'private', addRandomSuffix: false, allowOverwrite: true, contentType: 'application/json', cacheControlMaxAge: 60 };

async function read(useCache) {
  const r = await blob.get(PATH, { access: 'private', useCache });
  if (!r || r.statusCode !== 200) return { status: r ? r.statusCode : 404 };
  const text = await new Response(r.stream).text();
  return { n: JSON.parse(text).n, etag: r.blob.etag };
}

async function runCheck() {
  const steps = [];
  const w0 = await blob.put(PATH, JSON.stringify({ n: 0 }), WRITE);
  steps.push({ step: 'write n=0', etag: w0.etag });
  try {
    for (let n = 1; n <= 4; n++) {
      const fresh = await read(false);
      const cached = await read(true);
      const h = await blob.head(PATH);
      const row = { step: 'before write ' + n, freshN: fresh.n, freshEtag: fresh.etag, cachedN: cached.n, headEtag: h.etag };
      try {
        const w = await blob.put(PATH, JSON.stringify({ n }), { ...WRITE, ifMatch: fresh.etag });
        row.ifMatchRead = 'ok';
        row.newEtag = w.etag;
      } catch (err) {
        row.ifMatchRead = 'failed: ' + err.name;
        try {
          const w = await blob.put(PATH, JSON.stringify({ n }), { ...WRITE, ifMatch: h.etag });
          row.ifMatchHead = 'ok';
          row.newEtag = w.etag;
        } catch (err2) {
          row.ifMatchHead = 'failed: ' + err2.name;
        }
      }
      steps.push(row);
    }
    const last = await read(false);
    steps.push({ step: 'final', freshN: last.n, expected: 4 });
  } finally {
    await blob.del(PATH).catch(() => {});
  }
  return { steps };
}

/**
 * Registers the check. Admin session required.
 * @param {{ add: Function }} router
 */
export function registerRoutes(router) {
  router.add('GET', '/admin/diag/blob', async () => {
    try {
      return await runCheck();
    } catch (err) {
      return { error: err && err.name ? err.name : 'Error', message: String(err && err.message).slice(0, 200) };
    }
  }, { auth: 'admin' });
}
