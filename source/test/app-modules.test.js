/*
 * fillmycheque - tests for the main app helpers that run without a page, and privacy checks of the app code
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { activeKey, draftKey, forgetChequeDetails, LAST_INPUT_KEY, TOGGLES_KEY, userTag } from '../public/js/app/device-data.js';
import { isOwnPhoto } from '../public/js/app/photo-db.js';
import { fitDimensions, QUALITIES } from '../public/js/app/photos.js';
import { describeEdits, nudgeRangeText, r2, rangeText, samePositions, snapshot } from '../public/js/app/positions.js';
import { CUSTOM_WORDS_KEY } from '../public/js/app/words.js';
import { cleanName, freeName, originText, savedAgo } from '../public/js/app/templates.js';
import { validFields, validNudge, validTemplateName } from '../server/validate.js';

const APP_JS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'js', 'app');

function standard() {
  return {
    fields: {
      date: { x: 120, y: 26.1, pt: null },
      payee: { x: 18.5, y: 35.6, pt: null },
      words1: { x: 14.5, y: 45.6, pt: null },
      words2: { x: 3.5, y: 55.6, pt: null },
      figures: { x: 136.5, y: 54.4, pt: null }
    },
    nudge: { x: 0, y: 0 }
  };
}

describe('positions helpers', () => {
  it('rounds positions as they are saved and the server accepts them', () => {
    const m = standard();
    m.fields.date.x = 123.45 - 3.45; // as typed in the editor (shown value minus the scan offset)
    m.fields.words2.pt = 12;
    m.fields.figures.pt = '10.5';
    m.nudge.x = '1.234';
    const s = snapshot(m);
    assert.equal(s.fields.date.x, 120);
    assert.equal(s.fields.words2.pt, null);
    assert.equal(s.fields.figures.pt, 10.5);
    assert.equal(s.nudge.x, 1.23);
    assert.deepEqual(validFields(s.fields), s.fields);
    assert.deepEqual(validNudge(s.nudge), s.nudge);
    assert.equal(r2(0.1 + 0.2), 0.3);
  });

  it('compares and describes edits with the numbers shown on screen', () => {
    const a = standard();
    const b = standard();
    assert.equal(samePositions(a, b), true);
    assert.equal(describeEdits(a, b), '');
    b.fields.date.y = 25.6;
    b.fields.figures.pt = 11;
    b.nudge.x = 1;
    assert.equal(samePositions(a, b), false);
    assert.equal(describeEdits(a, b), 'Date Y 26.25 → 25.75; Amount size auto → 11; Shift X 0 → 1');
  });
});

describe('template helpers', () => {
  it('cleans names like the server', () => {
    for (const raw of ['  Home   Epson  ', 'Home – Epson V2', 'x'.repeat(60), '', ' ', 'x'.repeat(61), 'bad‮name', 'tab\u0007']) {
      assert.equal(cleanName(raw), validTemplateName(raw), JSON.stringify(raw));
    }
  });

  it('finds a free name and writes relative save times', () => {
    assert.equal(freeName('My cheque', []), 'My cheque');
    assert.equal(freeName('My cheque', [{ name: 'my cheque' }, { name: 'My cheque 2' }]), 'My cheque 3');
    const now = Date.parse('2026-12-07T12:00:00Z');
    assert.equal(savedAgo('2026-12-07T11:59:30Z', now), 'just now');
    assert.equal(savedAgo('2026-12-07T11:58:00Z', now), '2 min ago');
    assert.equal(savedAgo('2026-12-07T09:00:00Z', now), '3 h ago');
    assert.match(savedAgo('2026-12-02T09:00:00Z', now), /^on 2 Dec$/);
    assert.equal(savedAgo('nonsense', now), '');
  });

  it('labels admin changes as the design shows', () => {
    const at = new Date(2026, 11, 7, 10).toISOString();
    assert.equal(originText({ kind: 'added', at, note: 'Amount moved 2 mm left' }), '⚠ Added by admin · 7 Dec · “Amount moved 2 mm left”');
    assert.equal(originText({ kind: 'edited', at, note: null }), '⚠ Edited by admin · 7 Dec');
  });
});

describe('photo sizing', () => {
  it('limits the long edge to 1600 px and steps quality from 0.85 to 0.5', () => {
    assert.deepEqual(fitDimensions(4000, 3000), { width: 1600, height: 1200 });
    assert.deepEqual(fitDimensions(1200, 3000), { width: 640, height: 1600 });
    assert.deepEqual(fitDimensions(800, 400), { width: 800, height: 400 });
    assert.deepEqual(fitDimensions(0, 0), { width: 0, height: 0 });
    assert.equal(QUALITIES[0], 0.85);
    assert.equal(QUALITIES[QUALITIES.length - 1], 0.5);
  });
});

describe('cheque content never leaves the device', () => {
  const files = readdirSync(APP_JS).filter((f) => f.endsWith('.js'));

  it('API calls in the app code never send the date, beneficiary, amount or wording', () => {
    let calls = 0;
    for (const file of files) {
      const code = readFileSync(path.join(APP_JS, file), 'utf8');
      for (const m of code.matchAll(/\bapi\(\s*'(POST|PUT|PATCH|DELETE)'[^;]*;/g)) {
        calls++;
        assert.doesNotMatch(m[0], /payee|amount|inputs|wordsEdit|lastInput|customWords|\.value/i, file + ': ' + m[0]);
      }
      // Bodies are only template positions, names and photos; no other network calls exist.
      assert.doesNotMatch(code, /\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket/, file);
    }
    assert.ok(calls >= 8);
  });

  it('keeps the cheque details only under the device storage keys', () => {
    assert.equal(LAST_INPUT_KEY, 'fmc.lastInput.v1');
    assert.equal(TOGGLES_KEY, 'fmc.printToggles.v1');
    const main = readFileSync(path.join(APP_JS, 'main.js'), 'utf8');
    assert.match(main, /LAST_INPUT_KEY/);
    assert.match(main, /TOGGLES_KEY/);
  });
});

function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k)
  };
}

describe('device data on shared computers', () => {
  it('log out clears the cheque details and wording, and only those', () => {
    const store = memoryStorage({
      [LAST_INPUT_KEY]: '{"payee":"A. Person","amount":"1500"}',
      [CUSTOM_WORDS_KEY]: '{"amount":"1500","text":"One Thousand Five Hundred"}',
      [TOGGLES_KEY]: '{}'
    });
    forgetChequeDetails(store);
    assert.equal(store.getItem(LAST_INPUT_KEY), null);
    assert.equal(store.getItem(CUSTOM_WORDS_KEY), null);
    assert.equal(store.getItem(TOGGLES_KEY), '{}');
  });

  it('log out clears local data even when the server cannot be reached', () => {
    const main = readFileSync(path.join(APP_JS, 'main.js'), 'utf8');
    const logout = main.slice(main.indexOf('async function logout()'));
    const offlineBranch = logout.slice(logout.indexOf("err.error === 'offline'"), logout.indexOf('return;'));
    assert.match(offlineBranch, /forgetChequeDetails\(storage\)/);
    assert.match(offlineBranch, /clearForm\(\)/);
  });

  it('scopes device keys per account', () => {
    const a = userTag('k3J9_aZq0P-vS2xT7mW1Yb');
    const b = userTag('Q8eR4tY1uI0oP9aS7dF2gH');
    assert.match(a, /^[0-9a-f]{16}$/);
    assert.equal(a, userTag('k3J9_aZq0P-vS2xT7mW1Yb'));
    assert.notEqual(a, b);
    assert.equal(userTag(undefined), 'x');
    assert.notEqual(activeKey(a), activeKey(b));
    assert.notEqual(draftKey(a, 't1'), draftKey(b, 't1'));
    assert.equal(draftKey(a, 't1'), 'fmc.' + a + '.draft.t1');
    // The raw account id never appears in a key.
    assert.ok(!activeKey(a).includes('k3J9'));
  });

  it('ignores device photos that belong to another account', () => {
    const blob = new Blob(['x'], { type: 'image/jpeg' });
    assert.equal(isOwnPhoto({ blob, owner: 'aaaa' }, 'aaaa'), true);
    assert.equal(isOwnPhoto({ blob, owner: 'bbbb' }, 'aaaa'), false);
    assert.equal(isOwnPhoto({ blob }, 'aaaa'), false);
    assert.equal(isOwnPhoto({ blob: 'not a blob', owner: 'aaaa' }, 'aaaa'), false);
    assert.equal(isOwnPhoto(null, 'aaaa'), false);
  });

  it('never stores a downloaded account photo on the device', () => {
    const code = readFileSync(path.join(APP_JS, 'photos.js'), 'utf8');
    const setTemplate = code.slice(code.indexOf('async setTemplate('));
    assert.ok(setTemplate.includes("api('GET'"));
    assert.doesNotMatch(setTemplate, /putPhoto/);
  });
});

describe('position range messages', () => {
  it('uses the numbers shown on screen', () => {
    assert.match(rangeText('x'), /^Across \(X\) must be between -?\d+(\.\d+)? and \d+(\.\d+)? mm\.$/);
    assert.match(rangeText('y'), /^Down \(Y\) must be between /);
    assert.equal(nudgeRangeText(), 'The shift must be between -20 and 20 mm.');
  });
});

describe('app styles', () => {
  const css = readFileSync(path.join(APP_JS, '..', '..', 'css', 'app.css'), 'utf8');

  it('uses no text smaller than 12px', () => {
    for (const match of css.matchAll(/font-size:\s*(\d+(?:\.\d+)?)px/g)) {
      assert.ok(Number(match[1]) >= 12, 'font-size ' + match[0]);
    }
  });

  it('lines the two shift pairs up in a two-column grid', () => {
    assert.match(css, /\.nudge \{[^}]*display: grid;[^}]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/);
    const html = readFileSync(path.join(APP_JS, '..', '..', 'app.html'), 'utf8');
    const pairs = html.match(/<div class="nudge__pair">\s*<label[^>]*for="n[xy]"[^>]*>[^<]*<\/label>\s*<input[^>]*id="n[xy]"/g) || [];
    assert.equal(pairs.length, 2);
  });
});
