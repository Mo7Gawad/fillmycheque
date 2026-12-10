/*
 * fillmycheque - admin console: email sender of one user (#sender/<user id>)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { h, replaceChildren } from '../lib/dom.js';
import { createMailSenderPanel } from '../lib/mail-sender.js';
import { tNodes } from '../lib/i18n.js';
import { showAdminError } from './messages.js';
import { call } from './state.js';
import { withStepUp } from './stepup.js';

const ID_RE = /^[A-Za-z0-9_-]{22}$/;

/**
 * Options of the shared panel inside the admin console: the console's API
 * caller and error wording, and a fresh authenticator code for changes.
 * @param {string} base
 * @param {'self'|'admin'} owner
 * @param {(state: object) => void} [onChange]
 * @returns {object}
 */
export function adminPanelOptions(base, owner, onChange) {
  return {
    base,
    owner,
    onChange,
    request: call,
    showErr: (where, err) => showAdminError(where, err),
    guard: (fn) => withStepUp(fn, 'sender')
  };
}

/**
 * Wires the view where the admin sets up, checks or resets the email sender
 * of one active user. The workspace and other accounts are not users here
 * (the server answers 404).
 * @param {{ root: HTMLElement, onChanged?: () => void }} options
 * @returns {{ show: (uid: string) => Promise<void>, leave: () => void }}
 */
export function createSenderView(options) {
  const { root } = options;
  let panel = null;

  function leave() {
    if (panel) panel.destroy();
    panel = null;
  }

  function backLink() {
    return h('p', { class: 'list-back' }, h('a', { href: '#users' },
      h('span', { class: 'icon-dir', 'aria-hidden': 'true' }, '‹ '), h('span', { i18n: 'admin.sender.back' })));
  }

  async function show(uid) {
    leave();
    const status = h('div', { class: 'status-region' });
    const title = h('h1', { id: 'sender-title', tabindex: '-1', i18n: 'admin.sender.title' });
    replaceChildren(root, h('div', { class: 'card' }, title, h('p', { class: 'muted', role: 'status', i18n: 'common.loading' })));
    if (!ID_RE.test(String(uid || ''))) {
      replaceChildren(root, h('div', { class: 'card' }, title, h('p', { class: 'muted', i18n: 'admin.sender.pick' }), backLink()));
      return;
    }
    let entry = null;
    try {
      const list = await call('GET', '/api/admin/users?status=active');
      entry = (Array.isArray(list.items) ? list.items : []).find((u) => u.id === uid) || null;
    } catch (err) {
      if (err && err.error === 'signed_out') return;
      replaceChildren(root, h('div', { class: 'card' }, title, status, backLink()));
      showAdminError(status, err, { flow: 'load' });
      return;
    }
    if (!entry) {
      replaceChildren(root, h('div', { class: 'card' }, title, h('p', { class: 'muted', i18n: 'admin.sender.notActive' }), backLink()));
      return;
    }
    const slot = h('div', { class: 'pf-sender' });
    replaceChildren(root, h('div', { class: 'card sender-card' },
      title,
      h('p', null, tNodes('admin.sender.for', { name: h('bdi', null, entry.name || '—'), email: h('bdi', { dir: 'ltr' }, entry.email) })),
      h('p', { class: 'muted small', i18n: 'admin.sender.lead' }),
      slot,
      backLink()));
    panel = createMailSenderPanel({
      root: slot,
      ...adminPanelOptions('/api/admin/users/' + encodeURIComponent(uid) + '/mail-sender', 'admin', () => {
        if (options.onChanged) options.onChanged();
      })
    });
  }

  return { show, leave };
}
