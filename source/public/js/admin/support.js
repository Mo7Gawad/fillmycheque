/*
 * fillmycheque - admin support mode: view and adjust one user's templates with their permission
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { createCheque, FIELD_KEYS } from '../app/cheque.js';
import { base64ToBlob, blobToBase64, shrinkToJpeg } from '../app/photos.js';
import {
  cmShort, cmText, describeEdits, nudgeRangeText, POS_LABELS, rangeText, shownCm, SHORT_LABELS, snapshot, storedFromCm
} from '../app/positions.js';
import { PLACE_KEYS } from '../app/setup-art.js';
import { placePicker } from '../app/setup.js';
import { confirmDialog } from '../lib/dialog.js';
import { h, replaceChildren } from '../lib/dom.js';
import { bindAttr, onLangChange, t, tNodes, tParts } from '../lib/i18n.js';
import { numberField, withSpinButtons } from '../lib/number-field.js';
import { clearStatus, showStatus } from '../lib/status.js';
import { charCount } from '../lib/validate.js';
import { ENBD, fieldWidth, formatCm, parseCm, STANDARD_CHEQUE } from '../shared/cheque-geometry.js';
import { LIMITS } from '../shared/limits.js';
import { showAdminError } from './messages.js';
import { call } from './state.js';
import { withStepUp } from './stepup.js';

/**
 * Name the server gives a new version of a template: "<name> V2", then V3
 * and so on, skipping names the user already has ("Home V2" becomes
 * "Home V3"), cut to fit 60 characters. Mirrors the server so the save
 * panel can say which name will be created.
 * @param {string} original
 * @param {Array<{ name: string }>} items the user's templates
 * @returns {string}
 */
export function nextVersionName(original, items) {
  const key = (n) => String(n).normalize('NFC').toLowerCase();
  const cut = (text, max) => [...text].slice(0, max).join('').trimEnd();
  const taken = new Set(items.map((i) => key(i.name)));
  const m = /^(.*\S)\s+V(\d{1,4})$/.exec(original);
  const base = m ? m[1] : original;
  for (let n = m ? Number(m[2]) + 1 : 2; n < 10000; n++) {
    const suffix = ' V' + n;
    const name = cut(base, LIMITS.templateNameMax - suffix.length) + suffix;
    if (!taken.has(key(name))) return name;
  }
  return cut(base, LIMITS.templateNameMax);
}

/**
 * Words of the save button for each save mode.
 * @param {'new'|'overwrite'} mode
 * @returns {string}
 */
export function saveLabel(mode) {
  return t(mode === 'overwrite' ? 'admin.support.overwrite' : 'admin.support.saveNew');
}

/**
 * Badge text for a template the admin added or edited, or '' for none.
 * @param {{ origin?: { kind?: string }|null }} item
 * @returns {string}
 */
export function adminBadge(item) {
  const kind = item && item.origin && item.origin.kind;
  if (kind === 'added') return t('app.tpl.addedByAdmin');
  if (kind === 'edited') return t('app.tpl.editedByAdmin');
  return '';
}

/**
 * Text of the note counter, e.g. "22 / 200".
 * @param {string} text
 * @returns {string}
 */
export function noteCounter(text) {
  return t('common.counter', { n: charCount(text), max: LIMITS.supportNoteMax });
}

/** Names of the banks, by bank. */
export const BANK_KEYS = Object.freeze({ enbd: 'app.setup.enbd', other: 'app.setup.other' });

/**
 * The cheque after choosing a bank: Emirates NBD fills its size (19.5 x
 * 9.5 cm); the placement and the text positions are kept (the admin edits
 * them in the table).
 * @param {{ bank: string, w: number, h: number, place: string }} cheque
 * @param {'enbd'|'other'} bank
 * @returns {{ bank: string, w: number, h: number, place: string }}
 */
export function withBank(cheque, bank) {
  return bank === 'enbd' ? { ...cheque, bank: 'enbd', w: ENBD.w, h: ENBD.h } : { ...cheque, bank: 'other' };
}

/**
 * A cheque width ('w') or height ('h') typed in cm, as stored (mm), or null
 * when it is not a number or outside the limits.
 * @param {'w'|'h'} axis
 * @param {string} text
 * @returns {number|null}
 */
export function chequeSizeFromCm(axis, text) {
  const mm = parseCm(text);
  if (mm === null) return null;
  const [min, max] = axis === 'w' ? [LIMITS.chequeWMin, LIMITS.chequeWMax] : [LIMITS.chequeHMin, LIMITS.chequeHMax];
  return mm >= min && mm <= max ? mm : null;
}

/**
 * Message for a cheque size outside the limits, in cm.
 * @returns {string}
 */
export function chequeRangeText() {
  return t('admin.support.rangeCheque', {
    wmin: cmShort(LIMITS.chequeWMin), wmax: cmShort(LIMITS.chequeWMax),
    hmin: cmShort(LIMITS.chequeHMin), hmax: cmShort(LIMITS.chequeHMax)
  });
}

/**
 * A cheque in words: "Emirates NBD, 19.5 × 9.5 cm, Middle".
 * @param {{ bank: string, w: number, h: number, place: string }} c
 * @returns {string}
 */
