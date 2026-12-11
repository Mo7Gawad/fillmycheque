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
import { endpointsFor, isWorkspace, paths } from '../public/js/app/endpoints.js';
import { isOwnPhoto } from '../public/js/app/photo-db.js';
import { fitDimensions, QUALITIES } from '../public/js/app/photos.js';
import {
  cmShort, cmText, describeEdits, nudgeRangeText, r2, rangeText, samePositions, shownCm, snapshot, storedFromCm
} from '../public/js/app/positions.js';
import { CUSTOM_WORDS_KEY } from '../public/js/app/words.js';
import {
  DRAFT_LAYOUT, cleanName, freeName, originText, savedAgo, standardLayout, upgradeDraft, validDraft
} from '../public/js/app/templates.js';
import { LAYOUT_VERSION } from '../public/js/lib/api.js';
import { LEGACY_SHIFT, STANDARD_CHEQUE, enbdFields } from '../public/js/shared/cheque-geometry.js';
import { leftText, sessionFrom, sessionStatus } from '../public/js/app/workspace.js';
import { LIMITS } from '../public/js/shared/limits.js';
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
    assert.equal(describeEdits(a, b), 'Date Y 2.63 cm → 2.58 cm; Amount size auto → 11; Shift X 0.00 cm → 0.10 cm');
  });
});

describe('positions helpers: centimetres', () => {
  it('shows stored mm as cm with two decimals, measured from the cheque edges', () => {
    assert.equal(cmText(123.95), '12.40');
    assert.equal(cmText(-0.04), '0.00');
    assert.equal(cmText(-3.05), '-0.31');
    assert.equal(shownCm('x', 120), '12.35');
    assert.equal(shownCm('y', 26.1), '2.63');
    assert.equal(shownCm('w', 52), '5.20');
    assert.equal(cmShort(25), '2.5');
    assert.equal(cmShort(210), '21');
    assert.equal(cmShort(0.5), '0.05');
  });

  it('reads typed cm back to stored mm, refusing junk and values out of range', () => {
    assert.ok(Math.abs(storedFromCm('x', '12.35') - 120.05) < 1e-9);
    assert.ok(Math.abs(storedFromCm('y', '٢٫٦٣') - 26.15) < 1e-9);
    assert.equal(storedFromCm('w', '5.2'), 52);
    assert.equal(storedFromCm('w', '0.4'), null);
    assert.equal(storedFromCm('w', '21.01'), null);
    assert.equal(storedFromCm('x', 'abc'), null);
    assert.equal(storedFromCm('x', ''), null);
    assert.equal(storedFromCm('y', String((LIMITS.fieldYMax + 0.15 + 0.1) / 10)), null);
  });

  it('never re-rounds an untouched stored value: only a typed value changes the model', () => {
    // 123.95 mm is shown as 12.40 cm; the model keeps 123.95 until the user types.
    const m = standard();
    m.fields.date.x = 123.95 - 3.45;
    m.fields.payee.w = 143.96;
    m.nudge.y = 0.37;
    const shown = { x: shownCm('x', m.fields.date.x), w: shownCm('w', m.fields.payee.w), ny: cmText(m.nudge.y) };
    assert.deepEqual(shown, { x: '12.40', w: '14.40', ny: '0.04' });
    const s = snapshot(m);
    assert.equal(s.fields.date.x, 120.5);
    assert.equal(s.fields.payee.w, 143.96);
    assert.equal(s.nudge.y, 0.37);
    // Typing the shown value back would change it: that is why only input events write.
    assert.notEqual(r2(storedFromCm('w', shown.w)), s.fields.payee.w);
  });

  it('describes width and shift edits in cm, with 0.001 cm when 0.01 cm looks the same', () => {
    const a = standard();
    const b = structuredClone(a);
    b.fields.words2.w = 100;
    assert.equal(describeEdits(a, b), 'Words 2 Width 11.30 cm → 10.00 cm');
    const c = structuredClone(a);
    c.fields.date.y = 26.14;
    assert.equal(describeEdits(a, c), 'Date Y 2.625 cm → 2.629 cm');
    const d = structuredClone(a);
    d.nudge.y = -3.05;
    assert.equal(describeEdits(a, d), 'Shift Y 0.00 cm → -0.31 cm');
  });
});

describe('positions helpers: widths', () => {
  it('keeps widths in the snapshot (V1 width when missing) and compares them', () => {
    const a = standard();
    const s = snapshot(a);
    assert.equal(s.fields.date.w, 52);
    assert.equal(s.fields.words2.w, 113);
    const b = structuredClone(a);
    b.fields.payee.w = 120.004;
    assert.equal(snapshot(b).fields.payee.w, 120);
    assert.equal(samePositions(a, b), false);
    b.fields.payee.w = 144;
    assert.equal(samePositions(a, b), true);
    assert.deepEqual(validFields(snapshot(b).fields), snapshot(b).fields);
  });
});

