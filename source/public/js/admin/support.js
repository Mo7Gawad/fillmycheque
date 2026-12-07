/*
 * fillmycheque - admin support mode: view and adjust one user's templates with their permission
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { createCheque, FIELD_KEYS } from '../app/cheque.js';
import { base64ToBlob, blobToBase64, shrinkToJpeg } from '../app/photos.js';
import { describeEdits, OFF, POS_LABELS, r2, rangeText, SHORT_LABELS, snapshot } from '../app/positions.js';
import { confirmDialog } from '../lib/dialog.js';
import { h, qs, replaceChildren } from '../lib/dom.js';
import { clearStatus, showStatus } from '../lib/status.js';
import { charCount } from '../lib/validate.js';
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
  return mode === 'overwrite' ? 'Overwrite template' : 'Save as new version';
}

/**
 * Badge text for a template the admin added or edited, or '' for none.
 * @param {{ origin?: { kind?: string }|null }} item
 * @returns {string}
 */
export function adminBadge(item) {
  const kind = item && item.origin && item.origin.kind;
  if (kind === 'added') return 'Added by admin';
  if (kind === 'edited') return 'Edited by admin';
  return '';
}

/**
 * Text of the note counter, e.g. "22 / 200".
 * @param {string} text
 * @returns {string}
 */
export function noteCounter(text) {
  return charCount(text) + ' / ' + LIMITS.supportNoteMax;
}

