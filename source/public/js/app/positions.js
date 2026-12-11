/*
 * fillmycheque - Text positions editor: table on wide screens, cards with steppers on phones
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { h } from '../lib/dom.js';
import { onLangChange, t } from '../lib/i18n.js';
import { numberField, withSpinButtons } from '../lib/number-field.js';
import { fieldWidth, formatCm, parseCm } from '../shared/cheque-geometry.js';
import { LIMITS } from '../shared/limits.js';
import { FIELD_KEYS, PT, SCAN_DX, SCAN_DY, validPt } from './cheque.js';

/** Dictionary keys of the row labels, as in the offline tool. */
export const POS_LABELS = Object.freeze({
  date: 'app.pos.label.date',
  payee: 'app.pos.label.payee',
  words1: 'app.pos.label.words1',
  words2: 'app.pos.label.words2',
  figures: 'app.pos.label.figures'
});

/** Dictionary keys of the short labels for the phone cards and change summaries. */
export const SHORT_LABELS = Object.freeze({
  date: 'app.pos.short.date',
  payee: 'app.pos.short.payee',
  words1: 'app.pos.short.words1',
  words2: 'app.pos.short.words2',
  figures: 'app.pos.short.figures',
  nudge: 'app.pos.short.nudge',
  cheque: 'app.pos.short.cheque'
});

/**
 * The editor shows positions from the real cheque's edges (stored value +
 * scan offset). Widths have no offset.
 */
export const OFF = Object.freeze({ x: SCAN_DX, y: SCAN_DY, w: 0 });

/** Phone steppers move 0.5 mm (shown as 0.05 cm); typing allows 0.01 cm. */
const MM_STEP = 0.5;
const PT_STEP = 0.25;
const RANGE = {
  x: [LIMITS.fieldXMin, LIMITS.fieldXMax],
  y: [LIMITS.fieldYMin, LIMITS.fieldYMax],
  w: [LIMITS.fieldWMin, LIMITS.fieldWMax]
};
const AXES = Object.freeze(['x', 'y', 'w']);
const RANGE_KEYS = Object.freeze({ x: 'app.pos.rangeX', y: 'app.pos.rangeY', w: 'app.pos.rangeW' });

/**
 * A stored length (mm) as shown on screen: centimetres with two decimals.
 * @param {number} mm
 * @returns {string}
 */
export function cmText(mm) {
  return formatCm(mm, 2);
}

/**
 * A stored length (mm) in a message: centimetres, trailing zeros dropped
 * ("2.5", "21.34", "0.05").
 * @param {number} mm
 * @returns {string}
 */
export function cmShort(mm) {
  return cmText(mm).replace(/\.?0+$/, '');
}

/**
 * The shown value (cm) of a stored position or width (mm).
 * @param {'x'|'y'|'w'} axis
 * @param {number} stored
 * @returns {string}
 */
export function shownCm(axis, stored) {
  return cmText(stored + OFF[axis]);
}

/**
 * The stored value (mm) of a value typed in cm on screen, or null when it is
 * not a number or outside the allowed range.
 * @param {'x'|'y'|'w'} axis
 * @param {string} text
 * @returns {number|null}
 */
export function storedFromCm(axis, text) {
  const mm = parseCm(text);
  if (mm === null) return null;
  const stored = mm - OFF[axis];
  return inRange(axis, stored) ? stored : null;
}

/**
 * Rounds to 0.01 (as the offline tool shows and saves positions).
 * @param {number} v
 * @returns {number}
 */
export const r2 = (v) => Math.round(v * 100) / 100;

/**
 * Positions, widths and shift as they are saved: rounded to 0.01 mm (a
 * missing or invalid width gives the V1 width), sizes valid or null.
 * @param {{ fields: object, nudge: object }} model
 * @returns {{ fields: Record<string, { x: number, y: number, w: number, pt: number|null }>, nudge: { x: number, y: number } }}
 */
export function snapshot(model) {
  const fields = {};
  for (const k of FIELD_KEYS) {
    const f = model.fields[k];
    fields[k] = { x: r2(f.x), y: r2(f.y), w: fieldWidth(k, f.w), pt: k === 'words2' ? null : validPt(f.pt) };
  }
  return { fields, nudge: { x: r2(+model.nudge.x || 0), y: r2(+model.nudge.y || 0) } };
}

/**
 * True when two position sets are the same once rounded.
 * @param {{ fields: object, nudge: object }} a
 * @param {{ fields: object, nudge: object }} b
 * @returns {boolean}
 */
