/*
 * fillmycheque - tests for the development server (static files, headers, API)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import { after, before, describe, it } from 'node:test';
import { isLocalTarget, isSafeStaticPath, patternToRegExp, startDevServer } from '../scripts/dev-server.js';

/** GET with the path sent exactly as given (fetch would normalise it). */
function rawGet(port, rawPath) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: rawPath, method: 'GET' }, (res) => {
      res.resume();
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers }));
    });
    req.on('error', reject);
    req.end();
  });
}

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

describe('vercel.json', () => {
  const conf = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));

  it('has the deployment settings', () => {
    assert.equal(conf.outputDirectory, 'public');
    assert.equal(conf.cleanUrls, true);
    assert.equal(conf.trailingSlash, false);
    assert.equal(conf.framework, null);
    assert.equal(conf.crons.length, 1);
    assert.deepEqual(conf.crons[0], { path: '/api/cron/daily', schedule: '0 5 * * *' });
    assert.deepEqual(Object.keys(conf.functions), ['api/router.js']);
    assert.ok(conf.rewrites.some((r) => r.source === '/api/:path*' && r.destination === '/api/router?__route=:path*'));
    assert.ok(conf.rewrites.some((r) => r.source === '/admin/setup' && r.destination === '/admin-setup'));
    // The admin's own workspace is the print page under the admin path.
    assert.ok(conf.rewrites.some((r) => r.source === '/admin/workspace' && r.destination === '/app'));
  });

  it('sets every security header on all paths', () => {
    const all = conf.headers.find((h) => h.source === '/(.*)');
    const keys = all.headers.map((h) => h.key);
    for (const key of ['Content-Security-Policy', 'Strict-Transport-Security', 'X-Content-Type-Options', 'X-Frame-Options',
      'Referrer-Policy', 'Permissions-Policy', 'Cross-Origin-Opener-Policy', 'Cross-Origin-Resource-Policy', 'X-Robots-Tag']) {
      assert.ok(keys.includes(key), key);
    }
    const csp = all.headers.find((h) => h.key === 'Content-Security-Policy').value;
    assert.ok(csp.includes("default-src 'none'"));
    assert.ok(csp.includes("script-src 'self'"));
    assert.ok(!csp.includes('unsafe'));
    // The pages have no HTML sinks, so Trusted Types are enforced.
    assert.ok(csp.includes("require-trusted-types-for 'script'"));
    assert.ok(csp.includes("trusted-types 'none'"));
  });
});

describe('path patterns', () => {
  it('matches vercel.json source patterns', () => {
    assert.ok(patternToRegExp('/(.*)').test('/anything/here'));
    assert.ok(patternToRegExp('/api/(.*)').test('/api/health'));
    assert.ok(!patternToRegExp('/api/(.*)').test('/apix'));
    assert.ok(patternToRegExp('/assets/(.*)').test('/assets/cheque-enbd.jpg'));
    assert.ok(patternToRegExp('/admin/setup').test('/admin/setup'));
    assert.ok(!patternToRegExp('/admin/setup').test('/admin/setupx'));
    const notApi = patternToRegExp('/((?!api/|assets/).*)');
    assert.ok(notApi.test('/app'));
    assert.ok(!notApi.test('/api/health'));
    assert.ok(!notApi.test('/assets/x.jpg'));
    assert.equal(patternToRegExp('/api/:path*').exec('/api/templates/x').groups.path, 'templates/x');
  });
});