const ROWS = [...FIELD_KEYS];
const RANGE = { x: [LIMITS.fieldXMin, LIMITS.fieldXMax], y: [LIMITS.fieldYMin, LIMITS.fieldYMax] };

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
      h('h1', { tabIndex: -1, id: 'support-empty-title' }, 'Support mode'),
      h('p', null, "No user's templates are open. Open them from Users with “Open templates”."),
      h('button', { type: 'button', class: 'btn btn-secondary', onClick: () => options.goUsers() }, '← Back to users'));
  }
  resetEmpty();

  const listTitle = h('h2', { class: 'support-side__title', id: 'support-list-title' });
  const list = h('ul', { class: 'support-list', 'aria-labelledby': 'support-list-title' });
  const permsTitle = h('h2', { class: 'support-side__title' });
  const permEdit = h('li');
  const permPhoto = h('li');
  const side = h('div', { class: 'support-side' },
    h('section', { class: 'card' }, listTitle, list),
    h('section', { class: 'card perm-card', 'aria-label': 'What the user allows' }, permsTitle, h('ul', { class: 'perm-list' }, permEdit, permPhoto)));

  const sheet = h('div', { id: 'sheet' });
  const chequeEl = h('div', { id: 'cheque', role: 'img', 'aria-label': 'Preview of the template on the cheque image with sample text' });
  sheet.appendChild(chequeEl);
  const sheetFit = h('div', { class: 'sheet-fit', id: 'sheet-fit' }, sheet);
  const preview = h('div', { class: 'preview', id: 'support-preview' }, sheetFit);
  const photoInfo = h('div', { class: 'status-region' });
  const photoFile = h('input', { class: 'photo-file', type: 'file', id: 'support-photo-file', accept: 'image/*' });
  const photoPick = h('label', { class: 'btn btn-sm', for: 'support-photo-file' }, 'Replace photo…');
  const photoTools = h('div', { class: 'support-photo-tools', hidden: true }, photoFile, photoPick,
    h('span', { class: 'muted small' }, 'Shrunk to a JPEG of at most 400 KB in this browser before it is sent.'));

  const posTitle = h('h2', { id: 'support-pos-title' });
  const posReason = h('div', { class: 'status-region' });
  const posBody = h('tbody');
  const nudgeX = h('input', { class: 'input input-num', id: 'sup-nx', type: 'number', step: '0.5', min: '-20', max: '20' });
  const nudgeY = h('input', { class: 'input input-num', id: 'sup-ny', type: 'number', step: '0.5', min: '-20', max: '20' });
  const posNote = h('p', { class: 'pos-note', 'aria-live': 'polite' });
  const changes = h('p', { class: 'changes', 'aria-live': 'polite' });
  const posCard = h('section', { class: 'card', 'aria-labelledby': 'support-pos-title' },
    posTitle,
    posReason,
    h('p', { class: 'muted small' }, 'mm from the cheque\'s left edge / top edge to the start of the text and its baseline. Leave the size empty for auto.'),
    h('div', { class: 'table-wrap' },
      h('table', { class: 'pos-table support-pos' },
        h('thead', null, h('tr', null,
          h('th', { scope: 'col' }, 'Text'),
          h('th', { scope: 'col' }, h('span', { class: 'only-wide' }, 'Across X (mm)'), h('span', { class: 'only-narrow' }, 'X mm')),
          h('th', { scope: 'col' }, h('span', { class: 'only-wide' }, 'Down Y (mm)'), h('span', { class: 'only-narrow' }, 'Y mm')),
          h('th', { scope: 'col' }, h('span', { class: 'only-wide' }, 'Size (pt)'), h('span', { class: 'only-narrow' }, 'pt')))),
        posBody)),
    h('div', { class: 'nudge support-nudge' },
      h('label', { class: 'label', for: 'sup-nx' }, 'Move all text right (mm, negative = left)'), nudgeX,
      h('label', { class: 'label', for: 'sup-ny' }, 'Move all text down (mm, negative = up)'), nudgeY),
    posNote,
    changes);

  // Save panel
  const saveTitle = h('h2', { id: 'support-save-title' });
  const radioNew = h('input', { type: 'radio', name: 'sup-mode', id: 'sup-mode-new', value: 'new', checked: true });
  const radioOver = h('input', { type: 'radio', name: 'sup-mode', id: 'sup-mode-over', value: 'overwrite' });
  const newHint = h('span', { class: 'muted small radio__hint', id: 'sup-mode-new-hint' });
  const overHint = h('span', { class: 'muted small radio__hint', id: 'sup-mode-over-hint' }, 'Old version kept 30 days; they can revert.');
  radioNew.setAttribute('aria-describedby', 'sup-mode-new-hint');
  radioOver.setAttribute('aria-describedby', 'sup-mode-over-hint');
  const confirmBox = h('input', { type: 'checkbox', id: 'sup-confirm' });
  const confirmRow = h('label', { class: 'tick confirm-tick', for: 'sup-confirm', hidden: true }, confirmBox,
    ' I understand their current version will be replaced');
  const note = h('textarea', { class: 'input note-input', id: 'sup-note', rows: '2', maxlength: String(LIMITS.supportNoteMax * 2),
    'aria-describedby': 'sup-note-count' });
  const noteCount = h('p', { class: 'counter', id: 'sup-note-count', 'aria-live': 'polite' }, noteCounter(''));
  const saveBtn = h('button', { type: 'button', class: 'btn btn-primary', id: 'sup-save' }, saveLabel('new'));
  const saveStatus = h('div', { class: 'status-region', id: 'sup-save-status' });
  const reloadBtn = h('button', { type: 'button', class: 'btn btn-secondary', hidden: true }, 'Reload template');
  const savePanel = h('section', { class: 'card save-panel', 'aria-labelledby': 'support-save-title' },
    saveTitle,
    h('fieldset', { class: 'radio-group' },
      h('legend', { class: 'sr-only' }, 'How to save'),
      h('label', { class: 'radio', for: 'sup-mode-new' }, radioNew,
        h('span', null, h('b', null, 'Save as new version (recommended)'), newHint)),
      h('label', { class: 'radio', for: 'sup-mode-over' }, radioOver,
        h('span', null, h('b', null, 'Overwrite this template'), overHint))),
    confirmRow,
    h('div', { class: 'field' },
      h('label', { class: 'label', for: 'sup-note' }, 'Note to user (shown on the badge and in the email)'),
      note, noteCount),
    saveStatus,
    h('div', { class: 'row save-actions' }, saveBtn, reloadBtn));
  const readOnlyPanel = h('section', { class: 'card save-panel', hidden: true });

  const main = h('div', { class: 'support-main' }, preview, photoInfo, photoTools, posCard, savePanel, readOnlyPanel);
  const layout = h('div', { class: 'support-layout' }, side, main);
  const title = h('h1', { class: 'sr-only', id: 'support-title', tabIndex: -1 }, 'Support mode');
  replaceChildren(root, title, status, empty, layout);

  const cheque = createCheque({ sheetEl: sheet, chequeEl });

  // ---------- State ----------
  let session = null; // { user, items }
  let current = null; // template from the server
  let model = null; // { fields, nudge } being edited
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
  const exitBtn = h('button', { type: 'button', class: 'btn btn-sm support-banner__exit', onClick: () => exit() }, 'Exit support mode');
  replaceChildren(banner, h('div', { class: 'support-banner__inner' },
    h('span', { class: 'support-banner__dot', 'aria-hidden': 'true' }, '●'), bannerText, exitBtn));

  function paintBanner(email) {
    banner.hidden = !email;
    replaceChildren(bannerText, 'Support mode: editing the templates of ', h('strong', null, email || ''),
      ' – every action is logged and the user is notified');
  }

  // ---------- Unsaved edits ----------
  /** True while the open template has edits that are not saved yet. */
  const dirty = () => Boolean(session && model && base && describeEdits(base, model));

  function confirmDiscard() {
    return confirmDialog({
      title: 'Discard your changes?',
      body: [h('p', null, 'Your changes to “' + (current ? current.name : '') + '” are not saved.')],
      confirmLabel: 'Discard changes',
      cancelLabel: 'Keep editing',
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
    cheque.render({ sample: true, fields: model.fields, nudge: model.nudge, values: {}, toggles: {} });
    const text = describeEdits(base, model);
    changes.textContent = text ? 'Changed: ' + text : 'No changes yet.';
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
      showStatus(photoInfo, 'info', 'User has not allowed photo access. Showing the standard cheque image; sample text only.');
      return;
    }
    if (!item.photoOnline) {
      showStatus(photoInfo, 'info', 'No photo is kept in the account for this template. Showing the standard cheque image; sample text only.');
      return;
    }
    try {
      const photo = await call('GET', supportPath('/templates/' + encodeURIComponent(item.id) + '/photo'));
      if (seq !== loadSeq) return;
      setPhotoUrl(URL.createObjectURL(base64ToBlob(photo.data, photo.mime)));
      showStatus(photoInfo, 'info', "Showing the user's own cheque photo with sample text. It is never printed.");
    } catch (err) {
      if (seq !== loadSeq || err.error === 'signed_out') return;
      if (err.error === 'not_found') {
        showStatus(photoInfo, 'info', 'No photo is kept in the account for this template. Showing the standard cheque image; sample text only.');
      } else {
        showAdminError(photoInfo, err);
      }
    }
  }

  // ---------- Positions table ----------
  const inputs = {};

  function numberInput(id, label, step) {
    return h('input', { class: 'input input-num', id, type: 'number', step, 'aria-label': label });
  }

  function buildRows() {
    const rows = ROWS.map((key) => {
      const x = numberInput('sup-' + key + '-x', POS_LABELS[key] + ', across X in mm', '0.5');
      const y = numberInput('sup-' + key + '-y', POS_LABELS[key] + ', down Y in mm', '0.5');
      const pt = key === 'words2'
        ? h('span', { class: 'muted small' }, h('span', { class: 'only-wide' }, 'same as line 1'), h('span', { class: 'only-narrow' }, '= line 1'))
        : numberInput('sup-' + key + '-pt', POS_LABELS[key] + ', text size in points, empty for auto', '0.25');
      if (key !== 'words2') {
        pt.min = String(LIMITS.ptMin);
        pt.max = String(LIMITS.ptMax);
        pt.placeholder = 'auto';
      }
      inputs[key] = { x, y, pt: key === 'words2' ? null : pt };
      for (const input of [x, y, inputs[key].pt]) {
        if (input) input.addEventListener('input', () => onFieldInput(key));
      }
      return h('tr', null,
        h('th', { scope: 'row' }, h('span', { class: 'only-wide' }, POS_LABELS[key]), h('span', { class: 'only-narrow' }, SHORT_LABELS[key])),
        h('td', null, x), h('td', null, y), h('td', null, pt));
    });
    replaceChildren(posBody, rows);
  }
  buildRows();

  function fillInputs() {
    for (const key of ROWS) {
      const f = model.fields[key];
      inputs[key].x.value = String(r2(f.x + OFF.x));
      inputs[key].y.value = String(r2(f.y + OFF.y));
      if (inputs[key].pt) inputs[key].pt.value = f.pt === null ? '' : String(f.pt);
      for (const input of [inputs[key].x, inputs[key].y, inputs[key].pt]) if (input) input.removeAttribute('aria-invalid');
    }
    nudgeX.value = String(model.nudge.x);
    nudgeY.value = String(model.nudge.y);
    posNote.textContent = '';
  }

  function setReadOnly(on) {
    for (const key of ROWS) {
      for (const input of [inputs[key].x, inputs[key].y, inputs[key].pt]) if (input) input.readOnly = on;
    }
    nudgeX.readOnly = on;
    nudgeY.readOnly = on;
  }

  function onFieldInput(key) {
    const row = inputs[key];
    const problems = [];
    for (const axis of ['x', 'y']) {
      const value = parseFloat(row[axis].value);
      const stored = r2(value - OFF[axis]);
      const ok = Number.isFinite(value) && stored >= RANGE[axis][0] && stored <= RANGE[axis][1];
      setInvalid(row[axis], !ok);
      if (ok) model.fields[key][axis] = stored;
      else problems.push(rangeText(axis));
    }
    if (row.pt) {
      const text = row.pt.value.trim();
      const value = parseFloat(text);
      const ok = text === '' || (Number.isFinite(value) && value >= LIMITS.ptMin && value <= LIMITS.ptMax);
      setInvalid(row.pt, !ok);
      if (ok) model.fields[key].pt = text === '' ? null : Math.round(value * 100) / 100;
      else problems.push('Text size must be between ' + LIMITS.ptMin + ' and ' + LIMITS.ptMax + ' pt, or empty for auto.');
    }
    posNote.textContent = problems.join(' ');
    render();
  }

  function onNudgeInput() {
    const problems = [];
    for (const [axis, input] of [['x', nudgeX], ['y', nudgeY]]) {
      const value = parseFloat(input.value);
      const ok = Number.isFinite(value) && Math.abs(value) <= LIMITS.nudgeMax;
      setInvalid(input, !ok);
      if (ok) model.nudge[axis] = r2(value);
      else problems.push('The shift must be between -' + LIMITS.nudgeMax + ' and ' + LIMITS.nudgeMax + ' mm.');
    }
    posNote.textContent = problems.join(' ');
    render();
  }
  nudgeX.addEventListener('input', onNudgeInput);
  nudgeY.addEventListener('input', onNudgeInput);

  function hasInvalid() {
    return Boolean(root.querySelector('.support-pos [aria-invalid], .support-nudge [aria-invalid]'));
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
    newHint.textContent = 'Creates “' + nextVersionName(current.name, session.items) + '”. Their original is untouched.';
    noteCount.textContent = noteCounter(note.value);
    const tooLong = charCount(note.value) > LIMITS.supportNoteMax;
    noteCount.classList.toggle('is-over', tooLong);
    setInvalid(note, tooLong);
    const changed = Boolean(describeEdits(base, model));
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
      ...snapshot(model)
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
      showStatus(saveStatus, 'ok', [body.mode === 'new' ? 'Saved as a new version: ' : 'Template overwritten: ',
        { strong: saved.name }, '. The user is told by email about the first change in this support session.']);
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
      title: 'Replace their cheque photo?',
      body: [h('p', null, 'The photo kept in their account for “' + current.name + '” is replaced. This cannot be undone. They are notified.')],
      confirmLabel: 'Replace photo',
      danger: true
    });
    if (!ok) return;
    clearStatus(photoInfo);
    showStatus(photoInfo, 'info', 'Shrinking and sending the photo…');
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
      showStatus(photoInfo, 'ok', 'Photo replaced. The user is told about it in their activity list.');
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
    listTitle.textContent = (session.user.name || session.user.email) + "'s templates";
    permsTitle.textContent = name + ' allows';
    if (!session.items.length) {
      replaceChildren(list, h('li', { class: 'muted' }, 'This user has no templates yet.'));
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
      }, h('span', { class: 'support-list__name' }, item.name), badge ? h('span', { class: 'badge badge--warn' }, badge) : null));
    }));
  }

  function paintPerms() {
    const edit = canEdit();
    const photo = canPhoto();
    replaceChildren(permEdit, h('span', { class: edit ? 'perm perm--on' : 'perm perm--off' }, edit ? '✓ On' : '✕ Off'), ' edit positions/sizes');
    replaceChildren(permPhoto, h('span', { class: photo ? 'perm perm--on' : 'perm perm--off' }, photo ? '✓ On' : '✕ Off'), ' view/replace photo');
  }

  function applyPermissions() {
    const edit = canEdit();
    setReadOnly(!edit);
    savePanel.hidden = !edit;
    readOnlyPanel.hidden = edit;
    clearStatus(posReason);
    if (!edit) {
      const reason = firstName(session.user) + " doesn't allow the admin to edit positions and sizes, so this view is read-only.";
      showStatus(posReason, 'info', reason);
      replaceChildren(readOnlyPanel, h('h2', null, 'Saving is off'),
        h('p', { class: 'muted' }, reason + ' They can turn this on in their profile.'));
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
      base = snapshot(current);
      model = snapshot(current);
      posTitle.textContent = 'Text positions – “' + current.name + '”';
      saveTitle.textContent = 'Save to ' + firstName(session.user) + "'s account";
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
      h('h1', { tabIndex: -1, id: 'support-empty-title' }, 'Support mode is still on'),
      h('p', null, 'You were helping ', h('strong', null, entry.email), '. Open their templates again or exit support mode.'),
      h('div', { class: 'row' },
        h('button', { type: 'button', class: 'btn btn-primary', onClick: () => start(entry).catch((err) => showAdminError(status, err)) }, 'Open their templates'),
        h('button', { type: 'button', class: 'btn btn-secondary', onClick: () => exit() }, 'Exit support mode')));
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
