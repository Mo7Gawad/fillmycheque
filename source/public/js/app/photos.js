/*
 * fillmycheque - cheque photo card: shrink in the browser, keep on this device, optional encrypted copy in the account
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { api } from '../lib/api.js';
import { confirmDialog } from '../lib/dialog.js';
import { clearStatus, showError, showStatus } from '../lib/status.js';
import { LIMITS } from '../shared/limits.js';
import * as photoDb from './photo-db.js';

/** Longest edge of a stored photo, in pixels. */
export const MAX_EDGE = 1600;
/** JPEG qualities tried in turn before the picture is made smaller. */
export const QUALITIES = Object.freeze([0.85, 0.8, 0.75, 0.7, 0.65, 0.6, 0.55, 0.5]);

const READ_ERROR = "We couldn't read this photo. Use a JPG or PNG; it will be shrunk to 400 KB.";

/**
 * Size of the picture after limiting its longest edge.
 * @param {number} width
 * @param {number} height
 * @param {number} [maxEdge]
 * @returns {{ width: number, height: number }}
 */
export function fitDimensions(width, height, maxEdge = MAX_EDGE) {
  const longest = Math.max(width, height);
  if (!(longest > 0)) return { width: 0, height: 0 };
  const scale = Math.min(1, maxEdge / longest);
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

function toBlob(canvas, quality) {
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
}

/**
 * Re-encodes any picture the browser can read as a JPEG of at most
 * `maxBytes`: the long edge is limited to 1600 px, the quality steps down
 * from 0.85 to 0.5, then the picture is made smaller until it fits.
 * Drawing through a canvas drops EXIF data such as GPS and camera details.
 * @param {Blob} file
 * @param {number} [maxBytes]
 * @returns {Promise<Blob>} image/jpeg
 */
export async function shrinkToJpeg(file, maxBytes = LIMITS.photoMaxBytes) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('unreadable');
  }
  try {
    let { width, height } = fitDimensions(bitmap.width, bitmap.height);
    if (!width || !height) throw new Error('unreadable');
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    for (let attempt = 0; attempt < 12; attempt++) {
      canvas.width = width;
      canvas.height = height;
      // JPEG has no transparency: paint white first so PNG edges stay light.
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(bitmap, 0, 0, width, height);
      const qualities = attempt === 0 ? QUALITIES : [QUALITIES[QUALITIES.length - 1]];
      for (const q of qualities) {
        const blob = await toBlob(canvas, q);
        if (!blob) throw new Error('unreadable');
        if (blob.size <= maxBytes) return blob;
      }
      width = Math.max(1, Math.round(width * 0.8));
      height = Math.max(1, Math.round(height * 0.8));
    }
    throw new Error('unreadable');
  } finally {
    if (bitmap.close) bitmap.close();
  }
}

/**
 * Reads a Blob as plain base64 (without the data: prefix), as the photo
 * routes expect.
 * @param {Blob} blob
 * @returns {Promise<string>}
 */
export function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result);
      resolve(text.slice(text.indexOf(',') + 1));
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/**
 * Turns base64 photo data from the API back into a Blob.
 * @param {string} data
 * @param {string} [mime]
 * @returns {Blob}
 */
export function base64ToBlob(data, mime) {
  const bin = atob(data);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime || 'image/jpeg' });
}

/**
 * Wires the "Cheque photo for this template" card.
 * @param {{ fileInput: HTMLInputElement, pickLabel: HTMLElement, status: HTMLElement, removeBtn: HTMLButtonElement,
 *   toggle: HTMLButtonElement, toggleState: HTMLElement, toggleText: HTMLElement, cheque: { setPhoto: (url: string|null) => void },
 *   onItemChange: (id: string, patch: object) => void, canWrite: () => boolean }} els
 * @returns {{ setTemplate: (item: object|null) => Promise<void>, refreshState: () => void }}
 */