describe('dev server', () => {
  let server;
  let base;
  let port;

  before(async () => {
    port = await freePort();
    const started = await startDevServer({ port, env: {}, quiet: true });
    server = started.server;
    base = 'http://127.0.0.1:' + port;
  });

  after(() => new Promise((resolve) => server.close(resolve)));

  it('serves the health check with API and security headers', async () => {
    const res = await fetch(base + '/api/health');
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { ok: true });
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.match(res.headers.get('content-security-policy'), /default-src 'none'/);
    assert.equal(res.headers.get('x-frame-options'), 'DENY');
    assert.equal(res.headers.get('content-type'), 'application/json; charset=utf-8');
  });

  it('answers unknown API routes with 404 JSON', async () => {
    const res = await fetch(base + '/api/nope');
    assert.equal(res.status, 404);
    assert.deepEqual(await res.json(), { error: 'not_found' });
  });

  it('serves static files with cache headers', async () => {
    const robots = await fetch(base + '/robots.txt');
    assert.equal(robots.status, 200);
    assert.match(await robots.text(), /Disallow: \//);
    assert.equal(robots.headers.get('cache-control'), 'public, max-age=0, must-revalidate');
    const img = await fetch(base + '/assets/cheque-enbd.jpg');
    assert.equal(img.status, 200);
    assert.equal(img.headers.get('content-type'), 'image/jpeg');
    assert.equal(img.headers.get('cache-control'), 'public, max-age=86400');
  });

  it('applies clean URLs and trailing slash rules', async () => {
    const page = await fetch(base + '/404');
    assert.equal(page.status, 200);
    assert.match(page.headers.get('content-type'), /text\/html/);
    const ext = await fetch(base + '/404.html', { redirect: 'manual' });
    assert.equal(ext.status, 308);
    assert.equal(ext.headers.get('location'), '/404');
    const slash = await fetch(base + '/robots.txt/', { redirect: 'manual' });
    assert.equal(slash.status, 308);
  });

  it('returns the 404 page for missing files and blocks traversal', async () => {
    const missing = await fetch(base + '/no-such-page');
    assert.equal(missing.status, 404);
    assert.match(await missing.text(), /Page not found/);
    for (const p of ['/..%2fpackage.json', '/%2e%2e/package.json', '/assets/..%2f..%2fpackage.json', '/..%5c..%5cpackage.json']) {
      const res = await fetch(base + p);
      assert.equal(res.status, 404, p);
      assert.ok(!(await res.text()).includes('"dependencies"'), p);
    }
  });

  it('never redirects to another host (encoded slashes and backslashes)', async () => {
    for (const p of ['/%2F%2Fevil.example/', '/%2Fevil.example/', '/%2F%2Fevil.example.html', '/%5Cevil.example/',
      '/%5C%5Cevil.example.html', '/index.html::$DATA', '/a%3Ab/']) {
      const res = await rawGet(port, p);
      assert.notEqual(res.status, 308, p);
      assert.equal(res.headers.location, undefined, p);
      assert.equal(res.status, 404, p);
    }
    assert.equal(isLocalTarget('/app'), true);
    for (const bad of ['//evil.example', '///evil.example', '/\\evil.example', 'https://evil.example', 'evil']) {
      assert.equal(isLocalTarget(bad), false, bad);
    }
    assert.equal(isSafeStaticPath('/css/app.css'), true);
    assert.equal(isSafeStaticPath('/index.html::$DATA'), false);
  });

  it('sends the security headers with 400 answers too', async () => {
    for (const p of ['/css%00.css', '/bad%E0%A4%A']) {
      const res = await rawGet(port, p);
      assert.equal(res.status, 400, p);
      assert.match(res.headers['content-security-policy'], /default-src 'none'/, p);
      assert.equal(res.headers['x-frame-options'], 'DENY', p);
    }
  });

  it('serves the print page as the admin workspace', async () => {
    const page = await fetch(base + '/admin/workspace');
    assert.equal(page.status, 200);
    const text = await page.text();
    assert.match(text, /\/js\/app\/main\.js/);
    assert.equal(page.headers.get('cache-control'), 'public, max-age=0, must-revalidate');
    assert.equal((await fetch(base + '/admin/workspacex')).status, 404);
  });

  it('refuses to start on Vercel', async () => {
    await assert.rejects(startDevServer({ port: 1, env: { VERCEL: '1' }, quiet: true }), /must not run on Vercel/);
  });
});
