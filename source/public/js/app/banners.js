/*
 * fillmycheque - page banners: signed out, saving paused, offline and admin-added templates
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { h } from '../lib/dom.js';
import { STATUS_ICONS, allowanceNotice, describeError } from '../lib/status.js';

/** Order in which banners are stacked (most important first). */
const ORDER = ['signedOut', 'paused', 'allowance', 'offline', 'admin', 'draft'];

function partsToNodes(parts) {
  return parts.map((p) => (typeof p === 'string' ? p : p && typeof p.strong === 'string' ? h('strong', null, p.strong) : p));
}

/**
 * Manages the banner area at the top of the app. Each banner has a key so
 * it can be replaced or removed on its own.
 * @param {HTMLElement} container
 * @returns {{ set: (key: string, banner: { kind: string, parts: Array<string|Node|{strong: string}>, actions?: Node[] }) => void,
 *   remove: (key: string) => void, has: (key: string) => boolean, signedOut: (href?: string) => void, paused: () => void,
 *   allowance: (info: object|null) => boolean, offline: (on: boolean, templateOpen?: boolean) => void }}
 */
export function createBanners(container) {
  const shown = new Map();

  function place(key, el) {
    const next = ORDER.slice(ORDER.indexOf(key) + 1).map((k) => shown.get(k)).find(Boolean);
    container.insertBefore(el, next || null);
  }

  function set(key, { kind, parts, actions }) {
    const el = h('div', {
      class: ['status', 'status--' + kind, 'banner'],
      role: kind === 'error' ? 'alert' : 'status',
      'data-banner': key
    },
    h('span', { class: 'status__icon', 'aria-hidden': 'true' }, STATUS_ICONS[kind] || STATUS_ICONS.info),
    h('span', { class: 'status__text' }, partsToNodes(parts)),
    actions && actions.length ? h('span', { class: 'banner__actions' }, actions) : null);
    const old = shown.get(key);
    if (old) old.remove();
    shown.set(key, el);
    place(key, el);
  }

  function remove(key) {
    const old = shown.get(key);
    if (old) old.remove();
    shown.delete(key);
  }

  return {
    set,
    remove,
    has: (key) => shown.has(key),
    /**
     * "You've been signed out…" with a way back to the sign-in page.
     * @param {string} [href] sign-in page
     */
    signedOut(href = '/') {
      const { kind, parts } = describeError('signed_out');
      set('signedOut', {
        kind,
        parts,
        actions: [h('a', { class: 'btn btn-primary btn-sm', href }, 'Sign in again')]
      });
    },
    /** "Saving is paused until next month…" */
    paused() {
      set('paused', describeError('service_paused'));
    },
    /**
     * Shows, updates or hides the notice about the monthly save allowance.
     * @param {{ used: number, limit: number, retryAfter?: number }|null} info
     * @returns {boolean} true when the allowance is used up
     */
    allowance(info) {
      const notice = allowanceNotice(info);
      if (notice) set('allowance', notice);
      else remove('allowance');
      return !!info && info.used >= info.limit;
    },
    /**
     * Shows or hides the offline notice.
     * @param {boolean} on
     * @param {boolean} [templateOpen] false while no template could be loaded yet
     */
    offline(on, templateOpen = true) {
      if (on) {
        set('offline', {
          kind: 'neutral',
          parts: [templateOpen
            ? "You're offline. Printing works with the template already open; saving waits until you're back online."
            : "You're offline. Your templates can't be loaded yet, so printing uses the standard layout. Do a test print on plain paper first."]
        });
      } else remove('offline');
    }
  };
}