export function createPhotoCard(els) {
  let item = null;
  let onDevice = false;
  // Account copy downloaded for display only: kept in memory, never written
  // to this device, so nothing of it stays behind after the tab is closed.
  let shownBlob = null;
  let objectUrl = null;
  let busy = false;
  let token = 0;

  function show(blob) {
    shownBlob = blob || null;
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = blob ? URL.createObjectURL(blob) : null;
    els.cheque.setPhoto(objectUrl);
  }

  function refreshState() {
    const online = !!(item && item.photoOnline);
    const writable = els.canWrite();
    // aria-disabled (with click guards) instead of the disabled property:
    // a control that disables itself while focused would drop focus to <body>.
    setUnavailable(els.fileInput, !item || busy);
    els.pickLabel.classList.toggle('is-disabled', !item || busy);
    els.removeBtn.hidden = !(onDevice || online);
    setUnavailable(els.removeBtn, busy || (online && !writable));
    els.toggle.setAttribute('aria-checked', online ? 'true' : 'false');
    els.toggleState.textContent = online ? 'On' : 'Off';
    setUnavailable(els.toggle, busy || !item || !writable || (!online && !onDevice));
    els.toggleText.textContent = '';
    if (!item) {
      els.toggleText.append('Choose or create a template first.');
    } else if (online) {
      const b = document.createElement('b');
      b.textContent = 'kept in your account (encrypted)';
      els.toggleText.append('Now: ', b, ' and on this device. Turn off to keep it on this device only.');
    } else if (onDevice) {
      const b = document.createElement('b');
      b.textContent = 'saved on this device only';
      els.toggleText.append('Now: ', b, '. Turn on to see it on your other devices.');
    } else {
      els.toggleText.append('Add a photo first. It stays on this device unless you turn this on.');
    }
  }

  function setUnavailable(el, off) {
    if (off) el.setAttribute('aria-disabled', 'true');
    else el.removeAttribute('aria-disabled');
  }

  const unavailable = (el) => el.getAttribute('aria-disabled') === 'true';

  function setBusy(on) {
    busy = on;
    els.toggle.setAttribute('aria-busy', on ? 'true' : 'false');
    refreshState();
  }

  async function upload(blob) {
    const data = await blobToBase64(blob);
    await api('PUT', '/api/templates/' + encodeURIComponent(item.id) + '/photo', { data });
    els.onItemChange(item.id, { photoOnline: true });
  }

  async function onFile() {
    const file = els.fileInput.files && els.fileInput.files[0];
    els.fileInput.value = '';
    if (!file || !item) return;
    const target = item;
    setBusy(true);
    showStatus(els.status, 'info', 'Shrinking the photo…');
    try {
      let blob;
      try {
        blob = await shrinkToJpeg(file);
      } catch {
        showStatus(els.status, 'error', READ_ERROR);
        return;
      }
      await photoDb.putPhoto(target.id, blob);
      if (item !== target) return;
      onDevice = true;
      show(blob);
      if (target.photoOnline) {
        // Keep the copy in the account the same as the one on this device.
        await upload(blob);
        showStatus(els.status, 'ok', 'Photo saved on this device and in your account (' + Math.round(blob.size / 1024) + ' KB).');
      } else {
        showStatus(els.status, 'ok', 'Photo saved on this device (' + Math.round(blob.size / 1024) + ' KB). It is only a guide and never prints.');
      }
    } catch (err) {
      if (err && err.name === 'ApiError') showError(els.status, err);
      else showStatus(els.status, 'error', "This browser couldn't keep the photo. Check that it is not in private mode and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function onToggle() {
    if (!item || busy) return;
    const turnOn = !item.photoOnline;
    setBusy(true);
    try {
      if (turnOn) {
        const stored = await photoDb.getPhoto(item.id);
        if (!stored) {
          showStatus(els.status, 'warn', 'Add a photo first.');
          return;
        }
        await upload(stored.blob);
        showStatus(els.status, 'ok', 'The photo is now kept in your account (encrypted).');
      } else {
        const target = item;
        // The account copy may only be in memory here; keep it on this device
        // first, as turning the switch off promises.
        if (!onDevice && shownBlob) {
          await photoDb.putPhoto(target.id, shownBlob);
          if (item === target) onDevice = true;
        }
        await api('DELETE', '/api/templates/' + encodeURIComponent(target.id) + '/photo');
        els.onItemChange(target.id, { photoOnline: false });
        showStatus(els.status, 'ok', 'The copy in your account was deleted. The photo stays on this device.');
      }
    } catch (err) {
      if (err && err.name === 'ApiError') showError(els.status, err);
      else showStatus(els.status, 'error', "This browser couldn't read the photo. Choose it again.");
    } finally {
      setBusy(false);
    }
  }

  async function onRemove() {
    if (!item || busy) return;
    const online = item.photoOnline;
    const ok = await confirmDialog({
      title: 'Remove the photo?',
      body: online
        ? 'The photo is removed from this device and from your account. Printing is not affected.'
        : 'The photo is removed from this device. Printing is not affected.',
      confirmLabel: 'Remove photo',
      danger: true
    });
    if (!ok || !item) return;
    setBusy(true);
    try {
      if (online) {
        await api('DELETE', '/api/templates/' + encodeURIComponent(item.id) + '/photo');
        els.onItemChange(item.id, { photoOnline: false });
      }
      await photoDb.deletePhoto(item.id);
      onDevice = false;
      show(null);
      // The Remove button is now hidden: give focus to the message instead of <body>.
      const note = showStatus(els.status, 'ok', 'Photo removed. The standard cheque image is shown again.');
      note.tabIndex = -1;
      note.focus();
    } catch (err) {
      if (err && err.name === 'ApiError') showError(els.status, err);
      else showStatus(els.status, 'error', "This browser couldn't remove the photo. Try again.");
    } finally {
      setBusy(false);
    }
  }

  els.fileInput.addEventListener('click', (event) => {
    if (unavailable(els.fileInput)) event.preventDefault();
  });
  els.fileInput.addEventListener('change', onFile);
  els.toggle.addEventListener('click', () => {
    if (!unavailable(els.toggle)) onToggle();
  });
  els.removeBtn.addEventListener('click', () => {
    if (!unavailable(els.removeBtn)) onRemove();
  });

  return {
    /**
     * Shows the photo of a template: the device copy first, else the
     * account copy, which is shown from memory only and not stored here.
     * @param {object|null} next template index item
     */
    async setTemplate(next) {
      const mine = ++token;
      const changed = !item || !next || item.id !== next.id;
      item = next;
      if (changed) {
        clearStatus(els.status);
        onDevice = false;
        show(null);
      }
      refreshState();
      if (!item) return;
      try {
        let stored = null;
        try {
          stored = await photoDb.getPhoto(item.id);
        } catch {
          // No device storage (private mode): the account copy can still be shown.
        }
        let blob = stored ? stored.blob : null;
        if (!blob && item.photoOnline) {
          const photo = await api('GET', '/api/templates/' + encodeURIComponent(item.id) + '/photo');
          blob = base64ToBlob(photo.data, photo.mime);
        }
        if (mine !== token) return;
        onDevice = !!stored;
        show(blob);
      } catch (err) {
        if (mine !== token) return;
        if (err && err.name === 'ApiError' && err.status === 404) {
          els.onItemChange(item.id, { photoOnline: false });
        } else if (err && err.name === 'ApiError') {
          showError(els.status, err);
        }
        // Otherwise the standard image is shown and nothing else changes.
      }
      refreshState();
    },
    refreshState
  };
}