export function samePositions(a, b) {
  const sa = snapshot(a);
  const sb = snapshot(b);
  return FIELD_KEYS.every((k) => sa.fields[k].x === sb.fields[k].x && sa.fields[k].y === sb.fields[k].y &&
    sa.fields[k].w === sb.fields[k].w && sa.fields[k].pt === sb.fields[k].pt) &&
    sa.nudge.x === sb.nudge.x && sa.nudge.y === sb.nudge.y;
}

/**
 * Describes edits in words with the numbers shown on screen, in cm, e.g.
 * "Date Y 2.63 cm → 2.58 cm; Amount size auto → 11". Two values that look
 * the same at 0.01 cm are shown with 0.001 cm.
 * @param {{ fields: object, nudge: object }} from
 * @param {{ fields: object, nudge: object }} to
 * @returns {string} empty when nothing changed
 */
export function describeEdits(from, to) {
  const a = snapshot(from);
  const b = snapshot(to);
  const parts = [];
  const size = (pt) => (pt === null ? t('detail.auto') : String(pt));
  const change = (what, from, to) => t('detail.change', { what, from: String(from), to: String(to) });
  const axisName = (axis) => (axis === 'w' ? t('app.pos.colW') : axis.toUpperCase());
  const axisOf = (k, axis) => t('detail.axis', { field: t(SHORT_LABELS[k]), axis: axisName(axis) });
  const cm = (from, to) => {
    const decimals = cmText(from) === cmText(to) ? 3 : 2;
    return [from, to].map((v) => t('app.unit.cmValue', { n: formatCm(v, decimals) }));
  };
  for (const k of FIELD_KEYS) {
    for (const axis of AXES) {
      if (a.fields[k][axis] !== b.fields[k][axis]) {
        parts.push(change(axisOf(k, axis), ...cm(a.fields[k][axis] + OFF[axis], b.fields[k][axis] + OFF[axis])));
      }
    }
    if (a.fields[k].pt !== b.fields[k].pt) {
      parts.push(change(t('detail.size', { field: t(SHORT_LABELS[k]) }), size(a.fields[k].pt), size(b.fields[k].pt)));
    }
  }
  for (const axis of ['x', 'y']) {
    if (a.nudge[axis] !== b.nudge[axis]) parts.push(change(axisOf('nudge', axis), ...cm(a.nudge[axis], b.nudge[axis])));
  }
  return parts.join(t('detail.separator'));
}

function inRange(axis, stored) {
  return stored >= RANGE[axis][0] && stored <= RANGE[axis][1];
}

/**
 * Message for a position or width typed outside the allowed range, in the
 * numbers shown on screen (cm; stored range plus the scan offset).
 * @param {'x'|'y'|'w'} axis
 * @returns {string}
 */
export function rangeText(axis) {
  // Rounded inward to 0.01 cm (0.1 mm), so both numbers shown are accepted.
  const lo = Math.ceil((RANGE[axis][0] + OFF[axis]) * 10 - 1e-9) / 10;
  const hi = Math.floor((RANGE[axis][1] + OFF[axis]) * 10 + 1e-9) / 10;
  return t(RANGE_KEYS[axis] || RANGE_KEYS.y, { min: cmShort(lo), max: cmShort(hi) });
}

/**
 * Message for a shift typed outside the allowed range (cm).
 * @returns {string}
 */
export function nudgeRangeText() {
  return t('app.pos.rangeNudge', { max: cmShort(LIMITS.nudgeMax) });
}

/**
 * Builds the editor. `model` ({ fields, nudge }) is edited in place; `base`
 * is the saved template the "(changed)" marks and "Reset to template" use.
 * @param {{ tableBody: HTMLElement, cards: HTMLElement, chips: HTMLElement, showAll: HTMLButtonElement,
 *   unlock: HTMLInputElement, lockText: HTMLElement, reset: HTMLButtonElement, nudgeX: HTMLInputElement,
 *   nudgeY: HTMLInputElement, nudgeAdmin: HTMLElement, note?: HTMLElement, nudgeNote?: HTMLElement,
 *   model: { fields: object, nudge: object },
 *   onChange: () => void, onHighlight: (field: string|null) => void, onLockChange: (locked: boolean) => void }} els
 * @returns {{ fill: () => void, setBase: (base: object) => void, setAdminChanged: (keys: string[]) => void,
 *   setLocked: (locked: boolean) => void, isLocked: () => boolean, showSizes: (usedPt: object) => void }}
 */
