/*
 * fillmycheque - protocol tests: the Node relay client against the Apps Script relay (Code.gs in a sandbox)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import vm from 'node:vm';
import { createClock } from '../server/clock.js';
import { createRelayClient, MailUnavailableError, signRelayRequest } from '../server/mail/relay-client.js';
import { isValidMail, MAIL_TEMPLATES, PRIORITY_TEMPLATES } from '../server/mail/templates.js';

const CODE_GS = readFileSync(new URL('../apps-script/Code.gs', import.meta.url), 'utf8');
const SECRET = 'test-relay-secret-0123456789abcdefghijklmn';
const APP_URL = 'https://fillmycheque.example';
const NOW = Date.UTC(2026, 11, 7, 8);
const FOOTER = 'fillmycheque \u00b7 Copyright (c) 2026 Mohamed Abdelgawwad';

/** Converts Node bytes to Apps Script style signed bytes. */
function signedBytes(buf) {
  return Array.from(buf, (b) => (b > 127 ? b - 256 : b));
}

/**
 * Loads Code.gs into a fresh sandbox with stand-ins for the Apps Script
 * services. HMAC and base64 use node:crypto and Buffer.
 */
function loadRelay(options = {}) {
  const state = {
    now: options.now === undefined ? NOW : options.now,
    remaining: options.remaining === undefined ? 100 : options.remaining,
    props: { RELAY_SECRET: SECRET, APP_URL: APP_URL + '/', ...(options.props || {}) },
    cache: new Map(),
    sent: [],
    locks: 0
  };
  for (const [k, v] of Object.entries(state.props)) if (v === undefined) delete state.props[k];

  class FakeDate extends Date {
    static now() {
      return state.now;
    }
  }
  const sandbox = {
    Date: FakeDate,
    Utilities: {
      computeHmacSha256Signature(value, key) {
        return signedBytes(createHmac('sha256', Buffer.from(key, 'utf8')).update(value, 'utf8').digest());
      },
      base64DecodeWebSafe(text) {
        if (text.length % 4 !== 0) throw new Error('Invalid base64');
        return signedBytes(Buffer.from(text, 'base64url'));
      },
      newBlob(bytes) {
        return { getDataAsString: () => Buffer.from(bytes.map((b) => b & 0xff)).toString('utf8') };
      }
    },
    PropertiesService: {
      getScriptProperties: () => ({ getProperty: (k) => (Object.hasOwn(state.props, k) ? state.props[k] : null) })
    },
    CacheService: {
      getScriptCache: () => ({
        get: (k) => (state.cache.has(k) ? state.cache.get(k) : null),
        put: (k, v, ttl) => {
          state.cache.set(k, v);
          state.cacheTtl = ttl;
        }
      })
    },
    LockService: {
      getScriptLock: () => ({
        tryLock: () => {
          state.locks += 1;
          return true;
        },
        releaseLock: () => {
          state.locks -= 1;
        }
      })
    },
    MailApp: {
      getRemainingDailyQuota: () => state.remaining,
      sendEmail: (msg) => {
        state.remaining -= 1;
        state.sent.push(JSON.parse(JSON.stringify(msg)));
      }
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput(text) {
        const out = {
          text,
          mime: null,
          setMimeType(m) {
            out.mime = m;
            return out;
          },
          getContent: () => text
        };
        return out;
      }
    }
  };
  const context = vm.createContext(sandbox);
  vm.runInContext(options.code || CODE_GS, context, { filename: 'Code.gs' });
  // Apps Script shares globals between the files of a project.
  if (options.mailText) vm.runInContext(options.mailText, context, { filename: 'MailText.gs' });
  const post = (body) => {
    const out = context.doPost({ postData: { contents: body } });
    assert.equal(out.mime, 'application/json');
    return JSON.parse(out.getContent());
  };
  return { context, state, post };
}

/** A relay client whose fetch calls doPost of the sandboxed script. */
function clientFor(relay, clockMs = NOW) {
  const fetchImpl = async (url, init) => {
    const reply = relay.context.doPost({ postData: { contents: init.body } });
    return new Response(reply.getContent(), { status: 200 });
  };
  return createRelayClient({ url: 'https://relay.example/exec', secret: SECRET, clock: createClock(clockMs), fetchImpl });
}

