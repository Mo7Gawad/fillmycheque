/*
 * fillmycheque - the user's templates: template bar, saving, drafts, conflicts, My templates list and admin banners
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { api } from '../lib/api.js';
import { confirmDialog, openDialog } from '../lib/dialog.js';
import { clear, h } from '../lib/dom.js';
import { formatDate } from '../lib/format.js';
import { clearStatus, describeError, showError, showStatus } from '../lib/status.js';
import { LIMITS } from '../shared/limits.js';
import { DEFAULT_FIELDS, FIELD_KEYS } from './cheque.js';
import { activeKey, draftKey as scopedDraftKey } from './device-data.js';
import * as photoDb from './photo-db.js';
import { describeEdits, samePositions, snapshot } from './positions.js';

/** Shown whenever printing falls back to the standard layout because no template could be loaded. */
export const STANDARD_LAYOUT_NOTE = 'Printing uses the standard layout until they load. Do a test print on plain paper first.';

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
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return '';
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 60) return 'just now';
  if (s < 3600) return Math.floor(s / 60) + ' min ago';
  if (s < 86400) return Math.floor(s / 3600) + ' h ago';
  return 'on ' + formatDate(t, now);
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
  const parts = [origin.kind === 'added' ? '⚠ Added by admin' : '⚠ Edited by admin'];
  if (origin.at) parts.push(formatDate(origin.at));
  if (origin.note) parts.push('“' + origin.note + '”');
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

function standardPositions() {
  const fields = {};
  for (const k of FIELD_KEYS) fields[k] = { x: DEFAULT_FIELDS[k].x, y: DEFAULT_FIELDS[k].y, pt: null };
  return { fields, nudge: { x: 0, y: 0 } };
}

function readJson(storage, key) {
  try {
    return JSON.parse(storage.getItem(key) || 'null');
  } catch {
    return null;
  }
}

