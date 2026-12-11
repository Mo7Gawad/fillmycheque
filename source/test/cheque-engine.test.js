/*
 * fillmycheque - tests: the online cheque layout matches the offline tool (V1) to 0.01 mm
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  CHEQUE_ON_PAGE_X, CHEQUE_ON_PAGE_Y, CROSSES, DEFAULT_FIELDS, PT, PT_MM, SCAN_DX, SCAN_DY,
  computeLayout, createMeasure, crossesFor, ddmmyyyy, figures, fitPt, splitTwoLines, validPt
} from '../public/js/app/cheque.js';
import { runV1 } from './fixtures/v1-engine.js';

/**
 * A deterministic stand-in for the browser canvas: widths come from
 * character classes and the size in the font string, roughly like bold Arial.
 */
function fakeCtx() {
  return {
    font: '',
    measureText(t) {
      const m = /700 ([\d.]+)pt Arial/.exec(this.font);
      const pt = m ? parseFloat(m[1]) : 11;
      let em = 0;
      for (const ch of t) {
        if (ch === ' ') em += 0.28;
        else if (/[A-Z]/.test(ch)) em += 0.72;
        else if (/[a-z]/.test(ch)) em += 0.56;
        else if (/[0-9]/.test(ch)) em += 0.556;
        else em += 0.33;
      }
      return { width: em * pt * 96 / 72 };
    }
  };
}

function mm(value) {
  assert.match(value, /mm$/);
  return parseFloat(value);
}

function compare(env, label) {
  const v1 = runV1({ ...env, ctx: fakeCtx() });
  const custom = env.customWords || null;
  const layout = computeLayout({
    sample: !!env.sample,
    fields: env.fields || DEFAULT_FIELDS,
    nudge: env.nudge || { x: 0, y: 0 },
    values: { date: env.date || '', payee: env.payee || '', amount: env.amount || '' },
    toggles: { date: env.printDate !== false, payee: env.printPayee !== false, amount: env.printAmount !== false },
    editing: !!env.unlocked,
    wordsFor: (a) => {
      const key = (env.amount || '').replace(/,/g, '').trim();
      return custom && custom.amount === key ? custom.text : v1.amountWords(key);
    },
    measure: createMeasure(fakeCtx())
  });
  assert.equal(layout.items.length, v1.items.length, label + ': number of texts');
  layout.items.forEach((item, i) => {
    const ref = v1.items[i];
    const where = label + ' / ' + ref.field;
    assert.equal(item.field, ref.field, where);
    assert.equal(item.text, ref.text, where + ' text');
    assert.equal(item.pt, ref.pt, where + ' size');
    assert.ok(Math.abs(item.leftMm - mm(ref.left)) < 0.01, where + ' left ' + item.leftMm + ' vs ' + ref.left);
    assert.ok(Math.abs(item.topMm - mm(ref.top)) < 0.01, where + ' top ' + item.topMm + ' vs ' + ref.top);
    assert.equal(item.ghost, ref.className.includes('ghost'), where + ' ghost');
  });
  assert.equal(layout.crosses.length, v1.crosses.length, label + ': crosses');
  layout.crosses.forEach((c, i) => {
    assert.equal(c.x - 4, mm(v1.crosses[i].left));
    assert.equal(c.y - 4, mm(v1.crosses[i].top));
  });
  assert.deepEqual(layout.usedPt, v1.usedPt, label + ': sizes used');
  return layout;
}

const AMOUNTS = ['1', '15.5', '1500.50', '12345.67', '999999999.99', '1000000', '1,234,567.89', '0.05', '', 'abc', '0'];
const PAYEES = ['', 'Sara Ali', 'Mohammed Abdullah Al Mansoori Trading LLC',
  'THE VERY LONG BENEFICIARY NAME OF A GENERAL TRADING AND CONTRACTING COMPANY LIMITED LIABILITY PARTNERSHIP'];
const NUDGES = [{ x: 0, y: 0 }, { x: 1.5, y: -2 }, { x: -0.5, y: 0.25 }];

