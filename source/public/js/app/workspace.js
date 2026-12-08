/*
 * fillmycheque - admin's own workspace on the print page: banner, session timer and way back to the console
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { api, setApiHooks } from '../lib/api.js';
import { h } from '../lib/dom.js';
import { LIMITS } from '../shared/limits.js';
import { WORKSPACE_PAGE, paths } from './endpoints.js';

// Warn this long before the idle timeout or the 4-hour limit ends the session.
const WARN_BEFORE = 5 * 60 * 1000;

/**
 * Text for the time left in the session: "3 h 12 min", "8 min", "under a minute".
 * @param {number} ms
 * @returns {string}
 */
export function leftText(ms) {
  const minutes = Math.floor(Math.max(0, ms) / 60000);
  if (minutes < 1) return 'under a minute';
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return rest + ' min';
  return hours + ' h ' + String(rest).padStart(2, '0') + ' min';
}

/**
 * Session state of the workspace page from the times GET
 * /api/admin/workspace/me gives. The idle end is the last activity plus 30
 * minutes on the server's clock, which also gives the clock difference.
 * @param {{ sessionEndsAt?: string, idleEndsAt?: string }} me
 * @param {number} localNow Date.now() when the answer arrived
 * @returns {{ endsAt: number, lastActivity: number, offset: number }}
 */
export function sessionFrom(me, localNow) {
  const idleEnds = Date.parse(me && me.idleEndsAt);
  const ends = Date.parse(me && me.sessionEndsAt);
  return {
    offset: Number.isFinite(idleEnds) ? idleEnds - LIMITS.adminIdleTtl - localNow : 0,
    endsAt: Number.isFinite(ends) ? ends : 0,
    lastActivity: localNow
  };
}

/**
 * What the session line shows at a given local time.
 * @param {{ endsAt: number, lastActivity: number, offset: number }} s
 * @param {number} localNow
 * @returns {{ over: boolean, line: string, warn: string, offerStay: boolean }}
 */
export function sessionStatus(s, localNow) {
  const endsIn = s.endsAt ? s.endsAt - (localNow + s.offset) : Infinity;
  const idleLeft = LIMITS.adminIdleTtl - (localNow - s.lastActivity);
  if (endsIn <= 0 || idleLeft <= 0) return { over: true, line: '', warn: '', offerStay: false };
  const line = Number.isFinite(endsIn) ? 'Session ends in ' + leftText(endsIn) : '';
  if (endsIn <= WARN_BEFORE) {
    return {
      over: false, line, offerStay: false,
      warn: 'Your admin session ends in ' + leftText(endsIn) + ' (4-hour limit). Print or save what you need now; you will need to sign in again.'
    };
  }
  if (idleLeft <= WARN_BEFORE) {
    return {
      over: false, line, offerStay: true,
      warn: "You'll be signed out in " + leftText(idleLeft) + ' because nothing has happened for a while.'
    };
  }
  return { over: false, line, warn: '', offerStay: false };
}

/**
 * Turns the print page into the admin's own workspace: a banner that says
 * whose templates these are, a way back to the console, the admin session
 * timer with the idle warning, and no profile or account pages (the admin
 * has its own profile in the console).
 * @param {{ me: object, onExpired: () => void }} options onExpired runs once
 *   when the session has ended on this page's clock
 * @returns {{ stop: () => void }}
 */
export function startWorkspace({ me, onExpired }) {
  document.body.classList.add('is-workspace');
  document.title = 'My cheques · Admin · fillmycheque';
  for (const id of ['menu-profile', 'menu-activity']) {
    const el = document.getElementById(id);
    if (el) el.remove();
  }
  const wordmark = document.querySelector('.wordmark');
  if (wordmark) {
    wordmark.setAttribute('href', WORKSPACE_PAGE);
    wordmark.setAttribute('aria-label', 'fillmycheque admin workspace, print a cheque');
  }
  const menuList = document.getElementById('menu-list');
  const logoutBtn = document.getElementById('menu-logout');
  if (menuList && logoutBtn) {
    menuList.insertBefore(h('a', { class: 'menu__item', href: '/admin' }, 'Back to admin console'), logoutBtn);
  }

  const lineEl = h('span', { class: 'workspace-banner__session', 'aria-live': 'off' });
  const warnText = h('span', { class: 'workspace-banner__warn-text' });
  const stayBtn = h('button', { class: 'btn btn-sm btn-primary', type: 'button' }, 'Stay signed in');
  const warnEl = h('div', { class: 'workspace-banner__warn', hidden: true }, warnText, ' ', stayBtn);
  const alertEl = h('div', { class: 'sr-only', role: 'alert' });
  const banner = h('div', { class: 'workspace-banner', role: 'region', 'aria-label': 'Admin workspace' },
    h('div', { class: 'workspace-banner__row' },
      h('p', { class: 'workspace-banner__text' },
        h('strong', null, 'My cheques (admin workspace)'), ' · your own templates, not a user’s account.'),
      lineEl,
      h('a', { class: 'btn btn-sm', href: '/admin' }, 'Back to admin console')),
    warnEl, alertEl);
  const main = document.getElementById('main');
  main.insertBefore(banner, main.firstChild);

  let session = sessionFrom(me, Date.now());
  let warnKind = '';
  let ended = false;

  function paint() {
    if (ended) return;
    const st = sessionStatus(session, Date.now());
    if (st.over) {
      ended = true;
      clearInterval(timer);
      lineEl.textContent = '';
      warnEl.hidden = true;
      onExpired();
      return;
    }
    if (lineEl.textContent !== st.line) lineEl.textContent = st.line;
    const kind = st.warn ? (st.offerStay ? 'idle' : 'end') : '';
    if (kind !== warnKind) {
      // Announced once when the warning appears or changes kind. Focus is
      // left where it is, so typing on the cheque is never interrupted.
      warnKind = kind;
      alertEl.textContent = kind === 'idle'
        ? 'You will be signed out soon because nothing has happened for a while.'
        : kind === 'end' ? 'Your admin session ends soon (4-hour limit).' : '';
    }
    if (warnText.textContent !== st.warn) warnText.textContent = st.warn;
    stayBtn.hidden = !st.offerStay;
    warnEl.hidden = !st.warn;
  }

  // Every answer from an admin route moves the server's idle timeout.
  setApiHooks({
    onAnswer(path) {
      if (typeof path === 'string' && path.startsWith('/api/admin/')) session.lastActivity = Date.now();
    }
  });

  stayBtn.addEventListener('click', async () => {
    try {
      const fresh = await api('GET', paths.me);
      session = sessionFrom(fresh, Date.now());
      paint();
    } catch {
      // Signed out or offline: the page's own handlers say so.
    }
  });

  const timer = setInterval(paint, 15000);
  paint();
  return {
    stop() {
      ended = true;
      clearInterval(timer);
    }
  };
}
