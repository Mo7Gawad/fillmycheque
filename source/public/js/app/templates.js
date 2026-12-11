/*
 * fillmycheque - the user's templates: template bar, saving, drafts, conflicts, My templates list and admin banners
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { api } from '../lib/api.js';
import { confirmDialog, openDialog } from '../lib/dialog.js';
import { clear, h } from '../lib/dom.js';
import { formatDate, formatMinutes } from '../lib/format.js';
import { onLangChange, t, tParts } from '../lib/i18n.js';
import { clearStatus, describeError, showError, showStatus } from '../lib/status.js';
import { LEGACY_SHIFT, STANDARD_CHEQUE, enbdFields, fieldWidth, round2, validCheque } from '../shared/cheque-geometry.js';
import { LIMITS } from '../shared/limits.js';
import { FIELD_KEYS } from './cheque.js';
import { activeKey, draftKey as scopedDraftKey } from './device-data.js';
import { paths } from './endpoints.js';
import * as photoDb from './photo-db.js';
import { describeEdits, samePositions, snapshot } from './positions.js';

/** Key of the note shown whenever printing falls back to the standard layout because no template could be loaded. */
export const STANDARD_LAYOUT_NOTE = 'app.tpl.standardNote';

/** Delay before a template picked in the list is opened (arrow keys fire "change" on every step). */
const SELECT_DELAY_MS = 300;

// Control, zero-width and bidi characters are refused in names (as the server does).
const BAD_NAME_CHARS = /[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁠-⁤⁦-⁩﻿]/;

/**
 * Tidies a template name like the server: trimmed, inner spaces collapsed,
 * 1 to 60 characters, no control or direction characters.
 * @param {string} value
 * @returns {string|null}
 */
export function cleanName(value) {
  const name = String(value || '').replace(/\s+/g, ' ').trim();
  if (!name || [...name].length > LIMITS.templateNameMax || BAD_NAME_CHARS.test(name)) return null;
  return name;
}

/**
 * "just now", "2 min ago", "3 h ago" or "on 7 Dec".
 * @param {string} iso
 * @param {number} [now]
 * @returns {string}
 */
export function savedAgo(iso, now = Date.now()) {
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return '';
  const s = Math.max(0, Math.round((now - at) / 1000));
  if (s < 60) return t('app.tpl.justNow');
  if (s < 3600) return t('app.tpl.ago', { time: formatMinutes(Math.floor(s / 60)) });
  if (s < 86400) return t('app.tpl.ago', { time: formatMinutes(Math.floor(s / 3600) * 60) });
  return t('app.tpl.onDay', { date: formatDate(at, now) });
}

function timeOfDay(iso) {
  const d = new Date(iso);
  return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}

/**
 * Text of the admin badge: "⚠ Added by admin · 7 Dec · “note”".
 * @param {{ kind: string, at: string|null, note: string|null }} origin
 * @returns {string}
 */
export function originText(origin) {
  const parts = ['⚠ ' + t(origin.kind === 'added' ? 'app.tpl.addedByAdmin' : 'app.tpl.editedByAdmin')];
  if (origin.at) parts.push(formatDate(origin.at));
  if (origin.note) parts.push(t('app.tpl.quoted', { text: origin.note }));
  return parts.join(' · ');
}

/**
 * A name not used yet: "My cheque", else "My cheque 2", "My cheque 3"…
 * @param {string} wanted
 * @param {Array<{ name: string }>} items
 * @returns {string}
 */