function moved(overrides) {
  const out = {};
  for (const k of Object.keys(DEFAULT_FIELDS)) out[k] = { x: DEFAULT_FIELDS[k].x, y: DEFAULT_FIELDS[k].y, pt: null };
  for (const [k, v] of Object.entries(overrides)) out[k] = { ...out[k], ...v };
  return out;
}

const FIELD_SETS = {
  standard: null,
  fixed: moved({ date: { pt: 12 }, payee: { pt: 9 }, words1: { pt: 10 }, figures: { pt: 14 } }),
  bigFixed: moved({ words1: { pt: 16 }, figures: { pt: 16 }, date: { pt: 16 } }),
  smallFixed: moved({ words1: { pt: 6 }, payee: { pt: 6.25 } }),
  moved: moved({ date: { x: 118.25, y: 25.5 }, figures: { x: 134.5 }, words2: { x: 2, y: 56.1 } })
};

describe('constants copied from the offline tool', () => {
  it('has the same calibration numbers', () => {
    assert.equal(SCAN_DX, 3.45);
    assert.equal(SCAN_DY, 0.15);
    assert.equal(CHEQUE_ON_PAGE_X, 10.55);
    assert.equal(CHEQUE_ON_PAGE_Y, 0.35);
    assert.equal(PT, 11);
    assert.equal(PT_MM, 25.4 / 72);
    assert.deepEqual(Object.fromEntries(Object.entries(DEFAULT_FIELDS).map(([k, v]) => [k, v.w])),
      { date: 52, payee: 144, words1: 96, words2: 113, figures: 37 });
    assert.deepEqual({ ...DEFAULT_FIELDS.date }, { x: 120.0, y: 26.1, w: 52, pt: null });
    assert.deepEqual({ ...DEFAULT_FIELDS.figures }, { x: 136.5, y: 54.4, w: 37, pt: null });
  });

  it('formats figures and dates like V1', () => {
    assert.equal(figures({ dh: 1500, fils: 50 }), '**1,500.50**');
    assert.equal(figures({ dh: 0, fils: 5 }), '**0.05**');
    assert.equal(figures({ dh: 999999999, fils: 99 }), '**999,999,999.99**');
    assert.equal(ddmmyyyy('2026-12-07'), '07-12-2026');
    assert.equal(ddmmyyyy(''), '');
    const v1 = runV1({ ctx: fakeCtx() });
    for (const s of ['1', '1500.5', '12345.67', '1000000']) assert.equal(figures(parseAmountLike(s)), v1.figures(s));
  });

  it('validates text sizes like V1', () => {
    assert.equal(validPt(null), null);
    assert.equal(validPt(''), null);
    assert.equal(validPt('5.75'), null);
    assert.equal(validPt('16.25'), null);
    assert.equal(validPt('6'), 6);
    assert.equal(validPt(10.5), 10.5);
  });

  it('shrinks and splits text like V1', () => {
    const measure = createMeasure(fakeCtx());
    assert.equal(fitPt('SHORT', 52, null, measure), 11);
    assert.ok(fitPt('A VERY LONG NAME THAT CANNOT FIT INTO FIFTY TWO MILLIMETRES', 52, null, measure) === 7);
    const [l1, l2] = splitTwoLines('One Hundred Million Two Hundred Thousand Three Hundred and Forty-Five Dirhams Only', 11, measure);
    assert.ok(l1.length > 0 && l2.length > 0);
    assert.equal(l1 + ' ' + l2, 'One Hundred Million Two Hundred Thousand Three Hundred and Forty-Five Dirhams Only');
  });
});

function parseAmountLike(s) {
  const [d, f = ''] = s.split('.');
  return { dh: parseInt(d, 10), fils: parseInt((f + '00').slice(0, 2), 10) };
}