export function chequeLabel(c) {
  return t('detail.chequeValue', {
    bank: t(BANK_KEYS[c.bank] || BANK_KEYS.other), w: cmShort(c.w), h: cmShort(c.h), place: t(PLACE_KEYS[c.place] || PLACE_KEYS.middle)
  });
}

/**
 * True when two cheques differ in bank, size or placement.
 * @param {object|undefined} a
 * @param {object|undefined} b
 * @returns {boolean}
 */
function chequeDiffers(a, b) {
  if (!a || !b) return false;
  return a.bank !== b.bank || a.w !== b.w || a.h !== b.h || a.place !== b.place;
}

/**
 * The edits of the support view in words: positions, widths, sizes and
 * shift as the app words them (cm), then the cheque, e.g. "Date Width
 * 5.20 cm → 4.90 cm; Cheque Emirates NBD, 19.5 × 9.5 cm, Middle → Other
 * bank, 18 × 8.5 cm, Right side".
 * @param {{ fields: object, nudge: object, cheque?: object }} from
 * @param {{ fields: object, nudge: object, cheque?: object }} to
 * @returns {string} empty when nothing changed
 */
export function supportEdits(from, to) {
  const parts = [];
  const text = describeEdits(from, to);
  if (text) parts.push(text);
  if (chequeDiffers(from.cheque, to.cheque)) {
    parts.push(t('detail.change', { what: t(SHORT_LABELS.cheque), from: chequeLabel(from.cheque), to: chequeLabel(to.cheque) }));
  }
  return parts.join(t('detail.separator'));
}

/**
 * The read-only line "Printer ready: Yes / Not yet".
 * @param {boolean} ready
 * @returns {string}
 */
export function readyText(ready) {
  return t('admin.support.ready', { state: t(ready ? 'admin.support.readyYes' : 'admin.support.readyNo') });
}

/**
 * The template's layout as the support view edits it: positions, widths
 * and shift as saved, and its cheque (the standard one when missing).
 * @param {{ fields: object, nudge: object, cheque?: object }} template
 * @returns {{ fields: object, nudge: object, cheque: object }}
 */
export function supportModel(template) {
  return { ...snapshot(template), cheque: { ...(template.cheque || STANDARD_CHEQUE) } };
}

const ROWS = [...FIELD_KEYS];
const AXES = Object.freeze(['x', 'y', 'w']);

function setInvalid(el, on) {
  if (on) el.setAttribute('aria-invalid', 'true');
  else el.removeAttribute('aria-invalid');
}

function firstName(user) {
  const name = String(user.name || '').trim();
  return name ? name.split(/\s+/)[0] : user.email;
}

/**
 * Wires the support view and the red banner.
 * @param {{ root: HTMLElement, banner: HTMLElement, goUsers: () => void, goSupport: () => void,
 *   findUser: (uid: string) => Promise<object|null> }} options
 * @returns {{ start: (entry: object) => Promise<void>, show: () => void, resume: (uid: string) => Promise<void>,
 *   active: () => boolean, reset: () => void }}
 */
