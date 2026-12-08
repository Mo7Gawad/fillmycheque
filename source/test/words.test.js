/*
 * fillmycheque - tests: amount to words matches the offline tool (V1)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CUSTOM_WORDS_KEY, amountKey, amountWords, createWordsEditor, customActive, effectiveWords, parseAmount, toWords, under1000 } from '../public/js/app/words.js';
import { runV1 } from './fixtures/v1-engine.js';

const v1 = runV1({ ctx: { font: '', measureText: () => ({ width: 0 }) } });

const EXPECTED = {
  '0.01': 'One Fils Only',
  1: 'One Dirham Only',
  2: 'Two Dirhams Only',
  11: 'Eleven Dirhams Only',
  20: 'Twenty Dirhams Only',
  21: 'Twenty-One Dirhams Only',
  100: 'One Hundred Dirhams Only',
  101: 'One Hundred and One Dirhams Only',
  1000: 'One Thousand Dirhams Only',
  1001: 'One Thousand and One Dirhams Only',
  '1500.50': 'One Thousand Five Hundred Dirhams and Fifty Fils Only',
  1000000: 'One Million Dirhams Only',
  '1234567.89': 'One Million Two Hundred and Thirty-Four Thousand Five Hundred and Sixty-Seven Dirhams and Eighty-Nine Fils Only'
};

describe('amount in words', () => {
  it('matches the expected wording and V1 for each sample amount', () => {
    for (const [amount, words] of Object.entries(EXPECTED)) {
      const a = parseAmount(String(amount));
      assert.ok(a, amount);
      assert.equal(amountWords(a), words, amount);
      assert.equal(amountWords(a), v1.amountWords(String(amount)), amount + ' vs V1');
    }
  });

  it('matches V1 over a wide range of amounts', () => {
    const samples = ['0.5', '0.99', '7', '19', '99', '110', '999', '1010', '12000', '100000', '1000001', '20000000.20',
      '999999999.99', '1000000000', '4294967295.01', '1,500', '  42.1  '];
    for (let n = 1; n < 2500; n += 7) samples.push(String(n) + '.' + String(n % 100).padStart(2, '0'));
    for (const s of samples) {
      const a = parseAmount(s);
      assert.equal(a ? amountWords(a) : null, v1.amountWords(s), s);
    }
  });

  it('reads amounts like V1', () => {
    assert.deepEqual(parseAmount('1,500.5'), { dh: 1500, fils: 50 });
    assert.deepEqual(parseAmount('0.05'), { dh: 0, fils: 5 });
    assert.equal(parseAmount('0'), null);
    assert.equal(parseAmount('0.00'), null);
    assert.equal(parseAmount('1.234'), null);
    assert.equal(parseAmount('-5'), null);
    assert.equal(parseAmount('1e3'), null);
    assert.equal(parseAmount(''), null);
    assert.equal(parseAmount(undefined), null);
  });

  it('has the V1 helpers', () => {
    assert.equal(under1000(0), '');
    assert.equal(under1000(305), 'Three Hundred and Five');
    assert.equal(toWords(0), 'Zero');
    assert.equal(toWords(2000050), 'Two Million and Fifty');
  });
});

describe('edited wording', () => {
  const custom = { amount: '1500.50', text: 'Fifteen Hundred Dirhams and Fifty Fils Only' };

  it('applies only while the amount is unchanged', () => {
    assert.equal(amountKey(' 1,500.50 '), '1500.50');
    assert.equal(customActive(custom, '1,500.50'), true);
    assert.equal(customActive(custom, '1500.5'), false);
    assert.equal(customActive(custom, ''), false);
    assert.equal(customActive(null, '1500.50'), false);
    assert.equal(effectiveWords(custom, '1500.50', parseAmount('1500.50')), custom.text);
    assert.equal(effectiveWords(custom, '1500.5', parseAmount('1500.5')), 'One Thousand Five Hundred Dirhams and Fifty Fils Only');
  });
});

describe('edited wording and the language of the words', () => {
  const english = { amount: '1500.50', text: 'Fifteen Hundred Dirhams and Fifty Fils Only' };
  const arabic = { amount: '1500.50', text: 'فقط ألف وخمسمائة درهم ونصف لا غير', lang: 'ar' };
  const a = parseAmount('1500.50');

  it('applies only in the language it was written for (none saved means English)', () => {
    assert.equal(customActive(english, '1500.50', 'en'), true);
    assert.equal(customActive(english, '1500.50', 'ar'), false);
    assert.equal(customActive(arabic, '1500.50', 'ar'), true);
    assert.equal(customActive(arabic, '1500.50', 'ar-AE'), true);
    assert.equal(customActive(arabic, '1500.50', 'en'), false);
    assert.equal(customActive(arabic, '1500.50'), false);
    assert.equal(effectiveWords(english, '1500.50', a, 'ar'), 'فقط ألف وخمسمائة درهم وخمسون فلساً لا غير');
    assert.equal(effectiveWords(arabic, '1500.50', a, 'en'), 'One Thousand Five Hundred Dirhams and Fifty Fils Only');
    assert.equal(effectiveWords(arabic, '1500.50', a, 'ar'), arabic.text);
  });

  // Just enough of the page for the editor.
  function fakeEditor(lang, saved) {
    const el = (extra = {}) => {
      const listeners = {};
      return {
        value: '', checked: false, hidden: false, disabled: false, className: '', textContent: '', lang: '', dir: '',
        classList: { toggle() {} },
        addEventListener(type, fn) {
          (listeners[type] ||= []).push(fn);
        },
        fire(type, event = {}) {
          for (const fn of listeners[type] || []) fn({ preventDefault() {}, ...event });
        },
        focus() {},
        ...extra
      };
    };
    const store = new Map(saved ? [[CUSTOM_WORDS_KEY, JSON.stringify(saved)]] : []);
    const storage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
    const page = { lang, changes: 0 };
    const els = {
      amountInput: el({ value: '1500.50' }), tick: el(), box: el(), input: el(), ok: el(), note: el(),
      onChange: () => {
        page.changes += 1;
      },
      storage,
      getLang: () => page.lang
    };
    return { editor: createWordsEditor(els), els, store, page };
  }

  it('keeps an Arabic wording for the same amount and language, with right-to-left input', () => {
    const { editor, els } = fakeEditor('ar', arabic);
    assert.equal(els.tick.checked, true);
    assert.equal(editor.words(a), arabic.text);
    editor.sync();
    assert.equal(els.input.value, arabic.text);
    assert.equal(els.input.dir, 'rtl');
    assert.equal(els.input.lang, 'ar');
    assert.equal(editor.lang(), 'ar');
  });

  it('keeps an English wording saved before languages (no lang) in English', () => {
    const { editor, els } = fakeEditor('en', english);
    assert.equal(els.tick.checked, true);
    assert.equal(editor.words(a), english.text);
    editor.sync();
    assert.equal(els.input.dir, 'ltr');
  });

  it('keeps a saved wording of the other language on load without printing it', () => {
    const { editor, els, store, page } = fakeEditor('ar', english);
    assert.equal(els.tick.checked, false);
    assert.equal(store.has(CUSTOM_WORDS_KEY), true);
    assert.equal(editor.words(a), 'فقط ألف وخمسمائة درهم وخمسون فلساً لا غير');
    // The account language (applied after start) is English: the wording comes back.
    page.lang = 'en';
    editor.langChanged();
    assert.equal(els.tick.checked, true);
    assert.equal(editor.words(a), english.text);
    assert.equal(els.input.value, english.text);
  });

  it('drops a saved wording for another amount on load', () => {
    const { els, store } = fakeEditor('en', { ...english, amount: '99' });
    assert.equal(els.tick.checked, false);
    assert.equal(store.has(CUSTOM_WORDS_KEY), false);
  });

  it('saves the language with an applied wording and keeps it across language changes', () => {
    const { editor, els, store, page } = fakeEditor('ar');
    els.tick.checked = true;
    els.tick.fire('change');
    assert.equal(els.input.value, 'فقط ألف وخمسمائة درهم وخمسون فلساً لا غير');
    els.input.value = arabic.text;
    els.ok.fire('click');
    assert.deepEqual(JSON.parse(store.get(CUSTOM_WORDS_KEY)), { amount: '1500.50', text: arabic.text, lang: 'ar' });
    assert.equal(editor.isActive(), true);
    assert.equal(editor.words(a), arabic.text);
    // The page switches to English: the Arabic wording is never printed in English.
    const changes = page.changes;
    page.lang = 'en';
    editor.langChanged();
    assert.equal(store.has(CUSTOM_WORDS_KEY), true);
    assert.equal(page.changes, changes + 1);
    assert.equal(editor.isActive(), false);
    assert.equal(editor.words(a), 'One Thousand Five Hundred Dirhams and Fifty Fils Only');
    assert.equal(els.input.value, 'One Thousand Five Hundred Dirhams and Fifty Fils Only');
    assert.equal(els.input.dir, 'ltr');
    assert.equal(els.note.textContent,
      'Language changed – the automatic words of this language are used. Your edited wording is kept and comes back in its own language.');
    // Back to Arabic: the edited wording applies again.
    page.lang = 'ar';
    editor.langChanged();
    assert.equal(editor.isActive(), true);
    assert.equal(editor.words(a), arabic.text);
    assert.equal(els.input.value, arabic.text);
    assert.equal(els.input.dir, 'rtl');
  });

  it('keeps unsaved typing when the language changes', () => {
    const { editor, els, store, page } = fakeEditor('en');
    els.tick.checked = true;
    els.tick.fire('change');
    els.input.value = 'Fifteen Hundred and Half';
    els.input.fire('input');
    page.lang = 'ar';
    editor.langChanged();
    assert.equal(els.input.value, 'Fifteen Hundred and Half');
    assert.equal(els.input.dir, 'rtl');
    assert.equal(els.ok.disabled, false);
    assert.equal(els.note.textContent, 'Language changed – your unsaved text is kept. Click ✓ to apply it, or untick to use the automatic words.');
    assert.equal(store.has(CUSTOM_WORDS_KEY), false);
    // Without typing, the box follows the new language.
    els.tick.fire('change');
    page.lang = 'en';
    editor.langChanged();
    assert.equal(els.input.value, 'One Thousand Five Hundred Dirhams and Fifty Fils Only');
  });

  it('applying the automatic Arabic words keeps nothing', () => {
    const { editor, els, store } = fakeEditor('ar');
    els.tick.checked = true;
    els.tick.fire('change');
    els.input.value = 'فقط ألف وخمسمائة درهم وخمسون فلساً لا غير ';
    els.ok.fire('click');
    assert.equal(store.has(CUSTOM_WORDS_KEY), false);
    assert.equal(editor.isActive(), false);
  });
});