function signed(payload, secret = SECRET) {
  return signRelayRequest(secret, payload);
}

function sendPayload(extra = {}) {
  return {
    v: 1,
    ts: NOW,
    nonce: 'nonce_' + Math.random().toString(36).slice(2, 14).padEnd(12, 'x'),
    action: 'send',
    template: 'signin_code',
    to: 'layla@example.net',
    data: { code: '481902' },
    ...extra
  };
}

describe('mail relay protocol (Node client and Code.gs)', () => {
  it('accepts a request signed by the Node client and sends the fixed email', async () => {
    const relay = loadRelay();
    const result = await clientFor(relay).send('signin_code', 'layla@example.net', { code: '481902' });
    assert.deepEqual(result, { ok: true, remaining: 99 });
    assert.equal(relay.state.sent.length, 1);
    const msg = relay.state.sent[0];
    assert.equal(msg.to, 'layla@example.net');
    assert.equal(msg.name, 'fillmycheque');
    assert.equal(msg.subject, 'Your fillmycheque sign-in code');
    assert.match(msg.body, /481902/);
    assert.match(msg.body, /expires in 5 minutes/);
    assert.match(msg.body, /If you did not try to sign in, you can ignore this email; someone may have typed your email by mistake\./);
    assert.ok(msg.body.endsWith(FOOTER));
    assert.match(msg.htmlBody, />481902</);
    assert.ok(msg.htmlBody.includes('fillmycheque \u00b7 Copyright (c) 2026 Mohamed Abdelgawwad'));
    assert.equal(relay.state.locks, 0, 'the lock is released');
    assert.equal(relay.state.cacheTtl, 600);
  });

  it('answers the quota action through the client', async () => {
    const relay = loadRelay({ remaining: 37 });
    assert.deepEqual(await clientFor(relay).quota(), { ok: true, remaining: 37 });
    assert.equal(relay.state.sent.length, 0);
  });

  it('escapes every value in the HTML and builds links only from APP_URL', async () => {
    const relay = loadRelay();
    await clientFor(relay).send('support_change', 'layla@example.net', {
      templateName: '<b>Home</b> "&" \'x\'',
      note: '<script>alert(1)</script> <a href="https://evil.example">x</a>'
    });
    const msg = relay.state.sent[0];
    assert.ok(!msg.htmlBody.includes('<script>'));
    assert.ok(!msg.htmlBody.includes('<b>Home'));
    assert.ok(!msg.htmlBody.includes('href="https://evil.example"'));
    assert.ok(msg.htmlBody.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
    assert.ok(msg.htmlBody.includes('&lt;b&gt;Home&lt;/b&gt; &quot;&amp;&quot; &#39;x&#39;'));
    const hrefs = [...msg.htmlBody.matchAll(/href="([^"]*)"/g)].map((m) => m[1]);
    assert.deepEqual(hrefs, [APP_URL + '/app']);
    assert.match(msg.body, /plain paper/);
    assert.ok(!msg.subject.includes('Home'), 'subjects never carry request data');
  });

  it('builds every template with the footer and APP_URL links only', () => {
    const relay = loadRelay();
    const sample = {
      code: '123456', name: 'Layla', note: 'Moved 2 mm', templateName: 'Home', count: 3, newCount: 1,
      days: 5, chequeDate: '24-12-2026', beneficiary: 'Layla Noor', amount: '1,500.50', chequeNo: '000123', place: 'app'
    };
    for (const template of Object.keys(MAIL_TEMPLATES)) {
      const data = Object.fromEntries(MAIL_TEMPLATES[template].map((k) => [k, sample[k]]));
      assert.equal(relay.context.validateData(template, data), true, template);
      const mail = relay.context.buildEmail(template, data, APP_URL);
      assert.ok(mail.subject && mail.body && mail.htmlBody, template);
      assert.ok(mail.body.endsWith(FOOTER), template);
      for (const m of mail.htmlBody.matchAll(/href="([^"]*)"/g)) assert.ok(m[1].startsWith(APP_URL + '/'), template);
    }
    assert.match(relay.context.buildEmail('approved', {}, APP_URL).body, /https:\/\/fillmycheque\.example\/setup/);
    // The approved email never carries text chosen by the requester.
    assert.equal(relay.context.validateData('approved', { name: 'Call +1-555-0100 now' }), false);
    assert.match(relay.context.buildEmail('approved', {}, APP_URL).body, /^Hello,/);
    assert.match(relay.context.buildEmail('admin_digest', { count: 3, newCount: 1 }, APP_URL).body, /3 access requests.*1 new/);
  });

  it('uses the same template list and priorities as the server', () => {
    const relay = loadRelay();
    const templates = JSON.parse(vm.runInContext(
      'JSON.stringify(Object.keys(TEMPLATES).map(function (k) { return [k, TEMPLATES[k].keys, TEMPLATES[k].priority]; }))',
      relay.context
    ));
    assert.deepEqual(templates.map(([k]) => k).sort(), Object.keys(MAIL_TEMPLATES).sort());
    for (const [name, keys, priority] of templates) {
      assert.deepEqual(keys, [...MAIL_TEMPLATES[name]], name);
      assert.equal(priority, PRIORITY_TEMPLATES.has(name), name);
    }
  });

  it('refuses a bad or missing signature', () => {
    const relay = loadRelay();
    const body = JSON.parse(signed(sendPayload()));
    const flipped = body.s.slice(0, -1) + (body.s.endsWith('0') ? '1' : '0');
    assert.deepEqual(relay.post(JSON.stringify({ p: body.p, s: flipped })), { ok: false, error: 'auth' });
    assert.deepEqual(relay.post(JSON.stringify({ p: body.p, s: body.s.toUpperCase() })), { ok: false, error: 'auth' });
    assert.deepEqual(relay.post(JSON.stringify({ p: body.p, s: '' })), { ok: false, error: 'auth' });
    assert.deepEqual(relay.post(signed(sendPayload(), 'another-secret-0123456789abcdefghijklmn')), { ok: false, error: 'auth' });
    // A payload changed after signing.
    const other = Buffer.from(JSON.stringify(sendPayload({ to: 'attacker@example.org' }))).toString('base64url');
    assert.deepEqual(relay.post(JSON.stringify({ p: other, s: body.s })), { ok: false, error: 'auth' });
    assert.equal(relay.state.sent.length, 0);
  });

  it('refuses requests outside the 5 minute window', () => {
    const relay = loadRelay();
    assert.deepEqual(relay.post(signed(sendPayload({ ts: NOW - 300001 }))), { ok: false, error: 'expired' });
    assert.deepEqual(relay.post(signed(sendPayload({ ts: NOW + 300001 }))), { ok: false, error: 'expired' });
    assert.deepEqual(relay.post(signed(sendPayload({ ts: String(NOW) }))), { ok: false, error: 'expired' });
    assert.equal(relay.post(signed(sendPayload({ ts: NOW - 299000 }))).ok, true);
  });

  it('refuses a replayed nonce', () => {
    const relay = loadRelay();
    const body = signed(sendPayload());
    assert.equal(relay.post(body).ok, true);
    assert.deepEqual(relay.post(body), { ok: false, error: 'replay' });
    assert.equal(relay.state.sent.length, 1);
    assert.deepEqual(relay.post(signed(sendPayload({ nonce: 'short' }))), { ok: false, error: 'bad_request' });
  });

  it('refuses unknown templates, bad recipients and bad data', () => {
    const relay = loadRelay();
    const cases = [
      [{ template: 'custom_html' }, 'bad_template'],
      [{ template: 'toString' }, 'bad_template'],
      [{ to: 'a@example.com, b@example.com' }, 'bad_recipient'],
      [{ to: 'Layla <layla@example.net>' }, 'bad_recipient'],
      [{ to: 'x'.repeat(250) + '@example.net' }, 'bad_recipient'],
      [{ data: { code: '481902', link: 'https://evil.example' } }, 'bad_data'],
      [{ data: {} }, 'bad_data'],
      [{ data: { code: '48190' } }, 'bad_data'],
      [{ data: { code: '48190a' } }, 'bad_data'],
      [{ data: { code: 481902 } }, 'bad_data'],
      [{ template: 'invited', data: { name: 'Layla\u202eevil' } }, 'bad_data'],
      [{ template: 'invited', data: { name: 'L'.repeat(61) } }, 'bad_data'],
      [{ template: 'invited', data: { name: 'Admin\u{e0041}\u{e0042}' } }, 'bad_data'],
      [{ template: 'invited', data: { name: '\u3164' } }, 'bad_data'],
      [{ template: 'invited', data: { name: 'Z' + '\u0336'.repeat(5) } }, 'bad_data'],
      [{ template: 'invited', data: { name: 'A\ud800' } }, 'bad_data'],
      [{ template: 'approved', data: { name: 'Layla' } }, 'bad_data'],
      [{ template: 'support_change', data: { templateName: 'Home', note: 'n'.repeat(201) } }, 'bad_data'],
      [{ template: 'admin_digest', data: { count: 1.5, newCount: 0 } }, 'bad_data'],
      [{ template: 'admin_digest', data: { count: 1001, newCount: 0 } }, 'bad_data'],
      [{ template: 'admin_digest', data: { count: -1, newCount: 0 } }, 'bad_data'],
      [{ subject: 'Hello' }, 'bad_request'],
      [{ v: 2 }, 'bad_request'],
      [{ action: 'delete' }, 'bad_request']
    ];
    for (const [extra, error] of cases) {
      assert.deepEqual(relay.post(signed(sendPayload(extra))), { ok: false, error }, JSON.stringify(extra));
    }
    assert.equal(relay.state.sent.length, 0);
  });

  it('keeps the daily reserve for priority templates', async () => {
    const relay = loadRelay({ remaining: 10 });
    const client = clientFor(relay);
    await assert.rejects(client.send('signin_code', 'layla@example.net', { code: '481902' }),
      (err) => err instanceof MailUnavailableError && err.reason === 'quota');
    await assert.rejects(client.send('approved', 'layla@example.net', {}),
      (err) => err instanceof MailUnavailableError && err.reason === 'quota');
    assert.deepEqual(await client.send('password_changed', 'layla@example.net', {}), { ok: true, remaining: 9 });
    assert.deepEqual(await client.send('admin_digest', 'admin@example.test', { count: 2, newCount: 1 }), { ok: true, remaining: 8 });
    relay.state.remaining = 0;
    await assert.rejects(client.send('account_locked', 'layla@example.net', {}),
      (err) => err instanceof MailUnavailableError && err.reason === 'quota');
    assert.equal(relay.state.sent.length, 2);
  });

  it('fails closed without its Script Properties', () => {
    assert.deepEqual(loadRelay({ props: { RELAY_SECRET: undefined } }).post(signed(sendPayload())), { ok: false, error: 'not_configured' });
    const noUrl = loadRelay({ props: { APP_URL: undefined } });
    assert.deepEqual(noUrl.post(signed(sendPayload())), { ok: false, error: 'not_configured' });
    const badUrl = loadRelay({ props: { APP_URL: 'javascript:alert(1)' } });
    assert.deepEqual(badUrl.post(signed(sendPayload())), { ok: false, error: 'not_configured' });
  });

  it('refuses a short or non-ASCII RELAY_SECRET even when the signature matches', () => {
    for (const weak of ['short-secret', 'x'.repeat(31), 'with space ' + 'x'.repeat(32), 'é'.repeat(40), 'x'.repeat(513)]) {
      const reply = loadRelay({ props: { RELAY_SECRET: weak } }).post(signed(sendPayload(), weak));
      assert.deepEqual(reply, { ok: false, error: 'not_configured' }, weak.length + ' chars');
    }
  });

  it('answers malformed requests without echoing them', () => {
    const relay = loadRelay();
    for (const body of ['', 'not json', '{"p":1}', '[]', JSON.stringify({ p: 'x'.repeat(9000), s: 'a'.repeat(64) })]) {
      const reply = relay.post(body);
      assert.equal(reply.ok, false);
      assert.ok(!JSON.stringify(reply).includes('not json'));
    }
    assert.deepEqual(JSON.parse(relay.context.doPost(undefined).getContent()), { ok: false, error: 'bad_request' });
    assert.deepEqual(JSON.parse(relay.context.doGet().getContent()), { ok: false });
  });

  it('compares in constant time over every character', () => {
    const { context } = loadRelay();
    assert.equal(context.constantTimeEqual('abcd', 'abcd'), true);
    assert.equal(context.constantTimeEqual('abcd', 'abce'), false);
    assert.equal(context.constantTimeEqual('abcd', 'abc'), false);
    assert.equal(context.constantTimeEqual('abc', 'abcd'), false);
    assert.equal(context.constantTimeEqual('abcd', null), false);
    assert.equal(context.escapeHtml('<a href="x">&\'</a>'), '&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;');
  });
});

describe('email language (Node client and Code.gs)', () => {
  const MAIL_TEXT_GS = readFileSync(new URL('../apps-script/MailText.gs', import.meta.url), 'utf8');
  // A stand-in Arabic table: only some texts, so the rest falls back to English.
  const ARABIC = 'var MAIL_TEXT = { ar: { "mail.signin.subject": "رمز الدخول", "mail.signin.intro": "رمزك هو:",' +
    ' "mail.digest.text#two": "طلبان ({newCount} جديد)", "mail.digest.text#other": "{count} طلبات" } };';

  it('sends English exactly as before, with or without MailText.gs', async () => {
    const plain = loadRelay();
    const withText = loadRelay({ mailText: MAIL_TEXT_GS });
    await clientFor(plain).send('signin_code', 'layla@example.net', { code: '481902' });
    await clientFor(withText).send('signin_code', 'layla@example.net', { code: '481902' }, 'en');
    assert.deepEqual(withText.state.sent[0], plain.state.sent[0]);
    assert.doesNotMatch(plain.state.sent[0].htmlBody, /dir=/);
  });

  it('leaves lang out for English and sends it for Arabic', async () => {
    const payloads = [];
    const relay = loadRelay({ mailText: ARABIC });
    const fetchImpl = async (url, init) => {
      payloads.push(JSON.parse(Buffer.from(JSON.parse(init.body).p, 'base64url').toString('utf8')));
      return new Response(relay.context.doPost({ postData: { contents: init.body } }).getContent(), { status: 200 });
    };
    const client = createRelayClient({ url: 'https://relay.example/exec', secret: SECRET, clock: createClock(NOW), fetchImpl });
    await client.send('signin_code', 'layla@example.net', { code: '111111' });
    await client.send('signin_code', 'layla@example.net', { code: '222222' }, 'ar');
    assert.equal('lang' in payloads[0], false);
    assert.equal(payloads[1].lang, 'ar');
    const msg = relay.state.sent[1];
    assert.equal(msg.subject, 'رمز الدخول');
    assert.match(msg.body, /^رمزك هو:/);
    // Missing text falls back to English with the same meaning.
    assert.match(msg.body, /It expires in 5 minutes\./);
    assert.match(msg.htmlBody, /^<div dir="rtl" lang="ar" style="[^"]*text-align:right;/);
    assert.match(msg.htmlBody, /<p dir="ltr" style="[^"]*">222222<\/p>/);
  });

  it('uses the Arabic plural forms and fills values as text', () => {
    const relay = loadRelay({ mailText: ARABIC });
    assert.match(relay.context.buildEmail('admin_digest', { count: 2, newCount: 1 }, APP_URL, 'ar').body, /^طلبان \(1 جديد\)/);
    assert.match(relay.context.buildEmail('admin_digest', { count: 7, newCount: 0 }, APP_URL, 'ar').body, /^7 طلبات/);
    const mail = relay.context.buildEmail('support_change', { templateName: '{note}<b>', note: 'x' }, APP_URL, 'ar');
    assert.match(mail.body, /"\{note\}<b>"/);
    assert.ok(mail.htmlBody.includes('&quot;{note}&lt;b&gt;&quot;'));
  });

  it('refuses an unknown language, and the client retries once in English', async () => {
    const relay = loadRelay();
    assert.deepEqual(relay.post(signed(sendPayload({ lang: 'fr' }))), { ok: false, error: 'bad_request' });
    assert.deepEqual(relay.post(signed(sendPayload({ lang: 7 }))), { ok: false, error: 'bad_request' });
    assert.deepEqual(relay.post(signed({ v: 1, ts: NOW, nonce: 'nonce_quota_lang_1', action: 'quota', lang: 'ar' })),
      { ok: false, error: 'bad_request' });
    let calls = 0;
    const fetchImpl = async (url, init) => {
      calls += 1;
      const payload = JSON.parse(Buffer.from(JSON.parse(init.body).p, 'base64url').toString('utf8'));
      // An older relay that does not know lang yet.
      if ('lang' in payload) return new Response(JSON.stringify({ ok: false, error: 'bad_request' }), { status: 200 });
      return new Response(JSON.stringify({ ok: true, remaining: 5 }), { status: 200 });
    };
    const client = createRelayClient({ url: 'https://relay.example/exec', secret: SECRET, clock: createClock(NOW), fetchImpl });
    assert.deepEqual(await client.send('password_changed', 'a@example.com', {}, 'ar'), { ok: true, remaining: 5 });
    assert.equal(calls, 2);
  });

  it('accepts only ar besides English; earlier codes are refused by the relay', () => {
    const relay = loadRelay({ mailText: MAIL_TEXT_GS });
    assert.deepEqual(Object.keys(relay.context.MAIL_LANGS), ['ar']);
    for (const lang of ['ar-AE', 'ar-EG', 'en', 'AR']) {
      assert.deepEqual(relay.post(signed(sendPayload({ lang }))), { ok: false, error: 'bad_request' }, lang);
    }
    assert.deepEqual(Object.keys(relay.context.MAIL_TEXT), ['ar']);
  });

  it('sends an earlier stored code (ar-AE, ar-EG) as ar, to the current and the previous relay', async () => {
    // The previous Code.gs also accepted ar-AE and ar-EG; ar works with both.
    const previous = 'var MAIL_LANGS = { en: true, ar: true, "ar-AE": true, "ar-EG": true };\n' + MAIL_TEXT_GS;
    for (const mailText of [MAIL_TEXT_GS, previous]) {
      const payloads = [];
      const relay = loadRelay({ mailText });
      const fetchImpl = async (url, init) => {
        payloads.push(JSON.parse(Buffer.from(JSON.parse(init.body).p, 'base64url').toString('utf8')));
        return new Response(relay.context.doPost({ postData: { contents: init.body } }).getContent(), { status: 200 });
      };
      const client = createRelayClient({ url: 'https://relay.example/exec', secret: SECRET, clock: createClock(NOW), fetchImpl });
      await client.send('password_changed', 'a@example.com', {}, 'ar-AE');
      await client.send('password_changed', 'a@example.com', {}, 'ar-EG');
      assert.deepEqual(payloads.map((p) => p.lang), ['ar', 'ar']);
      assert.equal(relay.state.sent.length, 2);
      for (const msg of relay.state.sent) assert.match(msg.htmlBody, /^<div dir="rtl" lang="ar"/);
    }
  });
});

