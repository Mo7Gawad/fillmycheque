/*
 * fillmycheque - tests for the browser helpers that run without a DOM, and static page checks
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { waitLabel } from '../public/js/lib/countdown.js';
import { durationWords, formatCountdown, formatDate, formatDuration, formatIn, maskEmail } from '../public/js/lib/format.js';
import { parseOtpPaste } from '../public/js/lib/otp-input.js';
import { passwordState, ruleText } from '../public/js/lib/password-field.js';
import { parseHash } from '../public/js/lib/router-hash.js';
import { describeError, errorText, toggleIdRef } from '../public/js/lib/status.js';
import { charCount, looksLikeEmail, looksLikeName } from '../public/js/lib/validate.js';
import { maskEmail as serverMaskEmail } from '../server/validate.js';

const PUBLIC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');

function filesUnder(dir, re, out = []) {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) filesUnder(full, re, out);
    else if (re.test(name)) out.push(full);
  }
  return out;
}

describe('format', () => {
  it('formats countdowns as m:ss', () => {
    assert.equal(formatCountdown(252), '4:12');
    assert.equal(formatCountdown(48), '0:48');
    assert.equal(formatCountdown(300), '5:00');
    assert.equal(formatCountdown(0), '0:00');
    assert.equal(formatCountdown(-5), '0:00');
    assert.equal(formatCountdown(4.2), '0:05');
    assert.equal(formatCountdown(4500), '75:00');
  });

  it('formats durations and relative waits', () => {
    assert.equal(formatDuration(45), '45 s');
    assert.equal(formatDuration(720), '12 min');
    assert.equal(formatDuration(721), '13 min');
    assert.equal(formatDuration(3600), '1 h');
    assert.equal(formatDuration(3900), '1 h 5 min');
    assert.equal(formatIn(720), 'in 12 min');
  });

  it('writes durations in words', () => {
    assert.equal(durationWords(900), '15 minutes');
    assert.equal(durationWords(60), '1 minute');
    assert.equal(durationWords(2), 'less than a minute');
    assert.equal(durationWords(7200), '2 hours');
    assert.equal(durationWords(3660), '1 hour 1 minute');
  });

  it('formats short dates', () => {
    const now = new Date(2026, 11, 7, 12);
    assert.equal(formatDate(new Date(2026, 11, 7, 9), now), '7 Dec');
    assert.equal(formatDate(new Date(2025, 0, 31, 9), now), '31 Jan 2025');
    assert.equal(formatDate('not a date', now), '');
  });

  it('masks emails like the server', () => {
    assert.equal(maskEmail('ahmed@example.com'), 'a•••@example.com');
    assert.equal(maskEmail('x@y.io'), 'x•••@y.io');
    assert.equal(maskEmail('nobody'), '•••');
    for (const email of ['ahmed@example.com', 'layla.noor@example.net', 'z@a.bc']) {
      assert.equal(maskEmail(email), serverMaskEmail(email));
    }
  });

  it('labels waits on buttons', () => {
    assert.equal(waitLabel(872), 'in 14:32');
    assert.equal(waitLabel(3900), 'in 1 h 5 min');
  });
});

describe('code paste parsing', () => {
  it('accepts a plain or spaced code', () => {
    assert.equal(parseOtpPaste('481902'), '481902');
    assert.equal(parseOtpPaste('481 902'), '481902');
    assert.equal(parseOtpPaste(' 481-902 '), '481902');
    assert.equal(parseOtpPaste('481 902'), '481902');
  });

  it('finds a code inside text', () => {
    assert.equal(parseOtpPaste('Your code is 481902.'), '481902');
    assert.equal(parseOtpPaste('Code: 481 902 (expires in 5 minutes)'), '481902');
  });

  it('keeps partial digits and refuses text without a code', () => {
    assert.equal(parseOtpPaste('48'), '48');
    assert.equal(parseOtpPaste('12345678'), '123456');
    assert.equal(parseOtpPaste('hello'), '');
    assert.equal(parseOtpPaste(''), '');
    assert.equal(parseOtpPaste(null), '');
  });
});

describe('password checklist', () => {
  it('reports the rules live with the shared policy', () => {
    const empty = passwordState('', 'ahmed@example.com');
    assert.equal(empty.empty, true);
    assert.equal(empty.ok, false);

    const named = passwordState('ahmed2026!!', 'ahmed@example.com');
    assert.equal(named.length, 11);
    assert.equal(named.rules.length, true);
    assert.equal(named.rules.noEmailName, false);
    assert.equal(named.ok, false);
    assert.equal(named.label, 'Weak');

    const common = passwordState('password123!', 'layla@example.net');
    assert.equal(common.rules.notCommon, false);

    const good = passwordState('blue-kettle-river-9', 'ahmed@example.com');
    assert.equal(good.ok, true);
    assert.equal(good.length, 19);
    assert.ok(good.strength >= 3);
  });

  it('words each rule', () => {
    assert.equal(ruleText('length', true, 19), 'At least 10 characters (19)');
    assert.equal(ruleText('notCommon', true, 0), 'Not a common password');
    assert.equal(ruleText('noEmailName', true, 0), "Doesn't contain your email name");
    assert.equal(ruleText('noEmailName', false, 0), 'Contains your email name');
  });
});

describe('error messages', () => {
  it('uses the design wording', () => {
    assert.equal(errorText({ error: 'bad_credentials' }), 'Email or password is wrong.');
    assert.equal(errorText({ error: 'bad_code', triesLeft: 3 }), "That code didn't work. 3 tries left for this code.");
    assert.equal(errorText({ error: 'bad_code', triesLeft: 1 }), "That code didn't work. 1 try left for this code.");
    assert.equal(errorText({ error: 'code_cancelled' }, { flow: 'signin' }),
      'This code is cancelled after too many tries. Sign in again to get a new one.');
    assert.equal(errorText({ error: 'code_expired' }), 'This code has expired. Codes last 5 minutes.');
    assert.equal(errorText({ error: 'paused', retryAfter: 900 }), 'Too many wrong attempts. Sign-in is paused for 15 minutes.');
    assert.equal(errorText({ error: 'locked', retryAfter: 3480 }),
      'Sign-in is locked for 58 min after too many wrong attempts. We emailed you a warning.'
      + " Wasn't you? The email explains how to change your password.");
    assert.equal(errorText({ error: 'too_many_codes', retryAfter: 720 }), 'Too many codes requested. Try again in 12 min.');
    assert.equal(errorText({ error: 'mail_unavailable' }), "We couldn't send the email right now. Try again in a few minutes.");
    assert.equal(errorText({ error: 'signed_out' }),
      "You've been signed out. Sign in again to save templates. What you typed is still here.");
  });

  it('gives every code a kind and words, with a safe default', () => {
    for (const code of ['bad_credentials', 'bad_code', 'code_cancelled', 'code_expired', 'paused', 'locked', 'too_many_codes',
      'resend_wait', 'mail_unavailable', 'rate_limited', 'offline', 'service_paused', 'server_error', 'flow_expired',
      'weak_password', 'invalid_input', 'something_new']) {
      const d = describeError({ error: code, retryAfter: 60 });
      assert.ok(['ok', 'warn', 'error', 'info', 'neutral'].includes(d.kind), code);
      assert.ok(errorText({ error: code, retryAfter: 60 }).length > 10, code);
    }
    assert.equal(describeError('code_expired').kind, 'warn');
    assert.equal(errorText({ error: 'invalid_input', field: 'email' }), 'Enter a valid email address.');
    assert.match(errorText({ error: 'code_cancelled' }, { flow: 'reset' }), /Send a new code/);
  });

  it('does not talk about sign-in on the setup and reset pages', () => {
    for (const flow of ['setup', 'reset']) {
      assert.equal(errorText({ error: 'paused', retryAfter: 900 }, { flow }), 'Too many wrong attempts. Try again in 15 minutes.');
      assert.equal(errorText({ error: 'locked', retryAfter: 3600 }, { flow }),
        'Your account is locked for 1 h after too many wrong attempts. We emailed you a warning.'
        + " Wasn't you? The email explains how to change your password.");
    }
    assert.match(errorText({ error: 'paused', retryAfter: 900 }, { flow: 'signin' }), /Sign-in is paused/);
  });

  it('keeps other ids when linking a field to its error message', () => {
    assert.equal(toggleIdRef('pw-rules pw-strength', 'pw-status-msg', true), 'pw-rules pw-strength pw-status-msg');
    assert.equal(toggleIdRef('pw-rules pw-status-msg', 'pw-status-msg', true), 'pw-rules pw-status-msg');
    assert.equal(toggleIdRef('pw-rules pw-status-msg', 'pw-status-msg', false), 'pw-rules');
    assert.equal(toggleIdRef(null, 'x', false), '');
  });
});

describe('input checks and hash views', () => {
  it('checks emails and names like the server', () => {
    assert.equal(looksLikeEmail('ahmed@example.com'), true);
    assert.equal(looksLikeEmail(' ahmed@example.com '), true);
    assert.equal(looksLikeEmail('ahmed@example'), false);
    assert.equal(looksLikeEmail('a b@example.com'), false);
    assert.equal(looksLikeName('Layla Noor'), true);
    assert.equal(looksLikeName('   '), false);
    assert.equal(looksLikeName('x'.repeat(61)), false);
    assert.equal(charCount('café'), 4);
  });

  it('reads view names from the hash', () => {
    assert.deepEqual(parseHash('#profile'), { name: 'profile', param: '' });
    assert.deepEqual(parseHash('#/support/u_1'), { name: 'support', param: 'u_1' });
    assert.deepEqual(parseHash(''), { name: '', param: '' });
    assert.deepEqual(parseHash('#support/a%20b'), { name: 'support', param: 'a b' });
  });

  it('survives a malformed escape in the hash instead of throwing', () => {
    assert.deepEqual(parseHash('#support/%E0%A4%A'), { name: 'support', param: '' });
    assert.deepEqual(parseHash('#support/%'), { name: 'support', param: '' });
    assert.deepEqual(parseHash('#profile/%ZZ'), { name: 'profile', param: '' });
  });
});

describe('static pages', () => {
  const pages = filesUnder(PUBLIC, /\.html$/);
  const scripts = filesUnder(path.join(PUBLIC, 'js'), /\.js$/);
  const styles = filesUnder(path.join(PUBLIC, 'css'), /\.css$/);

  it('have no inline scripts, handlers or style attributes', () => {
    assert.ok(pages.length >= 5);
    for (const file of pages) {
      const html = readFileSync(file, 'utf8');
      for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
        assert.match(m[1], /\bsrc=/, path.basename(file) + ': inline script');
        assert.equal(m[2].trim(), '', path.basename(file) + ': script body');
      }
      assert.doesNotMatch(html, /\son[a-z]+\s*=/i, path.basename(file) + ': inline handler');
      assert.doesNotMatch(html, /\sstyle\s*=/i, path.basename(file) + ': style attribute');
      assert.doesNotMatch(html, /<style\b/i, path.basename(file) + ': style element');
      assert.doesNotMatch(html, /javascript:/i, path.basename(file));
    }
  });

  it('never use innerHTML or similar in page code', () => {
    for (const file of scripts) {
      const code = readFileSync(file, 'utf8');
      assert.doesNotMatch(code, /\.(innerHTML|outerHTML)\s*=|insertAdjacentHTML|document\.write|\beval\(|new Function\(/,
        path.relative(PUBLIC, file));
      assert.doesNotMatch(code, /setAttribute\(\s*['"]style['"]/, path.relative(PUBLIC, file));
    }
  });

  it('user pages never link to the admin page', () => {
    for (const name of ['index.html', 'request.html', 'setup.html', 'reset.html', '404.html']) {
      const html = readFileSync(path.join(PUBLIC, name), 'utf8');
      assert.doesNotMatch(html, /href\s*=\s*["']\/admin/i, name);
    }
    for (const name of ['signin.js', 'request.js', 'setup.js', 'reset.js', 'password-flow.js']) {
      const code = readFileSync(path.join(PUBLIC, 'js', 'pages', name), 'utf8');
      assert.doesNotMatch(code, /['"]\/admin/, name);
    }
  });

  it('every page, script and stylesheet carries the copyright header', () => {
    for (const file of [...pages, ...scripts, ...styles]) {
      const head = readFileSync(file, 'utf8').slice(0, 400);
      assert.match(head, /fillmycheque - /, path.relative(PUBLIC, file));
      assert.match(head, /Copyright \(c\) 2026 Mohamed Abdelgawwad\. All rights reserved\./, path.relative(PUBLIC, file));
    }
  });

  it('pages declare language, viewport, title, icon and module scripts', () => {
    for (const name of ['index.html', 'request.html', 'setup.html', 'reset.html']) {
      const html = readFileSync(path.join(PUBLIC, name), 'utf8');
      assert.match(html, /^<!DOCTYPE html>/, name);
      assert.match(html, /<html lang="en">/, name);
      assert.match(html, /<meta name="viewport"/, name);
      assert.match(html, /<title data-i18n="title\.[a-zA-Z]+">[^<]+fillmycheque<\/title>/, name);
      assert.match(html, /<link rel="icon" href="\/assets\/icon\.svg"/, name);
      assert.match(html, /<link rel="stylesheet" href="\/css\/base\.css">/, name);
      assert.match(html, /<link rel="stylesheet" href="\/css\/auth\.css">/, name);
      assert.match(html, /<script type="module" src="\/js\/pages\/[a-z-]+\.js"><\/script>/, name);
    }
  });

  it('every input has a label', () => {
    for (const name of ['index.html', 'request.html', 'setup.html', 'reset.html']) {
      const html = readFileSync(path.join(PUBLIC, name), 'utf8');
      for (const m of html.matchAll(/<(input|textarea)\b([^>]*)>/gi)) {
        if (/\shidden\b/.test(m[2])) continue;
        const id = /\sid="([^"]+)"/.exec(m[2]);
        assert.ok(id, name + ': input without id');
        assert.match(html, new RegExp('<label[^>]*for="' + id[1] + '"'), name + ': no label for ' + id[1]);
      }
    }
  });
});