export function createPositions(els) {
  const { model } = els;
  let base = snapshot(model);
  let locked = true;
  let usedPt = {};
  let selected = 'date';
  let showingAll = false;
  const rows = {};
  const cards = {};

  // Short note next to the table when a typed value cannot be used.
  function note(el, text) {
    if (el && el.textContent !== text) el.textContent = text;
  }

  function changed() {
    markChanged();
    fillCards();
    els.onChange();
  }

  // Numbers stay left to right with Western digits in every language.
  function numberInput(id, label, step, extra) {
    return numberField(h('input', { class: 'input input-num', type: 'text', id, step, inputmode: 'decimal', autocomplete: 'off', dir: 'ltr',
      i18nAttr: { 'aria-label': label }, ...extra }));
  }

  // A label key with the field's name as its {field} placeholder.
  const named = (key, k, extra) => [key, { field: { key: POS_LABELS[k] }, ...extra }];

  function highlight(k) {
    return {
      onFocus: () => els.onHighlight(k),
      onBlur: () => els.onHighlight(null)
    };
  }

  // ---------- Table (wide screens) ----------
  // Positions and widths in cm with two decimals (0.01 cm = 0.1 mm).
  for (const k of FIELD_KEYS) {
    const x = numberInput('pos_' + k + '_x', named('app.pos.aria.x', k), '0.01', highlight(k));
    const y = numberInput('pos_' + k + '_y', named('app.pos.aria.y', k), '0.01', highlight(k));
    const w = numberInput('pos_' + k + '_w', named('app.pos.aria.w', k), '0.01',
      { min: cmShort(LIMITS.fieldWMin), max: cmShort(LIMITS.fieldWMax), ...highlight(k) });
    const admin = h('span', { class: 'badge badge--warn badge--admin', hidden: true }, '⚠ ', h('span', { i18n: 'app.pos.changedByAdmin' }));
    let pt = null;
    let ptMode = null;
    if (k !== 'words2') {
      pt = numberInput('pos_' + k + '_pt', named('app.pos.aria.pt', k), '0.25',
        { min: String(LIMITS.ptMin), max: String(LIMITS.ptMax), placeholder: String(PT), ...highlight(k) });
      ptMode = h('span', { class: 'ptMode', id: 'pos_' + k + '_ptm', i18n: 'app.pos.ptAuto' });
    }
    const tr = h('tr', { id: 'row_' + k },
      h('td', null, h('span', { class: 'pos-name', i18n: POS_LABELS[k] }), ' ', admin),
      h('td', { class: 'num' }, withSpinButtons(x), ' ', h('span', { i18n: 'app.unit.cm' })),
      h('td', { class: 'num' }, withSpinButtons(y), ' ', h('span', { i18n: 'app.unit.cm' })),
      h('td', { class: 'num' }, withSpinButtons(w), ' ', h('span', { i18n: 'app.unit.cm' })),
      k === 'words2' ? h('td', { class: 'muted', i18n: 'app.pos.sameAsLine1' }) : h('td', { class: 'num' }, withSpinButtons(pt), ' ', ptMode));
    els.tableBody.appendChild(tr);
    rows[k] = { tr, x, y, w, pt, ptMode, admin };

    for (const axis of AXES) {
      const input = rows[k][axis];
      // The model changes only on a usable typed value, so a stored value
      // that was never touched is saved exactly as it was (never re-rounded
      // to the 0.01 cm shown).
      input.addEventListener('input', () => {
        const stored = storedFromCm(axis, input.value);
        if (stored === null) return;
        note(els.note, '');
        model.fields[k][axis] = stored;
        changed();
      });
      // A value that was not used goes back to the one in use, with a reason.
      input.addEventListener('change', () => {
        if (storedFromCm(axis, input.value) === null) {
          input.value = shownCm(axis, fieldValue(k, axis));
          note(els.note, rangeText(axis) + ' ' + t('app.pos.kept'));
        }
      });
    }
    if (pt) {
      pt.addEventListener('input', () => {
        const raw = pt.value.trim();
        const v = validPt(raw);
        if (raw !== '' && v === null) return;
        // Sizes are kept in quarter points, like the saved template.
        model.fields[k].pt = v === null ? null : Math.round(v / PT_STEP) * PT_STEP;
        changed();
      });
      pt.addEventListener('change', () => {
        pt.value = model.fields[k].pt ?? '';
      });
    }
  }

  // ---------- Cards with steppers (phones) ----------
  function stepper(k, what, label) {
    const out = h('output', { class: 'stepper__value', 'aria-live': 'polite', dir: 'ltr' });
    const unit = what === 'pt' ? 'app.pos.pt' : 'app.unit.cm';
    const step = what === 'pt' ? PT_STEP : cmShort(MM_STEP);
    const args = { what: { key: label }, step, unit: { key: unit } };
    const minus = h('button', { type: 'button', class: 'btn stepper__btn', i18nAttr: { 'aria-label': named('app.pos.aria.minus', k, args) }, ...highlight(k) }, '−');
    const plus = h('button', { type: 'button', class: 'btn stepper__btn', i18nAttr: { 'aria-label': named('app.pos.aria.plus', k, args) }, ...highlight(k) }, '+');
    const apply = (dir) => {
      if (locked) return;
      if (what === 'pt') {
        const now = model.fields[k].pt ?? usedPt[k] ?? PT;
        const next = Math.min(LIMITS.ptMax, Math.max(LIMITS.ptMin, Math.round((now + dir * PT_STEP) / PT_STEP) * PT_STEP));
        model.fields[k].pt = next;
      } else {
        const next = r2(fieldValue(k, what) + dir * MM_STEP);
        if (!inRange(what, next)) return;
        model.fields[k][what] = next;
      }
      fillTable(k);
      changed();
    };
    minus.addEventListener('click', () => apply(-1));
    plus.addEventListener('click', () => apply(1));
    return { el: h('div', { class: 'stepper-row' }, h('span', { class: 'stepper-row__label', i18n: label }),
      h('span', { class: 'stepper', dir: 'ltr' }, minus, out, plus)), out, minus, plus };
  }

  for (const k of FIELD_KEYS) {
    const sx = stepper(k, 'x', 'app.pos.stepX');
    const sy = stepper(k, 'y', 'app.pos.stepY');
    const sw = stepper(k, 'w', 'app.pos.stepW');
    const sp = k === 'words2' ? null : stepper(k, 'pt', 'app.pos.stepPt');
    const auto = k === 'words2' ? null : h('button', { type: 'button', class: 'btn-link pos-card__auto', hidden: true,
      onClick: () => {
        if (locked) return;
        model.fields[k].pt = null;
        fillTable(k);
        changed();
      }, i18n: 'app.pos.backToAuto' });
    const admin = h('span', { class: 'badge badge--warn badge--admin', hidden: true }, '⚠ ', h('span', { i18n: 'app.pos.changedByAdmin' }));
    const card = h('div', { class: 'pos-card', id: 'card_' + k, dataset: { field: k } },
      h('div', { class: 'pos-card__head' }, h('b', { class: 'pos-name', i18n: POS_LABELS[k] }), ' ', admin),
      sx.el, sy.el, sw.el,
      sp ? sp.el : h('p', { class: 'muted small pos-card__note', i18n: 'app.pos.sizeSameAsLine1' }),
      auto);
    els.cards.appendChild(card);
    cards[k] = { card, sx, sy, sw, sp, auto, admin };

    const chip = h('button', { type: 'button', class: 'chip', 'aria-pressed': k === selected ? 'true' : 'false', dataset: { field: k },
      onClick: () => {
        selected = k;
        showingAll = false;
        layoutCards();
      }, i18n: SHORT_LABELS[k] });
    els.chips.appendChild(chip);
  }

  function layoutCards() {
    for (const k of FIELD_KEYS) {
      cards[k].card.classList.toggle('is-collapsed', !showingAll && k !== selected);
    }
    for (const chip of els.chips.querySelectorAll('.chip')) {
      chip.setAttribute('aria-pressed', !showingAll && chip.dataset.field === selected ? 'true' : 'false');
    }
    els.showAll.setAttribute('data-i18n', showingAll ? 'app.pos.showOne' : 'app.pos.showAll');
    els.showAll.textContent = t(showingAll ? 'app.pos.showOne' : 'app.pos.showAll');
    els.showAll.setAttribute('aria-expanded', showingAll ? 'true' : 'false');
  }
  els.showAll.addEventListener('click', () => {
    showingAll = !showingAll;
    layoutCards();
  });

  // ---------- Filling, marks and sizes ----------
  // A field's width in use: its own when valid, else the V1 width.
  function fieldValue(k, axis) {
    return axis === 'w' ? fieldWidth(k, model.fields[k].w) : model.fields[k][axis];
  }

  function fillTable(only) {
    for (const k of only ? [only] : FIELD_KEYS) {
      for (const axis of AXES) rows[k][axis].value = shownCm(axis, fieldValue(k, axis));
      if (rows[k].pt) rows[k].pt.value = model.fields[k].pt ?? '';
    }
  }

  function fillCards() {
    for (const k of FIELD_KEYS) {
      const c = cards[k];
      c.sx.out.textContent = t('app.unit.cmValue', { n: shownCm('x', fieldValue(k, 'x')) });
      c.sy.out.textContent = t('app.unit.cmValue', { n: shownCm('y', fieldValue(k, 'y')) });
      c.sw.out.textContent = t('app.unit.cmValue', { n: shownCm('w', fieldValue(k, 'w')) });
      if (c.sp) {
        const fixed = model.fields[k].pt;
        c.sp.out.textContent = fixed ? t('app.pos.ptValue', { n: fixed }) : t('app.pos.autoValue', { n: usedPt[k] ?? PT });
        c.auto.hidden = !fixed || locked;
      }
    }
  }

  function markChanged() {
    const now = snapshot(model);
    for (const k of FIELD_KEYS) {
      const a = now.fields[k];
      const b = base.fields[k];
      const isChanged = a.x !== b.x || a.y !== b.y || a.w !== b.w || a.pt !== b.pt;
      rows[k].tr.classList.toggle('changed', isChanged);
      cards[k].card.classList.toggle('changed', isChanged);
    }
  }

  function showSizes(sizes) {
    usedPt = { ...sizes };
    for (const k of FIELD_KEYS) {
      const r = rows[k];
      if (!r.pt) continue;
      r.pt.placeholder = String(r2(usedPt[k] ?? model.fields[k].pt ?? PT));
      r.ptMode.setAttribute('data-i18n', model.fields[k].pt ? 'app.pos.ptFixed' : 'app.pos.ptAuto');
      r.ptMode.textContent = t(model.fields[k].pt ? 'app.pos.ptFixed' : 'app.pos.ptAuto');
    }
    fillCards();
  }

  function setLocked(next) {
    locked = next;
    els.unlock.checked = !locked;
    els.lockText.setAttribute('data-i18n', locked ? 'app.pos.locked' : 'app.pos.unlocked');
    els.lockText.textContent = t(locked ? 'app.pos.locked' : 'app.pos.unlocked');
    for (const k of FIELD_KEYS) {
      for (const el of [rows[k].x, rows[k].y, rows[k].w, rows[k].pt]) if (el) el.disabled = locked;
      for (const s of [cards[k].sx, cards[k].sy, cards[k].sw, cards[k].sp]) {
        if (!s) continue;
        s.minus.disabled = locked;
        s.plus.disabled = locked;
      }
    }
    els.reset.disabled = locked;
    fillCards();
    els.onLockChange(locked);
  }

  // ---------- Shift (nudge), in cm ----------
  const nudgeFrom = (text) => {
    const mm = parseCm(text);
    return mm !== null && Math.abs(mm) <= LIMITS.nudgeMax ? mm : null;
  };
  for (const [input, axis] of [[els.nudgeX, 'x'], [els.nudgeY, 'y']]) {
    numberField(input);
    withSpinButtons(input);
    input.addEventListener('input', () => {
      const mm = nudgeFrom(input.value);
      if (mm === null) return;
      note(els.nudgeNote, '');
      model.nudge[axis] = mm;
      changed();
    });
    input.addEventListener('change', () => {
      if (nudgeFrom(input.value) === null) {
        if (input.value.trim() !== '') note(els.nudgeNote, nudgeRangeText() + ' ' + t('app.pos.kept'));
        input.value = cmText(model.nudge[axis]);
      }
    });
  }

  els.unlock.addEventListener('change', () => setLocked(!els.unlock.checked));
  els.reset.addEventListener('click', () => {
    for (const k of FIELD_KEYS) model.fields[k] = { ...base.fields[k] };
    model.nudge.x = base.nudge.x;
    model.nudge.y = base.nudge.y;
    api.fill();
    els.onChange();
  });

  const api = {
    /** Copies the model into every input (after loading a template or a reset). */
    fill() {
      fillTable();
      els.nudgeX.value = cmText(+model.nudge.x || 0);
      els.nudgeY.value = cmText(+model.nudge.y || 0);
      markChanged();
      fillCards();
    },
    /** Sets the saved positions the "(changed)" marks compare with. */
    setBase(next) {
      base = snapshot(next);
      markChanged();
    },
    /** Shows "changed by admin" next to the given field keys (and 'nudge'). */
    setAdminChanged(keys) {
      const set = new Set(keys || []);
      for (const k of FIELD_KEYS) {
        rows[k].admin.hidden = !set.has(k);
        cards[k].admin.hidden = !set.has(k);
      }
      els.nudgeAdmin.hidden = !set.has('nudge');
    },
    setLocked,
    isLocked: () => locked,
    showSizes
  };
  layoutCards();
  // The values in the phone cards are words too.
  onLangChange(fillCards);
  return api;
}