export function freeName(wanted, items) {
  const taken = new Set(items.map((i) => i.name.toLowerCase()));
  if (!taken.has(wanted.toLowerCase())) return wanted;
  for (let n = 2; n < 100; n++) {
    const candidate = (wanted.slice(0, LIMITS.templateNameMax - 3) + ' ' + n).trim();
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
  return wanted;
}

/**
 * The standard layout: the Emirates NBD cheque at the Middle of the page,
 * its field positions and widths, no shift. Used for new templates and
 * whenever no template is open (it prints at the true Middle).
 * @returns {{ cheque: object, fields: object, nudge: { x: number, y: number }, ready: boolean }}
 */
export function standardLayout() {
  return { cheque: { ...STANDARD_CHEQUE }, fields: enbdFields(), nudge: { x: 0, y: 0 }, ready: false };
}

/** Version of the drafts this page stores (lv 2: shift and widths of the cheque setup layout). */
export const DRAFT_LAYOUT = 2;

function readJson(storage, key) {
  try {
    return JSON.parse(storage.getItem(key) || 'null');
  } catch {
    return null;
  }
}

/**
 * True when a stored draft has the shape this page can restore (each field
 * x, y and an optional finite width; the shift; the base revision).
 * @param {unknown} d
 * @returns {boolean}
 */
export function validDraft(d) {
  if (!d || typeof d !== 'object' || !d.fields || !d.nudge || !Number.isInteger(d.baseRev)) return false;
  return FIELD_KEYS.every((k) => d.fields[k] && Number.isFinite(d.fields[k].x) && Number.isFinite(d.fields[k].y) &&
    (d.fields[k].w === undefined || Number.isFinite(d.fields[k].w))) &&
    Number.isFinite(d.nudge.x) && Number.isFinite(d.nudge.y);
}

/**
 * Brings a draft kept on this device to the current layout. A draft
 * without `lv` was made before cheque setup, when every template was a
 * legacy one printed at the old page offset: its shift gets the same
 * LEGACY_SHIFT the server adds to the template, and missing widths come
 * from the template. A current draft is returned unchanged.
 * @param {{ fields: object, nudge: { x: number, y: number }, baseRev: number, lv?: number }} draft
 * @param {{ fields: object }} template the template as the server sent it
 * @returns {object}
 */
export function upgradeDraft(draft, template) {
  if (draft.lv === DRAFT_LAYOUT) return draft;
  const fields = {};
  for (const k of FIELD_KEYS) {
    const f = draft.fields[k];
    const w = f.w === undefined && template.fields[k] ? template.fields[k].w : f.w;
    fields[k] = { ...f, w: fieldWidth(k, w) };
  }
  return {
    ...draft,
    lv: DRAFT_LAYOUT,
    fields,
    nudge: { x: round2(draft.nudge.x + LEGACY_SHIFT.x), y: round2(draft.nudge.y + LEGACY_SHIFT.y) }
  };
}

/**
 * Asks for a template name in a dialog. Resolves with the cleaned name or
 * null when cancelled. Invalid names re-open the dialog with a message.
 * @param {{ title: string, value: string, confirmLabel: string, error?: string, intro?: string }} opts
 * @returns {Promise<string|null>}
 */
export async function promptName(opts) {
  let value = opts.value;
  let error = opts.error || '';
  for (;;) {
    const input = h('input', { class: 'input', id: 'dlg-name', type: 'text', dir: 'auto', maxlength: String(LIMITS.templateNameMax + 20),
      autocomplete: 'off', value, 'aria-describedby': error ? 'dlg-name-err' : null, 'aria-invalid': error ? 'true' : null });
    const body = [
      opts.intro ? h('p', null, opts.intro) : null,
      h('label', { class: 'label', for: 'dlg-name', i18n: 'app.tpl.nameLabel' }),
      input,
      error ? h('p', { class: 'field-error', id: 'dlg-name-err', role: 'alert' }, '✕ ' + error) : null
    ];
    const answer = await openDialog({
      title: opts.title,
      body,
      actions: [
        { label: t('common.cancel'), value: 'cancel', kind: 'secondary' },
        { label: opts.confirmLabel, value: 'ok', kind: 'primary' }
      ],
      onOpen: (dialog) => {
        input.addEventListener('keydown', (event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            dialog.querySelector('[data-value="ok"]').click();
          }
        });
        setTimeout(() => {
          input.focus();
          input.select();
        }, 0);
      }
    });
    if (answer !== 'ok') return null;
    value = input.value;
    const name = cleanName(value);
    if (name) return name;
    error = t('app.tpl.nameLength', { max: LIMITS.templateNameMax });
  }
}

/**
 * Template manager for the app page.
 * @param {object} deps
 * @param {Record<string, HTMLElement>} deps.els template bar, positions footer and list elements
 * @param {{ fields: object, nudge: object, cheque: object, ready: boolean }} deps.model positions being
 *   edited (changed in place), with the open template's cheque and ready flag
 * @param {object} deps.positions positions editor (fill, setBase, setAdminChanged)
 * @param {object} deps.photos photo card (setTemplate, refreshState)
 * @param {object} deps.banners banner area
 * @param {() => boolean} deps.canWrite false while offline, signed out or paused
 * @param {(err: object) => void} deps.onNetworkError reports offline failures
 * @param {() => void} deps.onApplied redraws the cheque after positions change
 * @param {() => void} deps.testPrint runs a test print
 * @param {() => string} [deps.userTag] tag of the signed-in account (scopes device keys)
 * @param {Storage} [deps.storage]
 * @param {(view: 'loading'|'empty'|'error'|'main') => void} [deps.onView] the template bar changed state
 * @param {() => void} [deps.onStart] "Set up my cheque" in the empty template bar
 * @param {() => Promise<'enbd'|'other'|null>} [deps.chooseBank] asks which bank a new template is for
 * @param {() => void} [deps.onMeasureNew] opens the measure wizard for a new template
 */
