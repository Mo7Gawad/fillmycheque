/*
 * fillmycheque - tests for the script of a user's own email sender (FIXED_TO, FIXED_APP_URL, generated module)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { createClock } from '../server/clock.js';
import { MailUnavailableError, createRelayClient } from '../server/mail/relay-client.js';
import { userRelayScript } from '../server/mail/user-mail.js';
import { USER_RELAY_SOURCE } from '../server/mail/user-relay-source.js';

const SECRET = 'b'.repeat(43);
const NOW = Date.UTC(2026, 11, 7, 8);
const SCRIPT = fileURLToPath(new URL('../scripts/build-user-relay.js', import.meta.url));

function signedBytes(buf) {
  return Array.from(buf, (b) => (b > 127 ? b - 256 : b));
}

/** Runs the filled user script in a sandbox with stand-ins for Apps Script. */
function loadUserRelay(code, props = { RELAY_SECRET: SECRET }) {
  const state = { sent: [], cache: new Map(), remaining: 100 };
  class FakeDate extends Date {
    static now() {
      return NOW;
    }
  }
  const sandbox = {
    Date: FakeDate,
    Utilities: {
      computeHmacSha256Signature: (value, key) => signedBytes(createHmac('sha256', Buffer.from(key, 'utf8')).update(value, 'utf8').digest()),
      base64DecodeWebSafe: (text) => signedBytes(Buffer.from(text, 'base64url')),
      newBlob: (bytes) => ({ getDataAsString: () => Buffer.from(bytes.map((b) => b & 0xff)).toString('utf8') })
    },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => (Object.hasOwn(props, k) ? props[k] : null) }) },
    CacheService: { getScriptCache: () => ({ get: (k) => (state.cache.has(k) ? state.cache.get(k) : null), put: (k, v) => state.cache.set(k, v) }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
    MailApp: {
      getRemainingDailyQuota: () => state.remaining,
      sendEmail: (msg) => {
        state.remaining -= 1;
        state.sent.push(JSON.parse(JSON.stringify(msg)));
      }
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (text) => ({ setMimeType() {
        return this;
      }, getContent: () => text })
    }
  };
  const context = vm.createContext(sandbox);
  vm.runInContext(code, context, { filename: 'Code.gs' });
  const fetchImpl = async (url, init) => new Response(context.doPost({ postData: { contents: init.body } }).getContent(), { status: 200 });
  const client = createRelayClient({ url: 'https://script.google.com/macros/s/' + 'x'.repeat(40) + '/exec', secret: SECRET,
    clock: createClock(NOW), fetchImpl, redirect: 'google' });
  return { state, client, context };
}

describe('user relay script', () => {
  it('the generated module is up to date (node scripts/build-user-relay.js --check)', () => {
    const out = spawnSync(process.execPath, [SCRIPT, '--check'], { encoding: 'utf8' });
    assert.equal(out.status, 0, out.stdout + out.stderr);
  });

  it('holds each placeholder once and no secret', () => {
    assert.equal(USER_RELAY_SOURCE.split('__FIXED_TO__').length, 2);
    assert.equal(USER_RELAY_SOURCE.split('__FIXED_APP_URL__').length, 2);
    assert.match(USER_RELAY_SOURCE, /var MAIL_TEXT = \{/);
    assert.match(USER_RELAY_SOURCE, /RELAY_SECRET/);
    assert.match(USER_RELAY_SOURCE, /Copyright \(c\) 2026 Mohamed Abdelgawwad/);
  });

  it('fills the placeholders as plain strings and refuses unsafe values', () => {
    const code = userRelayScript('layla@example.net', 'https://fillmycheque.example/');
    assert.match(code, /var FIXED_TO = "layla@example\.net";/);
    assert.match(code, /var FIXED_APP_URL = "https:\/\/fillmycheque\.example";/);
    assert.throws(() => userRelayScript('layla@example.net\n"; evil()', 'https://a.example'), TypeError);
    assert.throws(() => userRelayScript('not-an-email', 'https://a.example'), TypeError);
    assert.throws(() => userRelayScript('layla@example.net', 'https://a.example/path"x'), TypeError);
    assert.throws(() => userRelayScript('layla@example.net', 'javascript:alert(1)'), TypeError);
  });

  it('sends only to its fixed address, with links from the fixed site address', async () => {
    const relay = loadUserRelay(userRelayScript('layla@example.net', 'https://fillmycheque.example'));
    await relay.client.send('sender_test', 'layla@example.net', { code: '123456' });
    assert.equal(relay.state.sent.length, 1);
    assert.equal(relay.state.sent[0].to, 'layla@example.net');
    assert.match(relay.state.sent[0].body, /123456/);
    await relay.client.send('cheque_due_tomorrow', 'LAYLA@example.net',
      { chequeDate: '24-12-2026', beneficiary: 'Omar', amount: '1,500.00', chequeNo: '', place: 'app' });
    assert.match(relay.state.sent[1].body, /https:\/\/fillmycheque\.example\/app#cheques/);
    await assert.rejects(relay.client.send('signin_code', 'omar@example.org', { code: '123456' }),
      (err) => err instanceof MailUnavailableError && err.reason === 'bad_recipient');
    assert.equal(relay.state.sent.length, 2);
  });

  it('works without an APP_URL property and refuses a wrong secret', async () => {
    const relay = loadUserRelay(userRelayScript('layla@example.net', 'https://fillmycheque.example'), { RELAY_SECRET: 'c'.repeat(43) });
    await assert.rejects(relay.client.send('sender_test', 'layla@example.net', { code: '123456' }), (err) => err.reason === 'auth');
    const none = loadUserRelay(userRelayScript('layla@example.net', 'https://fillmycheque.example'), {});
    await assert.rejects(none.client.send('sender_test', 'layla@example.net', { code: '123456' }), (err) => err.reason === 'not_configured');
  });

  it('sends Arabic text from the bundled MailText', async () => {
    const relay = loadUserRelay(userRelayScript('layla@example.net', 'https://fillmycheque.example'));
    await relay.client.send('sender_test', 'layla@example.net', { code: '654321' }, 'ar');
    assert.match(relay.state.sent[0].subject, /fillmycheque/);
    assert.match(relay.state.sent[0].htmlBody, /dir="rtl"/);
  });
});
