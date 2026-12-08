/*
 * fillmycheque - page banners: signed out, saving paused, offline and admin-added templates
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { h } from '../lib/dom.js';
import { onLangChange, t } from '../lib/i18n.js';
import { STATUS_ICONS, allowanceNotice, describeError } from '../lib/status.js';

/** Order in which banners are stacked (most important first). */
const ORDER = ['signedOut', 'paused', 'allowance', 'offline', 'admin', 'draft'];

function partsToNodes(parts) {
  return parts.map((p) => (typeof p === 'string' ? p : p && typeof p.strong === 'string' ? h('strong', null, p.strong) : p));
}

/**
 * Manages the banner area at the top of the app. Each banner has a key so
 * it can be replaced or removed on its own. A banner given as a function
 * is built by it, and built again after a language change.
 * @param {HTMLElement} container
 * @returns {{ set: (key: string, banner: object|(() => { kind: string, parts: Array<string|Node|{strong: string}>, actions?: Node[] })) => void,
 *   remove: (key: string) => void, has: (key: string) => boolean, signedOut: (href?: string) => void, paused: () => void,
 *   allowance: (info: object|null) => boolean, offline: (on: boolean, templateOpen?: boolean) => void }}
 */
export function createBanners(container) {
  const shown = new Map();
  // Banners worded from a function are worded again after a language change.
  const builders = new Map();

  function place(key, el) {
    const next = ORDER.slice(ORDER.indexOf(key) + 1).map((k) => shown.get(k)).find(Boolean);
    container.insertBefore(el, next || null);
  }

  function set(key, spec) {
    if (typeof spec === 'function') {
      builders.set(key, spec);
      spec = spec();
    } else {
      builders.delete(key);
    }
    const { kind, parts, actions } = spec;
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
    builders.delete(key);
  }

  onLangChange(() => {
    for (const [key, build] of builders) if (shown.has(key)) set(key, build);
  });

  return {
    set,
    remove,
    has: (key) => shown.has(key),
    /**
     * "You've been signed out…" with a way back to the sign-in page.
     * @param {string} [href] sign-in page
     */
    signedOut(href = '/') {
      set('signedOut', () => ({
        ...describeError('signed_out'),
        actions: [h('a', { class: 'btn btn-primary btn-sm', href }, t('app.banner.signInAgain'))]
      }));
    },
    /** "Saving is paused until next month…" */
    paused() {
      set('paused', () => describeError('service_paused'));
    },
    /**
     * Shows, updates or hides the notice about the monthly save allowance.
     * @param {{ used: number, limit: number, retryAfter?: number }|null} info
     * @returns {boolean} true when the allowance is used up
     */
    allowance(info) {
      const notice = allowanceNotice(info);
      if (notice) set('allowance', () => allowanceNotice(info));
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
        set('offline', () => ({
          kind: 'neutral',
          parts: [t(templateOpen ? 'app.banner.offline' : 'app.banner.offlineNoTemplate')]
        }));
      } else remove('offline');
    }
  };
}
