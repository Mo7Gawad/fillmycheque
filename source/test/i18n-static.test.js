/*
 * fillmycheque - static checks: no hard-coded English in page code or markup, and right-to-left markup
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { HTML_TEXT, LITERALS, SKIP_FILES } from './i18n-allow.js';
import { isCodeContext, looksLikeText, stringLiterals, unboundHtmlText } from './helpers/i18n-scan.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = path.join(ROOT, 'public');
const JS = path.join(PUBLIC, 'js');

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

const pages = readdirSync(PUBLIC).filter((f) => f.endsWith('.html'));
const read = (file) => readFileSync(file, 'utf8');

describe('no hard-coded English', () => {
  it('page code takes its text from the dictionaries', () => {
    const left = [];
    for (const file of walk(JS)) {
      const rel = path.relative(JS, file).split(path.sep).join('/');
      if (!file.endsWith('.js') || SKIP_FILES.some((re) => re.test(rel))) continue;
      const allowed = LITERALS[rel] || [];
      for (const lit of stringLiterals(read(file))) {
        if (!looksLikeText(lit.value) || isCodeContext(lit.before) || allowed.includes(lit.value)) continue;
        left.push(rel + ':' + lit.line + ' ' + JSON.stringify(lit.value));
      }
    }
    assert.deepEqual(left, []);
  });

  it('page markup is bound to the dictionaries', () => {
    const left = [];
    for (const page of pages) {
      for (const item of unboundHtmlText(read(path.join(PUBLIC, page)))) {
        if (!HTML_TEXT.includes(item.text)) left.push(page + ' ' + item.where + ' ' + JSON.stringify(item.text));
      }
    }
    assert.deepEqual(left, []);
  });

  it('the scanner finds text it should find', () => {
    assert.equal(looksLikeText('Save changes'), true);
    assert.equal(looksLikeText('Saved.'), true);
    assert.equal(looksLikeText('app.menu.print'), false);
    assert.equal(looksLikeText('btn btn-sm'), false);
    assert.deepEqual(unboundHtmlText('<!DOCTYPE html><p>Hello there</p><p data-i18n="x.y">Bound</p>').map((x) => x.text), ['Hello there']);
    assert.deepEqual(unboundHtmlText('<input placeholder="Your name">').map((x) => x.text), ['Your name']);
    assert.equal(unboundHtmlText('<input placeholder="Your name" data-i18n-attr="placeholder:a.b">').length, 0);
  });
});

describe('language markup on every page', () => {
  for (const page of pages) {
    it(page + ' has a language, a switcher and only bound titles', () => {
      const html = read(path.join(PUBLIC, page));
      // English in the markup; the script sets lang and dir before the page shows.
      assert.match(html, /<html lang="en">/);
      assert.match(html, /<title data-i18n="title\.[A-Za-z]+">/);
      assert.match(html, /data-lang-switch/);
      assert.match(html, /\/css\/base\.css/);
      // No inline script or style: the strict CSP stays as it is.
      assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/);
      assert.doesNotMatch(html, /\sstyle="/);
    });
  }

  it('codes, emails and passwords stay left to right', () => {
    for (const page of pages) {
      const html = read(path.join(PUBLIC, page));
      for (const m of html.matchAll(/<input\b[^>]*>/g)) {
        const tag = m[0];
        if (/\shidden[\s>]/.test(tag)) continue;
        if (/type="(email|password)"|autocomplete="one-time-code"|inputmode="numeric"/.test(tag)) {
          assert.match(tag, /\sdir="ltr"/, page + ': ' + tag);
        }
      }
    }
  });

  it('the cheque preview is never mirrored', () => {
    const app = read(path.join(PUBLIC, 'app.html'));
    assert.match(app, /<div class="preview" id="preview" dir="ltr">/);
    const base = read(path.join(PUBLIC, 'css', 'base.css'));
    assert.match(base, /\.preview,\s*#sheet,\s*#cheque \{\s*direction: ltr;\s*unicode-bidi: isolate;/);
  });

  it('the runtime sets lang and dir on <html>', () => {
    const src = read(path.join(JS, 'lib', 'i18n.js'));
    assert.match(src, /html\.setAttribute\('lang', current\)/);
    assert.match(src, /html\.setAttribute\('dir', isRtl\(current\) \? 'rtl' : 'ltr'\)/);
  });

  it('screen styles use logical sides, except the cheque and printed codes', () => {
    const KEEP = { 'app.css': /^(#cheque|\.cal)/, 'admin.css': /print-area/ };
    for (const name of ['base.css', 'auth.css', 'app.css', 'admin.css']) {
      const css = read(path.join(PUBLIC, 'css', name));
      for (const rule of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
        const selector = rule[1].trim().split('\n').pop().trim();
        if (KEEP[name] && KEEP[name].test(selector)) continue;
        // A left-to-right field inside a right-to-left page needs physical sides.
        if (/^\[dir="rtl"\] .*\.input\b/.test(selector)) continue;
        assert.doesNotMatch(rule[2], /(^|[\s;])(margin|padding|border)-(left|right)\b|(^|[\s;])(left|right):|text-align: (left|right)|float: (left|right)/,
          name + ' ' + selector);
      }
    }
  });
});