describe('layout matches V1 to 0.01 mm', () => {
  it('for every amount, beneficiary length, size setting and nudge', () => {
    let cases = 0;
    for (const [setName, fields] of Object.entries(FIELD_SETS)) {
      for (const amount of AMOUNTS) {
        for (const payee of PAYEES) {
          for (const nudge of NUDGES) {
            const env = { fields, nudge, amount, payee, date: '2026-12-07' };
            compare(env, `${setName} amount=${amount} payee=${payee.length} nudge=${nudge.x},${nudge.y}`);
            cases++;
          }
        }
      }
    }
    assert.ok(cases > 500);
  });

  it('for the test print (sample values, crosses) with and without typed values', () => {
    for (const fields of Object.values(FIELD_SETS)) {
      for (const amount of ['', '1500.50', '999999999.99']) {
        for (const payee of ['', 'Sara Ali']) {
          const layout = compare({ sample: true, fields, amount, payee, date: '', nudge: { x: 0.5, y: -1 } }, 'sample ' + amount);
          assert.equal(layout.crosses.length, 2);
        }
      }
    }
    const layout = compare({ sample: true, printDate: false, printPayee: false, printAmount: false }, 'sample with ticks off');
    assert.ok(layout.items.some((i) => i.text === 'SAMPLE BENEFICIARY NAME'));
    assert.ok(layout.items.some((i) => i.text === '31-12-2026'));
    assert.ok(layout.items.some((i) => i.text === '**12,345.50**'));
  });

  it('for ghost placeholders while positions are unlocked', () => {
    for (const fields of Object.values(FIELD_SETS)) {
      compare({ fields, unlocked: true }, 'unlocked empty');
      compare({ fields, unlocked: true, amount: '1500', payee: 'Sara Ali', date: '2026-01-02' }, 'unlocked filled');
      compare({ fields, unlocked: true, amount: '999999999.99', payee: 'Sara Ali' }, 'unlocked long');
      compare({ fields, unlocked: true, amount: '1500', printAmount: false, printDate: false }, 'unlocked ticks off');
    }
  });

  it('for the Print the … ticks turned off', () => {
    for (const ticks of [[false, true, true], [true, false, true], [true, true, false], [false, false, false]]) {
      const [printDate, printPayee, printAmount] = ticks;
      compare({ amount: '1500.50', payee: 'Sara Ali', date: '2026-12-07', printDate, printPayee, printAmount }, 'ticks ' + ticks);
    }
  });

  it('for an edited amount in words (only while the amount is unchanged)', () => {
    const customWords = { amount: '1500.50', text: 'Fifteen Hundred Dirhams and Fifty Fils Only, a long edited wording that wraps' };
    const layout = compare({ amount: '1500.50', payee: 'Sara Ali', customWords }, 'custom words');
    assert.ok(layout.items.some((i) => i.field === 'words1' && i.text.startsWith('Fifteen Hundred')));
    compare({ amount: '1500.5', payee: 'Sara Ali', customWords }, 'custom words for another amount');
  });
});

describe('cheque size', () => {
  it('places the crosses 20 mm from the corners; 195 x 95 gives the V1 crosses', () => {
    assert.deepEqual(crossesFor({ w: 195, h: 95 }), CROSSES.map(([x, y, label]) => ({ x, y, label })));
    assert.deepEqual(crossesFor(), crossesFor({ w: 195, h: 95 }));
    assert.deepEqual(crossesFor({ w: 150, h: 70 }), [{ x: 20, y: 20, label: 'A' }, { x: 130, y: 50, label: 'B' }]);
    const sample = (cheque) => computeLayout({ sample: true, fields: DEFAULT_FIELDS, nudge: { x: 0, y: 0 }, values: {}, cheque,
      measure: createMeasure(fakeCtx()) });
    assert.deepEqual(sample(undefined).crosses, sample({ w: 195, h: 95 }).crosses);
    assert.deepEqual(sample({ w: 180, h: 85 }).crosses[1], { x: 160, y: 65, label: 'B' });
    // The cheque size moves nothing else.
    assert.deepEqual(sample({ w: 180, h: 85 }).items, sample(undefined).items);
  });

  it('splits on the given line 1 width (V1 width by default)', () => {
    const measure = createMeasure(fakeCtx());
    const text = 'One Hundred Million Two Hundred Thousand Three Hundred and Forty-Five Dirhams Only';
    assert.deepEqual(splitTwoLines(text, 11, measure), splitTwoLines(text, 11, measure, DEFAULT_FIELDS.words1.w));
    const [narrow] = splitTwoLines(text, 11, measure, 50);
    const [wide] = splitTwoLines(text, 11, measure);
    assert.ok(narrow.length < wide.length);
    assert.ok(measure(narrow, 11) <= 50);
  });
});