export function createSupportView(options) {
  const { root, banner } = options;

  // ---------- Static layout ----------
  const status = h('div', { class: 'status-region', id: 'support-status' });
  const empty = h('div', { class: 'card support-empty' });
  function resetEmpty() {
    replaceChildren(empty,
      h('h1', { tabIndex: -1, id: 'support-empty-title', i18n: 'admin.support.title' }),
      h('p', { i18n: 'admin.support.emptyText' }),
      h('button', { type: 'button', class: 'btn btn-secondary', onClick: () => options.goUsers() },
        h('span', { class: 'icon-dir', 'aria-hidden': 'true' }, '← '), h('span', { i18n: 'admin.support.backToUsers' })));
  }
  resetEmpty();

  const listTitle = h('h2', { class: 'support-side__title', id: 'support-list-title' });
  const list = h('ul', { class: 'support-list', 'aria-labelledby': 'support-list-title' });
  const permsTitle = h('h2', { class: 'support-side__title' });
  const permEdit = h('li');
  const permPhoto = h('li');
  const side = h('div', { class: 'support-side' },
    h('section', { class: 'card' }, listTitle, list),
    h('section', { class: 'card perm-card', i18nAttr: { 'aria-label': 'admin.support.permsLabel' } }, permsTitle, h('ul', { class: 'perm-list' }, permEdit, permPhoto)));

  const sheet = h('div', { id: 'sheet' });
  const chequeEl = h('div', { id: 'cheque', role: 'img', i18nAttr: { 'aria-label': 'admin.support.previewLabel' } });
  sheet.appendChild(chequeEl);
  const sheetFit = h('div', { class: 'sheet-fit', id: 'sheet-fit' }, sheet);
  // The cheque is never mirrored: it is laid out as it prints.
  const preview = h('div', { class: 'preview', id: 'support-preview', dir: 'ltr' }, sheetFit);
  const photoInfo = h('div', { class: 'status-region' });
  const photoFile = h('input', { class: 'photo-file', type: 'file', id: 'support-photo-file', accept: 'image/*' });
  const photoPick = h('label', { class: 'btn btn-sm', for: 'support-photo-file', i18n: 'admin.support.replacePhotoPick' });
  const photoTools = h('div', { class: 'support-photo-tools', hidden: true }, photoFile, photoPick,
    h('span', { class: 'muted small', i18n: 'admin.support.photoShrink' }));

  // Cheque: bank, size (cm, one decimal) and placement on the page.
  const bankSelect = h('select', { class: 'input', id: 'sup-bank' },
    h('option', { value: 'enbd', i18n: BANK_KEYS.enbd }),
    h('option', { value: 'other', i18n: BANK_KEYS.other }));
  const sizeInput = (id, axis) => numberField(h('input', { class: 'input input-num', id, type: 'text', dir: 'ltr', step: '0.1',
    min: cmShort(axis === 'w' ? LIMITS.chequeWMin : LIMITS.chequeHMin), max: cmShort(axis === 'w' ? LIMITS.chequeWMax : LIMITS.chequeHMax) }));
  const chequeW = sizeInput('sup-cw', 'w');
  const chequeH = sizeInput('sup-ch', 'h');
  const placeWrap = h('div', { class: 'support-place' });
  const readyLine = h('p', { class: 'support-ready', id: 'sup-ready' });
  const chequeNote = h('p', { class: 'pos-note', 'aria-live': 'polite' });
  const chequeCard = h('section', { class: 'card support-cheque', 'aria-labelledby': 'support-cheque-title' },
    h('h2', { id: 'support-cheque-title', i18n: 'admin.support.cheque' }),
    readyLine,
    h('div', { class: 'support-cheque__grid' },
      h('div', { class: 'field' }, h('label', { class: 'label', for: 'sup-bank', i18n: 'admin.support.bank' }), bankSelect),
      h('div', { class: 'field' }, h('label', { class: 'label', for: 'sup-cw', i18n: 'admin.support.chequeW' }), withSpinButtons(chequeW)),
      h('div', { class: 'field' }, h('label', { class: 'label', for: 'sup-ch', i18n: 'admin.support.chequeH' }), withSpinButtons(chequeH))),
    chequeNote,
    placeWrap,
    h('p', { class: 'muted small', i18n: 'admin.support.chequeHint' }));

  const posTitle = h('h2', { id: 'support-pos-title' });
  const posReason = h('div', { class: 'status-region' });
  const posBody = h('tbody');
  // The shift in cm with two decimals (stored in mm).
  const nudgeInput = (id) => numberField(h('input', { class: 'input input-num', id, type: 'text', dir: 'ltr', step: '0.01',
    min: '-' + cmShort(LIMITS.nudgeMax), max: cmShort(LIMITS.nudgeMax) }));
  const nudgeX = nudgeInput('sup-nx');
  const nudgeY = nudgeInput('sup-ny');
  const posNote = h('p', { class: 'pos-note', 'aria-live': 'polite' });
  const changes = h('p', { class: 'changes', 'aria-live': 'polite' });
  const posCard = h('section', { class: 'card', 'aria-labelledby': 'support-pos-title' },
    posTitle,
    posReason,
    h('p', { class: 'muted small', i18n: 'admin.support.posHelp' }),
    h('div', { class: 'table-wrap' },
      h('table', { class: 'pos-table support-pos' },
        h('thead', null, h('tr', null,
          h('th', { scope: 'col', i18n: 'admin.support.colText' }),
          h('th', { scope: 'col' }, h('span', { class: 'only-wide', i18n: 'admin.support.colX' }), h('span', { class: 'only-narrow', i18n: 'admin.support.colXShort' })),
          h('th', { scope: 'col' }, h('span', { class: 'only-wide', i18n: 'admin.support.colY' }), h('span', { class: 'only-narrow', i18n: 'admin.support.colYShort' })),
          h('th', { scope: 'col', i18n: 'admin.support.colW' }),
          h('th', { scope: 'col' }, h('span', { class: 'only-wide', i18n: 'admin.support.colPt' }), h('span', { class: 'only-narrow', i18n: 'app.pos.pt' })))),
        posBody)),
    h('div', { class: 'nudge support-nudge' },
      h('label', { class: 'label', for: 'sup-nx', i18n: 'admin.support.nudgeX' }), withSpinButtons(nudgeX),
      h('label', { class: 'label', for: 'sup-ny', i18n: 'admin.support.nudgeY' }), withSpinButtons(nudgeY)),
    posNote,
    changes);

  // Save panel
  const saveTitle = h('h2', { id: 'support-save-title' });
  const radioNew = h('input', { type: 'radio', name: 'sup-mode', id: 'sup-mode-new', value: 'new', checked: true });
  const radioOver = h('input', { type: 'radio', name: 'sup-mode', id: 'sup-mode-over', value: 'overwrite' });
  const newHint = h('span', { class: 'muted small radio__hint', id: 'sup-mode-new-hint' });
  const overHint = h('span', { class: 'muted small radio__hint', id: 'sup-mode-over-hint', i18n: 'admin.support.overHint' });
  radioNew.setAttribute('aria-describedby', 'sup-mode-new-hint');
  radioOver.setAttribute('aria-describedby', 'sup-mode-over-hint');
  const confirmBox = h('input', { type: 'checkbox', id: 'sup-confirm' });
  const confirmRow = h('label', { class: 'tick confirm-tick', for: 'sup-confirm', hidden: true }, confirmBox,
    ' ', h('span', { i18n: 'admin.support.confirmOverwrite' }));
  const note = h('textarea', { class: 'input note-input', id: 'sup-note', rows: '2', dir: 'auto', maxlength: String(LIMITS.supportNoteMax * 2),
    'aria-describedby': 'sup-note-count' });
  const noteCount = h('p', { class: 'counter', id: 'sup-note-count', 'aria-live': 'polite', dir: 'ltr' }, noteCounter(''));
  const saveBtn = h('button', { type: 'button', class: 'btn btn-primary', id: 'sup-save' }, saveLabel('new'));
  const saveStatus = h('div', { class: 'status-region', id: 'sup-save-status' });
  const reloadBtn = h('button', { type: 'button', class: 'btn btn-secondary', hidden: true, i18n: 'admin.support.reload' });
  const savePanel = h('section', { class: 'card save-panel', 'aria-labelledby': 'support-save-title' },
    saveTitle,
    h('fieldset', { class: 'radio-group' },
      h('legend', { class: 'sr-only', i18n: 'admin.support.howToSave' }),
      h('label', { class: 'radio', for: 'sup-mode-new' }, radioNew,
        h('span', null, h('b', { i18n: 'admin.support.modeNew' }), newHint)),
      h('label', { class: 'radio', for: 'sup-mode-over' }, radioOver,
        h('span', null, h('b', { i18n: 'admin.support.modeOver' }), overHint))),
    confirmRow,
    h('div', { class: 'field' },
      h('label', { class: 'label', for: 'sup-note', i18n: 'admin.support.noteLabel' }),
      note, noteCount),
    saveStatus,
    h('div', { class: 'row save-actions' }, saveBtn, reloadBtn));
  const readOnlyPanel = h('section', { class: 'card save-panel', hidden: true });

  const main = h('div', { class: 'support-main' }, preview, photoInfo, photoTools, chequeCard, posCard, savePanel, readOnlyPanel);
  const layout = h('div', { class: 'support-layout' }, side, main);
  const title = h('h1', { class: 'sr-only', id: 'support-title', tabIndex: -1, i18n: 'admin.support.title' });
  replaceChildren(root, title, status, empty, layout);

  const cheque = createCheque({ sheetEl: sheet, chequeEl });

  // ---------- State ----------
  let session = null; // { user, items }
  let current = null; // template from the server
  let model = null; // { fields, nudge, cheque } being edited
  let base = null;
  let photoUrl = null;
  let busy = false;
  let loadSeq = 0;
  // Email of a support session found still open after a reload.
  let resumedEmail = '';

  const canEdit = () => Boolean(session && session.user.perms && session.user.perms.editPositions !== false);
  const canPhoto = () => Boolean(session && session.user.perms && session.user.perms.photo);
  const mode = () => (radioOver.checked ? 'overwrite' : 'new');

  // ---------- Banner ----------
  const bannerText = h('span', { class: 'support-banner__text' });
  const exitBtn = h('button', { type: 'button', class: 'btn btn-sm support-banner__exit', onClick: () => exit(), i18n: 'admin.support.exit' });
  replaceChildren(banner, h('div', { class: 'support-banner__inner' },
    h('span', { class: 'support-banner__dot', 'aria-hidden': 'true' }, '●'), bannerText, exitBtn));

  function paintBanner(email) {
    banner.hidden = !email;
    replaceChildren(bannerText, h('span', { i18n: 'admin.support.banner' }, h('strong', { 'data-slot': 'email', dir: 'ltr' }, email || '')));
  }

  // ---------- Unsaved edits ----------
  /** True while the open template has edits that are not saved yet. */
  const dirty = () => Boolean(session && model && base && supportEdits(base, model));

  function confirmDiscard() {
    return confirmDialog({
      title: t('admin.support.discardTitle'),
      body: [h('p', null, tNodes('admin.support.discardText', { name: current ? current.name : '' }))],
      confirmLabel: t('admin.support.discard'),
      cancelLabel: t('app.tpl.keepEditing'),
      danger: true
    });
  }

  // Closing or reloading the tab would lose the edits too.
  window.addEventListener('beforeunload', (event) => {
    if (!dirty()) return;
    event.preventDefault();
    event.returnValue = '';
  });

  // ---------- Preview ----------
  function fitPreview() {
    if (layout.hidden || root.hidden) return;
    const style = getComputedStyle(preview);
    const room = preview.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const width = sheet.offsetWidth;
    const scale = width > 0 && room > 0 ? Math.min(1, room / width) : 1;
    sheetFit.style.setProperty('--s', String(scale));
  }
  window.addEventListener('resize', fitPreview);

  function render() {
    if (!model) return;
    cheque.setGeometry(model.cheque);
    cheque.render({ sample: true, fields: model.fields, nudge: model.nudge, values: {}, toggles: {} });
    fitPreview();
    const text = supportEdits(base, model);
    changes.textContent = text ? t('admin.support.changed', { changes: text }) : t('admin.support.noChanges');
    changes.classList.toggle('changes--on', Boolean(text));
    paintSave();
  }

  function setPhotoUrl(url) {
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    photoUrl = url;
    cheque.setPhoto(url);
  }

  async function loadPhoto(item, seq) {
    setPhotoUrl(null);
    clearStatus(photoInfo);
    // Only a photo kept in their account can be replaced: uploading one for a
    // device-only template would override the user's own choice.
    photoTools.hidden = !(canPhoto() && item.photoOnline);
    if (!canPhoto()) {
      // Not even requested: the server would refuse it anyway.
      showStatus(photoInfo, 'info', t('admin.support.photoNotAllowed'));
      return;
    }
    if (!item.photoOnline) {
      showStatus(photoInfo, 'info', t('admin.support.noPhoto'));
      return;
    }
    try {
      const photo = await call('GET', supportPath('/templates/' + encodeURIComponent(item.id) + '/photo'));
      if (seq !== loadSeq) return;
      setPhotoUrl(URL.createObjectURL(base64ToBlob(photo.data, photo.mime)));
      showStatus(photoInfo, 'info', t('admin.support.ownPhoto'));
    } catch (err) {
      if (seq !== loadSeq || err.error === 'signed_out') return;
      if (err.error === 'not_found') {
        showStatus(photoInfo, 'info', t('admin.support.noPhoto'));
      } else {
        showAdminError(photoInfo, err);
      }
    }
  }

  // ---------- Positions table ----------
  const inputs = {};

  function numberInput(id, labelKey, key, step) {
    return numberField(h('input', { class: 'input input-num', id, type: 'text', dir: 'ltr', step,
      i18nAttr: { 'aria-label': [labelKey, { field: { key: POS_LABELS[key] } }] } }));
  }

  function buildRows() {
    const rows = ROWS.map((key) => {
      // Positions and widths in cm with two decimals (0.01 cm = 0.1 mm).
      const x = numberInput('sup-' + key + '-x', 'admin.support.aria.x', key, '0.01');
      const y = numberInput('sup-' + key + '-y', 'admin.support.aria.y', key, '0.01');
      const w = numberInput('sup-' + key + '-w', 'admin.support.aria.w', key, '0.01');
      w.min = cmShort(LIMITS.fieldWMin);
      w.max = cmShort(LIMITS.fieldWMax);
      const pt = key === 'words2'
        ? h('span', { class: 'muted small' }, h('span', { class: 'only-wide', i18n: 'app.pos.sameAsLine1' }),
          h('span', { class: 'only-narrow', i18n: 'admin.support.sameShort' }))
        : numberInput('sup-' + key + '-pt', 'admin.support.aria.pt', key, '0.25');
      if (key !== 'words2') {
        pt.min = String(LIMITS.ptMin);
        pt.max = String(LIMITS.ptMax);
        bindAttr(pt, 'placeholder', 'detail.auto');
      }
      inputs[key] = { x, y, w, pt: key === 'words2' ? null : pt };
      // Only the box typed in is read, so a value that was never touched
      // is saved exactly as stored (never re-rounded to the 0.01 cm shown).
      for (const axis of AXES) inputs[key][axis].addEventListener('input', () => onFieldInput(key, axis));
      if (inputs[key].pt) inputs[key].pt.addEventListener('input', () => onFieldInput(key, 'pt'));
      return h('tr', null,
        h('th', { scope: 'row' }, h('span', { class: 'only-wide', i18n: POS_LABELS[key] }), h('span', { class: 'only-narrow', i18n: SHORT_LABELS[key] })),
        h('td', null, withSpinButtons(x)), h('td', null, withSpinButtons(y)), h('td', null, withSpinButtons(w)),
        h('td', null, key === 'words2' ? pt : withSpinButtons(pt)));
    });
    replaceChildren(posBody, rows);
  }
  buildRows();

  const rowInputs = (key) => [inputs[key].x, inputs[key].y, inputs[key].w, inputs[key].pt].filter(Boolean);
  // Range messages of the boxes that hold a value that cannot be used.
  const problems = new Map();
  function showProblems() {
    posNote.textContent = [...new Set(problems.values())].join(' ');
  }

  function fillInputs() {
    for (const key of ROWS) {
      const f = model.fields[key];
      inputs[key].x.value = shownCm('x', f.x);
      inputs[key].y.value = shownCm('y', f.y);
      inputs[key].w.value = shownCm('w', fieldWidth(key, f.w));
      if (inputs[key].pt) inputs[key].pt.value = f.pt === null ? '' : String(f.pt);
      for (const input of rowInputs(key)) input.removeAttribute('aria-invalid');
    }
    nudgeX.value = cmText(model.nudge.x);
    nudgeY.value = cmText(model.nudge.y);
    for (const input of [nudgeX, nudgeY]) input.removeAttribute('aria-invalid');
    problems.clear();
    posNote.textContent = '';
    fillCheque();
  }

  function setReadOnly(on) {
    for (const key of ROWS) {
      for (const input of rowInputs(key)) input.readOnly = on;
    }
    nudgeX.readOnly = on;
    nudgeY.readOnly = on;
    chequeW.readOnly = on;
    chequeH.readOnly = on;
    bankSelect.disabled = on;
    paintPlace();
  }

  function onFieldInput(key, what) {
    const input = inputs[key][what];
    const id = key + '.' + what;
    let ok;
    if (what === 'pt') {
      const text = input.value.trim();
      const value = parseFloat(text);
      ok = text === '' || (Number.isFinite(value) && value >= LIMITS.ptMin && value <= LIMITS.ptMax);
      if (ok) model.fields[key].pt = text === '' ? null : Math.round(value * 100) / 100;
      else problems.set(id, t('admin.support.ptRange', { min: LIMITS.ptMin, max: LIMITS.ptMax }));
    } else {
      const stored = storedFromCm(what, input.value);
      ok = stored !== null;
      if (ok) model.fields[key][what] = stored;
      else problems.set(id, rangeText(what));
    }
    if (ok) problems.delete(id);
    setInvalid(input, !ok);
    showProblems();
    render();
  }

  function onNudgeInput(axis, input) {
    const mm = parseCm(input.value);
    const ok = mm !== null && Math.abs(mm) <= LIMITS.nudgeMax;
    setInvalid(input, !ok);
    if (ok) {
      model.nudge[axis] = mm;
      problems.delete('nudge.' + axis);
    } else {
      problems.set('nudge.' + axis, nudgeRangeText());
    }
    showProblems();
    render();
  }
  nudgeX.addEventListener('input', () => onNudgeInput('x', nudgeX));
  nudgeY.addEventListener('input', () => onNudgeInput('y', nudgeY));

  // ---------- Cheque ----------
  function paintPlace() {
    if (!model) return;
    replaceChildren(placeWrap, placePicker({
      cheque: model.cheque, place: model.cheque.place, size: 'sm', labelKey: 'admin.support.place',
      unavailable: !canEdit(),
      onPick: (place) => {
        if (!canEdit() || place === model.cheque.place) return;
        model.cheque = { ...model.cheque, place };
        render();
      }
    }));
  }

  function paintReady() {
    readyLine.textContent = current ? readyText(current.ready === true) : '';
  }

  function fillCheque() {
    bankSelect.value = model.cheque.bank;
    chequeW.value = formatCm(model.cheque.w, 1);
    chequeH.value = formatCm(model.cheque.h, 1);
    for (const input of [chequeW, chequeH]) input.removeAttribute('aria-invalid');
    chequeNote.textContent = '';
    paintReady();
    paintPlace();
  }

  bankSelect.addEventListener('change', () => {
    if (!model || !canEdit()) return;
    model.cheque = withBank(model.cheque, bankSelect.value === 'enbd' ? 'enbd' : 'other');
    if (model.cheque.bank === 'enbd') {
      // Emirates NBD fills its size; the text positions are kept.
      chequeW.value = formatCm(model.cheque.w, 1);
      chequeH.value = formatCm(model.cheque.h, 1);
      for (const input of [chequeW, chequeH]) input.removeAttribute('aria-invalid');
      chequeNote.textContent = '';
      paintPlace();
    }
    render();
  });

  for (const [axis, input] of [['w', chequeW], ['h', chequeH]]) {
    input.addEventListener('input', () => {
      if (!model) return;
      const mm = chequeSizeFromCm(axis, input.value);
      setInvalid(input, mm === null);
      if (mm !== null) model.cheque = { ...model.cheque, [axis]: mm };
      const bad = chequeW.hasAttribute('aria-invalid') || chequeH.hasAttribute('aria-invalid');
      chequeNote.textContent = bad ? chequeRangeText() : '';
      if (mm !== null) paintPlace();
      render();
    });
  }

  function hasInvalid() {
    return Boolean(root.querySelector('.support-pos [aria-invalid], .support-nudge [aria-invalid], .support-cheque [aria-invalid]'));
  }

  // ---------- Save panel ----------
  function paintSave() {
    if (!session || !current) return;
    const over = mode() === 'overwrite';
    confirmRow.hidden = !over;
    if (!over) confirmBox.checked = false;
    saveBtn.textContent = saveLabel(mode());
    saveBtn.classList.toggle('btn-danger', over);
    saveBtn.classList.toggle('btn-primary', !over);
    newHint.textContent = t('admin.support.newHint', { name: nextVersionName(current.name, session.items) });
    noteCount.textContent = noteCounter(note.value);
    const tooLong = charCount(note.value) > LIMITS.supportNoteMax;
    noteCount.classList.toggle('is-over', tooLong);
    setInvalid(note, tooLong);
    const changed = Boolean(supportEdits(base, model));
    saveBtn.disabled = busy || !changed || tooLong || hasInvalid() || (over && !confirmBox.checked);
  }
  for (const el of [radioNew, radioOver, confirmBox]) el.addEventListener('change', paintSave);
  note.addEventListener('input', paintSave);

  async function save() {
    if (saveBtn.disabled || !current) return;
    busy = true;
    paintSave();
    clearStatus(saveStatus);
    reloadBtn.hidden = true;
    const body = {
      mode: mode(),
      baseRev: current.rev,
      ...snapshot(model),
      // Bank, size and placement; a change asks the user to test again.
      cheque: { ...model.cheque }
    };
    if (body.mode === 'overwrite') body.confirmOverwrite = true;
    const text = note.value.trim();
    if (text) body.note = text;
    try {
      const answer = await call('POST', supportPath('/templates/' + encodeURIComponent(current.id) + '/save'), body);
      const saved = answer.template;
      const item = {
        id: saved.id, name: saved.name, rev: saved.rev, origin: saved.origin, updatedBy: saved.updatedBy,
        updatedAt: saved.updatedAt, photoOnline: Boolean(saved.photoOnline)
      };
      const at = session.items.findIndex((i) => i.id === saved.id);
      if (at === -1) session.items.push(item);
      else session.items[at] = { ...session.items[at], ...item };
      note.value = '';
      radioNew.checked = true;
      confirmBox.checked = false;
      paintList();
      await openTemplate(saved.id, { keepStatus: true, force: true });
      showStatus(saveStatus, 'ok', tParts(body.mode === 'new' ? 'admin.support.savedNew' : 'admin.support.overwritten',
        { name: { strong: saved.name } }));
    } catch (err) {
      if (err.error === 'signed_out') return;
      showAdminError(saveStatus, err);
      if (err.error === 'conflict') reloadBtn.hidden = false;
      if (err.error === 'edit_not_allowed') {
        session.user.perms = { ...session.user.perms, editPositions: false };
        paintPerms();
        applyPermissions();
      }
      if (err.error === 'support_not_started') endLocally();
    } finally {
      busy = false;
      paintSave();
    }
  }
  saveBtn.addEventListener('click', save);
  reloadBtn.addEventListener('click', async () => {
    if (!current) return;
    if (dirty() && !(await confirmDiscard())) return;
    openTemplate(current.id, { force: true });
  });

  // ---------- Photo replace ----------
  photoFile.addEventListener('change', async () => {
    const file = photoFile.files && photoFile.files[0];
    photoFile.value = '';
    if (!file || !current) return;
    const ok = await confirmDialog({
      title: t('admin.support.replaceTitle'),
      body: [h('p', null, tNodes('admin.support.replaceText', { name: current.name }))],
      confirmLabel: t('admin.support.replacePhoto'),
      danger: true
    });
    if (!ok) return;
    clearStatus(photoInfo);
    showStatus(photoInfo, 'info', t('admin.support.sending'));
    try {
      const blob = await shrinkToJpeg(file);
      const data = await blobToBase64(blob);
      const body = { data };
      const text = note.value.trim();
      if (text && charCount(text) <= LIMITS.supportNoteMax) body.note = text;
      await call('PUT', supportPath('/templates/' + encodeURIComponent(current.id) + '/photo'), body);
      const item = session.items.find((i) => i.id === current.id);
      if (item) item.photoOnline = true;
      await loadPhoto({ ...(item || current), photoOnline: true }, loadSeq);
      showStatus(photoInfo, 'ok', t('admin.support.photoReplaced'));
    } catch (err) {
      if (err && err.error === 'signed_out') return;
      if (err && err.error === 'photo_not_online') {
        const item = session && session.items.find((i) => i.id === current.id);
        if (item) item.photoOnline = false;
        photoTools.hidden = true;
      }
      // The user changed the template meanwhile (perhaps keeping the photo
      // on their device only): reloading shows its current state.
      if (err && err.error === 'conflict') reloadBtn.hidden = false;
      if (err && err.message === 'unreadable') showAdminError(photoInfo, 'invalid_photo');
      else showAdminError(photoInfo, err);
    }
  });

  // ---------- Template list and permissions ----------
  function paintList() {
    const name = firstName(session.user);
    listTitle.textContent = t('admin.support.listTitle', { name: session.user.name || session.user.email });
    permsTitle.textContent = t('admin.support.allows', { name });
    if (!session.items.length) {
      replaceChildren(list, h('li', { class: 'muted', i18n: 'admin.support.noTemplates' }));
      return;
    }
    replaceChildren(list, session.items.map((item) => {
      const badge = adminBadge(item);
      const on = current && current.id === item.id;
      return h('li', null, h('button', {
        type: 'button',
        class: ['support-list__item', on ? 'is-current' : ''],
        'aria-current': on ? 'true' : null,
        onClick: () => openTemplate(item.id)
      }, h('bdi', { class: 'support-list__name' }, item.name), badge ? h('span', { class: 'badge badge--warn' }, badge) : null));
    }));
  }

  function paintPerms() {
    const edit = canEdit();
    const photo = canPhoto();
    const state = (on) => (on ? '✓ ' : '✕ ') + t(on ? 'admin.support.on' : 'admin.support.off');
    replaceChildren(permEdit, h('span', { class: edit ? 'perm perm--on' : 'perm perm--off' }, state(edit)), ' ', t('admin.support.permEdit'));
    replaceChildren(permPhoto, h('span', { class: photo ? 'perm perm--on' : 'perm perm--off' }, state(photo)), ' ', t('admin.support.permPhoto'));
  }

  function applyPermissions() {
    const edit = canEdit();
    setReadOnly(!edit);
    savePanel.hidden = !edit;
    readOnlyPanel.hidden = edit;
    clearStatus(posReason);
    if (!edit) {
      const reason = t('admin.support.readOnly', { name: firstName(session.user) });
      showStatus(posReason, 'info', reason);
      replaceChildren(readOnlyPanel, h('h2', { i18n: 'admin.support.savingOff' }),
        h('p', { class: 'muted' }, reason + ' ' + t('admin.support.turnOn')));
    }
  }

  function supportPath(rest) {
    return '/api/admin/support/' + encodeURIComponent(session.user.id) + rest;
  }

  async function openTemplate(id, opts = {}) {
    if (!opts.force && dirty() && !(await confirmDiscard())) return;
    const seq = ++loadSeq;
    if (!opts.keepStatus) clearStatus(saveStatus);
    reloadBtn.hidden = true;
    clearStatus(status);
    try {
      const answer = await call('GET', supportPath('/templates/' + encodeURIComponent(id)));
      if (seq !== loadSeq) return;
      current = answer.template;
      base = supportModel(current);
      model = supportModel(current);
      paintTitles();
      fillInputs();
      applyPermissions();
      paintList();
      main.hidden = false;
      render();
      fitPreview();
      const item = session.items.find((i) => i.id === id) || current;
      await loadPhoto(item, seq);
    } catch (err) {
      if (seq !== loadSeq || err.error === 'signed_out') return;
      showAdminError(status, err);
      if (err.error === 'support_not_started') endLocally();
    }
  }

  function paintTitles() {
    if (!current || !session) return;
    posTitle.textContent = t('admin.support.posTitle', { name: current.name });
    saveTitle.textContent = t('admin.support.saveTitle', { name: firstName(session.user) });
  }

  // Text built from the data is worded again after a language change; the
  // edits in the table are kept.
  onLangChange(() => {
    if (session) {
      paintPerms();
      paintList();
      paintTitles();
      paintBanner(session.user.email);
      if (current) {
        applyPermissions();
        paintReady();
        if (chequeNote.textContent) chequeNote.textContent = chequeRangeText();
        render();
      }
    }
  });

  // ---------- Session ----------
  function showLayout() {
    const on = Boolean(session);
    empty.hidden = on;
    layout.hidden = !on;
    paintBanner(session ? session.user.email : resumedEmail);
  }

  function endLocally() {
    session = null;
    resumedEmail = '';
    resetEmpty();
    current = null;
    model = null;
    setPhotoUrl(null);
    showLayout();
  }

  async function exit() {
    if (dirty() && !(await confirmDiscard())) return;
    exitBtn.disabled = true;
    try {
      await call('POST', '/api/admin/support/end', {});
    } catch (err) {
      if (err.error === 'signed_out') return;
      // Leaving locally is still right: the server ends it with the session.
    } finally {
      exitBtn.disabled = false;
    }
    endLocally();
    options.goUsers();
  }

  async function begin(user, items) {
    session = { user, items: Array.isArray(items) ? items : [] };
    resumedEmail = '';
    current = null;
    model = null;
    setPhotoUrl(null);
    paintPerms();
    paintList();
    showLayout();
    main.hidden = true;
    options.goSupport();
    if (session.items.length) await openTemplate(session.items[0].id);
  }

  async function start(entry) {
    clearStatus(status);
    try {
      const answer = await withStepUp(() => call('POST', '/api/admin/support/' + encodeURIComponent(entry.id) + '/start', {}), 'support');
      await begin(answer.user, answer.items);
      title.focus();
    } catch (err) {
      if (err.error === 'signed_out') return;
      throw err;
    }
  }

  /** Support mode is still on after a reload: show the banner and a way back in. */
  async function resume(uid) {
    const entry = await options.findUser(uid);
    if (!entry) {
      // The user is gone; end the session quietly.
      call('POST', '/api/admin/support/end', {}).catch(() => {});
      return;
    }
    resumedEmail = entry.email;
    paintBanner(entry.email);
    replaceChildren(empty,
      h('h1', { tabIndex: -1, id: 'support-empty-title', i18n: 'admin.support.stillOn' }),
      h('p', { i18n: 'admin.support.stillOnText' }, h('strong', { 'data-slot': 'email', dir: 'ltr' }, entry.email)),
      h('div', { class: 'row' },
        h('button', { type: 'button', class: 'btn btn-primary', onClick: () => start(entry).catch((err) => showAdminError(status, err)), i18n: 'admin.support.openAgain' }),
        h('button', { type: 'button', class: 'btn btn-secondary', onClick: () => exit(), i18n: 'admin.support.exit' })));
  }

  showLayout();

  return {
    start,
    resume,
    show() {
      showLayout();
      fitPreview();
    },
    active: () => Boolean(session),
    reset: endLocally
  };
}
