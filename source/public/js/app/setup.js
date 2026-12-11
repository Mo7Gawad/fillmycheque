/*
 * fillmycheque - cheque setup: the "Get your printer ready" card, the bank choice, the measure wizard, the placement picker,
 * the test print question and the whole-text adjust screen
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { confirmDialog, openDialog } from '../lib/dialog.js';
import { h, replaceChildren } from '../lib/dom.js';
import { onLangChange, t } from '../lib/i18n.js';
import { numberField, withSpinButtons } from '../lib/number-field.js';
import { clearStatus, showStatus } from '../lib/status.js';
import {
  ENBD, checkMeasures, enbdFields, fieldsFromMeasures, formatCm, measuresFromFields, parseCm, round2
} from '../shared/cheque-geometry.js';
import { LIMITS } from '../shared/limits.js';
import { PLACE_KEYS, a4Art, chequeArt } from './setup-art.js';

/** Steps of the "Get your printer ready" card. */
export const SETUP_STEPS = Object.freeze(['app.setup.step1', 'app.setup.step2', 'app.setup.step3']);

/** Placements in the order the pictures are shown: physical left to right, in every language. */
export const PLACE_ORDER = Object.freeze(['left', 'middle', 'right']);

/** One click on an arrow of the adjust screen moves all the text by this much (mm). */
export const ADJUST_STEP_MM = 1;

const boxInputs = (k) => Object.freeze([
  { key: k + '.left', label: 'app.wiz.boxLeft' },
  { key: k + '.bottom', label: 'app.wiz.boxBottom' },
  { key: k + '.width', label: 'app.wiz.boxWidth' }
]);
const lineInputs = (k) => Object.freeze([
  { key: k + '.left', label: 'app.wiz.lineLeft' },
  { key: k + '.line', label: 'app.wiz.lineTop' },
  { key: k + '.length', label: 'app.wiz.lineLength' }
]);

/**
 * The seven screens of "Measure my cheque": what each asks and which part
 * of the cheque its picture highlights (`focus`).
 */
export const WIZARD_STEPS = Object.freeze([
  { title: 'app.wiz.s1.title', text: 'app.wiz.s1.text', focus: 'size',
    inputs: Object.freeze([{ key: 'w', label: 'app.wiz.width' }, { key: 'h', label: 'app.wiz.height' }]) },
  { title: 'app.wiz.s2.title', text: 'app.wiz.s2.text', focus: 'date', inputs: boxInputs('date') },
  { title: 'app.wiz.s3.title', text: 'app.wiz.s3.text', focus: 'payee', inputs: lineInputs('payee') },
  { title: 'app.wiz.s4.title', text: 'app.wiz.s4.text', focus: 'words1', inputs: lineInputs('words1') },
  { title: 'app.wiz.s5.title', text: 'app.wiz.s5.text', focus: 'words2', inputs: lineInputs('words2') },
  { title: 'app.wiz.s6.title', text: 'app.wiz.s6.text', focus: 'figures', inputs: boxInputs('figures') },
  { title: 'app.wiz.s7.title', text: 'app.place.text', focus: null, inputs: Object.freeze([]) }
].map((s) => Object.freeze(s)));

/**
 * What the "Get your printer ready" card shows.
 * - hidden while templates load, or when they could not be loaded (offline);
 * - full with step 1 to do when there is no template;
 * - full with step 3 to do when the open template is not ready (or after Re-check,
 *   or while the test print question is open);
 * - one line "Printer ready" when it is.
 * @param {{ loaded: boolean, failed?: boolean, template: { ready?: boolean }|null, items?: unknown[],
 *   recheck?: boolean, asking?: boolean }} s
 * @returns {{ show: 'hidden'|'full'|'line', steps: Array<'todo'|'done'|'wait'> }}
 */
export function setupState(s) {
  if (!s || !s.loaded || s.failed) return { show: 'hidden', steps: [] };
  if (!s.template) {
    // Templates exist but none is open yet (it is being opened).
    if (s.items && s.items.length) return { show: 'hidden', steps: [] };
    return { show: 'full', steps: ['todo', 'wait', 'wait'] };
  }
  if (s.template.ready === true && !s.recheck && !s.asking) return { show: 'line', steps: ['done', 'done', 'done'] };
  return { show: 'full', steps: ['done', 'done', 'todo'] };
}

/**
 * Starting values of the wizard: the open template's cheque and measures
 * when it is of another bank, otherwise the Emirates NBD cheque (most
 * people only adjust). The placement is kept.
 * @param {{ cheque?: { bank: string, w: number, h: number, place: string }, fields?: object }|null} current
 * @returns {{ step: number, cheque: { w: number, h: number, place: string }, m: object, dirty: boolean, asNew: boolean }}
 */
export function initialWizard(current) {
  const c = current && current.cheque;
  const other = !!(c && c.bank === 'other' && current.fields);
  const size = other ? c : ENBD;
  return {
    step: 0,
    cheque: { w: size.w, h: size.h, place: c && PLACE_KEYS[c.place] ? c.place : 'middle' },
    m: measuresFromFields(other ? current.fields : enbdFields()),
    dirty: false,
    asNew: false
  };
}

