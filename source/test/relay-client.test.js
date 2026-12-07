/*
 * fillmycheque - tests for the mail relay client and the console relay
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { describe, it } from 'node:test';
import { createClock } from '../server/clock.js';
import { createConsoleRelay } from '../server/mail/console-relay.js';
import { MailUnavailableError, createRelayClient } from '../server/mail/relay-client.js';
import { MAIL_TEMPLATES, PRIORITY_TEMPLATES, isValidMail } from '../server/mail/templates.js';

const SECRET = 'test-relay-secret-0123456789abcdefghijklmn';
const NOW = Date.UTC(2026, 11, 7, 8);

function fakeFetch(handler) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url, init });
    return handler(url, init);
  };
  fn.calls = calls;
  return fn;
}

function okReply(remaining = 42) {
  return new Response(JSON.stringify({ ok: true, remaining }), { status: 200 });
}

describe('relay client', () => {
  it('signs a timestamped, nonce-carrying payload', async () => {
    const fetchImpl = fakeFetch(() => okReply(57));
    const relay = createRelayClient({ url: 'https://relay.example/exec', secret: SECRET, clock: createClock(NOW), fetchImpl });
    const result = await relay.send('signin_code', 'layla@example.net', { code: '481902' });
    assert.deepEqual(result, { ok: true, remaining: 57 });

    const { url, init } = fetchImpl.calls[0];
    assert.equal(url, 'https://relay.example/exec');
    assert.equal(init.method, 'POST');
    assert.equal(init.headers['Content-Type'], 'text/plain;charset=utf-8');
    assert.equal(init.redirect, 'follow');
    assert.ok(init.signal);
    const body = JSON.parse(init.body);
    const expected = createHmac('sha256', Buffer.from(SECRET, 'utf8')).update(body.p).digest('hex');
    assert.equal(body.s, expected);
    const payload = JSON.parse(Buffer.from(body.p, 'base64url').toString('utf8'));
    assert.equal(payload.v, 1);
    assert.equal(payload.ts, NOW);
    assert.match(payload.nonce, /^[A-Za-z0-9_-]{22}$/);
    assert.equal(payload.action, 'send');
    assert.equal(payload.template, 'signin_code');
    assert.equal(payload.to, 'layla@example.net');
    assert.deepEqual(payload.data, { code: '481902' });
  });

  it('uses a fresh nonce every time and asks for the quota', async () => {
    const fetchImpl = fakeFetch(() => okReply(9));
    const relay = createRelayClient({ url: 'https://relay.example/exec', secret: SECRET, clock: createClock(NOW), fetchImpl });
    await relay.send('password_changed', 'a@example.com', {});
    assert.deepEqual(await relay.quota(), { ok: true, remaining: 9 });
    const nonces = fetchImpl.calls.map((c) => JSON.parse(Buffer.from(JSON.parse(c.init.body).p, 'base64url')).nonce);
    assert.notEqual(nonces[0], nonces[1]);
    const quotaPayload = JSON.parse(Buffer.from(JSON.parse(fetchImpl.calls[1].init.body).p, 'base64url'));
    assert.equal(quotaPayload.action, 'quota');
    assert.equal(quotaPayload.to, undefined);
  });

  it('throws MailUnavailableError on network failure, timeout, bad status and refusals', async () => {
    const clock = createClock(NOW);
    const cases = [
      [() => { throw new TypeError('fetch failed'); }, 'network'],
      [() => new Response('oops', { status: 500 }), 'http'],
      [() => new Response('<html>', { status: 200 }), 'bad_reply'],
      [() => new Response(JSON.stringify({ ok: false, error: 'quota' }), { status: 200 }), 'quota'],
      [() => new Response(JSON.stringify({ ok: false, error: 'Something <b>odd</b>' }), { status: 200 }), 'refused']
    ];
    for (const [handler, reason] of cases) {
      const relay = createRelayClient({ url: 'https://relay.example/exec', secret: SECRET, clock, fetchImpl: fakeFetch(handler) });
      await assert.rejects(relay.send('signin_code', 'a@example.com', { code: '123456' }), (err) => {
        assert.ok(err instanceof MailUnavailableError);
        assert.equal(err.reason, reason);
        assert.ok(!err.message.includes('a@example.com'));
        return true;
      });
    }
  });

  it('times out slow relays', async () => {
    const slow = (url, init) => new Promise((resolve, reject) => {
      init.signal.addEventListener('abort', () => reject(init.signal.reason));
    });
    const relay = createRelayClient({ url: 'https://relay.example/exec', secret: SECRET, clock: createClock(NOW), fetchImpl: slow, timeoutMs: 50 });
    await assert.rejects(relay.send('signin_code', 'a@example.com', { code: '123456' }), MailUnavailableError);
  });

  it('refuses unknown templates and data keys before sending', async () => {
    const fetchImpl = fakeFetch(() => okReply());
    const relay = createRelayClient({ url: 'https://relay.example/exec', secret: SECRET, clock: createClock(NOW), fetchImpl });
    await assert.rejects(relay.send('phishing', 'a@example.com', {}), TypeError);
    await assert.rejects(relay.send('signin_code', 'a@example.com', { code: '123456', link: 'x' }), TypeError);
    await assert.rejects(relay.send('signin_code', 'a@example.com', { code: '12345' }), TypeError);
    assert.equal(fetchImpl.calls.length, 0);
  });
});

describe('templates', () => {
  it('lists the fixed templates and priority set', () => {
    assert.equal(Object.keys(MAIL_TEMPLATES).length, 12);
    for (const t of PRIORITY_TEMPLATES) assert.ok(MAIL_TEMPLATES[t]);
    assert.ok(isValidMail('support_change', { templateName: 'Home', note: '' }));
    assert.ok(isValidMail('admin_digest', { count: 2, newCount: 1 }));
    assert.equal(isValidMail('admin_digest', { count: -1, newCount: 1 }), false);
    assert.equal(isValidMail('invited', { name: 'x'.repeat(61) }), false);
    assert.equal(isValidMail('approved', { name: 'Layla' }), false);
    assert.ok(isValidMail('approved', {}));
    assert.equal(isValidMail('invited', { name: 'Admin\u{e0041}' }), false);
    assert.equal(isValidMail('invited', { name: 'A\udc00' }), false);
    assert.equal(isValidMail('approved', { name: 'Lay‮la' }), false);
    assert.equal(isValidMail('invited', { name: 'Lay​la' }), false);
    assert.equal(isValidMail('support_change', { templateName: 'Home⁦', note: '' }), false);
    assert.equal(isValidMail('support_change', { templateName: 'Home', note: 'a\nb' }), false);
    assert.equal(isValidMail('toString', {}), false);
  });
});

describe('console relay', () => {
  it('prints masked recipients, captures messages and keeps a reserve', async () => {
    const lines = [];
    const relay = createConsoleRelay({ out: (l) => lines.push(l), remaining: 12 });
    await relay.send('signin_code', 'layla@example.net', { code: '481902' });
    assert.equal(lines[0], '[dev mail] signin_code to l•••@example.net data={"code":"481902"}');
    assert.equal(relay.captured[0].data.code, '481902');
    assert.equal(relay.remaining, 11);
    await relay.send('signin_code', 'layla@example.net', { code: '481903' });
    await assert.rejects(relay.send('signin_code', 'layla@example.net', { code: '481904' }), MailUnavailableError);
    await relay.send('password_changed', 'layla@example.net', {});
    assert.deepEqual(await relay.quota(), { ok: true, remaining: 9 });
    relay.fail = true;
    await assert.rejects(relay.send('password_changed', 'layla@example.net', {}), MailUnavailableError);
  });
});
