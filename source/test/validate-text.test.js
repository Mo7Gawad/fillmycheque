/*
 * fillmycheque - tests for text and photo validation (invisible characters, badge look-alikes, JPEG structure)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isWellFormedJpeg, validBase64Jpeg, validName, validNote, validTemplateName } from '../server/validate.js';
import { api } from './helpers/auth.js';
import { fakeJpeg, setupUser } from './helpers/templates.js';

const BLANKS = [
  '\u3164', // Hangul filler
  '\u2800\u2800', // Braille blank
  '\u00ad', // soft hyphen alone
  '\uffa0', // halfwidth Hangul filler
  '\u115f\u1160',
  '\u17b4',
  '\u034f'
];

describe('names and notes refuse invisible or blank text', () => {
  it('refuses names that show as nothing', () => {
    for (const name of BLANKS) assert.equal(validName(name), null, JSON.stringify(name));
    for (const name of BLANKS) assert.equal(validTemplateName(name), null, JSON.stringify(name));
  });

  it('refuses tag characters, variation selectors and Mongolian selectors', () => {
    assert.equal(validName('Admin\u{E0041}\u{E0042}'), null);
    assert.equal(validName('Admin\ufe0f'), null);
    assert.equal(validName('Admin\u180e'), null);
    assert.equal(validName('Ad\u061cmin'), null);
    assert.equal(validNote('note \u{E0020}', 140), null);
  });

  it('refuses lone surrogates and long runs of combining marks', () => {
    assert.equal(validName('A\ud800'), null);
    assert.equal(validName('\udc00B'), null);
    assert.equal(validName('Z' + '\u0336'.repeat(59)), null);
    assert.equal(validName('Z' + '\u0336'.repeat(4)), null);
    // A couple of marks, as in real names, are fine.
    assert.equal(validName('Zoe\u0301'), 'Zo\u00e9');
  });

  it('keeps ordinary names in any script, emoji included', () => {
    for (const name of ['Layla Noor', '\u0644\u064a\u0644\u0649', '\u674e\u534e', 'Jos\u00e9 \u00c5berg', 'Home \u{1F3E0}', 'Book 2']) {
      assert.ok(validName(name), name);
      assert.ok(validTemplateName(name), name);
    }
  });

  it('needs a letter or digit in names, but not in notes', () => {
    assert.equal(validName('...'), null);
    assert.equal(validTemplateName('\u{1F3E0}'), null);
    assert.equal(validNote('?', 140), '?');
  });

  it('PATCH /api/me refuses a blank-looking name', async () => {
    const t = await setupUser();
    for (const name of ['\u3164', 'Admin\u{E0041}', '\u2800\u2800']) {
      const res = await api(t.app, 'PATCH', '/api/me', { name }, t.jar);
      assert.equal(res.status, 400, JSON.stringify(name));
      assert.equal(res.json.error, 'invalid_input');
    }
  });
});

describe('template names cannot imitate the admin badge', () => {
  it('refuses names starting with a warning sign', () => {
    assert.equal(validTemplateName('\u26a0 Added by admin \u00b7 7 Dec \u00b7 \u201ctrust me\u201d'), null);
    assert.equal(validTemplateName('\u26a0\ufe0f Added by admin'), null);
    assert.equal(validTemplateName('\u203c Home'), null);
    assert.equal(validTemplateName('Home \u26a0'), 'Home \u26a0');
  });

  it('POST /api/templates answers 400 for a badge look-alike', async () => {
    const t = await setupUser();
    const res = await api(t.app, 'POST', '/api/templates', {
      name: '\u26a0 Added by admin \u00b7 7 Dec',
      fields: {
        date: { x: 150, y: 10, pt: null }, payee: { x: 20, y: 25, pt: null }, words1: { x: 20, y: 35, pt: null },
        words2: { x: 20, y: 45, pt: null }, figures: { x: 150, y: 45, pt: null }
      },
      nudge: { x: 0, y: 0 }
    }, t.jar);
    assert.equal(res.status, 400);
    assert.equal(res.json.error, 'invalid_input');
  });
});

describe('photo structure check', () => {
  it('accepts a structurally valid JPEG', () => {
    assert.ok(isWellFormedJpeg(fakeJpeg(64)));
    assert.ok(validBase64Jpeg(fakeJpeg(2048).toString('base64')));
  });

  it('refuses an HTML page wrapped in JPEG start and end markers', () => {
    const polyglot = '/9j/4DxodG1sPjxzY3JpcHQ+YWxlcnQoZG9jdW1lbnQuZG9tYWluKTwvc2NyaXB0PjwvaHRtbD7/2Q==';
    assert.equal(validBase64Jpeg(polyglot), null);
  });

  it('refuses broken structures', () => {
    const good = fakeJpeg(64);
    // No frame header before the scan.
    const noFrame = Buffer.concat([good.subarray(0, 6), good.subarray(19)]);
    assert.equal(isWellFormedJpeg(noFrame), false);
    // Bytes after the end marker.
    assert.equal(isWellFormedJpeg(Buffer.concat([good, Buffer.from([0x00])])), false);
    // A segment length running past the end.
    const longSeg = Buffer.from(good);
    longSeg[4] = 0xff;
    assert.equal(isWellFormedJpeg(longSeg), false);
    // No scan at all.
    assert.equal(isWellFormedJpeg(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x02, 0xff, 0xd9])), false);
  });

  it('PUT /api/templates/:id/photo answers 400 for the polyglot', async () => {
    const t = await setupUser();
    const tpl = (await api(t.app, 'POST', '/api/templates', {
      name: 'Home',
      fields: {
        date: { x: 150, y: 10, pt: null }, payee: { x: 20, y: 25, pt: null }, words1: { x: 20, y: 35, pt: null },
        words2: { x: 20, y: 45, pt: null }, figures: { x: 150, y: 45, pt: null }
      },
      nudge: { x: 0, y: 0 }
    }, t.jar)).json.template;
    const bad = await api(t.app, 'PUT', '/api/templates/' + tpl.id + '/photo',
      { data: '/9j/4DxodG1sPjxzY3JpcHQ+YWxlcnQoZG9jdW1lbnQuZG9tYWluKTwvc2NyaXB0PjwvaHRtbD7/2Q==' }, t.jar);
    assert.equal(bad.status, 400);
    const ok = await api(t.app, 'PUT', '/api/templates/' + tpl.id + '/photo', { data: fakeJpeg(256).toString('base64') }, t.jar);
    assert.equal(ok.status, 200);
  });
});