/**
 * The value (mm) of a wizard input: 'w', 'h' or '<field>.<measure>'.
 * @param {{ cheque: object, m: object }} wiz
 * @param {string} key
 * @returns {number|null}
 */
export function wizardValue(wiz, key) {
  if (key === 'w' || key === 'h') return wiz.cheque[key];
  const [field, name] = key.split('.');
  return wiz.m[field] ? wiz.m[field][name] : null;
}

/**
 * Sets a wizard input's value (mm, or null when what was typed is not a number).
 * @param {{ cheque: object, m: object }} wiz
 * @param {string} key
 * @param {number|null} mm
 */
export function setWizardValue(wiz, key, mm) {
  if (key === 'w' || key === 'h') wiz.cheque[key] = mm;
  else {
    const [field, name] = key.split('.');
    wiz.m[field] = { ...wiz.m[field], [name]: mm };
  }
}

/**
 * Checks one wizard step: step 1 the cheque size, steps 2 to 6 their own
 * field, step 7 everything (the size may have changed after a field was
 * measured).
 * @param {number} index 0 to 6
 * @param {{ cheque: { w: number, h: number }, m: object }} wiz
 * @returns {{ errors: Array<{ key: string, code: string, min?: number, max?: number }>, warnings: Array<{ key: string }> }}
 */
export function stepCheck(index, wiz) {
  const step = WIZARD_STEPS[index];
  const cheque = { w: wiz.cheque.w, h: wiz.cheque.h };
  if (!step || step.focus === 'size') return checkMeasures(cheque, {});
  if (!step.focus) return checkMeasures(cheque, wiz.m);
  return checkMeasures(cheque, { [step.focus]: wiz.m[step.focus] });
}

/** A length in cm for a message: one decimal, a trailing ".0" dropped ("10", "4.5"). */
export function cmNumber(mm) {
  return formatCm(mm, 1).replace(/\.0$/, '');
}

/**
 * The message for one wizard error.
 * @param {{ key: string, code: string, max?: number }} err
 * @returns {string}
 */
export function wizardErrorText(err) {
  if (err.code === 'size') {
    return t('app.wiz.err.size', {
      wmin: cmNumber(LIMITS.chequeWMin), wmax: cmNumber(LIMITS.chequeWMax),
      hmin: cmNumber(LIMITS.chequeHMin), hmax: cmNumber(LIMITS.chequeHMax)
    });
  }
  if (err.code === 'outside') return t('app.wiz.err.outside', { max: cmNumber(err.max) });
  if (err.code === 'short') return t('app.wiz.err.short');
  return t('app.wiz.err.number');
}

/**
 * The layout the wizard saves: a cheque of another bank at the chosen
 * placement, its measured positions and widths (every size back to auto)
 * and the shift (kept from the template; a new template starts at none).
 * @param {{ cheque: { w: number, h: number, place: string }, m: object, asNew?: boolean }} wiz
 * @param {{ x: number, y: number }} nudge
 * @returns {{ cheque: { bank: 'other', w: number, h: number, place: string }, fields: object, nudge: { x: number, y: number },
 *   asNew: boolean }}
 */
export function finishLayout(wiz, nudge) {
  return {
    cheque: { bank: 'other', w: round2(wiz.cheque.w), h: round2(wiz.cheque.h), place: wiz.cheque.place },
    fields: fieldsFromMeasures(wiz.m),
    nudge: wiz.asNew || !nudge ? { x: 0, y: 0 } : { x: round2(+nudge.x || 0), y: round2(+nudge.y || 0) },
    asNew: !!wiz.asNew
  };
}

const MOVES = Object.freeze({ up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] });

/**
 * True when the shift can still move one step that way (it stops at the
 * nudge limit).
 * @param {{ x: number, y: number }} nudge
 * @param {'up'|'down'|'left'|'right'} dir
 * @returns {boolean}
 */
export function canMove(nudge, dir) {
  const [dx, dy] = MOVES[dir];
  const max = LIMITS.nudgeMax;
  if (dx) return dx > 0 ? nudge.x < max : nudge.x > -max;
  return dy > 0 ? nudge.y < max : nudge.y > -max;
}

/**
 * Moves all the text one step (1 mm) up, down, left or right, kept within
 * the nudge limit. Up is a smaller y, left a smaller x (physical, in every
 * language).
 * @param {{ x: number, y: number }} nudge
 * @param {'up'|'down'|'left'|'right'} dir
 * @returns {{ nudge: { x: number, y: number }, moved: boolean }}
 */
export function moveNudge(nudge, dir) {
  const max = LIMITS.nudgeMax;
  const clamp = (v) => Math.min(max, Math.max(-max, v));
  if (!MOVES[dir] || !canMove(nudge, dir)) return { nudge: { x: nudge.x, y: nudge.y }, moved: false };
  const [dx, dy] = MOVES[dir];
  return { nudge: { x: round2(clamp(nudge.x + dx * ADJUST_STEP_MM)), y: round2(clamp(nudge.y + dy * ADJUST_STEP_MM)) }, moved: true };
}