describe('cheque reminder emails (Code.gs)', () => {
  const MAIL_TEXT_GS = readFileSync(new URL('../apps-script/MailText.gs', import.meta.url), 'utf8');
  const data = { chequeDate: '24-12-2026', beneficiary: 'Layla <b>Noor</b>', amount: '1,500.50', chequeNo: '000123', place: 'app' };

  it('builds the soon and tomorrow reminders with the details, the funds line and the records link', () => {
    const relay = loadRelay();
    const soon = relay.context.buildEmail('cheque_due_soon', { days: 5, ...data }, APP_URL);
    assert.equal(soon.subject, 'Reminder: a cheque you issued is due soon');
    assert.match(soon.body, /dated 24-12-2026, 5 days from today/);
    assert.match(soon.body, /Beneficiary: Layla <b>Noor<\/b>/);
    assert.match(soon.body, /Amount: AED 1,500\.50/);
    assert.match(soon.body, /Cheque number: 000123/);
    assert.match(soon.body, /sufficient funds/);
    assert.ok(soon.htmlBody.includes('Layla &lt;b&gt;Noor&lt;/b&gt;'));
    const hrefs = [...soon.htmlBody.matchAll(/href="([^"]*)"/g)].map((m) => m[1]);
    assert.deepEqual(hrefs, [APP_URL + '/app#cheques']);
    assert.ok(!soon.subject.includes('Layla'), 'subjects never carry request data');

    const tomorrow = relay.context.buildEmail('cheque_due_tomorrow', { ...data, chequeNo: '', place: 'ws' }, APP_URL);
    assert.equal(tomorrow.subject, 'Reminder: your cheque is due tomorrow');
    assert.match(tomorrow.body, /dated tomorrow, 24-12-2026/);
    assert.doesNotMatch(tomorrow.body, /Cheque number/);
    assert.deepEqual([...tomorrow.htmlBody.matchAll(/href="([^"]*)"/g)].map((m) => m[1]), [APP_URL + '/admin/workspace#cheques']);
    // The last reminder asks for the funds once and says it is the last one.
    assert.equal((tomorrow.body.match(/funds/g) || []).length, 1);
    assert.match(tomorrow.body, /last reminder for this cheque/);
    assert.doesNotMatch(tomorrow.body, /stop further reminders/);
    assert.match(soon.body, /stop further reminders/);
  });

  it('builds the sender changed notice as a priority email without request data', () => {
    const relay = loadRelay();
    const notice = relay.context.buildEmail('sender_changed', {}, APP_URL);
    assert.equal(notice.subject, 'Your fillmycheque emails now come from your own sender');
    assert.match(notice.body, /If this wasn't you/);
    assert.ok(PRIORITY_TEMPLATES.has('sender_changed'));
  });

  it('checks the reminder data like the server', () => {
    const relay = loadRelay();
    const ok = { days: 3, ...data };
    assert.equal(relay.context.validateData('cheque_due_soon', ok), true);
    for (const bad of [{ days: 1 }, { days: 11 }, { days: 2.5 }, { chequeDate: '2026-12-24' }, { amount: '1500.50' },
      { amount: '1,500.5' }, { chequeNo: 'no/1' }, { chequeNo: 'x'.repeat(21) }, { place: 'admin' },
      { beneficiary: 'x'.repeat(201) }, { beneficiary: 'a‮b' }]) {
      assert.equal(relay.context.validateData('cheque_due_soon', { ...ok, ...bad }), false, JSON.stringify(bad));
      assert.equal(isValidMail('cheque_due_soon', { ...ok, ...bad }), false, JSON.stringify(bad));
    }
    assert.equal(relay.context.validateData('cheque_due_tomorrow', data), true);
    assert.equal(relay.context.validateData('cheque_due_tomorrow', { days: 3, ...data }), false);
    assert.equal(isValidMail('cheque_due_soon', ok), true);
    assert.equal(isValidMail('cheque_due_tomorrow', data), true);
  });

  it('writes the Arabic reminder with the Arabic plural forms', () => {
    const relay = loadRelay({ mailText: MAIL_TEXT_GS });
    const two = relay.context.buildEmail('cheque_due_soon', { days: 2, ...data }, APP_URL, 'ar');
    assert.match(two.body, /يومين/);
    const five = relay.context.buildEmail('cheque_due_soon', { days: 5, ...data }, APP_URL, 'ar');
    assert.match(five.body, /5 أيام/);
    assert.match(five.htmlBody, /^<div dir="rtl" lang="ar"/);
    const tomorrow = relay.context.buildEmail('cheque_due_tomorrow', data, APP_URL, 'ar');
    assert.match(tomorrow.subject, /غدًا/);
  });

  it('keeps the quota reserve: reminders are not priority emails', async () => {
    const relay = loadRelay({ remaining: 10 });
    await assert.rejects(clientFor(relay).send('cheque_due_tomorrow', 'layla@example.net', data),
      (err) => err instanceof MailUnavailableError && err.reason === 'quota');
    assert.equal(PRIORITY_TEMPLATES.has('cheque_due_soon'), false);
    assert.equal(PRIORITY_TEMPLATES.has('cheque_due_tomorrow'), false);
  });

  it('an older relay without the templates refuses them with bad_template', async () => {
    const older = CODE_GS.replace(/  cheque_due_soon: \{[\s\S]*?\n  \},\n  cheque_due_tomorrow: \{[\s\S]*?\n  \}\n\};/, '};');
    assert.notEqual(older, CODE_GS);
    const relay = loadRelay({ code: older });
    await assert.rejects(clientFor(relay).send('cheque_due_tomorrow', 'layla@example.net', data),
      (err) => err instanceof MailUnavailableError && err.reason === 'bad_template');
    // Sign-in codes still work.
    assert.deepEqual(await clientFor(relay).send('signin_code', 'layla@example.net', { code: '123456' }), { ok: true, remaining: 99 });
  });
});