function validDraft(d) {
  if (!d || typeof d !== 'object' || !d.fields || !d.nudge || !Number.isInteger(d.baseRev)) return false;
  return FIELD_KEYS.every((k) => d.fields[k] && Number.isFinite(d.fields[k].x) && Number.isFinite(d.fields[k].y)) &&
    Number.isFinite(d.nudge.x) && Number.isFinite(d.nudge.y);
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
    const input = h('input', { class: 'input', id: 'dlg-name', type: 'text', maxlength: String(LIMITS.templateNameMax + 20),
      autocomplete: 'off', value, 'aria-describedby': error ? 'dlg-name-err' : null, 'aria-invalid': error ? 'true' : null });
    const body = [
      opts.intro ? h('p', null, opts.intro) : null,
      h('label', { class: 'label', for: 'dlg-name' }, 'Template name'),
      input,
      error ? h('p', { class: 'field-error', id: 'dlg-name-err', role: 'alert' }, '✕ ' + error) : null
    ];
    const answer = await openDialog({
      title: opts.title,
      body,
      actions: [
        { label: 'Cancel', value: 'cancel', kind: 'secondary' },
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
    error = 'Enter a name of 1 to ' + LIMITS.templateNameMax + ' characters.';
  }
}

/**
 * Template manager for the app page.
 * @param {object} deps
 * @param {Record<string, HTMLElement>} deps.els template bar, positions footer and list elements
 * @param {{ fields: object, nudge: object }} deps.model positions being edited (changed in place)
 * @param {object} deps.positions positions editor (fill, setBase, setAdminChanged)
 * @param {object} deps.photos photo card (setTemplate, refreshState)
 * @param {object} deps.banners banner area
 * @param {() => boolean} deps.canWrite false while offline, signed out or paused
 * @param {(err: object) => void} deps.onNetworkError reports offline failures
 * @param {() => void} deps.onApplied redraws the cheque after positions change
 * @param {() => void} deps.testPrint runs a test print
 * @param {() => string} [deps.userTag] tag of the signed-in account (scopes device keys)
 * @param {Storage} [deps.storage]
 */
export function createTemplates(deps) {
  const { els, model, positions, photos, banners } = deps;
  const storage = deps.storage || window.localStorage;
  const state = {
    loaded: false,
    items: [],
    activeId: null,
    template: null,
    base: standardPositions(),
    baseRev: null,
    saving: false
  };
  let openSeq = 0;
  let lastSaved = null;

  const item = (id) => state.items.find((i) => i.id === id) || null;
  const activeItem = () => item(state.activeId);
  const tag = () => (deps.userTag ? deps.userTag() : 'x');
  const draftKey = (id) => scopedDraftKey(tag(), id);
  const activeStorageKey = () => activeKey(tag());
  const dirty = () => !samePositions(state.base, model);

  // ---------- Errors ----------
  function writeError(err, where = els.msg) {
    if (!err || err.name !== 'ApiError') {
      showStatus(where, 'error', 'Something went wrong on our side. Try again in a minute.');
      return;
    }
    if (err.error === 'offline') deps.onNetworkError(err);
    if (err.error === 'name_taken') showStatus(where, 'error', 'You already have a template with that name. Choose another name.');
    else if (err.error === 'template_limit') {
      showStatus(where, 'error', 'You have ' + LIMITS.maxTemplatesPerUser + ' templates, the most allowed. Delete one you no longer use first.');
    } else if (err.error === 'not_found') {
      showStatus(where, 'warn', 'That template no longer exists. The list was refreshed.');
      refreshIndex();
    } else if (err.status === 429 && err.scope === 'month') {
      // The top banner already explains the used-up monthly allowance;
      // showing it again here would push the form down on phones.
      clearStatus(where);
    } else showError(where, err, { flow: 'save' });
  }

  // ---------- Template bar ----------
  function setView(view) {
    els.loading.hidden = view !== 'loading';
    els.loading.setAttribute('aria-busy', view === 'loading' ? 'true' : 'false');
    els.empty.hidden = view !== 'empty';
    els.error.hidden = view !== 'error';
    els.main.hidden = view !== 'main';
  }

  function fillSelect() {
    clear(els.select);
    const sorted = [...state.items].sort((a, b) => a.name.localeCompare(b.name));
    for (const i of sorted) els.select.appendChild(h('option', { value: i.id }, i.name));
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
    if (it && isDirty) saved = '⚠ Unsaved changes – kept on this device until you save';
    else if (it && it.updatedAt) saved = '✓ Saved ' + savedAgo(it.updatedAt);
    // Only touch the text when it changes (this runs on a timer and on every edit).
    if (saved !== lastSaved) {
      els.saved.textContent = saved;
      lastSaved = saved;
    }
    els.saved.classList.toggle('is-warn', !!it && isDirty);

    els.saveBtn.hidden = !it;
    setText(els.saveBtn, !it ? 'Save' : deps.isOffline() ? 'Save (offline)' : 'Save to “' + it.name + '”');
    // aria-disabled keeps focus on the button while it is unavailable (the
    // disabled property would drop keyboard focus to <body>); clicks are guarded.
    setUnavailable(els.saveBtn, !canWrite || state.saving || !isDirty);
    setText(els.copyBtn, it ? 'Save as copy…' : 'Save as new template…');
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
      storage.setItem(draftKey(state.activeId), JSON.stringify({ ...snap, baseRev: state.baseRev, at: new Date().toISOString() }));
    } else storage.removeItem(draftKey(state.activeId));
  }

  // ---------- Applying a template ----------
  function applyPositions(p) {
    for (const k of FIELD_KEYS) model.fields[k] = { x: +p.fields[k].x, y: +p.fields[k].y, pt: p.fields[k].pt ?? null };
    model.nudge.x = +p.nudge.x || 0;
    model.nudge.y = +p.nudge.y || 0;
  }

  function mergeItem(t) {
    const it = item(t.id);
    const patch = { name: t.name, updatedAt: t.updatedAt, updatedBy: t.updatedBy, rev: t.rev, origin: t.origin, photoOnline: t.photoOnline };
    if (it) Object.assign(it, patch);
    else state.items.push({ id: t.id, createdAt: t.createdAt, prevUntil: null, ...patch });
  }

  function apply(t, { useDraft = true } = {}) {
    state.template = t;
    state.activeId = t.id;
    storage.setItem(activeStorageKey(), t.id);
    mergeItem(t);
    state.base = { fields: t.fields, nudge: t.nudge };
    state.baseRev = t.rev;
    applyPositions(t);
    banners.remove('draft');
    const draft = useDraft ? readJson(storage, draftKey(t.id)) : null;
    if (draft && validDraft(draft) && !samePositions(draft, t)) {
      applyPositions(draft);
      state.baseRev = draft.baseRev;
      banners.set('draft', {
        kind: 'info',
        parts: ['Unsaved position changes for “' + t.name + '” from your last visit were restored. Save them, or use Reset to template.'],
        actions: [h('button', { type: 'button', class: 'btn btn-sm', onClick: () => banners.remove('draft') }, 'OK')]
      });
    } else storage.removeItem(draftKey(t.id));
    positions.setBase(state.base);
    positions.fill();
    positions.setAdminChanged(t.origin ? t.origin.changed : []);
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
    state.base = standardPositions();
    state.baseRev = null;
    storage.removeItem(activeStorageKey());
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
      const { template } = await api('GET', '/api/templates/' + encodeURIComponent(id));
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
      const { items } = await api('GET', '/api/templates');
      state.items = items;
      state.loaded = true;
    } catch (err) {
      if (err.error === 'offline') deps.onNetworkError(err);
      if (err.error === 'signed_out') return;
      const { kind, parts } = describeError(err);
      showStatus(els.errorMsg, kind === 'error' ? 'error' : 'warn', [...parts, ' ' + STANDARD_LAYOUT_NOTE]);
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
      const { items } = await api('GET', '/api/templates');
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
    const t = activeItem();
    const cur = err.current || {};
    const when = cur.updatedAt ? formatDate(cur.updatedAt) + ' at ' + timeOfDay(cur.updatedAt) : 'recently';
    const who = cur.updatedBy === 'admin'
      ? 'The admin saved “' + t.name + '” on ' + when + '.'
      : '“' + t.name + '” was saved on another device on ' + when + '.';
    const mine = describeEdits(state.base, model);
    const choice = await openDialog({
      title: '⚠ This template changed since you opened it',
      body: [
        h('p', null, who + ' ' + (mine ? 'Your changes (' + mine + ') were not saved.' : 'Your changes were not saved.')),
        h('p', { class: 'muted small' }, 'Reload discards your unsaved edits. Save as copy keeps both.')
      ],
      // Focus starts on the harmless choice: Enter must never discard the edits.
      actions: [
        { label: 'Keep editing', value: 'cancel', kind: 'secondary', autofocus: true },
        { label: 'Save mine as a copy', value: 'copy', kind: 'secondary' },
        { label: 'Reload their version', value: 'reload', kind: 'primary' }
      ]
    });
    if (choice === 'reload') {
      storage.removeItem(draftKey(t.id));
      await open(t.id, { useDraft: false });
      showStatus(els.msg, 'info', 'Loaded the latest version of “' + t.name + '”.');
    } else if (choice === 'copy') {
      await saveCopy();
    } else {
      showStatus(els.msg, 'warn', 'Not saved. Your changes are still here and kept on this device.');
    }
  }

  async function save() {
    const it = activeItem();
    if (!it || !dirty()) return;
    await withSaving(async () => {
      clearStatus(els.msg);
      const snap = snapshot(model);
      try {
        const { template } = await api('PUT', '/api/templates/' + encodeURIComponent(it.id), { baseRev: state.baseRev, ...snap });
        storage.removeItem(draftKey(it.id));
        state.template = template;
        mergeItem(template);
        state.base = { fields: template.fields, nudge: template.nudge };
        state.baseRev = template.rev;
        positions.setBase(state.base);
        positions.setAdminChanged(template.origin ? template.origin.changed : []);
        banners.remove('draft');
        showStatus(els.msg, 'ok', 'Saved “' + template.name + '”.');
        refreshBanner();
        renderList();
      } catch (err) {
        if (err.error === 'conflict') {
          state.saving = false;
          await conflict(err);
        } else writeError(err);
      }
    });
  }

  async function saveCopy() {
    const it = activeItem();
    let error = '';
    let suggestion = freeName(it ? it.name + ' (copy)' : 'My cheque', state.items);
    for (;;) {
      const name = await promptName({
        title: it ? 'Save as a copy' : 'Save as a new template',
        intro: it ? 'The current positions are saved as a new template. “' + it.name + '” stays as it was.' : 'The current positions are saved as a new template.',
        value: suggestion,
        confirmLabel: 'Save copy',
        error
      });
      if (!name) return;
      let done = false;
      await withSaving(async () => {
        clearStatus(els.msg);
        try {
          const { template } = await api('POST', '/api/templates', { name, ...snapshot(model) });
          if (it) storage.removeItem(draftKey(it.id));
          apply(template, { useDraft: false });
          showStatus(els.msg, 'ok', 'Saved as “' + template.name + '”. It is now the template in use.');
          done = true;
        } catch (err) {
          if (err.error === 'name_taken') {
            error = 'You already have a template with that name. Choose another name.';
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
    let suggestion = freeName('My cheque', state.items);
    for (;;) {
      const name = await promptName({
        title: 'New template from the standard layout',
        intro: 'Do a test print on plain paper before using it on a real cheque.',
        value: suggestion,
        confirmLabel: 'Create',
        error
      });
      if (!name) return;
      try {
        const { template } = await api('POST', '/api/templates', { name, ...standardPositions() });
        state.loaded = true;
        apply(template, { useDraft: false });
        showStatus(els.msg, 'ok', 'Created “' + template.name + '”. Print a test page on plain paper, adjust if needed, then save.');
        if (deps.router) deps.router.go('main');
        return;
      } catch (err) {
        if (err.error === 'name_taken') {
          error = 'You already have a template with that name. Choose another name.';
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
      const name = await promptName({ title: 'Rename template', value: suggestion, confirmLabel: 'Rename', error });
      if (!name || name === it.name) return;
      try {
        const { template: fresh } = await api('GET', '/api/templates/' + encodeURIComponent(id));
        const { template } = await api('PUT', '/api/templates/' + encodeURIComponent(id), {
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
        showStatus(els.listMsg, 'ok', 'Renamed to “' + template.name + '”.');
        return;
      } catch (err) {
        if (err.error === 'name_taken') {
          error = 'You already have a template with that name. Choose another name.';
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
      title: 'Delete ‘' + it.name + '’? This can\'t be undone.',
      body: 'Its positions and any photo kept with it are deleted.',
      confirmLabel: 'Delete',
      danger: true
    });
    if (!ok) return;
    try {
      await api('DELETE', '/api/templates/' + encodeURIComponent(id));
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
    showStatus(els.listMsg, 'ok', 'Deleted “' + it.name + '”.');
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
      showStatus(where, 'warn', 'That template no longer exists.');
      return false;
    }
    const ok = await confirmDialog({
      title: 'Go back to your version of “' + it.name + '”?',
      body: 'The admin\'s change is removed and the version from before it is restored.',
      confirmLabel: 'Revert admin change'
    });
    if (!ok) return false;
    // The revision this page shows: a save made since in another tab is not
    // replaced without warning (409 conflict).
    const baseRev = id === state.activeId && Number.isInteger(state.baseRev) ? state.baseRev : it.rev;
    try {
      const body = Number.isInteger(baseRev) ? { baseRev } : {};
      const { template } = await api('POST', '/api/templates/' + encodeURIComponent(id) + '/revert', body);
      storage.removeItem(draftKey(id));
      if (id === state.activeId) apply(template, { useDraft: false });
      await refreshIndex();
      showStatus(where, 'ok', 'Your version of “' + template.name + '” is back.');
      return true;
    } catch (err) {
      if (err.error === 'nothing_to_revert') {
        showStatus(where, 'warn', 'The old version is no longer kept, so there is nothing to revert.');
        refreshIndex();
      } else if (err.error === 'conflict') {
        showStatus(where, 'warn', 'This template was saved in another tab or window. Reload the page to see that version, then revert again if you still want to.');
        refreshIndex();
      } else writeError(err, where);
      return false;
    }
  }

  async function ack(id) {
    try {
      await api('POST', '/api/templates/' + encodeURIComponent(id) + '/ack');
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
    const verb = it.origin.kind === 'added' ? 'added' : 'changed';
    const when = it.origin.at ? ' on ' + formatDate(it.origin.at) : '';
    banners.set('admin', {
      kind: 'warn',
      parts: ['The admin ' + verb + ' ', { strong: '“' + it.name + '”' }, when + '. Print a test page on plain paper before using it on a real cheque.'],
      actions: [
        h('button', { type: 'button', class: 'btn btn-sm', onClick: async () => {
          if (it.id !== state.activeId && !(await open(it.id))) return;
          if (deps.router) deps.router.go('main');
          deps.testPrint();
        } }, 'Print test page'),
        h('button', { type: 'button', class: 'btn btn-sm', disabled: !deps.canWrite(), onClick: () => ack(it.id) }, 'Got it')
      ]
    });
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
        const parts = ['Yours'];
        if (it.updatedAt) parts.push('saved ' + formatDate(it.updatedAt));
        if (onDevice.has(it.id)) parts.push('photo on this device');
        else if (it.photoOnline) parts.push('photo in your account');
        meta.push(h('span', { class: 'muted' }, parts.join(' · ')));
      }
      if (it.prevUntil) meta.push(' ', h('span', { class: 'muted' }, 'old version kept until ' + formatDate(it.prevUntil)));
      const actions = [];
      if (it.prevUntil) {
        actions.push(h('button', { type: 'button', class: 'btn btn-sm', disabled: !writable, 'aria-label': 'Revert admin change to ' + it.name,
          onClick: () => revert(it.id) }, 'Revert admin change'));
      }
      if (!active) actions.push(h('button', { type: 'button', class: 'btn btn-sm', 'aria-label': 'Use ' + it.name, onClick: () => use(it.id) }, 'Use'));
      actions.push(h('button', { type: 'button', class: 'btn btn-sm', disabled: !writable, 'aria-label': 'Rename ' + it.name, onClick: () => rename(it.id) }, 'Rename'));
      actions.push(h('button', { type: 'button', class: 'btn btn-sm btn-danger', disabled: !writable, 'aria-label': 'Delete ' + it.name, onClick: () => remove(it.id) }, 'Delete'));
      els.list.appendChild(h('li', { class: 'tpl-item' + (active ? ' is-active' : '') },
        h('div', { class: 'tpl-item__main' },
          h('b', { class: 'tpl-item__name' }, it.name), active ? [' ', h('span', { class: 'badge badge--info' }, 'In use')] : null,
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
  els.emptyBtn.addEventListener('click', createStandard);
  els.listNew.addEventListener('click', createStandard);
  els.retry.addEventListener('click', load);
  // Keep "Saved 2 min ago" current.
  setInterval(refreshBar, 30000);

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
      showStatus(els.errorMsg, 'warn', "Your templates can't be loaded right now. " + STANDARD_LAYOUT_NOTE);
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
    revert,
    isLoaded: () => state.loaded
  };
}
