/*
 * fillmycheque - Arabic input and wording: digits typed on Arabic keyboards, counted durations, safe email text
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { formatRecoveryTyping, normaliseRecoveryInput } from '../public/js/admin/codes.js';
import ar from '../public/js/i18n/ar.js';
import arAE from '../public/js/i18n/ar-AE.js';
import arEG from '../public/js/i18n/ar-EG.js';
import { formatDuration, formatMinutes } from '../public/js/lib/format.js';
import { bindAttr, useLang } from '../public/js/lib/i18n.js';
import { cleanNumberText } from '../public/js/lib/number-field.js';
import { parseOtpPaste } from '../public/js/lib/otp-input.js';
import { LIMITS } from '../public/js/shared/limits.js';
import { assertMailValue } from '../scripts/build-mail-text.js';

const PUBLIC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

after(() => useLang('en'));

describe('digits typed on an Arabic keyboard', () => {
  it('fill the code boxes and recovery codes like Western digits', () => {
    assert.equal(parseOtpPaste('٤٨١٩٠٢'), '481902');
    assert.equal(parseOtpPaste('رمزك هو ٤٨١ ٩٠٢'), '481902');
    assert.equal(formatRecoveryTyping('abcd٢٣٤٥'), 'ABCD-2345');
    assert.equal(normaliseRecoveryInput('ABCD-٢٣٤٥'), 'ABCD-2345');
  });

  it('give Western digits in number fields', () => {
    assert.equal(cleanNumberText('١٢٫٥'), '12.5');
    assert.equal(cleanNumberText('-۳'), '-3');
    assert.equal(cleanNumberText('12abc'), '12');
  });

  it('number fields are text fields, so the browser never shows its own digits', () => {
    for (const file of walk(PUBLIC).filter((f) => /\.(js|html)$/.test(f))) {
      const src = readFileSync(file, 'utf8');
      assert.doesNotMatch(src, /type="number"|type: 'number'/, path.relative(PUBLIC, file));
    }
  });
});

describe('durations are counted words', () => {
  it('keep the short English text', async () => {
    await useLang('en');
    assert.equal(formatMinutes(1), '1 min');
    assert.equal(formatMinutes(65), '1 h 5 min');
    assert.equal(formatMinutes(180), '3 h');
    assert.equal(formatDuration(45), '45 s');
  });

  it('agree with the number in Arabic and never use letter abbreviations', async () => {
    await useLang('ar');
    assert.equal(formatMinutes(3), '3 دقائق');
    assert.equal(formatMinutes(15), '15 دقيقة');
    assert.equal(formatMinutes(2), 'دقيقتين');
    assert.equal(formatMinutes(185), '3 ساعات و5 دقائق');
    assert.equal(formatDuration(7), '7 ثوانٍ');
    await useLang('ar-EG');
    assert.equal(formatMinutes(4), '4 دقايق');
    // "د" reads as dirham next to amounts in the UAE.
    await useLang('ar-AE');
    assert.equal(formatMinutes(15), '15 دقيقة');
    for (const key of ['fmt.dur.h#other', 'fmt.dur.min#other', 'fmt.dur.s#other']) assert.doesNotMatch(arAE[key], /\} [دسث]$/, key);
    await useLang('en');
  });

  it('the inactive-days number keeps the Arabic plural of 11 and more', () => {
    // ar writes "{days} يومًا", which is right only from 11 days.
    assert.ok(LIMITS.inactiveDays >= 11);
  });
});

describe('Arabic wording', () => {
  it('quotes names with « » (the authenticator entry name stays as it is)', () => {
    for (const [lang, dict] of Object.entries({ ar, 'ar-AE': arAE, 'ar-EG': arEG })) {
      for (const [key, value] of Object.entries(dict)) {
        const rest = value.replaceAll('“fillmycheque · admin”', '');
        assert.doesNotMatch(rest, /[“”‘’‹›"]/, lang + ' ' + key);
      }
    }
  });

  it('right-to-left arrows point back at the old value', () => {
    for (const dict of [ar, arAE, arEG]) assert.doesNotMatch(dict['detail.change'], /→/);
  });

  it('the confirm text quoted in the error is the checkbox text', () => {
    for (const dict of [ar, arAE, arEG]) assert.ok(dict['admin.err.confirmRequired'].includes(dict['admin.support.confirmOverwrite']));
  });
});

describe('text safety', () => {
  it('email texts with line breaks, control or bidi characters or < > are refused', () => {
    assert.doesNotThrow(() => assertMailValue('ar', 'mail.x.subject', 'رمز تسجيل الدخول إلى fillmycheque'));
    for (const bad of ['a\nBcc: x@example.net', 'a\r\nb', 'x‮y', 'x‏y', '<b>x</b>', 'x > y', 7]) {
      assert.throws(() => assertMailValue('ar', 'mail.x.subject', bad), /Unsafe email text/);
    }
  });

  it('only text attributes can be bound to a key', () => {
    const attrs = {};
    const el = { getAttribute: (n) => attrs[n] ?? null, setAttribute: (n, v) => { attrs[n] = String(v); }, removeAttribute: (n) => { delete attrs[n]; } };
    bindAttr(el, 'aria-label', 'common.save');
    bindAttr(el, 'title', 'common.save');
    assert.equal(attrs.title, 'Save');
    for (const bad of ['onclick', 'onClick', 'style', 'href', 'src']) assert.throws(() => bindAttr(el, bad, 'common.save'), /i18n_attr_not_allowed/);
  });
});
