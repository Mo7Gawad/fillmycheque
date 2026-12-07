/*
 * fillmycheque - tests for the HTTP layer, router and app assembly
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { resolveRoute } from '../api/router.js';
import { createApp } from '../server/app.js';
import { createClock } from '../server/clock.js';
import { loadConfig } from '../server/config.js';
import { IntegrityError } from '../server/crypto/envelope.js';
import { newId } from '../server/crypto/ids.js';
import { readJson } from '../server/http/body.js';
import { parseCookies, serializeCookie } from '../server/http/cookies.js';
import { checkOrigin, rejectUnknownFields } from '../server/http/guards.js';
import { clientIp, createIpLimiter } from '../server/http/ip-limit.js';
import { HttpError, reply } from '../server/http/respond.js';
import { createRouter, parseRoute } from '../server/http/router-core.js';
import { createLogger } from '../server/log.js';
import { MailUnavailableError } from '../server/mail/relay-client.js';
import { PreconditionFailedError, ServicePausedError, StoreUnavailableError } from '../server/storage/store.js';
import { T0, makeApp, testConfig } from './helpers/app.js';
import { call, mockRequest } from './helpers/http.js';

describe('readJson', () => {
  const json = { 'content-type': 'application/json' };

  it('parses an object body', async () => {
    const req = mockRequest({ method: 'POST', headers: json, body: '{"a":1}' });
    assert.deepEqual(await readJson(req), { a: 1 });
  });
  it('accepts a charset parameter', async () => {
    const req = mockRequest({ method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' }, body: '{}' });
    assert.deepEqual(await readJson(req), {});
  });
  it('rejects other content types with 415', async () => {
    for (const type of [undefined, 'text/plain', 'application/x-www-form-urlencoded', 'application/jsonp']) {
      const headers = type ? { 'content-type': type } : {};
      const req = mockRequest({ method: 'POST', headers, body: '{}' });
      await assert.rejects(readJson(req), (err) => err.status === 415 && err.code === 'unsupported_media_type');
    }
  });
  it('rejects bodies over the limit with 413', async () => {
    const big = JSON.stringify({ a: 'x'.repeat(200) });
    await assert.rejects(readJson(mockRequest({ method: 'POST', headers: json, body: big }), { limit: 100 }),
      (err) => err.status === 413 && err.code === 'too_large');
    const declared = mockRequest({ method: 'POST', headers: { ...json, 'content-length': '999999' }, body: '{}' });
    await assert.rejects(readJson(declared, { limit: 100 }), (err) => err.status === 413);
  });
  it('rejects invalid JSON and non-objects with 400', async () => {
    for (const body of ['{', '', '[1,2]', 'null', '"text"', '42']) {
      await assert.rejects(readJson(mockRequest({ method: 'POST', headers: json, body })),
        (err) => err.status === 400 && err.code === 'invalid_json', body);
    }
  });
});

describe('guards', () => {
  const config = { appOrigin: 'https://app.example' };

  it('allows safe methods without an origin', () => {
    checkOrigin({ method: 'GET', headers: {} }, config);
    checkOrigin({ method: 'HEAD', headers: {} }, config);
  });
  it('requires the exact origin for state changes', () => {
    checkOrigin({ method: 'POST', headers: { origin: 'https://app.example' } }, config);
    checkOrigin({ method: 'POST', headers: { origin: 'https://app.example', 'sec-fetch-site': 'same-origin' } }, config);
    const bad = [
      {},
      { origin: 'https://evil.example' },
      { origin: 'https://app.example.evil.example' },
      { origin: 'https://app.example/' },
      { origin: 'null' },
      { origin: 'https://app.example', 'sec-fetch-site': 'cross-site' },
      { origin: 'https://app.example', 'sec-fetch-site': 'same-site' }
    ];
    for (const headers of bad) {
      assert.throws(() => checkOrigin({ method: 'POST', headers }, config), (err) => err.status === 403 && err.code === 'bad_origin');
    }
  });
  it('rejects unknown fields', () => {
    rejectUnknownFields({ a: 1 }, ['a', 'b']);
    assert.throws(() => rejectUnknownFields({ a: 1, c: 2 }, ['a']), (err) => err.status === 400 && err.extra.field === 'c');
    assert.throws(() => rejectUnknownFields(JSON.parse('{"__proto__":{}}'), ['a']), (err) => err.extra.field === '__proto__');
  });
});

describe('cookies', () => {
  it('parses headers, first value wins', () => {
    const c = parseCookies('a=1; b=2; a=3;  c = 4 ');
    assert.equal(c.a, '1');
    assert.equal(c.b, '2');
    assert.equal(c.c, '4');
    assert.deepEqual(Object.keys(parseCookies(undefined)), []);
  });
  it('serialises with strict flags', () => {
    assert.equal(serializeCookie('__Host-fmc_s', 'abc', { maxAge: 60 }),
      '__Host-fmc_s=abc; Path=/; Max-Age=60; HttpOnly; SameSite=Strict; Secure');
    assert.equal(serializeCookie('fmc_s', '', { maxAge: 0, secure: false }), 'fmc_s=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict');
    assert.throws(() => serializeCookie('bad name', 'x', { maxAge: 1 }));
    assert.throws(() => serializeCookie('ok', 'x;y', { maxAge: 1 }));
  });
});

describe('ip limiter', () => {
  it('limits per IP and group in a sliding minute', () => {
    const clock = createClock(0);
    const limiter = createIpLimiter({ clock, limits: { auth: 3, default: 5 } });
    for (let i = 0; i < 3; i++) assert.equal(limiter.check('1.1.1.1', 'auth').ok, true);
    const blocked = limiter.check('1.1.1.1', 'auth');
    assert.equal(blocked.ok, false);
    assert.equal(blocked.retryAfter, 60);
    assert.equal(limiter.check('2.2.2.2', 'auth').ok, true);
    assert.equal(limiter.check('1.1.1.1', 'default').ok, true);
    clock.advance(30_000);
    assert.equal(limiter.check('1.1.1.1', 'auth').ok, false);
    clock.advance(30_000);
    assert.equal(limiter.check('1.1.1.1', 'auth').ok, true);
  });
  it('keeps the key map bounded', () => {
    const clock = createClock(0);
    const limiter = createIpLimiter({ clock, maxKeys: 50 });
    for (let i = 0; i < 500; i++) limiter.check('10.0.' + Math.floor(i / 256) + '.' + (i % 256));
    assert.ok(limiter.size() <= 50);
  });
  it('reads the first forwarded address', () => {
    const vercel = { trustProxy: true };
    assert.equal(clientIp({ headers: { 'x-forwarded-for': '198.51.100.1, 10.0.0.1' }, socket: {} }, vercel), '198.51.100.1');
    assert.equal(clientIp({ headers: { 'x-vercel-forwarded-for': '198.51.100.2', 'x-forwarded-for': '1.2.3.4' }, socket: {} }, vercel), '198.51.100.2');
    assert.equal(clientIp({ headers: { 'x-real-ip': '198.51.100.3' }, socket: {} }, vercel), '198.51.100.3');
    assert.equal(clientIp({ headers: {}, socket: { remoteAddress: '127.0.0.1' } }), '127.0.0.1');
    // Off Vercel a client-sent header is ignored: the socket address counts.
    assert.equal(clientIp({ headers: { 'x-forwarded-for': '198.51.100.1' }, socket: { remoteAddress: '127.0.0.1' } }), '127.0.0.1');
  });

  it('cannot be bypassed with a new X-Forwarded-For value per request off Vercel', async () => {
    const { router, app } = testRouter();
    router.add('POST', '/auth/y', async () => ({ ok: true }), { rateGroup: 'auth' });
    const statuses = [];
    for (let i = 0; i < 4; i++) {
      const res = await call(app, { method: 'POST', path: '/api/auth/y', body: {}, headers: { 'x-forwarded-for': '198.51.100.' + (i + 10) } });
      statuses.push(res.status);
    }
    assert.ok(statuses.includes(429), statuses.join(','));
  });
});

describe('route resolution', () => {
  it('uses __route and strips it', () => {
    assert.deepEqual(resolveRoute('/api/router?__route=templates/abc&x=1'), { route: 'templates/abc', search: '?x=1' });
    assert.deepEqual(resolveRoute('/api/health'), { route: 'health', search: '' });
    assert.deepEqual(resolveRoute('/api/admin/users?status=pending'), { route: 'admin/users', search: '?status=pending' });
    assert.equal(resolveRoute('/api/router?__route=a&__route=b').route, '//');
  });

  it('honours __route only on the function path and only for plain values', () => {
    // A query parameter never overrides another API path.
    assert.equal(resolveRoute('/api/templates?__route=admin/users').route, '//');
    // The rewrite may keep the original path: the same route is accepted.
    assert.deepEqual(resolveRoute('/api/templates?__route=templates&x=1'), { route: 'templates', search: '?x=1' });
    assert.equal(resolveRoute('/api/router?__route=admin%2Fusers').route, 'admin/users');
    for (const bad of ['admin/audit%3Fuser%3Dabc', 'a%2525b', '..%2Fadmin', 'me%5Cx', 'a/../admin/users', './me', 'me%23x']) {
      assert.equal(resolveRoute('/api/router?__route=' + bad + '&days=5').route, '//', bad);
    }
    assert.equal(resolveRoute('/api/router?__route=admin/audit%3Fuser%3Dabc&days=5').search, '');
  });

  it('never throws on a URL that cannot be parsed', () => {
    assert.doesNotThrow(() => resolveRoute('//[x/api/me'));
    assert.equal(resolveRoute('//[x/api/me').route, '//');
  });
  it('parses routes into segments', () => {
    assert.deepEqual(parseRoute('templates/abc?x=1').segments, ['templates', 'abc']);
    assert.equal(parseRoute('templates/abc?x=1').query.get('x'), '1');
    assert.equal(parseRoute('a//b').segments, null);
    assert.deepEqual(parseRoute('').segments, []);
  });
});

function testRouter() {
  const clock = createClock(T0);
  const log = createLogger({ silent: true, capture: true });
  const config = testConfig();
  const router = createRouter({ config, log, clock, ipLimiter: createIpLimiter({ clock, limits: { auth: 2, default: 100 } }) });
  const app = (req, res, route) => router.handle(req, res, route, {});
  return { router, app, log };
}

describe('router', () => {
  it('answers 404 and 405', async () => {
    const { router, app } = testRouter();
    router.add('GET', '/things', async () => ({ ok: 1 }));
    assert.equal((await call(app, { path: '/api/nothing' })).status, 404);
    assert.deepEqual((await call(app, { path: '/api/nothing' })).json, { error: 'not_found' });
    const r = await call(app, { method: 'POST', path: '/api/things', body: {} });
    assert.equal(r.status, 405);
    assert.equal(r.json.error, 'method_not_allowed');
    assert.equal(r.headers.allow, 'GET');
    assert.equal((await call(app, { method: 'HEAD', path: '/api/things' })).status, 200);
  });

  it('validates id parameters', async () => {
    const { router, app } = testRouter();
    router.add('GET', '/templates/:id/photo', async (ctx) => ({ id: ctx.params.id }));
    const id = newId();
    assert.deepEqual((await call(app, { path: '/api/templates/' + id + '/photo' })).json, { id });
    for (const bad of ['abc', '..', '%2e%2e', 'a'.repeat(23)]) {
      assert.equal((await call(app, { path: '/api/templates/' + bad + '/photo' })).status, 404, bad);
    }
  });

  it('checks origin, content type and fields before the handler', async () => {
    const { router, app } = testRouter();
    let called = 0;
    router.add('POST', '/thing', async (ctx) => {
      called++;
      return reply(201, { got: ctx.body });
    }, { fields: ['a'] });
    assert.equal((await call(app, { method: 'POST', path: '/api/thing', body: { a: 1 }, origin: 'https://evil.example' })).status, 403);
    assert.equal((await call(app, { method: 'POST', path: '/api/thing', body: { a: 1 }, origin: null })).status, 403);
    assert.equal((await call(app, { method: 'POST', path: '/api/thing', rawBody: '{"a":1}', headers: { 'content-type': 'text/plain' } })).status, 415);
    const unknown = await call(app, { method: 'POST', path: '/api/thing', body: { a: 1, b: 2 } });
    assert.equal(unknown.status, 400);
    assert.deepEqual(unknown.json, { error: 'invalid_input', field: 'b' });
    assert.equal(called, 0);
    const ok = await call(app, { method: 'POST', path: '/api/thing', body: { a: 1 } });
    assert.equal(ok.status, 201);
    assert.deepEqual(ok.json, { got: { a: 1 } });
    assert.equal(ok.headers['cache-control'], 'no-store');
    assert.equal(ok.headers['x-content-type-options'], 'nosniff');
    assert.equal(ok.headers['content-type'], 'application/json; charset=utf-8');
  });

  it('applies the body limit per route', async () => {
    const { router, app } = testRouter();
    router.add('PUT', '/photo', async () => ({ ok: true }), { bodyLimit: 50 });
    assert.equal((await call(app, { method: 'PUT', path: '/api/photo', body: { d: 'x'.repeat(100) } })).status, 413);
    assert.equal((await call(app, { method: 'PUT', path: '/api/photo', body: { d: 'x' } })).status, 200);
  });

  it('runs guards and passes the principal', async () => {
    const { router, app } = testRouter();
    router.guard('user', async (ctx) => {
      if (ctx.req.headers['x-test'] !== 'yes') throw new HttpError(401, 'signed_out');
      return { uid: 'u1' };
    });
    router.add('GET', '/me', async (ctx) => ({ uid: ctx.auth.uid }), { auth: 'user' });
    assert.equal((await call(app, { path: '/api/me' })).status, 401);
    assert.deepEqual((await call(app, { path: '/api/me', headers: { 'x-test': 'yes' } })).json, { uid: 'u1' });
  });

  it('maps errors to safe responses', async () => {
    const { router, app, log } = testRouter();
    const cases = [
      ['/pf', new PreconditionFailedError(), 409, 'conflict'],
      ['/paused', new ServicePausedError(), 503, 'service_paused'],
      ['/store', new StoreUnavailableError(), 503, 'store_unavailable'],
      ['/mail', new MailUnavailableError('quota'), 503, 'mail_unavailable'],
      ['/integrity', new IntegrityError('users/x.enc'), 500, 'server_error'],
      ['/boom', new Error('secret detail layla@example.net'), 500, 'server_error'],
      ['/http', new HttpError(429, 'paused', { retryAfter: 90 }), 429, 'paused']
    ];
    for (const [p, err] of cases) router.add('GET', p, async () => { throw err; });
    for (const [p, , status, code] of cases) {
      const r = await call(app, { path: '/api' + p });
      assert.equal(r.status, status, p);
      assert.equal(r.json.error, code, p);
      assert.ok(!r.text.includes('secret detail'));
    }
    const retry = await call(app, { path: '/api/http' });
    assert.equal(retry.headers['retry-after'], '90');
    assert.equal(retry.json.retryAfter, 90);
    const all = log.lines.join('\n');
    assert.ok(!all.includes('layla@example.net'));
    assert.ok(!all.includes('secret detail'));
    assert.ok(all.includes('integrity_failure'));
    assert.ok(all.includes('users/x.enc'));
  });

  it('rate limits per IP group', async () => {
    const { router, app } = testRouter();
    router.add('POST', '/auth/x', async () => ({ ok: true }), { rateGroup: 'auth' });
    assert.equal((await call(app, { method: 'POST', path: '/api/auth/x', body: {} })).status, 200);
    assert.equal((await call(app, { method: 'POST', path: '/api/auth/x', body: {} })).status, 200);
    const limited = await call(app, { method: 'POST', path: '/api/auth/x', body: {} });
    assert.equal(limited.status, 429);
    assert.equal(limited.json.error, 'rate_limited');
    assert.ok(limited.json.retryAfter > 0);
    assert.equal((await call(app, { method: 'POST', path: '/api/auth/x', body: {}, ip: '198.51.100.9' })).status, 200);
  });
});

describe('app', () => {
  it('serves the health check with API headers', async () => {
    const { app } = makeApp();
    const r = await call(app, { path: '/api/health' });
    assert.equal(r.status, 200);
    assert.deepEqual(r.json, { ok: true });
    assert.equal(r.headers['cache-control'], 'no-store');
  });

  it('fails closed with 503 when production configuration is missing', async () => {
    const config = loadConfig({ VERCEL: '1' });
    const log = createLogger({ silent: true, capture: true });
    const app = createApp({ config, store: null, clock: createClock(T0), mail: null, log });
    const r = await call(app, { path: '/api/health' });
    assert.equal(r.status, 503);
    assert.deepEqual(r.json, { error: 'not_configured' });
    assert.ok(log.lines[0].includes('DATA_KEY'));
  });
});