/**
 * Asks which bank the cheque is from. Resolves 'enbd', 'other' or null
 * (cancelled).
 * @returns {Promise<'enbd'|'other'|null>}
 */
export async function chooseBank() {
  const answer = await openDialog({
    title: t('app.setup.bankTitle'),
    body: [
      h('p', null, h('b', { i18n: 'app.setup.enbd' }), ': ', h('span', { i18n: 'app.setup.bankEnbdHint' })),
      h('p', null, h('b', { i18n: 'app.setup.other' }), ': ', h('span', { i18n: 'app.setup.bankOtherHint' }))
    ],
    actions: [
      { label: t('common.cancel'), value: 'cancel', kind: 'secondary' },
      { label: t('app.setup.measure'), value: 'other', kind: 'secondary' },
      { label: t('app.setup.enbd'), value: 'enbd', kind: 'primary', autofocus: true }
    ]
  });
  return answer === 'enbd' || answer === 'other' ? answer : null;
}

let pickers = 0;

/**
 * The placement picker: three A4 pictures as a radio group (Left side,
 * Middle, Right side, physical order). Arrow keys move between them;
 * Enter or Space (or a click) picks one.
 * @param {{ cheque: { w: number, h: number }, place: string, size?: 'sm'|'lg', labelKey?: string,
 *   onPick: (place: string) => void, unavailable?: boolean, selectOnArrow?: boolean }} opts
 * @returns {HTMLElement}
 */
export function placePicker(opts) {
  const id = 'place-label-' + ++pickers;
  const buttons = [];
  const select = (place) => {
    for (const b of buttons) {
      const on = b.dataset.place === place;
      b.setAttribute('aria-checked', on ? 'true' : 'false');
      b.tabIndex = on ? 0 : -1;
      b.classList.toggle('is-on', on);
    }
  };
  for (const place of PLACE_ORDER) {
    const b = h('button', {
      type: 'button', role: 'radio', class: 'place-option', dataset: { place },
      'aria-disabled': opts.unavailable ? 'true' : null,
      // The name holds the visible label (with "Default" on Middle).
      i18nAttr: { 'aria-label': place === 'middle'
        ? ['app.place.ariaDefault', { place: { key: PLACE_KEYS[place] }, default: { key: 'app.place.default' }, at: { key: 'app.place.at.' + place } }]
        : ['app.place.aria', { place: { key: PLACE_KEYS[place] }, at: { key: 'app.place.at.' + place } }] },
      onClick: () => {
        if (b.getAttribute('aria-disabled') === 'true') return;
        select(place);
        opts.onPick(place);
      },
      onKeydown: (event) => {
        const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
        if (!step) return;
        event.preventDefault();
        const next = buttons[(buttons.indexOf(b) + step + buttons.length) % buttons.length];
        next.focus();
        // Where nothing is saved (the wizard), an arrow also picks, as radio
        // buttons do. In the card a pick saves, so Space or Enter picks there.
        if (opts.selectOnArrow && next.getAttribute('aria-disabled') !== 'true') {
          select(next.dataset.place);
          opts.onPick(next.dataset.place);
        }
      }
    },
    a4Art({ cheque: opts.cheque, place, size: opts.size }),
    // The pictures stay left to right; the words follow the page's language.
    h('span', { class: 'place-option__label', dir: 'auto' },
      h('span', { class: 'place-option__check', 'aria-hidden': 'true' }, '✓ '),
      h('span', { i18n: PLACE_KEYS[place] }),
      place === 'middle' ? [' ', h('span', { class: 'badge badge--info place-option__tag', i18n: 'app.place.default' })] : null));
    buttons.push(b);
  }
  select(PLACE_KEYS[opts.place] ? opts.place : 'middle');
  const hint = opts.selectOnArrow ? null : h('p', { class: 'sr-only', id: id + '-hint', i18n: 'app.place.spaceHint' });
  return h('div', { class: 'place-picker' + (opts.size === 'lg' ? ' place-picker--lg' : '') },
    h('p', { class: 'place-picker__title', id, i18n: opts.labelKey || 'app.place.title' }),
    hint,
    h('div', { class: 'place-picker__options', role: 'radiogroup', 'aria-labelledby': id,
      'aria-describedby': hint ? id + '-hint' : null, dir: 'ltr' }, buttons));
}

const inputId = (key) => 'wiz-' + key.replace('.', '-');

/**
 * The cheque setup screens of the app page.
 * @param {object} deps
 * @param {HTMLElement} deps.card the card container (#setup-card)
 * @param {HTMLElement} deps.root the setup view's container (#setup-root)
 * @param {{ fields: object, nudge: { x: number, y: number }, cheque: object, ready: boolean }} deps.model
 * @param {() => object} deps.templates the template manager (created after this)
 * @param {() => boolean} deps.canWrite
 * @param {(opts?: { onDone?: () => void }) => unknown} deps.testPrint runs a test print; onDone after the print window closed
 * @param {{ go: (name: string, param?: string) => void, current: () => string }} deps.router
 * @param {() => void} deps.onNudge the shift was moved (fill the inputs, redraw, keep the draft)
 * @param {() => void} deps.unlockPositions opens Text positions for editing and scrolls to it
 * @param {() => string} deps.wordsLang language of the amount in words
 * @param {() => boolean} deps.isBooting
 */
