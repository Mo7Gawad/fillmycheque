/*
 * fillmycheque - tests for session cookies and session validation
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { deviceLabel } from '../server/auth/device.js';
import { addSession, newSessionEntry, removeSession, validateUserSession } from '../server/auth/sessions.js';
import { newId } from '../server/crypto/ids.js';
import { T0, makeApp } from './helpers/app.js';
import { CookieJar, mockRequest, mockResponse } from './helpers/http.js';

function requestWith(res) {
  const jar = new CookieJar();
  jar.store(res.getHeader('set-cookie'));
  return mockRequest({ headers: { cookie: jar.header() } });
}

describe('user session cookie', () => {
  it('issues a sealed, strict cookie for 7 days', () => {
    const { ctx } = makeApp();
    const res = mockResponse();
    const user = { id: newId(), sessionVersion: 3 };
    const sid = newId();
    ctx.sessions.issueUserSession(res, user, sid, T0);
    const cookie = res.getHeader('set-cookie')[0];
    assert.match(cookie, /^fmc_s=[A-Za-z0-9_-]+; Path=\/; Max-Age=604800; HttpOnly; SameSite=Strict$/);
    assert.ok(!cookie.includes(user.id));
    const payload = ctx.sessions.readUserSession(requestWith(res), T0 + 1000);
    assert.equal(payload.uid, user.id);
    assert.equal(payload.sid, sid);
    assert.equal(payload.ver, 3);
    assert.equal(ctx.sessions.readUserSession(requestWith(res), T0 + 7 * 86400000), null);
  });

  it('uses __Host- names and Secure in production mode', async () => {
    const { loadConfig } = await import('../server/config.js');
    const { createSessionHelpers } = await import('../server/auth/sessions.js');
    const { createSealer } = await import('../server/crypto/seal.js');
    const { testEnv } = await import('./helpers/app.js');
    const config = loadConfig(testEnv({
      APP_ORIGIN: 'https://fill.example', MAIL_RELAY_URL: 'https://relay.example/exec',
      MAIL_RELAY_SECRET: 'x'.repeat(44), BLOB_READ_WRITE_TOKEN: 'token'
    }));
    assert.equal(config.error, null);
    const sessions = createSessionHelpers({ config, sealer: createSealer(config.keys.sessionKey) });
    const res = mockResponse();
    sessions.issueUserSession(res, { id: newId(), sessionVersion: 1 }, newId(), T0);
    assert.match(res.getHeader('set-cookie')[0], /^__Host-fmc_s=.*; Secure$/);
  });
});

describe('flow cookie', () => {
  it('round trips and enforces allowed flows', () => {
    const { ctx } = makeApp();
    const res = mockResponse();
    const flowId = newId();
    ctx.sessions.issueFlow(res, { flow: 'signin', flowId, uid: null, em: 'a•••@example.com' }, T0);
    assert.match(res.getHeader('set-cookie')[0], /Max-Age=600;/);
    const req = requestWith(res);
    assert.equal(ctx.sessions.readFlow(req, T0, ['signin']).flowId, flowId);
    assert.equal(ctx.sessions.readFlow(req, T0, ['signin']).uid, null);
    assert.equal(ctx.sessions.readFlow(req, T0, ['reset']), null);
    assert.equal(ctx.sessions.readFlow(req, T0 + 600000, ['signin']), null);
    assert.throws(() => ctx.sessions.issueFlow(res, { flow: 'nope', flowId }, T0));
  });
});

describe('admin cookies', () => {
  it('has a 30-minute idle timeout and a fixed 4-hour expiry', () => {
    const { ctx } = makeApp();
    const res = mockResponse();
    const sid = newId();
    const issued = ctx.sessions.issueAdminSession(res, { sid, ver: 1, sf: T0 }, T0);
    assert.equal(issued.exp, T0 + 4 * 3600000);
    let req = requestWith(res);
    assert.equal(ctx.sessions.readAdminSession(req, T0 + 29 * 60000).sid, sid);
    assert.equal(ctx.sessions.readAdminSession(req, T0 + 31 * 60000), null);

    // Activity slides the idle window but never the absolute expiry.
    let payload = ctx.sessions.readAdminSession(req, T0 + 20 * 60000);
    let t = T0;
    for (let i = 0; i < 12; i++) {
      t += 20 * 60000;
      const r2 = mockResponse();
      payload = ctx.sessions.touchAdminSession(r2, payload, t);
      req = requestWith(r2);
      const read = ctx.sessions.readAdminSession(req, t);
      if (t < issued.exp) {
        assert.equal(read.exp, issued.exp);
        payload = read;
      } else {
        assert.equal(read, null);
        break;
      }
    }
  });

  it('keeps step-up and support fields when touched', () => {
    const { ctx } = makeApp();
    const res = mockResponse();
    const payload = ctx.sessions.issueAdminSession(res, { sid: newId(), ver: 1, sf: T0 }, T0);
    const r2 = mockResponse();
    const sup = { uid: newId(), id: newId(), notified: false };
    ctx.sessions.touchAdminSession(r2, payload, T0 + 1000, { sup });
    const read = ctx.sessions.readAdminSession(requestWith(r2), T0 + 2000);
    assert.deepEqual(read.sup, sup);
    assert.equal(read.sf, T0);
    assert.equal(read.la, T0 + 1000);
  });

  it('issues step cookies with stage-specific lifetimes', () => {
    const { ctx } = makeApp();
    const res = mockResponse();
    ctx.sessions.issueAdminStep(res, 'pw_ok', T0);
    assert.match(res.getHeader('set-cookie')[0], /Max-Age=300;/);
    const req = requestWith(res);
    assert.equal(ctx.sessions.readAdminStep(req, T0, ['pw_ok']).stage, 'pw_ok');
    assert.equal(ctx.sessions.readAdminStep(req, T0, ['setup']), null);
    assert.equal(ctx.sessions.readAdminStep(req, T0 + 300000), null);
    const r2 = mockResponse();
    ctx.sessions.issueAdminStep(r2, 'setup', T0);
    assert.match(r2.getHeader('set-cookie')[0], /Max-Age=900;/);
  });

  it('does not accept one cookie as another', () => {
    const { ctx, config } = makeApp();
    const res = mockResponse();
    ctx.sessions.issueUserSession(res, { id: newId(), sessionVersion: 1 }, newId(), T0);
    const value = res.getHeader('set-cookie')[0].split(';')[0].split('=')[1];
    const req = mockRequest({ headers: { cookie: config.cookieNames.admin + '=' + value } });
    assert.equal(ctx.sessions.readAdminSession(req, T0), null);
  });

  it('clears cookies', () => {
    const { ctx } = makeApp();
    const res = mockResponse();
    ctx.sessions.clear(res, 'session');
    assert.equal(res.getHeader('set-cookie')[0], 'fmc_s=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict');
  });
});

describe('session list', () => {
  it('keeps newest first and at most 10', () => {
    let list = [];
    const sids = [];
    for (let i = 0; i < 11; i++) {
      const sid = newId();
      sids.push(sid);
      list = addSession(list, newSessionEntry(sid, 'Windows · Edge', T0 + i));
    }
    assert.equal(list.length, 10);
    assert.equal(list[0].sid, sids[10]);
    assert.ok(!list.some((s) => s.sid === sids[0]));
    assert.equal(list[0].at, new Date(T0 + 10).toISOString());
    assert.equal(removeSession(list, sids[10]).length, 9);
  });
});

describe('validateUserSession', () => {
  async function setup(userOverrides = {}) {
    const made = makeApp();
    const { ctx } = made;
    const sid = newId();
    const user = {
      v: 1, id: newId(), status: 'active', sessionVersion: 2,
      sessions: [newSessionEntry(sid, 'Windows · Edge', T0)], ...userOverrides
    };
    await ctx.secureStore.putJson('users/' + user.id + '.enc', user);
    const res = mockResponse();
    ctx.sessions.issueUserSession(res, user, sid, T0);
    return { ...made, user, req: requestWith(res) };
  }

  it('accepts a valid session', async () => {
    const { ctx, req, user } = await setup();
    const result = await validateUserSession(ctx, req);
    assert.equal(result.user.id, user.id);
    assert.ok(result.etag);
  });

  it('rejects blocked users, version bumps, revoked sessions and missing users', async () => {
    for (const change of [{ status: 'blocked' }, { status: 'pending' }, { sessionVersion: 3 }, { sessions: [] }]) {
      const { ctx, user, req } = await setup();
      await ctx.secureStore.putJson('users/' + user.id + '.enc', { ...user, ...change });
      assert.equal(await validateUserSession(ctx, req), null, JSON.stringify(change));
    }
    const { ctx, user, req } = await setup();
    await ctx.secureStore.delete('users/' + user.id + '.enc');
    assert.equal(await validateUserSession(ctx, req), null);
  });

  it('rejects an expired cookie', async () => {
    const { ctx, req, clock } = await setup();
    clock.advance(7 * 86400000);
    assert.equal(await validateUserSession(ctx, req), null);
  });
});

describe('device labels', () => {
  it('derives short labels', () => {
    const cases = [
      ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0', 'Windows · Edge'],
      ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36', 'Windows · Chrome'],
      ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1', 'iPhone · Safari'],
      ['Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36', 'Android · Chrome'],
      ['Mozilla/5.0 (Macintosh; Intel Mac OS X 14_6) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15', 'Mac · Safari'],
      ['Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0', 'Windows · Firefox'],
      ['Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36', 'Android · Samsung Internet'],
      ['curl/8.0', 'Unknown device'],
      [undefined, 'Unknown device']
    ];
    for (const [ua, label] of cases) assert.equal(deviceLabel(ua), label);
  });
});
