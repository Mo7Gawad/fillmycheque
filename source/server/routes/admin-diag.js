/*
 * fillmycheque - temporary storage consistency check (/api/admin/diag/blob)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 *
 * Admin only. Writes, reads and overwrites one test file under diag/ and
 * reports how long each storage call takes, whether reads return the latest
 * content, and whether the ETag of a read is accepted as an ifMatch
 * condition. Every call is time-boxed so the whole check stays inside the
 * function limit. No user data is touched. To be removed after the check.
 */

import * as blob from '@vercel/blob';

const PATH = 'diag/consistency-check.json';
const WRITE = { access: 'private', addRandomSuffix: false, allowOverwrite: true, contentType: 'application/json', cacheControlMaxAge: 60 };
const STEP_MS = 2500;
const BUDGET_MS = 8000;

async function timed(steps, name, fn) {
  const started = Date.now();
  try {
    const value = await fn(AbortSignal.timeout(STEP_MS));
    steps.push({ step: name, ms: Date.now() - started, ...(value && typeof value === 'object' ? value : {}) });
    return value;
  } catch (err) {
    steps.push({ step: name, ms: Date.now() - started, failed: err && err.name, message: String(err && err.message).slice(0, 140) });
    return null;
  }
}

async function readOnce(useCache, abortSignal) {
  const r = await blob.get(PATH, { access: 'private', useCache, abortSignal, headers: { 'accept-encoding': 'identity' } });
  if (!r || r.statusCode !== 200) return { status: r ? r.statusCode : 404 };
  const text = await new Response(r.stream).text();
  return { n: JSON.parse(text).n, etag: r.blob.etag };
}

async function runCheck() {
  if (process.env.VERCEL_BLOB_RETRIES === undefined) process.env.VERCEL_BLOB_RETRIES = '0';
  const t0 = Date.now();
  const steps = [];
  const left = () => BUDGET_MS - (Date.now() - t0);
  const pad = 'x'.repeat(6000);
  const w0 = await timed(steps, 'write n=0 (6 KB)', async (s) => ({ etag: (await blob.put(PATH, JSON.stringify({ n: 0, pad }), { ...WRITE, abortSignal: s })).etag }));
  await timed(steps, 'read default encoding', async (s) => { const r = await blob.get(PATH, { access: 'private', useCache: false, abortSignal: s }); await new Response(r.stream).text(); return { etag: r.blob.etag, enc: r.headers.get('content-encoding') }; });
  let n = 1;
  while (w0 && n <= 3 && left() > 3000) {
    const fresh = await timed(steps, 'read fresh before ' + n, (s) => readOnce(false, s));
    if (!fresh || !fresh.etag || left() < 2000) break;
    await timed(steps, 'write n=' + n + ' ifMatch(read etag)', async (s) =>
      ({ etag: (await blob.put(PATH, JSON.stringify({ n, pad }), { ...WRITE, ifMatch: fresh.etag, abortSignal: s })).etag }));
    n++;
  }
  if (left() > 2500) await timed(steps, 'read fresh final (expect n=' + (n - 1) + ')', (s) => readOnce(false, s));
  if (left() > 2500) await timed(steps, 'read cached final', (s) => readOnce(true, s));
  if (left() > 1500) await timed(steps, 'delete', async (s) => { await blob.del(PATH, { abortSignal: s }); return {}; });
  return { totalMs: Date.now() - t0, region: process.env.VERCEL_REGION || null, steps };
}

/**
 * Registers the check. Admin session required.
 * @param {{ add: Function }} router
 */
export function registerRoutes(router) {
  router.add('GET', '/admin/diag/blob', async () => runCheck(), { auth: 'admin' });
}
