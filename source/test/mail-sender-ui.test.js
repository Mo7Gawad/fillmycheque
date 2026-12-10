/*
 * fillmycheque - tests for the pure helpers of the email sender panel and its placement in the pages
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import en from '../public/js/i18n/en.js';
import ar from '../public/js/i18n/ar.js';
import {
  FAIL_REASONS, SCRIPT_CREATE_URL, WIZARD_STEPS, failureHelpKey, looksLikeRelayUrl, resumeStep, senderErrorParts, senderSummary
} from '../public/js/lib/mail-sender.js';
import { errorText } from '../public/js/lib/status.js';
import { SENDER_FAIL_REASONS } from '../server/mail/user-mail.js';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const URL_OK = 'https://script.google.com/macros/s/AKfycbz' + 'x'.repeat(40) + '/exec';

describe('email sender panel helpers', () => {
  it('resumes the guide where the server says the set-up stands', () => {
    assert.equal(WIZARD_STEPS, 6);
    assert.equal(resumeStep(null), 1);
    assert.equal(resumeStep({ setup: null }), 1);
    assert.equal(resumeStep({ setup: { step: 'url' } }), 5);
    assert.equal(resumeStep({ setup: { step: 'test' } }), 6);
    assert.equal(resumeStep({ setup: { step: 'verify' } }), 6);
  });

  it('has fixed help text for every failure reason the server reports, in both languages', () => {
    assert.deepEqual([...FAIL_REASONS], [...SENDER_FAIL_REASONS]);
    for (const reason of FAIL_REASONS) {
      assert.ok(en[failureHelpKey(reason)], reason);
      assert.ok(ar[failureHelpKey(reason)], reason);
    }
    assert.equal(failureHelpKey('<script>'), 'sender.fail.refused');
  });

  it('checks the URL form like the server', () => {
    assert.equal(looksLikeRelayUrl(URL_OK), true);
    assert.equal(looksLikeRelayUrl(' ' + URL_OK + ' '), true);
    assert.equal(looksLikeRelayUrl(URL_OK + '?a=1'), false);
    assert.equal(looksLikeRelayUrl('http://script.google.com/macros/s/' + 'x'.repeat(30) + '/exec'), false);
    assert.equal(SCRIPT_CREATE_URL.startsWith('https://script.google.com/'), true);
  });

  it('words the status and the set-up errors', () => {
    assert.equal(senderSummary(null).key, 'sender.status.default');
    assert.equal(senderSummary({ mode: 'own', own: { since: null } }).key, 'sender.status.own');
    assert.equal(senderSummary({ mode: 'own', own: { since: '2026-12-07T08:00:00Z' } }).key, 'sender.status.ownSince');
    assert.equal(senderErrorParts({ error: 'sender_test_failed', reason: 'auth' }).kind, 'error');
    assert.equal(senderErrorParts({ error: 'too_many_tests', retryAfter: 60 }).kind, 'warn');
    assert.equal(senderErrorParts({ error: 'bad_code', triesLeft: 2 }).kind, 'error');
    assert.equal(senderErrorParts({ error: 'server_error' }), null);
    assert.notEqual(errorText({ error: 'own_mail_failed' }), errorText({ error: 'server_error' }));
  });
});

describe('email sender placement', () => {
  it('is on the user profile, the admin user view and the admin profile', () => {
    assert.match(read('public/js/app/profile.js'), /createMailSenderPanel\([\s\S]*?base: '\/api\/me\/mail-sender'/);
    assert.match(read('public/js/admin/sender.js'), /'\/api\/admin\/users\/' \+ encodeURIComponent\(uid\) \+ '\/mail-sender'/);
    assert.match(read('public/js/admin/profile.js'), /'\/api\/admin\/me\/mail-sender'/);
    assert.match(read('public/admin.html'), /id="view-sender"/);
    assert.match(read('public/js/admin/users.js'), /admin\.users\.senderMenu/);
  });

  it('opens Google in a new tab without an opener or referrer, and never uses innerHTML', () => {
    const src = read('public/js/lib/mail-sender.js');
    assert.match(src, /target: '_blank', rel: 'noopener noreferrer'/);
    assert.equal(/innerHTML|outerHTML|insertAdjacentHTML/.test(src), false);
  });

  it('shows step messages next to the controls: a wrong URL, the test send and the secret', () => {
    const src = read('public/js/lib/mail-sender.js');
    // The URL check shows a visible message (role=alert through showStatus) and links it to the field.
    assert.match(src, /const msg = showStatus\(where, 'error', t\('sender\.s6\.badUrl'\)\);\s*markFieldError\(input, msg\);/);
    assert.match(src, /stepStatus\('url'\)/);
    assert.match(src, /onClick: \(\) => sendTest\(testStatus\)/);
    assert.match(src, /request\('POST', base \+ '\/test', \{\}\), where\)/);
    assert.match(src, /request\('POST', base \+ '\/secret', payload\), where\)/);
  });

  it('asks the user for the current password before a secret; the admin consoles use their step-up', () => {
    assert.match(read('public/js/app/profile.js'), /base: '\/api\/me\/mail-sender',\s*owner: 'self',\s*askPassword: true/);
    assert.match(read('public/js/lib/mail-sender.js'), /autocomplete: 'current-password'/);
    assert.equal(/askPassword/.test(read('public/js/admin/sender.js') + read('public/js/admin/profile.js')), false);
    const parts = senderErrorParts({ error: 'bad_password' });
    assert.equal(parts.kind, 'error');
  });

  it('the admin console keeps the profile (and its sender panel) on a language change', () => {
    assert.match(read('public/js/admin/main.js'), /LANG_KEEPS_VIEW = new Set\(\['support', 'sender', 'profile'\]\)/);
  });

  it('the set-up and reset pages say what to do when no code arrives', () => {
    for (const page of ['public/setup.html', 'public/reset.html']) assert.match(read(page), /data-i18n="auth.code.noCode"/);
  });
});
