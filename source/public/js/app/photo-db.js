/*
 * fillmycheque - cheque photos kept on this device (IndexedDB)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

const DB_NAME = 'fillmycheque';
const DB_VERSION = 1;
const STORE = 'photos';

let opening = null;
// Tag of the signed-in account (see device-data.js userTag); records of other accounts are ignored.
let owner = 'x';

/**
 * Sets the account whose photos are read and written from now on.
 * @param {string} tag
 */
export function setOwner(tag) {
  owner = typeof tag === 'string' && tag ? tag : 'x';
}

/**
 * True when a stored record holds a photo that belongs to the given account.
 * @param {unknown} value stored record
 * @param {string} tag account tag
 * @returns {boolean}
 */
export function isOwnPhoto(value, tag) {
  return !!value && typeof value === 'object' && value.owner === tag &&
    typeof Blob !== 'undefined' && value.blob instanceof Blob;
}

function promisify(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function open() {
  if (opening) return opening;
  opening = new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('IndexedDB is not available'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    request.onsuccess = () => {
      const db = request.result;
      // Another tab upgrading the database must not be blocked by this one.
      db.onversionchange = () => {
        db.close();
        opening = null;
      };
      resolve(db);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('IndexedDB is blocked'));
  });
  opening.catch(() => {
    opening = null;
  });
  return opening;
}

async function run(mode, action) {
  const db = await open();
  const tx = db.transaction(STORE, mode);
  const result = await promisify(action(tx.objectStore(STORE)));
  if (mode === 'readwrite') {
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('Transaction aborted'));
    });
  }
  return result;
}

/**
 * Reads the device photo of a template.
 * @param {string} templateId
 * @returns {Promise<{ blob: Blob, updatedAt: string }|null>}
 */
export async function getPhoto(templateId) {
  const value = await run('readonly', (store) => store.get(templateId));
  return isOwnPhoto(value, owner) ? value : null;
}

/**
 * Stores (or replaces) the device photo of a template.
 * @param {string} templateId
 * @param {Blob} blob JPEG
 * @returns {Promise<void>}
 */
export async function putPhoto(templateId, blob) {
  await run('readwrite', (store) => store.put({ blob, owner, updatedAt: new Date().toISOString() }, templateId));
}

/**
 * Removes the device photo of a template (nothing happens if there is none).
 * @param {string} templateId
 * @returns {Promise<void>}
 */
export async function deletePhoto(templateId) {
  await run('readwrite', (store) => store.delete(templateId));
}

/**
 * Lists the template ids that have a photo of the current account on this device.
 * @returns {Promise<string[]>}
 */
export async function photoIds() {
  const db = await open();
  return new Promise((resolve, reject) => {
    const ids = [];
    const request = db.transaction(STORE, 'readonly').objectStore(STORE).openCursor();
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) {
        resolve(ids);
        return;
      }
      if (isOwnPhoto(cursor.value, owner)) ids.push(String(cursor.key));
      cursor.continue();
    };
    request.onerror = () => reject(request.error);
  });
}

/**
 * Removes the photos of one account from this device (used when that
 * account is deleted). Photos of other accounts that use this browser stay.
 * @param {string} tag account tag (device-data.js userTag)
 * @returns {Promise<number>} how many photos were removed
 */
export async function clearOwner(tag) {
  if (typeof tag !== 'string' || !tag || tag === 'x') return 0;
  const db = await open();
  return new Promise((resolve, reject) => {
    let removed = 0;
    const tx = db.transaction(STORE, 'readwrite');
    const request = tx.objectStore(STORE).openCursor();
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      const value = cursor.value;
      if (value && typeof value === 'object' && value.owner === tag) {
        cursor.delete();
        removed += 1;
      }
      cursor.continue();
    };
    request.onerror = () => reject(request.error);
    tx.oncomplete = () => resolve(removed);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Transaction aborted'));
  });
}