export function createTemplates(deps) {
  const { els, model, positions, photos, banners } = deps;
  const storage = deps.storage || window.localStorage;
  const state = {
    loaded: false,
    items: [],
    activeId: null,
    template: null,
    base: standardLayout(),
    baseRev: null,
    saving: false
  };
  let openSeq = 0;
  let lastSaved = null;
  let currentView = 'loading';

  const item = (id) => state.items.find((i) => i.id === id) || null;
  const activeItem = () => item(state.activeId);
  const tag = () => (deps.userTag ? deps.userTag() : 'x');
  const draftKey = (id) => scopedDraftKey(tag(), id);
  const activeStorageKey = () => activeKey(tag());
  const dirty = () => !samePositions(state.base, model);

  // ---------- Errors ----------
  function writeError(err, where = els.msg) {
    if (!err || err.name !== 'ApiError') {
      showStatus(where, 'error', t('err.server'));
      return;
    }
    if (err.error === 'offline') deps.onNetworkError(err);
    if (err.error === 'name_taken') showStatus(where, 'error', t('app.tpl.nameTaken'));
    else if (err.error === 'template_limit') {
      showStatus(where, 'error', t('app.tpl.limit', { max: LIMITS.maxTemplatesPerUser }));
    } else if (err.error === 'not_found') {
      showStatus(where, 'warn', t('app.tpl.goneRefreshed'));
      refreshIndex();
    } else if (err.status === 429 && err.scope === 'month') {
      // The top banner already explains the used-up monthly allowance;
      // showing it again here would push the form down on phones.
      clearStatus(where);
    } else showError(where, err, { flow: 'save' });
  }

  // ---------- Template bar ----------
  function setView(view) {
    currentView = view;
    els.loading.hidden = view !== 'loading';
    els.loading.setAttribute('aria-busy', view === 'loading' ? 'true' : 'false');
    els.empty.hidden = view !== 'empty';
    els.error.hidden = view !== 'error';
    els.main.hidden = view !== 'main';
    if (deps.onView) deps.onView(view);
  }

  function fillSelect() {
    clear(els.select);
    const sorted = [...state.items].sort((a, b) => a.name.localeCompare(b.name));
    for (const i of sorted) els.select.appendChild(h('option', { value: i.id, dir: 'auto' }, i.name));
    if (state.activeId) els.select.value = state.activeId;
  }

  function refreshBar() {
    const it = activeItem();
    const canWrite = deps.canWrite();
    const isDirty = dirty();
    if (it && it.origin) {
      els.badge.textContent = originText(it.origin);
      els.badge.hidden = false;
    } else els.badge.hidden = true;

    let saved = '';
    if (it && isDirty) saved = '⚠ ' + t('app.tpl.unsaved');
    else if (it && it.updatedAt) saved = '✓ ' + t('app.tpl.savedAgo', { when: savedAgo(it.updatedAt) });
    // Only touch the text when it changes (this runs on a timer and on every edit).
    if (saved !== lastSaved) {
      els.saved.textContent = saved;
      lastSaved = saved;
    }
    els.saved.classList.toggle('is-warn', !!it && isDirty);

    els.saveBtn.hidden = !it;
    setText(els.saveBtn, !it ? t('common.save') : deps.isOffline() ? t('app.tpl.saveOffline') : t('app.tpl.saveTo', { name: it.name }));
    // aria-disabled keeps focus on the button while it is unavailable (the
    // disabled property would drop keyboard focus to <body>); clicks are guarded.
    setUnavailable(els.saveBtn, !canWrite || state.saving || !isDirty);
    setText(els.copyBtn, t(it ? 'app.tpl.saveCopyButton' : 'app.tpl.saveNewButton'));
    setUnavailable(els.copyBtn, !canWrite || state.saving || !state.loaded);
    photos.refreshState();
  }

  function setText(el, text) {
    if (el.textContent !== text) el.textContent = text;
  }

  function setUnavailable(el, off) {
    if (off) el.setAttribute('aria-disabled', 'true');
    else el.removeAttribute('aria-disabled');
  }

  const unavailable = (el) => el.getAttribute('aria-disabled') === 'true';

  // ---------- Drafts (unsaved positions kept on this device) ----------
  function storeDraft() {
    if (!state.activeId || state.baseRev === null) return;
    if (dirty()) {
      const snap = snapshot(model);
      storage.setItem(draftKey(state.activeId), JSON.stringify({
        lv: DRAFT_LAYOUT, ...snap, baseRev: state.baseRev, at: new Date().toISOString()
      }));
    } else storage.removeItem(draftKey(state.activeId));
  }

  // ---------- Applying a template ----------
  function applyPositions(p) {
    for (const k of FIELD_KEYS) {
      const f = p.fields[k];
      model.fields[k] = { x: +f.x, y: +f.y, w: fieldWidth(k, f.w), pt: f.pt ?? null };
    }
    model.nudge.x = +p.nudge.x || 0;
    model.nudge.y = +p.nudge.y || 0;
  }

  // The cheque and ready flag of the open template (or the standard layout).
  function applyCheque(tpl) {
    model.cheque = validCheque(tpl.cheque) || { ...STANDARD_CHEQUE };
    model.ready = tpl.ready === true;
  }

  function mergeItem(tpl) {
    const it = item(tpl.id);
    const patch = { name: tpl.name, updatedAt: tpl.updatedAt, updatedBy: tpl.updatedBy, rev: tpl.rev, origin: tpl.origin, photoOnline: tpl.photoOnline };
    if (it) Object.assign(it, patch);
    else state.items.push({ id: tpl.id, createdAt: tpl.createdAt, prevUntil: null, ...patch });
  }

  function apply(tpl, { useDraft = true } = {}) {
    state.template = tpl;
    state.activeId = tpl.id;
    storage.setItem(activeStorageKey(), tpl.id);
    mergeItem(tpl);
    state.base = { fields: tpl.fields, nudge: tpl.nudge };
    state.baseRev = tpl.rev;
    applyCheque(tpl);
    applyPositions(tpl);
    banners.remove('draft');
    const stored = useDraft ? readJson(storage, draftKey(tpl.id)) : null;
    const draft = stored && validDraft(stored) ? upgradeDraft(stored, tpl) : null;
    if (draft && !samePositions(draft, tpl)) {
      applyPositions(draft);
      state.baseRev = draft.baseRev;
      banners.set('draft', () => ({
        kind: 'info',
        parts: [t('app.tpl.draftRestored', { name: tpl.name })],
        actions: [h('button', { type: 'button', class: 'btn btn-sm', onClick: () => banners.remove('draft') }, t('common.ok'))]
      }));
    } else storage.removeItem(draftKey(tpl.id));
    positions.setBase(state.base);
    positions.fill();
    positions.setAdminChanged(tpl.origin ? tpl.origin.changed : []);
    fillSelect();
    setView('main');
    refreshBanner();
    photos.setTemplate(activeItem());
    deps.onApplied();
    refreshBar();
    renderList();
  }

  function applyNone() {
    state.template = null;
    state.activeId = null;
    state.base = standardLayout();
    state.baseRev = null;
    storage.removeItem(activeStorageKey());
    applyCheque(state.base);
    applyPositions(state.base);
    positions.setBase(state.base);
    positions.fill();
    positions.setAdminChanged([]);
    photos.setTemplate(null);
    banners.remove('draft');
    deps.onApplied();
    refreshBar();
    refreshBanner();
    renderList();
  }

  /**
   * Opens a template. The select is never disabled meanwhile (that would drop
   * keyboard focus); instead the bar is marked busy and only the latest call
   * is applied, so an earlier, slower answer cannot replace a later choice.
   */
  async function open(id, opts) {
    const seq = ++openSeq;
    els.main.setAttribute('aria-busy', 'true');
    try {
      const { template } = await api('GET', paths.templates(id));
      if (seq !== openSeq) return false;
      apply(template, opts);
      return true;
    } catch (err) {
      if (seq !== openSeq) return false;
      if (err.status === 404) {
        storage.removeItem(draftKey(id));
        state.items = state.items.filter((i) => i.id !== id);
        if (state.items.length) return open(state.items[0].id, opts);
        setView('empty');
        applyNone();
        return false;
      }
      writeError(err);
      fillSelect();
      return false;
    } finally {
      if (seq === openSeq) els.main.removeAttribute('aria-busy');
    }
  }

  // ---------- Loading ----------
  async function load() {
    setView('loading');
    clearStatus(els.msg);
    try {
      const { items } = await api('GET', paths.templates());
      state.items = items;
      state.loaded = true;
    } catch (err) {
      if (err.error === 'offline') deps.onNetworkError(err);
      if (err.error === 'signed_out') return;
      const { kind, parts } = describeError(err);
      showStatus(els.errorMsg, kind === 'error' ? 'error' : 'warn', [...parts, ' ' + t(STANDARD_LAYOUT_NOTE)]);
      setView('error');
      refreshBar();
      return;
    }
    if (!state.items.length) {
      setView('empty');
      applyNone();
      return;
    }
    const saved = storage.getItem(activeStorageKey());
    const first = item(saved) ? saved : [...state.items].sort((a, b) => a.name.localeCompare(b.name))[0].id;
    await open(first);
  }

  async function refreshIndex() {
    try {
      const { items } = await api('GET', paths.templates());
      state.items = items;
    } catch (err) {
      if (err.error === 'offline') deps.onNetworkError(err);
      return;
    }
    if (!state.items.length) {
      setView('empty');
      applyNone();
      return;
    }
    if (!activeItem()) {
      await open(state.items[0].id);
      return;
    }
    fillSelect();
    refreshBar();
    refreshBanner();
    renderList();
  }

  // ---------- Saving ----------
  async function withSaving(fn) {
    if (state.saving) return;
    state.saving = true;
    refreshBar();
    try {
      await fn();
    } finally {
      state.saving = false;
      refreshBar();
    }
  }

  async function conflict(err) {
    const tpl = activeItem();
    const cur = err.current || {};
    const when = cur.updatedAt ? t('app.tpl.dateAt', { date: formatDate(cur.updatedAt), time: timeOfDay(cur.updatedAt) }) : t('app.tpl.recently');
    const who = t(cur.updatedBy === 'admin' ? 'app.tpl.adminSaved' : 'app.tpl.otherDevice', { name: tpl.name, when });
    const mine = describeEdits(state.base, model);
    const choice = await openDialog({
      title: '⚠ ' + t('app.tpl.conflictTitle'),
      body: [
        h('p', null, who + ' ' + (mine ? t('app.tpl.notSavedList', { changes: mine }) : t('app.tpl.notSaved'))),
        h('p', { class: 'muted small' }, t('app.tpl.conflictHint'))
      ],
      // Focus starts on the harmless choice: Enter must never discard the edits.
      actions: [
        { label: t('app.tpl.keepEditing'), value: 'cancel', kind: 'secondary', autofocus: true },
        { label: t('app.tpl.saveMineCopy'), value: 'copy', kind: 'secondary' },
        { label: t('app.tpl.reloadTheirs'), value: 'reload', kind: 'primary' }
      ]
    });
    if (choice === 'reload') {
      storage.removeItem(draftKey(tpl.id));
      await open(tpl.id, { useDraft: false });
      showStatus(els.msg, 'info', t('app.tpl.loadedLatest', { name: tpl.name }));
    } else if (choice === 'copy') {
      await saveCopy();
    } else {
      showStatus(els.msg, 'warn', t('app.tpl.stillHere'));
    }
  }

  // After a save answered: the saved template becomes the base.
  function saved(template) {
    storage.removeItem(draftKey(template.id));
    state.template = template;
    mergeItem(template);
    state.base = { fields: template.fields, nudge: template.nudge };
    state.baseRev = template.rev;
    applyCheque(template);
    positions.setBase(state.base);
    positions.setAdminChanged(template.origin ? template.origin.changed : []);
    banners.remove('draft');
    refreshBanner();
    renderList();
    // The cheque (placement) may have changed with this save.
    deps.onApplied();
  }

  /**
   * Saves the open template with the given body parts on top of the
   * positions being edited. Resolves with the saved template, or null when
   * nothing was saved (the error is shown).
   */
  async function put(extra = {}, where = els.msg) {
    const it = activeItem();
    if (!it) return null;
    const snap = snapshot(model);
    let out = null;
    await withSaving(async () => {
      clearStatus(where);
      try {
        const { template } = await api('PUT', paths.templates(it.id), {
          baseRev: state.baseRev, ...snap, cheque: { ...model.cheque }, ...extra
        });
        saved(template);
        out = template;
      } catch (err) {
        if (err.error === 'conflict') {
          state.saving = false;
          await conflict(err);
        } else writeError(err, where);
      }
    });
    return out;
  }

  async function save() {
    const it = activeItem();
    if (!it || !dirty()) return;
    const template = await put();
    if (template) showStatus(els.msg, 'ok', t('app.tpl.saved', { name: template.name }));
  }

  /**
   * Saves a whole layout (cheque, positions, shift) in one write: the open
   * template is updated, or a new one is created when none is open. Used by
   * the cheque setup screens. `ready: true` marks it ready in the same write;
   * `asNew` always creates a new template (named like "My cheque 2").
   * Errors are shown in `opts.msgEl` (default: the template bar).
   * @param {{ cheque: object, fields?: object, nudge?: object, ready?: boolean, name?: string, asNew?: boolean }} layout
   * @param {{ msgEl?: HTMLElement }} [opts]
   * @returns {Promise<object|null>} the saved template, or null when nothing was saved
   */
  async function saveLayout(layout, opts = {}) {
    const where = opts.msgEl || els.msg;
    const cheque = validCheque(layout.cheque);
    if (!cheque) throw new TypeError('saveLayout needs a valid cheque');
    if (state.saving) return null;
    const before = snapshot(model);
    if (layout.fields) applyPositions({ fields: layout.fields, nudge: layout.nudge || model.nudge });
    else if (layout.nudge) applyPositions({ fields: model.fields, nudge: layout.nudge });
    const ready = layout.ready === true ? { ready: true } : {};
    if (activeItem() && !layout.asNew) {
      const prev = model.cheque;
      const openTpl = state.template;
      model.cheque = cheque;
      const template = await put(ready, where);
      // Nothing was saved: the layout on screen goes back to what it was,
      // unless the conflict dialog opened another template (a copy, or the
      // latest version), whose own layout is now on screen.
      if (!template && state.template === openTpl) {
        applyPositions(before);
        model.cheque = prev;
        positions.fill();
        deps.onApplied();
      }
      return template;
    }
    let out = null;
    await withSaving(async () => {
      clearStatus(where);
      const name = layout.name || freeName(t('app.tpl.defaultName'), state.items);
      try {
        const { template } = await api('POST', paths.templates(), { name, ...snapshot(model), cheque, ...ready });
        state.loaded = true;
        apply(template, { useDraft: false });
        out = template;
      } catch (err) {
        // Nothing was created: the positions on screen go back to what they were.
        applyPositions(before);
        positions.fill();
        deps.onApplied();
        writeError(err, where);
      }
    });
    return out;
  }

  /**
   * Marks the open template "printer ready" (one write, none when it
   * already is). Unsaved position edits are saved with it instead.
   * Errors are shown in `opts.msgEl` (default: the template bar).
   * @param {{ msgEl?: HTMLElement }} [opts]
   * @returns {Promise<boolean>} true when the template is ready
   */
  async function markReady(opts = {}) {
    const where = opts.msgEl || els.msg;
    const it = activeItem();
    if (!it) return false;
    if (dirty()) return !!(await put({ ready: true }, where));
    try {
      await api('POST', paths.templates(it.id, 'ready'));
    } catch (err) {
      writeError(err, where);
      return false;
    }
    model.ready = true;
    if (state.template) state.template = { ...state.template, ready: true };
    return true;
  }

  async function saveCopy() {
    const it = activeItem();
    let error = '';
    let suggestion = freeName(it ? t('app.tpl.copyName', { name: it.name }) : t('app.tpl.defaultName'), state.items);
    for (;;) {
      const name = await promptName({
        title: t(it ? 'app.tpl.saveCopyTitle' : 'app.tpl.saveNewTitle'),
        intro: it ? t('app.tpl.saveCopyIntro', { name: it.name }) : t('app.tpl.saveNewIntro'),
        value: suggestion,
        confirmLabel: t('app.tpl.saveCopy'),
        error
      });
      if (!name) return;
      let done = false;
      await withSaving(async () => {
        clearStatus(els.msg);
        try {
          const { template } = await api('POST', paths.templates(), {
            // A copy prints exactly like the original, so it keeps its ready flag.
            name, ...snapshot(model), cheque: { ...model.cheque }, ready: model.ready === true
          });
          if (it) storage.removeItem(draftKey(it.id));
          apply(template, { useDraft: false });
          showStatus(els.msg, 'ok', t('app.tpl.savedAs', { name: template.name }));
          done = true;
        } catch (err) {
          if (err.error === 'name_taken') {
            error = t('app.tpl.nameTaken');
            suggestion = name;
          } else {
            writeError(err);
            done = true;
          }
        }
      });
      if (done) return;
    }
  }

  async function createStandard() {
    let error = '';
    let suggestion = freeName(t('app.tpl.defaultName'), state.items);
    for (;;) {
      const name = await promptName({
        title: t('app.tpl.newTitle'),
        intro: t('app.tpl.newIntro'),
        value: suggestion,
        confirmLabel: t('app.tpl.create'),
        error
      });
      if (!name) return;
      try {
        const { fields, nudge, cheque } = standardLayout();
        const { template } = await api('POST', paths.templates(), { name, fields, nudge, cheque });
        state.loaded = true;
        apply(template, { useDraft: false });
        showStatus(els.msg, 'ok', t('app.tpl.created', { name: template.name }));
        if (deps.router) deps.router.go('main');
        return;
      } catch (err) {
        if (err.error === 'name_taken') {
          error = t('app.tpl.nameTaken');
          suggestion = name;
        } else {
          writeError(err, deps.router && deps.router.current() === 'templates' ? els.listMsg : els.msg);
          return;
        }
      }
    }
  }

  // ---------- Actions from the list ----------
  async function rename(id) {
    const it = item(id);
    if (!it) return;
    let error = '';
    let suggestion = it.name;
    for (;;) {
      const name = await promptName({ title: t('app.tpl.renameTitle'), value: suggestion, confirmLabel: t('app.tpl.rename'), error });
      if (!name || name === it.name) return;
      try {
        const { template: fresh } = await api('GET', paths.templates(id));
        const { template } = await api('PUT', paths.templates(id), {
          baseRev: fresh.rev, name, fields: fresh.fields, nudge: fresh.nudge
        });
        mergeItem(template);
        if (id === state.activeId) {
          // Same positions, new revision: unsaved edits stay valid for the next save.
          if (state.baseRev === fresh.rev) state.baseRev = template.rev;
          state.template = template;
          storeDraft();
        }
        fillSelect();
        refreshBar();
        renderList();
        showStatus(els.listMsg, 'ok', t('app.tpl.renamed', { name: template.name }));
        return;
      } catch (err) {
        if (err.error === 'name_taken') {
          error = t('app.tpl.nameTaken');
          suggestion = name;
        } else {
          writeError(err, els.listMsg);
          return;
        }
      }
    }
  }

  async function remove(id) {
    const it = item(id);
    if (!it) return;
    const ok = await confirmDialog({
      title: t('app.tpl.deleteTitle', { name: it.name }),
      body: t('app.tpl.deleteText'),
      confirmLabel: t('app.tpl.delete'),
      danger: true
    });
    if (!ok) return;
    try {
      await api('DELETE', paths.templates(id));
    } catch (err) {
      writeError(err, els.listMsg);
      return;
    }
    storage.removeItem(draftKey(id));
    try {
      await photoDb.deletePhoto(id);
    } catch {
      // Nothing kept on this device.
    }
    state.items = state.items.filter((i) => i.id !== id);
    showStatus(els.listMsg, 'ok', t('app.tpl.deleted', { name: it.name }));
    if (id === state.activeId) {
      if (state.items.length) await open([...state.items].sort((a, b) => a.name.localeCompare(b.name))[0].id);
      else {
        setView('empty');
        applyNone();
      }
    } else {
      fillSelect();
      renderList();
      refreshBanner();
    }
  }

  /**
   * Asks, then restores the version from before the admin's change. Used by
   * My templates and by the admin activity list on the profile page, which
   * passes its own message area.
   * @param {string} id template id
   * @param {{ msgEl?: HTMLElement }} [opts]
   * @returns {Promise<boolean>} true when the old version is back
   */
  async function revert(id, opts = {}) {
    const where = opts.msgEl || els.listMsg;
    let it = item(id);
    if (!it) {
      // Opened from the profile before the list was (re)loaded.
      await refreshIndex();
      it = item(id);
    }
    if (!it) {
      showStatus(where, 'warn', t('app.tpl.gone'));
      return false;
    }
    const ok = await confirmDialog({
      title: t('app.tpl.revertTitle', { name: it.name }),
      body: t('app.tpl.revertText'),
      confirmLabel: t('app.tpl.revert')
    });
    if (!ok) return false;
    // The revision this page shows: a save made since in another tab is not
    // replaced without warning (409 conflict).
    const baseRev = id === state.activeId && Number.isInteger(state.baseRev) ? state.baseRev : it.rev;
    try {
      const body = Number.isInteger(baseRev) ? { baseRev } : {};
      const { template } = await api('POST', paths.templates(id, 'revert'), body);
      storage.removeItem(draftKey(id));
      if (id === state.activeId) apply(template, { useDraft: false });
      await refreshIndex();
      showStatus(where, 'ok', t('app.tpl.reverted', { name: template.name }));
      return true;
    } catch (err) {
      if (err.error === 'nothing_to_revert') {
        showStatus(where, 'warn', t('app.tpl.nothingToRevert'));
        refreshIndex();
      } else if (err.error === 'conflict') {
        showStatus(where, 'warn', t('app.tpl.revertConflict'));
        refreshIndex();
      } else writeError(err, where);
      return false;
    }
  }

  async function ack(id) {
    try {
      await api('POST', paths.templates(id, 'ack'));
      const it = item(id);
      if (it && it.origin) it.origin = { ...it.origin, ack: true };
      refreshBanner();
    } catch (err) {
      writeError(err);
    }
  }

  async function use(id) {
    if (id !== state.activeId) await open(id);
    if (deps.router) deps.router.go('main');
  }

  // ---------- Admin banner ----------
  function refreshBanner() {
    const pending = state.items.filter((i) => i.origin && !i.origin.ack);
    if (!pending.length) {
      banners.remove('admin');
      return;
    }
    const it = pending.find((i) => i.id === state.activeId) || pending[0];
    const added = it.origin.kind === 'added';
    banners.set('admin', () => ({
      kind: 'warn',
      parts: tParts(it.origin.at ? (added ? 'app.tpl.adminAddedOn' : 'app.tpl.adminChangedOn') : (added ? 'app.tpl.adminAdded' : 'app.tpl.adminChanged'),
        { name: { strong: t('app.tpl.quoted', { text: it.name }) }, date: it.origin.at ? formatDate(it.origin.at) : '' }),
      actions: [
        h('button', { type: 'button', class: 'btn btn-sm', onClick: async () => {
          if (it.id !== state.activeId && !(await open(it.id))) return;
          if (deps.router) deps.router.go('main');
          deps.testPrint();
        } }, t('app.tpl.printTest')),
        h('button', { type: 'button', class: 'btn btn-sm', disabled: !deps.canWrite(), onClick: () => ack(it.id) }, t('app.tpl.gotIt'))
      ]
    }));
  }

  // ---------- My templates list ----------
  async function renderList() {
    if (!els.list) return;
    let onDevice = new Set();
    try {
      onDevice = new Set(await photoDb.photoIds());
    } catch {
      // No device storage: no photo notes.
    }
    clear(els.list);
    els.listEmpty.hidden = state.items.length > 0 || !state.loaded;
    const writable = deps.canWrite();
    const sorted = [...state.items].sort((a, b) => a.name.localeCompare(b.name));
    for (const it of sorted) {
      const active = it.id === state.activeId;
      const meta = [];
      if (it.origin) meta.push(h('span', { class: 'badge badge--warn' }, originText(it.origin)));
      else {
        const parts = [t('app.tpl.yours')];
        if (it.updatedAt) parts.push(t('app.tpl.savedOn', { date: formatDate(it.updatedAt) }));
        if (onDevice.has(it.id)) parts.push(t('app.tpl.photoDevice'));
        else if (it.photoOnline) parts.push(t('app.tpl.photoAccount'));
        meta.push(h('span', { class: 'muted' }, parts.join(' · ')));
      }
      if (it.prevUntil) meta.push(' ', h('span', { class: 'muted' }, t('app.tpl.keptUntil', { date: formatDate(it.prevUntil) })));
      const actions = [];
      if (it.prevUntil) {
        actions.push(h('button', { type: 'button', class: 'btn btn-sm', disabled: !writable, 'aria-label': t('app.tpl.aria.revert', { name: it.name }),
          onClick: () => revert(it.id) }, t('app.tpl.revert')));
      }
      if (!active) actions.push(h('button', { type: 'button', class: 'btn btn-sm', 'aria-label': t('app.tpl.aria.use', { name: it.name }), onClick: () => use(it.id) }, t('app.tpl.use')));
      actions.push(h('button', { type: 'button', class: 'btn btn-sm', disabled: !writable, 'aria-label': t('app.tpl.aria.rename', { name: it.name }), onClick: () => rename(it.id) }, t('app.tpl.rename')));
      actions.push(h('button', { type: 'button', class: 'btn btn-sm btn-danger', disabled: !writable, 'aria-label': t('app.tpl.aria.delete', { name: it.name }), onClick: () => remove(it.id) }, t('app.tpl.delete')));
      els.list.appendChild(h('li', { class: 'tpl-item' + (active ? ' is-active' : '') },
        h('div', { class: 'tpl-item__main' },
          h('b', { class: 'tpl-item__name', dir: 'auto' }, it.name), active ? [' ', h('span', { class: 'badge badge--info' }, t('app.tpl.inUse'))] : null,
          h('div', { class: 'tpl-item__meta' }, meta)),
        h('div', { class: 'tpl-item__actions' }, actions)));
    }
    els.listNew.disabled = !writable || !state.loaded;
  }

  // ---------- Wiring ----------
  // On Windows every arrow key on a closed select fires "change": wait until
  // the choice settles so stepping through the list does not open each one.
  let selectTimer = null;
  els.select.addEventListener('change', () => {
    clearTimeout(selectTimer);
    selectTimer = setTimeout(() => {
      const id = els.select.value;
      if (id && id !== state.activeId) {
        clearStatus(els.msg);
        open(id);
      }
    }, SELECT_DELAY_MS);
  });
  els.saveBtn.addEventListener('click', () => {
    if (!unavailable(els.saveBtn)) save();
  });
  els.copyBtn.addEventListener('click', () => {
    if (!unavailable(els.copyBtn)) saveCopy();
  });
  // A new template starts with the bank choice: Emirates NBD (standard
  // layout, named in a dialog) or another bank (the measure wizard).
  async function createNew() {
    const bank = deps.chooseBank ? await deps.chooseBank() : 'enbd';
    if (bank === 'enbd') await createStandard();
    else if (bank === 'other' && deps.onMeasureNew) deps.onMeasureNew();
  }

  els.emptyBtn.addEventListener('click', () => {
    if (deps.onStart) deps.onStart();
    else createStandard();
  });
  els.listNew.addEventListener('click', createNew);
  els.retry.addEventListener('click', load);
  // Keep "Saved 2 min ago" current.
  setInterval(refreshBar, 30000);
  // The bar and the list are worded again after a language change.
  onLangChange(() => {
    lastSaved = null;
    refreshBar();
    renderList();
  });

  return {
    load,
    refreshIndex,
    /** Call after every position edit. */
    edited() {
      storeDraft();
      refreshBar();
    },
    /** Call when writing becomes possible or not (offline, signed out, paused). */
    writableChanged() {
      refreshBar();
      refreshBanner();
      renderList();
    },
    renderList,
    /**
     * Shows that templates cannot be loaded now (offline at start-up) and
     * that printing uses the standard layout meanwhile.
     */
    showUnavailable() {
      if (state.loaded) return;
      showStatus(els.errorMsg, 'warn', t('app.tpl.cantLoad') + ' ' + t(STANDARD_LAYOUT_NOTE));
      setView('error');
      refreshBar();
    },
    /** Updates fields of an index item (used by the photo card). */
    patchItem(id, patch) {
      const it = item(id);
      if (it) Object.assign(it, patch);
      renderList();
    },
    activeItem,
    /** State of the template bar: 'loading', 'empty', 'error' or 'main'. */
    view: () => currentView,
    /** The open template as the server sent it (null when none is open). */
    activeTemplate: () => state.template,
    revert,
    saveLayout,
    markReady,
    /** True when the positions or shift on screen differ from the saved template. */
    isDirty: () => !!activeItem() && dirty(),
    isLoaded: () => state.loaded
  };
}