export function createSetup(deps) {
  const { card, root, model } = deps;
  const ui = { recheck: false, asking: false, busy: false, lastId: null, wiz: null, screen: null };
  let msg = null;

  const tpls = () => deps.templates();
  const activeItem = () => (tpls() ? tpls().activeItem() : null);
  const unavailable = (el) => el.getAttribute('aria-disabled') === 'true';

  function writeButton(attrs, ...children) {
    const off = !deps.canWrite() || ui.busy;
    const onClick = attrs.onClick;
    return h('button', {
      ...attrs,
      type: 'button',
      'aria-disabled': off ? 'true' : null,
      onClick: (event) => {
        if (unavailable(event.currentTarget)) return;
        onClick(event);
      }
    }, ...children);
  }

  async function busyWhile(fn) {
    if (ui.busy) return null;
    ui.busy = true;
    refresh();
    try {
      return await fn();
    } finally {
      ui.busy = false;
      refresh();
    }
  }

  /**
   * A cheque change saves the whole layout, so unsaved position or shift
   * edits would be saved with it: the user is asked first.
   * @returns {Promise<boolean>} true to go on
   */
  async function okToSaveEdits() {
    const it = activeItem();
    if (!it || !tpls().isDirty()) return true;
    return confirmDialog({
      title: t('app.setup.alsoSaveTitle'),
      body: t('app.setup.alsoSave', { name: it.name }),
      confirmLabel: t('app.setup.alsoSaveOk')
    });
  }

  // ---------- Card actions ----------
  async function chooseEnbd() {
    const active = activeItem();
    const cur = model.cheque;
    let layout;
    if (!active) layout = { cheque: { ...ENBD, place: 'middle' }, fields: enbdFields(), nudge: { x: 0, y: 0 } };
    else if (cur.bank === 'other') {
      const ok = await confirmDialog({
        title: t('app.setup.enbd'),
        body: t('app.setup.toEnbdConfirm', { name: active.name }),
        confirmLabel: t('app.setup.enbd')
      });
      if (!ok) return;
      layout = { cheque: { ...ENBD, place: cur.place }, fields: enbdFields() };
    } else if (cur.w === ENBD.w && cur.h === ENBD.h) {
      showStatus(msg, 'info', t('app.setup.chequeDone', { bank: t('app.setup.enbd'), w: cmNumber(cur.w), h: cmNumber(cur.h) }));
      return;
    } else {
      if (!(await okToSaveEdits())) return;
      layout = { cheque: { ...ENBD, place: cur.place } };
    }
    const saved = await busyWhile(() => tpls().saveLayout(layout, { msgEl: msg }));
    if (saved) showStatus(msg, 'ok', t('app.setup.saved'));
  }

  async function pickPlace(place) {
    if (!activeItem() || place === model.cheque.place) return;
    if (!(await okToSaveEdits())) {
      refresh();
      return;
    }
    const saved = await busyWhile(() => tpls().saveLayout({ cheque: { ...model.cheque, place } }, { msgEl: msg }));
    if (saved) showStatus(msg, 'ok', t('app.place.saved', { place: t(PLACE_KEYS[place]) }));
    else refresh();
  }

  /** Runs the test print; afterwards the card asks whether the text lines up. */
  function startTest() {
    clearStatus(msg);
    deps.testPrint({
      onDone: () => {
        ui.asking = true;
        if (deps.router.current() !== 'main') deps.router.go('main');
        refresh();
        const q = card.querySelector('#setup-question');
        if (q) q.focus();
      }
    });
  }

  async function answerYes() {
    const it = activeItem();
    const ok = await busyWhile(() => tpls().markReady({ msgEl: msg }));
    if (!ok) return;
    ui.asking = false;
    ui.recheck = false;
    refresh();
    showStatus(msg, 'ok', t('app.test.readySaved', { name: it ? it.name : '' }));
  }

  /**
   * Opens the measure wizard (a fresh one).
   * @param {{ asNew?: boolean }} [opts] asNew: the measures make a new template
   */
  function startMeasure(opts = {}) {
    ui.wiz = initialWizard(opts.asNew ? null : { cheque: model.cheque, fields: model.fields });
    ui.wiz.asNew = !!opts.asNew;
    deps.router.go('setup', 'measure');
  }

  // ---------- Card ----------
  function stepHead(i, state) {
    const mark = state === 'done' ? '✓' : String(i + 1);
    const stateKey = state === 'done' ? 'app.setup.done' : 'app.setup.notDone';
    return h('div', { class: 'setup-step__head' },
      h('span', { class: 'setup-step__mark', 'aria-hidden': 'true' }, mark),
      h('h3', { class: 'setup-step__title' },
        h('span', { 'aria-hidden': 'true', i18n: SETUP_STEPS[i] }),
        h('span', { class: 'sr-only', i18n: 'app.setup.stepState', i18nArgs: { step: { key: SETUP_STEPS[i] }, state: { key: stateKey } } })));
  }

  function chequeRow(state) {
    const cur = model.cheque;
    const it = activeItem();
    const hasTpl = !!it;
    const bankKey = cur.bank === 'other' ? 'app.setup.other' : 'app.setup.enbd';
    // The admin changed the cheque in support mode: marked like the positions.
    const byAdmin = hasTpl && it.origin && Array.isArray(it.origin.changed) && it.origin.changed.includes('cheque');
    return h('li', { class: 'setup-step is-' + state, id: 'setup-step1' },
      stepHead(0, state),
      h('div', { class: 'setup-step__body' },
        hasTpl ? h('p', { class: 'setup-step__state' }, t('app.setup.chequeDone', { bank: t(bankKey), w: cmNumber(cur.w), h: cmNumber(cur.h) }),
          byAdmin ? [' ', h('span', { class: 'badge badge--warn badge--admin' }, '⚠ ', h('span', { i18n: 'app.pos.changedByAdmin' }))] : null) : null,
        h('div', { class: 'setup-step__actions' },
          // Actions, not toggles: the state line above says which bank is set.
          writeButton({ class: ['btn', 'btn-sm', !hasTpl ? 'btn-primary' : null], id: 'setup-enbd', onClick: chooseEnbd },
          hasTpl && cur.bank === 'enbd' ? h('span', { 'aria-hidden': 'true' }, '✓ ') : null, t('app.setup.enbd')),
          writeButton({ class: 'btn btn-sm', id: 'setup-measure', onClick: () => startMeasure() },
          hasTpl && cur.bank === 'other' ? h('span', { 'aria-hidden': 'true' }, '✓ ') : null, t('app.setup.measure')))));
  }

  function placeRow(state) {
    const body = state === 'wait'
      ? h('p', { class: 'muted setup-step__state', i18n: 'app.setup.notDone' })
      : [h('p', { class: 'muted small', i18n: 'app.place.text' }),
        placePicker({ cheque: model.cheque, place: model.cheque.place, size: 'sm', onPick: pickPlace,
          unavailable: !deps.canWrite() || ui.busy })];
    return h('li', { class: 'setup-step is-' + state }, stepHead(1, state), h('div', { class: 'setup-step__body' }, body));
  }

  function question() {
    return h('div', { class: 'setup-question' },
      h('ul', { class: 'setup-checks' },
        h('li', { i18n: 'app.test.check1' }),
        h('li', { i18n: 'app.test.check2' })),
      h('p', { class: 'status status--info setup-note' }, h('span', { class: 'status__icon', 'aria-hidden': 'true' }, 'ℹ'),
        h('span', { class: 'status__text', i18n: 'app.test.scaled' })),
      h('p', { class: 'muted small', i18n: 'app.test.tip' }),
      h('h4', { class: 'setup-question__title', id: 'setup-question', tabindex: '-1', i18n: 'app.test.question' }),
      h('div', { class: 'setup-step__actions' },
        writeButton({ class: 'btn btn-primary btn-sm', id: 'setup-yes', onClick: answerYes }, t('app.test.yes')),
        h('button', { type: 'button', class: 'btn btn-sm', id: 'setup-no', onClick: () => deps.router.go('setup', 'adjust') }, t('app.test.no')),
        h('button', { type: 'button', class: 'btn-link', onClick: startTest, i18n: 'app.adjust.again' })));
  }

  function testRow(state) {
    let body;
    if (state === 'wait') body = h('p', { class: 'muted setup-step__state', i18n: 'app.setup.notDone' });
    else if (ui.asking) body = question();
    else {
      body = [
        h('p', { class: 'setup-step__state' }, h('b', { i18n: 'app.setup.notDone' }), ' · ', h('span', { i18n: 'app.test.intro' })),
        h('div', { class: 'setup-step__actions' },
          h('button', { type: 'button', class: 'btn btn-primary btn-sm', id: 'setup-test', onClick: startTest, i18n: 'app.setup.printTest' }))
      ];
    }
    return h('li', { class: 'setup-step is-' + state }, stepHead(2, state), h('div', { class: 'setup-step__body' }, body));
  }

  function renderCard() {
    const it = activeItem();
    const id = it ? it.id : null;
    if (id !== ui.lastId) {
      // Another template: its own state counts.
      ui.lastId = id;
      ui.asking = false;
      ui.recheck = false;
    }
    const t0 = tpls();
    const view = t0 && t0.view ? t0.view() : 'loading';
    const s = setupState({
      loaded: !!t0 && t0.isLoaded() && view !== 'loading',
      failed: view === 'error',
      template: it ? { ready: model.ready === true } : null,
      items: view === 'empty' ? [] : it ? [it] : [null],
      recheck: ui.recheck,
      asking: ui.asking
    });
    card.hidden = s.show === 'hidden';
    card.classList.toggle('setup-card--line', s.show === 'line');
    let content;
    if (s.show === 'line') {
      content = h('div', { class: 'setup-line' },
        h('h2', { class: 'sr-only', id: 'setup-title', i18n: 'app.setup.title' }),
        h('p', { class: 'setup-line__text' },
          h('span', { class: 'setup-line__ok', 'aria-hidden': 'true' }, '✓ '),
          h('span', { i18n: 'app.setup.ready' }), ' · ',
          h('button', { type: 'button', class: 'btn-link', id: 'setup-recheck', onClick: () => {
            ui.recheck = true;
            refresh();
            const first = card.querySelector('#setup-test');
            if (first) first.focus();
          }, i18n: 'app.setup.recheck' })));
    } else if (s.show === 'full') {
      content = [
        h('h2', { class: 'setup-card__title', id: 'setup-title', i18n: 'app.setup.title' }),
        h('p', { class: 'muted setup-card__intro', i18n: 'app.setup.intro' }),
        h('ol', { class: 'setup-steps' }, chequeRow(s.steps[0]), placeRow(s.steps[1]), testRow(s.steps[2]))
      ];
    }
    // A redraw keeps focus on the same control (by id, or by placement for the pictures).
    const active = card.contains(document.activeElement) ? document.activeElement : null;
    const keepId = active && active.id ? active.id : null;
    const keepPlace = active && active.dataset ? active.dataset.place : null;
    replaceChildren(card, h('div', { class: 'setup-card__content' }, content), msg);
    const again = keepId ? card.querySelector('#' + keepId)
      : keepPlace ? card.querySelector('.place-option[data-place="' + keepPlace + '"]') : null;
    if (again) again.focus();
  }

  // ---------- Wizard ----------
  function wizardArt(wiz) {
    const step = WIZARD_STEPS[wiz.step];
    const values = Object.values(wiz.m).flatMap((v) => Object.values(v));
    const ok = values.every((v) => typeof v === 'number' && Number.isFinite(v)) &&
      Number.isFinite(wiz.cheque.w) && Number.isFinite(wiz.cheque.h);
    const cheque = ok ? { w: wiz.cheque.w, h: wiz.cheque.h } : { w: ENBD.w, h: ENBD.h };
    return chequeArt({
      cheque,
      m: ok ? wiz.m : null,
      focus: step.focus,
      fields: ok ? fieldsFromMeasures(wiz.m) : null,
      nudge: { x: 0, y: 0 },
      lang: deps.wordsLang()
    });
  }

  function inputRange(key, wiz) {
    if (key === 'w') return [LIMITS.chequeWMin, LIMITS.chequeWMax];
    if (key === 'h') return [LIMITS.chequeHMin, LIMITS.chequeHMax];
    const name = key.split('.')[1];
    const edge = name === 'bottom' || name === 'line' ? wiz.cheque.h : wiz.cheque.w;
    return [0, Number.isFinite(edge) ? edge : LIMITS.chequeWMax];
  }

  function showWizardMessages(box, inputs, check, withErrors) {
    const lines = [];
    const bad = new Set(withErrors ? check.errors.map((e) => e.key) : []);
    if (withErrors) {
      for (const e of check.errors) {
        const text = wizardErrorText(e);
        if (!lines.some((l) => l.text === text)) lines.push({ kind: 'error', text });
      }
    }
    if (check.warnings.length) lines.push({ kind: 'warn', text: t('app.wiz.warn.edge') });
    for (const [key, input] of Object.entries(inputs)) {
      if (bad.has(key)) {
        input.setAttribute('aria-invalid', 'true');
        input.setAttribute('aria-describedby', box.id);
      } else {
        input.removeAttribute('aria-invalid');
        if (!lines.length) input.removeAttribute('aria-describedby');
        else input.setAttribute('aria-describedby', box.id);
      }
    }
    replaceChildren(box, lines.map((l) => h('p', { class: 'status status--' + l.kind, role: l.kind === 'error' ? 'alert' : 'status' },
      h('span', { class: 'status__icon', 'aria-hidden': 'true' }, l.kind === 'error' ? '✕' : '⚠'),
      h('span', { class: 'status__text' }, l.text))));
    return bad;
  }

  function renderWizard(focusTitle, showErrors) {
    const wiz = ui.wiz;
    const step = WIZARD_STEPS[wiz.step];
    const last = wiz.step === WIZARD_STEPS.length - 1;
    const inputs = {};
    // Errors are alerts and the warning a status line: no live region around them.
    const msgBox = h('div', { class: 'wizard__msg', id: 'wiz-msg' });
    const saveMsg = h('div', { class: 'status-region', id: 'wiz-save-msg' });
    let artBox = null;

    const redraw = () => {
      if (artBox) replaceChildren(artBox, wizardArt(wiz));
    };

    const fields = step.inputs.map((spec) => {
      const id = inputId(spec.key);
      const [min, max] = inputRange(spec.key, wiz);
      const value = wizardValue(wiz, spec.key);
      const input = h('input', { class: 'input input-num wiz-input', id, step: '0.1', min: cmNumber(min), max: cmNumber(max),
        value: typeof value === 'number' && Number.isFinite(value) ? formatCm(value, 1) : '' });
      numberField(input);
      input.addEventListener('input', () => {
        setWizardValue(wiz, spec.key, parseCm(input.value));
        wiz.dirty = true;
        redraw();
      });
      input.addEventListener('change', () => {
        const mm = parseCm(input.value);
        // Rounded to 0.1 cm (1 mm) once typing is done.
        if (mm !== null) {
          const rounded = round2(Math.round(mm));
          setWizardValue(wiz, spec.key, rounded);
          input.value = formatCm(rounded, 1);
        }
        showWizardMessages(msgBox, inputs, stepCheck(wiz.step, wiz), false);
        redraw();
      });
      input.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' && !event.ctrlKey && !event.metaKey) {
          event.preventDefault();
          input.dispatchEvent(new Event('change'));
          next();
        }
      });
      inputs[spec.key] = input;
      return h('div', { class: 'wiz-field' },
        h('label', { class: 'label', for: id, i18n: spec.label }),
        h('span', { class: 'wiz-field__row' }, withSpinButtons(input), h('span', { class: 'wiz-field__unit', i18n: 'app.unit.cm' })));
    });

    function next() {
      const check = stepCheck(wiz.step, wiz);
      const bad = showWizardMessages(msgBox, inputs, check, true);
      if (check.errors.length) {
        const first = step.inputs.find((s) => bad.has(s.key));
        if (first && inputs[first.key]) inputs[first.key].focus();
        else if (last) {
          // A field measured earlier no longer fits the cheque: go back to it.
          const key = check.errors[0].key.split('.')[0];
          const back = WIZARD_STEPS.findIndex((s) => s.focus === key || (key === 'w' || key === 'h') && s.focus === 'size');
          if (back >= 0) {
            wiz.step = back;
            renderWizard(false, true);
          }
        }
        return;
      }
      if (!last) {
        wiz.step++;
        renderWizard(true);
        return;
      }
      finish(saveMsg);
    }

    let body;
    if (step.focus === null) {
      body = placePicker({ cheque: wiz.cheque, place: wiz.cheque.place, size: 'lg', labelKey: 'app.place.title', selectOnArrow: true, onPick: (place) => {
        wiz.cheque.place = place;
        wiz.dirty = true;
      } });
    } else {
      artBox = h('div', { class: 'wizard__art', 'aria-live': 'off' }, wizardArt(wiz));
      body = [artBox, h('div', { class: 'wizard__inputs' }, fields)];
    }

    const screen = h('div', { class: 'card wizard' },
      // The title gets focus on each step and reads the step count with it.
      h('p', { class: 'wizard__count', id: 'wiz-count' }, h('span', { class: 'sr-only' }, t('app.wiz.title') + ', '),
        t('app.wiz.stepOf', { n: wiz.step + 1, total: WIZARD_STEPS.length })),
      h('h1', { class: 'wizard__title', id: 'setup-view-title', tabindex: '-1', 'aria-describedby': 'wiz-count', i18n: step.title }),
      h('p', { class: 'wizard__text', i18n: step.text }),
      wiz.step === 0 ? h('p', { class: 'muted small', i18n: 'app.wiz.ruler' }) : null,
      body,
      msgBox,
      saveMsg,
      h('div', { class: 'wizard__nav' },
        h('button', { type: 'button', class: 'btn-link wizard__cancel', onClick: cancelWizard, i18n: 'common.cancel' }),
        wiz.step > 0 ? h('button', { type: 'button', class: 'btn', onClick: () => {
          wiz.step--;
          renderWizard(true);
        }, i18n: 'app.wiz.back' }) : null,
        h('button', { type: 'button', class: 'btn btn-primary', id: 'wiz-next', onClick: next, i18n: last ? 'app.wiz.finish' : 'app.wiz.next' })));
    ui.screen = 'measure';
    replaceChildren(root, screen);
    if (step.inputs.length) {
      const bad = showWizardMessages(msgBox, inputs, stepCheck(wiz.step, wiz), !!showErrors);
      const first = showErrors ? step.inputs.find((s) => bad.has(s.key)) : null;
      if (first) {
        inputs[first.key].focus();
        return;
      }
    }
    if (focusTitle) screen.querySelector('#setup-view-title').focus();
  }

  async function finish(saveMsg) {
    const wiz = ui.wiz;
    const layout = finishLayout(wiz, model.nudge);
    const btn = root.querySelector('#wiz-next');
    if (btn) btn.setAttribute('aria-busy', 'true');
    const saved = await busyWhile(() => tpls().saveLayout(layout, { msgEl: saveMsg }));
    if (btn) btn.removeAttribute('aria-busy');
    if (!saved) return;
    ui.wiz = null;
    ui.asking = false;
    ui.recheck = false;
    deps.router.go('main');
    refresh();
    showStatus(msg, 'ok', t('app.wiz.saved'));
    const step3 = card.querySelector('#setup-test');
    if (step3) step3.focus();
  }

  /**
   * Asks before leaving the wizard with unsaved measures. Resolves true when
   * it may be left (nothing typed, or the person chose Leave).
   * @returns {Promise<boolean>}
   */
  async function confirmLeave() {
    if (!ui.wiz || !ui.wiz.dirty) {
      ui.wiz = null;
      return true;
    }
    const ok = await confirmDialog({ title: t('app.wiz.leave'), confirmLabel: t('app.wiz.leaveOk') });
    if (ok) ui.wiz = null;
    return ok;
  }

  async function cancelWizard() {
    if (await confirmLeave()) deps.router.go('main');
  }

  // ---------- Adjust screen ----------
  function renderAdjust(focusTitle) {
    if (!activeItem()) {
      deps.router.go('main');
      return;
    }
    const artBox = h('div', { class: 'adjust__art' });
    const now = h('p', { class: 'adjust__now', 'aria-live': 'polite' });
    const limit = h('p', { class: 'status status--warn adjust__limit', hidden: true },
      h('span', { class: 'status__icon', 'aria-hidden': 'true' }, '⚠'), h('span', { class: 'status__text' }));
    const buttons = {};

    const update = () => {
      replaceChildren(artBox, chequeArt({
        cheque: model.cheque, m: measuresFromFields(model.fields), fields: model.fields, nudge: model.nudge, lang: deps.wordsLang()
      }));
      now.textContent = t('app.adjust.now', { x: formatCm(model.nudge.x, 2), y: formatCm(model.nudge.y, 2) });
      let atLimit = false;
      for (const [dir, b] of Object.entries(buttons)) {
        const can = canMove(model.nudge, dir);
        if (can) b.removeAttribute('aria-disabled');
        else {
          b.setAttribute('aria-disabled', 'true');
          atLimit = true;
        }
      }
      limit.hidden = !atLimit;
      limit.lastChild.textContent = t('app.adjust.limit', { max: cmNumber(LIMITS.nudgeMax) });
    };

    const ARROWS = { up: '↑', down: '↓', left: '←', right: '→' };
    for (const dir of ['up', 'left', 'right', 'down']) {
      buttons[dir] = h('button', { type: 'button', class: 'btn adjust__btn adjust__btn--' + dir, id: 'adjust-' + dir,
        onClick: (event) => {
          if (unavailable(event.currentTarget)) return;
          const r = moveNudge(model.nudge, dir);
          if (!r.moved) return;
          model.nudge.x = r.nudge.x;
          model.nudge.y = r.nudge.y;
          deps.onNudge();
          update();
        } },
      h('span', { class: 'adjust__arrow', 'aria-hidden': 'true' }, ARROWS[dir]), h('span', { class: 'adjust__label', i18n: 'app.adjust.' + dir }));
    }

    const screen = h('div', { class: 'card adjust' },
      h('h1', { class: 'adjust__title', id: 'setup-view-title', tabindex: '-1', i18n: 'app.adjust.title' }),
      h('p', { i18n: 'app.adjust.text' }),
      artBox,
      // The arrows are physical: never mirrored.
      h('div', { class: 'adjust__cross', dir: 'ltr' }, buttons.up, buttons.left, buttons.right, buttons.down),
      now,
      limit,
      h('div', { class: 'adjust__actions' },
        h('button', { type: 'button', class: 'btn btn-primary', id: 'adjust-again', onClick: startTest, i18n: 'app.adjust.again' }),
        h('a', { href: '#main', class: 'adjust__one', onClick: (event) => {
          event.preventDefault();
          deps.router.go('main');
          deps.unlockPositions();
        }, i18n: 'app.adjust.oneItem' })),
      h('p', { class: 'list-back' }, h('a', { href: '#main' },
        h('span', { class: 'icon-dir', 'aria-hidden': 'true' }, '← '), h('span', { i18n: 'app.main.backToPrinting' }))));
    ui.screen = 'adjust';
    replaceChildren(root, screen);
    update();
    if (focusTitle) screen.querySelector('#setup-view-title').focus();
  }

  // ---------- Public ----------
  function refresh() {
    renderCard();
  }

  /**
   * Shows a setup screen: 'adjust' or the measure wizard (any other value).
   * @param {string} param
   */
  function show(param) {
    const focus = !deps.isBooting();
    if (param === 'adjust') renderAdjust(focus);
    else {
      if (!ui.wiz) ui.wiz = initialWizard(activeItem() ? { cheque: model.cheque, fields: model.fields } : null);
      renderWizard(focus);
    }
  }

  msg = h('div', { class: 'status-region', id: 'setup-msg' });
  onLangChange(() => {
    refresh();
    if (deps.router.current() === 'setup') {
      if (ui.screen === 'adjust') renderAdjust(false);
      else if (ui.wiz) renderWizard(false);
    }
  });

  return {
    refresh,
    show,
    confirmLeave,
    /** True while the wizard holds measures (it asks before being left). */
    isMeasuring: () => !!ui.wiz,
    startMeasure,
    chooseBank,
    /**
     * The page's own "Test print" button: while the open template is not
     * ready (or is being checked again), the card asks afterwards whether
     * the text lines up, as after its own test button.
     */
    testPrint() {
      if (activeItem() && (model.ready !== true || ui.recheck)) startTest();
      else deps.testPrint();
    },
    /** Brings the card's first step into view (the "Set up my cheque" button). */
    focusStart() {
      refresh();
      const first = card.querySelector('#setup-enbd');
      if (!first) return;
      first.scrollIntoView({ block: 'center' });
      first.focus({ preventScroll: true });
    }
  };
}
