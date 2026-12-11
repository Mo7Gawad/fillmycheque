/*
 * fillmycheque - tests for the cheque setup screens: printer ready card, measure wizard, adjust arrows, print help (helpers without a page)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import en from '../public/js/i18n/en.js';
import { ENBD, enbdFields, measuresFromFields } from '../public/js/shared/cheque-geometry.js';
import { LIMITS } from '../public/js/shared/limits.js';
import { createPrintHelp, isPrintShortcut, printHelpKey } from '../public/js/app/print-help.js';
import {
  ADJUST_STEP_MM, PLACE_ORDER, WIZARD_STEPS, canMove, cmNumber, finishLayout, initialWizard, moveNudge, setWizardValue,
  setupState, stepCheck, wizardErrorText, wizardValue
} from '../public/js/app/setup.js';
import { PRINT_SETTINGS } from '../public/js/app/setup-art.js';
import { validCheque } from '../server/validate.js';

const PUBLIC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const read = (rel) => readFileSync(path.join(PUBLIC, rel), 'utf8');

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k)
  };
}

describe('Get your printer ready card state', () => {
  it('is hidden while templates load or when they could not be loaded', () => {
    assert.equal(setupState({ loaded: false, template: null, items: [] }).show, 'hidden');
    assert.equal(setupState({ loaded: true, failed: true, template: null, items: [] }).show, 'hidden');
    // Templates exist but none is open yet.
    assert.equal(setupState({ loaded: true, template: null, items: [{}] }).show, 'hidden');
  });

  it('starts at step 1 when there is no template', () => {
    assert.deepEqual(setupState({ loaded: true, template: null, items: [] }), { show: 'full', steps: ['todo', 'wait', 'wait'] });
  });

  it('asks for the test print until the template is ready', () => {
    assert.deepEqual(setupState({ loaded: true, template: { ready: false }, items: [{}] }), { show: 'full', steps: ['done', 'done', 'todo'] });
  });

  it('collapses to one line once ready, and opens again on Re-check or while asking', () => {
    assert.equal(setupState({ loaded: true, template: { ready: true }, items: [{}] }).show, 'line');
    assert.deepEqual(setupState({ loaded: true, template: { ready: true }, items: [{}], recheck: true }).steps, ['done', 'done', 'todo']);
    assert.equal(setupState({ loaded: true, template: { ready: true }, items: [{}], asking: true }).show, 'full');
  });
});

describe('measure wizard', () => {
  it('has seven steps worded in the dictionary', () => {
    assert.equal(WIZARD_STEPS.length, 7);
    assert.deepEqual(WIZARD_STEPS.map((s) => s.focus), ['size', 'date', 'payee', 'words1', 'words2', 'figures', null]);
    for (const step of WIZARD_STEPS) {
      for (const key of [step.title, step.text, ...step.inputs.map((i) => i.label)]) assert.ok(key in en, key);
    }
    assert.deepEqual(WIZARD_STEPS[1].inputs.map((i) => i.key), ['date.left', 'date.bottom', 'date.width']);
    assert.deepEqual(WIZARD_STEPS[2].inputs.map((i) => i.key), ['payee.left', 'payee.line', 'payee.length']);
  });

  it('starts from the Emirates NBD measures, keeping the placement', () => {
    const none = initialWizard(null);
    assert.deepEqual(none.cheque, { w: 195, h: 95, place: 'middle' });
    assert.deepEqual(none.m, measuresFromFields(enbdFields()));
    const enbd = initialWizard({ cheque: { bank: 'enbd', w: 195, h: 95, place: 'right' }, fields: { ...enbdFields(), date: { x: 1, y: 2, w: 30, pt: null } } });
    assert.equal(enbd.cheque.place, 'right');
    assert.deepEqual(enbd.m, measuresFromFields(enbdFields()));
  });

  it('starts from the template measures for another bank', () => {
    const fields = { ...enbdFields(), payee: { x: 20, y: 40, w: 120, pt: null } };
    const wiz = initialWizard({ cheque: { bank: 'other', w: 180, h: 85, place: 'left' }, fields });
    assert.deepEqual(wiz.cheque, { w: 180, h: 85, place: 'left' });
    assert.deepEqual(wiz.m.payee, { left: 23.45, line: 40.15, length: 120 });
  });

  it('reads and writes input values by key', () => {
    const wiz = initialWizard(null);
    setWizardValue(wiz, 'w', 180);
    setWizardValue(wiz, 'date.width', 50);
    assert.equal(wizardValue(wiz, 'w'), 180);
    assert.equal(wizardValue(wiz, 'date.width'), 50);
    assert.equal(wiz.m.date.left, measuresFromFields(enbdFields()).date.left);
  });

  it('checks the cheque size on step 1', () => {
    const wiz = initialWizard(null);
    assert.deepEqual(stepCheck(0, wiz).errors, []);
    setWizardValue(wiz, 'w', 99);
    assert.deepEqual(stepCheck(0, wiz).errors.map((e) => [e.key, e.code]), [['w', 'size']]);
    setWizardValue(wiz, 'w', 210);
    setWizardValue(wiz, 'h', null);
    assert.deepEqual(stepCheck(0, wiz).errors.map((e) => [e.key, e.code]), [['h', 'number']]);
    setWizardValue(wiz, 'h', 121);
    assert.deepEqual(stepCheck(0, wiz).errors.map((e) => e.key), ['h']);
  });

  it('checks only the field of steps 2 to 6, and everything on step 7', () => {
    const wiz = initialWizard(null);
    for (let i = 1; i <= 6; i++) assert.deepEqual(stepCheck(i, wiz).errors, [], 'step ' + (i + 1));
    setWizardValue(wiz, 'figures.width', 5);
    assert.deepEqual(stepCheck(1, wiz).errors, []);
    assert.deepEqual(stepCheck(5, wiz).errors.map((e) => [e.key, e.code]), [['figures.width', 'short']]);
    assert.deepEqual(stepCheck(6, wiz).errors.map((e) => e.key), ['figures.width']);
    setWizardValue(wiz, 'figures.width', 40);
    setWizardValue(wiz, 'payee.line', null);
    assert.deepEqual(stepCheck(2, wiz).errors.map((e) => [e.key, e.code]), [['payee.line', 'number']]);
    setWizardValue(wiz, 'payee.line', 96);
    assert.deepEqual(stepCheck(2, wiz).errors.map((e) => [e.key, e.code, e.max]), [['payee.line', 'outside', 95]]);
  });

  it('warns near the edge without blocking', () => {
    const wiz = initialWizard(null);
    setWizardValue(wiz, 'words2.left', 3);
    const check = stepCheck(4, wiz);
    assert.deepEqual(check.errors, []);
    assert.deepEqual(check.warnings.map((w) => w.key), ['words2.left']);
  });

  it('words the errors in cm', () => {
    assert.equal(wizardErrorText({ key: 'w', code: 'size' }),
      'The width must be between 10 and 21 cm and the height between 5 and 12 cm.');
    assert.equal(wizardErrorText({ key: 'date.left', code: 'outside', max: 195 }),
      'This goes past the edge of the cheque (19.5 cm). Please check the measure.');
    assert.equal(wizardErrorText({ key: 'date.width', code: 'short', min: 10 }), 'The width or length must be at least 1 cm.');
    assert.equal(wizardErrorText({ key: 'date.left', code: 'number' }), 'Type a number in centimetres, for example 4.5.');
    assert.equal(cmNumber(100), '10');
    assert.equal(cmNumber(45), '4.5');
    assert.equal(cmNumber(LIMITS.nudgeMax), '2.5');
  });

  it('saves a cheque of another bank, measured widths and auto sizes', () => {
    const wiz = initialWizard(null);
    wiz.cheque = { w: 180, h: 85, place: 'right' };
    setWizardValue(wiz, 'payee.length', 130);
    const body = finishLayout(wiz, { x: 3.05, y: 0.35 });
    assert.deepEqual(body.cheque, { bank: 'other', w: 180, h: 85, place: 'right' });
    assert.ok(validCheque(body.cheque));
    assert.deepEqual(body.nudge, { x: 3.05, y: 0.35 });
    assert.equal(body.asNew, false);
    assert.equal(body.fields.payee.w, 130);
    for (const f of Object.values(body.fields)) {
      assert.equal(f.pt, null);
      assert.ok(f.w >= LIMITS.fieldWMin && f.w <= LIMITS.fieldWMax);
    }
    // The untouched Emirates NBD measures give back the Emirates NBD positions and widths.
    const std = finishLayout(initialWizard(null), { x: 0, y: 0 });
    for (const [k, f] of Object.entries(enbdFields())) {
      for (const axis of ['x', 'y', 'w']) assert.ok(Math.abs(std.fields[k][axis] - f[axis]) < 0.011, k + ' ' + axis);
    }
    assert.deepEqual(std.cheque, { bank: 'other', w: ENBD.w, h: ENBD.h, place: 'middle' });
  });

  it('starts a new template without a shift', () => {
    const wiz = { ...initialWizard(null), asNew: true };
    const body = finishLayout(wiz, { x: 5, y: -2 });
    assert.deepEqual(body.nudge, { x: 0, y: 0 });
    assert.equal(body.asNew, true);
  });
});

describe('adjust arrows', () => {
  it('move all the text 0.1 cm, physically', () => {
    assert.equal(ADJUST_STEP_MM, 1);
    const n = { x: 0, y: 0 };
    assert.deepEqual(moveNudge(n, 'up'), { nudge: { x: 0, y: -1 }, moved: true });
    assert.deepEqual(moveNudge(n, 'down'), { nudge: { x: 0, y: 1 }, moved: true });
    assert.deepEqual(moveNudge(n, 'left'), { nudge: { x: -1, y: 0 }, moved: true });
    assert.deepEqual(moveNudge(n, 'right'), { nudge: { x: 1, y: 0 }, moved: true });
    assert.deepEqual(moveNudge({ x: 3.05, y: 0.35 }, 'up').nudge, { x: 3.05, y: -0.65 });
  });

  it('stop at the shift limit', () => {
    const max = LIMITS.nudgeMax;
    assert.deepEqual(moveNudge({ x: max - 0.5, y: 0 }, 'right').nudge, { x: max, y: 0 });
    assert.deepEqual(moveNudge({ x: max, y: 0 }, 'right'), { nudge: { x: max, y: 0 }, moved: false });
    assert.equal(canMove({ x: max, y: 0 }, 'right'), false);
    assert.equal(canMove({ x: max, y: 0 }, 'left'), true);
    assert.equal(canMove({ x: 0, y: -max }, 'up'), false);
    assert.equal(canMove({ x: 0, y: -max }, 'down'), true);
    // A normalised legacy shift (23.05) still moves up to the limit.
    assert.deepEqual(moveNudge({ x: 23.05, y: 0 }, 'right').nudge, { x: 24.05, y: 0 });
  });
});

describe('printing help', () => {
  it('Ctrl+Enter or Cmd+Enter prints from the print view only', () => {
    const main = { view: 'main', dialogOpen: false };
    assert.equal(isPrintShortcut({ key: 'Enter', ctrlKey: true }, main), true);
    assert.equal(isPrintShortcut({ key: 'Enter', metaKey: true }, main), true);
    assert.equal(isPrintShortcut({ key: 'Enter' }, main), false);
    assert.equal(isPrintShortcut({ key: 'Enter', ctrlKey: true, repeat: true }, main), false);
    assert.equal(isPrintShortcut({ key: 'Enter', ctrlKey: true, shiftKey: true }, main), false);
    assert.equal(isPrintShortcut({ key: 'p', ctrlKey: true }, main), false);
    assert.equal(isPrintShortcut({ key: 'Enter', ctrlKey: true }, { view: 'templates', dialogOpen: false }), false);
    assert.equal(isPrintShortcut({ key: 'Enter', ctrlKey: true }, { view: 'main', dialogOpen: true }), false);
  });

  it('remembers the print settings card per account on this device', async () => {
    assert.equal(printHelpKey('0123456789abcdef'), 'fmc.0123456789abcdef.printHelp.v1');
    assert.equal(printHelpKey(''), 'fmc.x.printHelp.v1');
    const storage = memoryStorage();
    let tag = 'aaaaaaaaaaaaaaaa';
    const help = createPrintHelp({ storage, tag: () => tag });
    assert.equal(help.seen(), false);
    storage.setItem(printHelpKey(tag), '1');
    assert.equal(help.seen(), true);
    let ran = 0;
    assert.equal(await help.beforePrint(() => ran++), true);
    assert.equal(ran, 1);
    tag = 'bbbbbbbbbbbbbbbb';
    assert.equal(help.seen(), false);
  });

  it('lists the four print window settings', () => {
    assert.deepEqual([...PRINT_SETTINGS], ['app.printHelp.paper', 'app.printHelp.scale', 'app.printHelp.margins', 'app.printHelp.headers']);
    for (const key of PRINT_SETTINGS) assert.ok(key in en, key);
  });
});

describe('cheque setup page code', () => {
  const NEW = ['js/lib/svg.js', 'js/app/setup.js', 'js/app/setup-art.js', 'js/app/print-help.js', 'js/app/guide.js'];

  it('builds the DOM and SVG without HTML strings or style attributes', () => {
    for (const rel of NEW) {
      const src = read(rel);
      assert.doesNotMatch(src, /innerHTML|outerHTML|insertAdjacentHTML|document\.write/, rel);
      assert.doesNotMatch(src, /style=|setAttribute\('style'/, rel);
    }
    assert.match(read('js/lib/svg.js'), /name === 'style' \|\| \/\^on\/i\.test\(name\)/);
  });

  it('stops the animations under reduced motion and never mirrors the pictures', () => {
    const css = read('css/app.css');
    assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{\s*\.art,\s*\.art \* \{\s*animation: none !important;/);
    assert.match(css, /\.art \{\s*direction: ltr;\s*unicode-bidi: isolate;/);
    assert.match(read('js/app/setup-art.js'), /h\('div', \{ class: \['art', extraClass\], dir: 'ltr' \}/);
    // The pictures and the adjust arrows are in physical order in every language.
    assert.deepEqual([...PLACE_ORDER], ['left', 'middle', 'right']);
    assert.match(read('js/app/setup.js'), /class: 'adjust__cross', dir: 'ltr'/);
    assert.match(read('js/app/setup.js'), /role: 'radiogroup', 'aria-labelledby': id,\s+'aria-describedby': hint \? id \+ '-hint' : null, dir: 'ltr'/);
    // The words of each option follow the page's language.
    assert.match(read('js/app/setup.js'), /class: 'place-option__label', dir: 'auto'/);
  });

  it('starts the date at today and prints with Ctrl+Enter', () => {
    const main = read('js/app/main.js');
    assert.match(main, /inputs\.date\.value = todayIso\(\);/);
    assert.doesNotMatch(main, /inputs\.date\.value = typeof last\.date/);
    assert.match(main, /isPrintShortcut\(event, state\)/);
    assert.match(read('app.html'), /id="printBtn" type="button" aria-keyshortcuts="Control\+Enter Meta\+Enter"/);
  });

  it('sends both prints through the print settings card', () => {
    const main = read('js/app/main.js');
    const fn = (name) => {
      const start = main.indexOf('function ' + name + '(');
      return main.slice(start, main.indexOf('\n}\n', start));
    };
    assert.match(fn('testPrint'), /printHelp\.beforePrint\(/);
    assert.match(fn('printCheque'), /printHelp\.beforePrint\(/);
    assert.match(main, /await import\('\.\/guide\.js'\)/);
  });

  it('places the card between the template bar and the form, with the setup and guide views', () => {
    const html = read('app.html');
    const bar = html.indexOf('id="tpl-msg"');
    const card = html.indexOf('<section id="setup-card" class="card setup-card" aria-labelledby="setup-title" hidden>');
    const form = html.indexOf('class="card form-card"');
    assert.ok(bar > 0 && card > bar && form > card);
    assert.match(html, /<section id="view-setup" class="view" aria-labelledby="setup-view-title" hidden>/);
    assert.match(html, /<section id="view-guide" class="view" aria-labelledby="guide-title" hidden>/);
    assert.match(html, /<a class="menu__item" href="#guide" id="menu-guide" data-i18n="app\.menu\.guide">/);
    assert.match(html, /data-slot="guide" href="#guide"/);
  });

  it('opens the bank choice for a new template', () => {
    const src = read('js/app/templates.js');
    assert.match(src, /els\.listNew\.addEventListener\('click', createNew\)/);
    assert.match(src, /deps\.chooseBank \? await deps\.chooseBank\(\) : 'enbd'/);
  });
});

describe('cheque setup review fixes', () => {
  const src = (f) => readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'js', 'app', f), 'utf8');

  it('sends the page Test print through the setup card while not ready', () => {
    assert.match(src('main.js'), /\$\('guideBtn'\)\.addEventListener\('click', \(\) => \(setup \? setup\.testPrint\(\) : testPrint\(\)\)\)/);
    assert.match(src('setup.js'), /if \(activeItem\(\) && \(model\.ready !== true \|\| ui\.recheck\)\) startTest\(\);/);
  });

  it('puts the layout back when a cheque save fails on the same template', () => {
    const tpl = src('templates.js');
    assert.match(tpl, /if \(!template && state\.template === openTpl\) \{\s+applyPositions\(before\);\s+model\.cheque = prev;/);
  });

  it('asks before a cheque change saves unsaved edits', () => {
    const setup = src('setup.js');
    assert.match(setup, /async function pickPlace[\s\S]*?okToSaveEdits\(\)/);
    assert.doesNotMatch(setup, /'aria-pressed'/);
  });
});