describe('template drafts and the standard layout', () => {
  const template = { fields: enbdFields(), nudge: { x: 3.55, y: 0.1 } };

  it('adds the legacy shift once to a draft made before cheque setup and fills its widths', () => {
    const old = { fields: standard().fields, nudge: { x: 0.5, y: -0.25 }, baseRev: 4, at: '2026-12-01T10:00:00.000Z' };
    old.fields.date.x = 121;
    assert.equal(validDraft(old), true);
    const up = upgradeDraft(old, { ...template, fields: { ...template.fields, payee: { ...template.fields.payee, w: 130 } } });
    assert.equal(up.lv, DRAFT_LAYOUT);
    assert.deepEqual(up.nudge, { x: 0.5 + LEGACY_SHIFT.x, y: 0.1 });
    assert.equal(up.fields.date.x, 121);
    assert.equal(up.fields.date.w, 52);
    assert.equal(up.fields.payee.w, 130);
    assert.equal(up.baseRev, 4);
    // An upgraded (or current) draft is left alone: the shift is never added twice.
    assert.equal(upgradeDraft(up, template), up);
    const current = { lv: 2, fields: enbdFields(), nudge: { x: 1, y: 1 }, baseRev: 2 };
    assert.equal(upgradeDraft(current, template), current);
    // A draft equal to the normalised template after the upgrade is not restored.
    const same = upgradeDraft({ fields: standard().fields, nudge: { x: 0.5, y: -0.25 }, baseRev: 4 }, template);
    assert.equal(samePositions(same, { fields: template.fields, nudge: { x: 3.55, y: 0.1 } }), true);
  });

  it('accepts only finite widths in drafts', () => {
    const d = { lv: 2, fields: enbdFields(), nudge: { x: 0, y: 0 }, baseRev: 1 };
    assert.equal(validDraft(d), true);
    d.fields.date.w = 'wide';
    assert.equal(validDraft(d), false);
    d.fields.date.w = Number.NaN;
    assert.equal(validDraft(d), false);
    assert.equal(validDraft({ ...d, baseRev: 1.5 }), false);
  });

  it('uses the Emirates NBD cheque at the Middle with no shift as the standard layout', () => {
    const layout = standardLayout();
    assert.deepEqual(layout.cheque, { ...STANDARD_CHEQUE });
    assert.deepEqual(layout.fields, enbdFields());
    assert.deepEqual(layout.nudge, { x: 0, y: 0 });
    assert.equal(layout.ready, false);
    assert.notEqual(standardLayout().fields, layout.fields);
  });

  it('sends the layout version with every request', () => {
    assert.equal(LAYOUT_VERSION, '2');
    const code = readFileSync(path.join(APP_JS, '..', 'lib', 'api.js'), 'utf8');
    assert.match(code, /'X-Layout': LAYOUT_VERSION/);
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

describe('cheque content stays on the device unless saved as a record', () => {
  const files = readdirSync(APP_JS).filter((f) => f.endsWith('.js'));

  it('only the record dialog sends cheque details, and only after "Save record"', () => {
    const code = readFileSync(path.join(APP_JS, 'record-prompt.js'), 'utf8');
    const writes = [...code.matchAll(/\bapi\(\s*'(POST|PUT|PATCH|DELETE)'[^;]*;/g)].map((m) => m[0]);
    assert.deepEqual(writes, ["api('POST', paths.cheques(), body);"]);
    // The POST is reached only from the dialog's submit (the "Save record" button).
    assert.match(code, /async onSubmit\(ui\)[\s\S]*await saveRecord\(built\.body\)/);
    assert.equal((code.match(/saveRecord\(/g) || []).length, 2, 'defined once and called once');
    // No other file creates records.
    for (const file of files.filter((f) => f !== 'record-prompt.js')) {
      assert.doesNotMatch(readFileSync(path.join(APP_JS, file), 'utf8'), /api\(\s*'POST',\s*paths\.cheques/, file);
    }
  });

  it('other API calls in the app code never send the date, beneficiary, amount or wording', () => {
    let calls = 0;
    for (const file of files) {
      const code = readFileSync(path.join(APP_JS, file), 'utf8');
      if (file === 'record-prompt.js') {
        assert.doesNotMatch(code, /\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket/, file);
        continue;
      }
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
    assert.match(rangeText('x'), /^Across \(X\) must be between -?\d+(\.\d+)? and \d+(\.\d+)? cm\.$/);
    assert.match(rangeText('y'), /^Down \(Y\) must be between /);
    // Shown in cm: the stored range plus the scan offset, divided by 10.
    // Rounded inward to 0.01 cm, so both ends are accepted.
    assert.equal(rangeText('x'), 'Across (X) must be between ' + cmShort(Math.ceil((LIMITS.fieldXMin + 3.45) * 10) / 10) +
      ' and ' + cmShort(Math.floor((LIMITS.fieldXMax + 3.45) * 10) / 10) + ' cm.');
    assert.equal(rangeText('w'), 'The width must be between 0.5 and 21 cm.');
    assert.equal(nudgeRangeText(), 'The shift must be between -2.5 and 2.5 cm.');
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

describe('admin workspace page', () => {
  const html = readFileSync(path.join(APP_JS, '..', '..', 'app.html'), 'utf8');

  it('maps the API paths for a user and for the admin workspace', () => {
    const user = endpointsFor('/app');
    assert.equal(user.isWorkspace, false);
    assert.equal(user.me, '/api/me');
    assert.equal(user.logout, '/api/auth/logout');
    assert.equal(user.home, '/');
    assert.equal(user.templates(), '/api/templates');
    assert.equal(user.templates('abc'), '/api/templates/abc');
    assert.equal(user.templates('abc', 'photo'), '/api/templates/abc/photo');
    const ws = endpointsFor('/admin/workspace');
    assert.equal(ws.isWorkspace, true);
    assert.equal(ws.me, '/api/admin/workspace/me');
    assert.equal(ws.logout, '/api/admin/logout');
    assert.equal(ws.home, '/admin');
    assert.equal(ws.templates(), '/api/admin/workspace/templates');
    assert.equal(ws.templates('abc', 'photo'), '/api/admin/workspace/templates/abc/photo');
    // Only the exact page path opens the workspace.
    assert.equal(endpointsFor('/admin/workspace/x').isWorkspace, false);
    assert.equal(endpointsFor('/admin').isWorkspace, false);
    // Outside a browser the user's paths are used.
    assert.equal(isWorkspace, false);
    assert.equal(paths.me, '/api/me');
  });

  it('keeps the user page free of admin workspace code and links', () => {
    assert.doesNotMatch(html, /\/admin|workspace/i);
    const main = readFileSync(path.join(APP_JS, 'main.js'), 'utf8');
    // The workspace module is loaded only on the workspace page.
    assert.doesNotMatch(main, /^import[^;]*workspace\.js/m);
    assert.match(main, /import\('\.\/workspace\.js'\)/);
    // The user items are gone at once, and the banner matches the console's "My cheques".
    assert.match(main, /if \(isWorkspace\) \{\s+document\.body\.classList\.add\('is-workspace'\)/);
    const ws = readFileSync(path.join(APP_JS, 'workspace.js'), 'utf8');
    assert.match(ws, /My cheques \(admin workspace\)/);
    // The idle warning never takes the focus away from the cheque form.
    assert.doesNotMatch(ws, /stayBtn\.focus\(/);
    for (const file of ['main.js', 'templates.js', 'photos.js']) {
      const code = readFileSync(path.join(APP_JS, file), 'utf8');
      assert.doesNotMatch(code, /'\/api\/(templates|me)/, file + ' builds API paths with endpoints.js');
    }
  });

  it('times the admin session like the console', () => {
    assert.equal(leftText(30 * 1000), 'under a minute');
    assert.equal(leftText(8 * 60000), '8 min');
    assert.equal(leftText(192 * 60000), '3 h 12 min');
    const start = Date.UTC(2026, 11, 8, 9, 0, 0);
    // The server clock is 2 s ahead of this browser.
    const s = sessionFrom({
      sessionEndsAt: new Date(start + 2000 + 4 * 3600000).toISOString(),
      idleEndsAt: new Date(start + 2000 + LIMITS.adminIdleTtl).toISOString()
    }, start);
    assert.equal(s.offset, 2000);
    assert.deepEqual(sessionStatus(s, start + 60000), { over: false, line: 'Session ends in 3 h 59 min', warn: '', offerStay: false });
    const idle = sessionStatus(s, start + 26 * 60000);
    assert.equal(idle.offerStay, true);
    assert.match(idle.warn, /signed out in 4 min/);
    assert.equal(sessionStatus(s, start + 30 * 60000).over, true);
    s.lastActivity = start + 4 * 3600000 - 3 * 60000;
    const end = sessionStatus(s, start + 4 * 3600000 - 2 * 60000);
    assert.equal(end.offerStay, false);
    assert.match(end.warn, /4-hour limit/);
    assert.equal(sessionStatus(s, start + 4 * 3600000 + 2000).over, true);
  });
});
