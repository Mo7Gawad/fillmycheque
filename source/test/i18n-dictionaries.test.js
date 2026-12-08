/*
 * fillmycheque - dictionary checks: same keys, placeholders and plural forms in every language
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import en from '../public/js/i18n/en.js';
import ar from '../public/js/i18n/ar.js';
import arAE from '../public/js/i18n/ar-AE.js';
import arEG from '../public/js/i18n/ar-EG.js';
import { LANGS, PLURAL_CATEGORIES } from '../public/js/shared/langs.js';
import { stringLiterals } from './helpers/i18n-scan.js';
import { buildMailText } from '../scripts/build-mail-text.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DICTS = { en, ar, 'ar-AE': arAE, 'ar-EG': arEG };
const PLACEHOLDER_RE = /\{([A-Za-z][A-Za-z0-9]*)\}/g;

const placeholders = (text) => new Set([...text.matchAll(PLACEHOLDER_RE)].map((m) => m[1]));
const baseOf = (key) => key.split('#')[0];
const pluralBases = new Set(Object.keys(en).filter((k) => k.includes('#')).map(baseOf));

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

describe('dictionaries', () => {
  it('exist for every language and are frozen', () => {
    assert.deepEqual(Object.keys(DICTS).sort(), [...LANGS].sort());
    for (const dict of Object.values(DICTS)) assert.equal(Object.isFrozen(dict), true);
  });

  it('the Arabic dictionaries have the same keys', () => {
    const keys = Object.keys(ar).sort();
    assert.deepEqual(Object.keys(arAE).sort(), keys);
    assert.deepEqual(Object.keys(arEG).sort(), keys);
  });

  it('every English key is in every language, with all plural forms', () => {
    for (const lang of LANGS) {
      const dict = DICTS[lang];
      const missing = [];
      for (const key of Object.keys(en)) {
        if (key.includes('#')) continue;
        if (!(key in dict)) missing.push(key);
      }
      for (const base of pluralBases) {
        for (const cat of PLURAL_CATEGORIES[lang]) if (!(base + '#' + cat in dict)) missing.push(base + '#' + cat);
      }
      assert.deepEqual(missing, [], lang);
      // Nothing that English does not have.
      const extra = Object.keys(dict).filter((k) => !(k in en) && !pluralBases.has(baseOf(k)));
      assert.deepEqual(extra, [], lang);
    }
  });

  it('English plurals give one and other', () => {
    for (const base of pluralBases) {
      assert.equal(typeof en[base + '#one'], 'string', base);
      assert.equal(typeof en[base + '#other'], 'string', base);
    }
  });

  it('placeholders match English in every language', () => {
    for (const lang of LANGS) {
      for (const [key, value] of Object.entries(DICTS[lang])) {
        const base = baseOf(key);
        const source = pluralBases.has(base) ? en[base + '#other'] : en[key];
        const want = placeholders(source);
        const got = placeholders(value);
        // A plural form may leave the number out ("one day"); nothing else may be missing or added.
        if (pluralBases.has(base)) {
          want.delete('count');
          got.delete('count');
        }
        assert.deepEqual([...got].sort(), [...want].sort(), lang + ' ' + key);
      }
    }
  });

  it('values are plain text with Western digits', () => {
    for (const [lang, dict] of Object.entries(DICTS)) {
      for (const [key, value] of Object.entries(dict)) {
        assert.equal(typeof value, 'string', lang + ' ' + key);
        assert.notEqual(value.trim(), '', lang + ' ' + key);
        assert.doesNotMatch(value, /<\/?[a-z][^>]*>/i, lang + ' ' + key);
        assert.doesNotMatch(value, /[٠-٩۰-۹]/, lang + ' ' + key);
        assert.doesNotMatch(value, /\{\{|\}\}/, lang + ' ' + key);
      }
    }
  });

  it('every key the pages use exists in English', () => {
    const prefixes = new Set(Object.keys(en).map((k) => k.split('.')[0]));
    const keyRe = /^[a-z][a-zA-Z]*(\.[a-zA-Z0-9_-]+)+$/;
    const missing = [];
    const files = walk(path.join(ROOT, 'public')).filter((f) => /\.(js|html)$/.test(f) && !/[\\/]i18n[\\/]/.test(f));
    for (const file of files) {
      const src = readFileSync(file, 'utf8');
      // Quoted property names (audit action ids such as 'admin.signin') are not keys.
      const names = new Set([...src.matchAll(/'([a-z][\w.]*)'\s*:/g)].map((m) => m[1]));
      const values = file.endsWith('.js')
        ? stringLiterals(src).map((l) => l.value).filter((v) => !names.has(v))
        : [...src.matchAll(/data-i18n(?:-attr)?="([^"]+)"/g)].flatMap((m) => m[1].split(';').map((x) => x.slice(x.indexOf(':') + 1)));
      for (const value of values) {
        if (!keyRe.test(value) || !prefixes.has(value.split('.')[0])) continue;
        if (!(value in en) && !pluralBases.has(value)) missing.push(path.relative(ROOT, file) + ' ' + value);
      }
    }
    assert.deepEqual(missing, []);
  });
});

describe('email text', () => {
  it('Code.gs holds the English mail.* text exactly', () => {
    const sandbox = {};
    vm.createContext(sandbox);
    vm.runInContext(readFileSync(path.join(ROOT, 'apps-script', 'Code.gs'), 'utf8') + '\nthis.__en = MAIL_EN;', sandbox);
    const mailEn = Object.fromEntries(Object.entries(en).filter(([k]) => k.startsWith('mail.')));
    assert.deepEqual({ ...sandbox.__en }, mailEn);
  });

  it('MailText.gs is up to date with the dictionaries', async () => {
    const current = readFileSync(path.join(ROOT, 'apps-script', 'MailText.gs'), 'utf8');
    assert.equal(current, await buildMailText());
  });
});
