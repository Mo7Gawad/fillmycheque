/*
 * fillmycheque - language runtime: fallback to English, placeholders, plurals, language choice and email language
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import en from '../public/js/i18n/en.js';
import { formatNumber, getLang, splitTemplate, t, tParts, useLang } from '../public/js/lib/i18n.js';
import { bestMatch, isLang, isRtl, pluralCategory, toWesternDigits } from '../public/js/shared/langs.js';
import { pickedLang, requestLang } from '../server/http/cookies.js';
import { mailLang } from '../server/mail/lang.js';

after(() => useLang('en'));

describe('t()', () => {
  it('falls back to English for a key missing in the language', async () => {
    await useLang('ar', Object.freeze({ 'common.save': 'حفظ' }));
    assert.equal(getLang(), 'ar');
    assert.equal(t('common.save'), 'حفظ');
    assert.equal(t('common.tryAgain'), en['common.tryAgain']);
    await useLang('en');
  });

  it('never shows a raw key', async () => {
    const warn = console.warn;
    console.warn = () => {};
    try {
      assert.equal(t('no.such.key'), '');
      assert.equal(t('no.such.key', { n: 1 }), '');
    } finally {
      console.warn = warn;
    }
  });

  it('fills placeholders as plain text, once', async () => {
    await useLang('en', Object.freeze({ ...en, 'x.test': 'Hi {name}, {name}! {other}' }));
    assert.equal(t('x.test', { name: '<b>{other}</b>', other: 'B' }), 'Hi <b>{other}</b>, <b>{other}</b>! B');
    assert.equal(t('x.test', { name: { strong: 'Layla' }, other: { num: 1234.5 } }), 'Hi Layla, Layla! 1,234.5');
    assert.deepEqual(tParts('x.test', { name: { strong: 'L' }, other: 'z' }), ['Hi ', { strong: 'L' }, ', ', { strong: 'L' }, '! z']);
    await useLang('en', en);
  });

  it('picks plural forms, with the English form when the language has none', async () => {
    await useLang('en');
    assert.equal(t('fmt.words.days', { count: 1 }), en['fmt.words.days#one'].replace('{count}', '1'));
    assert.equal(t('fmt.words.days', { count: 3 }), en['fmt.words.days#other'].replace('{count}', '3'));
    await useLang('ar', Object.freeze({ 'fmt.words.days#two': 'يومان', 'fmt.words.days#other': '{count} يوم' }));
    assert.equal(t('fmt.words.days', { count: 2 }), 'يومان');
    assert.equal(t('fmt.words.days', { count: 5 }), '5 يوم');
    await useLang('en');
  });

  it('keeps Western digits in every language', async () => {
    await useLang('ar', Object.freeze({}));
    assert.equal(formatNumber(1234567.5), '1,234,567.5');
    await useLang('en');
    assert.equal(toWesternDigits('١٢٣٫٤٥ ۶۷'), '123.45 67');
  });

  it('splits templates into text and names', () => {
    assert.deepEqual(splitTemplate('a {b} c'), [{ text: 'a ' }, { name: 'b' }, { text: ' c' }]);
  });
});

describe('language choice', () => {
  it('matches browser languages in order, else English', () => {
    assert.equal(bestMatch(['fr-FR', 'ar-AE', 'en']), 'ar-AE');
    assert.equal(bestMatch(['ar-EG']), 'ar-EG');
    assert.equal(bestMatch(['ar-SA', 'en']), 'ar');
    assert.equal(bestMatch(['en-GB', 'ar']), 'en');
    assert.equal(bestMatch(['de']), 'en');
    assert.equal(bestMatch(undefined), 'en');
  });

  it('knows which languages read right to left', () => {
    assert.equal(isRtl('en'), false);
    for (const lang of ['ar', 'ar-AE', 'ar-EG']) assert.equal(isRtl(lang), true);
    assert.equal(isLang('ar-ae'), false);
    assert.equal(pluralCategory('ar', 11), 'many');
    assert.equal(pluralCategory('ar', 0), 'zero');
  });

  it('reads the picked language and Accept-Language on the server', () => {
    const req = (headers) => ({ headers });
    assert.equal(pickedLang(req({ cookie: 'fmc_lang=ar-EG; other=1' })), 'ar-EG');
    assert.equal(pickedLang(req({ cookie: 'fmc_lang=xx' })), null);
    assert.equal(requestLang(req({ cookie: 'fmc_lang=ar', 'accept-language': 'en' })), 'ar');
    assert.equal(requestLang(req({ 'accept-language': 'fr;q=0.9, ar-AE;q=0.8, en;q=0.5' })), 'ar-AE');
    assert.equal(requestLang(req({ 'accept-language': 'en;q=0.2, ar;q=0.9' })), 'ar');
    assert.equal(requestLang(req({})), null);
  });

  it('sends emails in the stored language unless the recipient asked from a page', () => {
    const ctx = { req: { headers: { cookie: 'fmc_lang=ar-AE' } } };
    // Anyone can trigger these: only the account's own language counts.
    assert.equal(mailLang(ctx, null), 'en');
    assert.equal(mailLang(ctx, 'ar-EG'), 'ar-EG');
    // The signed-in person asked for it from a page in Emirati Arabic.
    assert.equal(mailLang(ctx, 'en', { self: true }), 'ar-AE');
    assert.equal(mailLang({ req: { headers: {} } }, 'ar', { self: true }), 'ar');
    assert.equal(mailLang({ req: { headers: {} } }, 'bogus'), 'en');
  });
});
