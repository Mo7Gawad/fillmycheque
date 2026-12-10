/*
 * fillmycheque - admin page: sign-in or console (users, support mode, analytics, audit log, profile)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { api, setApiHooks } from '../lib/api.js';
import { h, qs, qsa, replaceChildren } from '../lib/dom.js';
import { onLangChange, onLangPicked, t } from '../lib/i18n.js';
import { initPageLanguage } from '../lib/lang-switch.js';
import { createHashRouter } from '../lib/router-hash.js';
import { clearStatus, showStatus } from '../lib/status.js';
import { createAnalyticsView } from './analytics.js';
import { createAuditView, loadAllUsers } from './audit.js';
import { recoveryLeftText } from './codes.js';
import { adminAllowanceNotice, showAdminError } from './messages.js';
import { createSenderView } from './sender.js';
import { createSignin } from './signin.js';
import { applyMe, call, onActivity, sessionLeftText, sessionTimes } from './state.js';
import { createSupportView } from './support.js';
import { createUsersView } from './users.js';

await initPageLanguage();

// Warn this long before the idle timeout signs the admin out.
const IDLE_WARN_BEFORE = 5 * 60 * 1000;

const consoleEl = qs('#console');
const noticeEl = qs('#console-notice');
const idleEl = qs('#idle-warning');
const idleAlertEl = qs('#idle-alert');
let idleKind = '';
const sessionLeftEl = qs('#session-left');
const views = {
  users: qs('#view-users'),
  support: qs('#view-support'),
  analytics: qs('#view-analytics'),
  audit: qs('#view-audit'),
  profile: qs('#view-profile'),
  sender: qs('#view-sender')
};

let me = null;
let router = null;
let timer = null;
let signedIn = false;

const signin = createSignin({ onSignedIn: (info) => enterConsole(info) });

const users = createUsersView({
  root: views.users,
  onOpenTemplates: (entry) => {
    support.start(entry).catch((err) => {
      if (err && err.error !== 'signed_out') showAdminError(qs('#users-status'), err);
    });
  },
  onOpenSender: (entry) => router && router.go('sender', entry.id)
});

const sender = createSenderView({ root: views.sender });

const support = createSupportView({
  root: views.support,
  banner: qs('#support-banner'),
  goUsers: () => router && router.go('users'),
  goSupport: () => router && router.go('support'),
  findUser: async (uid) => {
    try {
      return (await loadAllUsers()).find((u) => u.id === uid) || null;
    } catch {
      return null;
    }
  }
});

const audit = createAuditView({ root: views.audit });
const analytics = createAnalyticsView({ root: views.analytics });

// ---------- Signed-out handling ----------

function leaveConsole(notice) {
  signedIn = false;
  me = null;
  if (timer) clearInterval(timer);
  timer = null;
  hideIdle();
  support.reset();
  sender.leave();
  for (const dlg of qsa('dialog[open]')) dlg.close();
  consoleEl.hidden = true;
  document.body.className = 'auth admin-signin';
  setTitle('title.adminSignin');
  signin.show(notice);
}

setApiHooks({
  onSignedOut: () => {
    if (signedIn) leaveConsole('signed_out');
  },
  onPaused: (err) => {
    if (signedIn) showAdminError(noticeEl, err);
  },
  onAllowance: (info) => {
    // Support saves report the admin's own monthly share; say so when it
    // is nearly or fully used rather than letting saves fail silently.
    if (!signedIn) return;
    const notice = adminAllowanceNotice(info);
    if (notice) showStatus(noticeEl, notice.kind, notice.parts);
  }
});

// ---------- Session timer and idle warning ----------

function paintSession() {
  if (!signedIn) return;
  const times = sessionTimes();
  if (times.endsIn <= 0 || times.idleLeft <= 0) {
    leaveConsole('signed_out');
    return;
  }
  sessionLeftEl.textContent = t('admin.session.endsIn', { time: sessionLeftText(times.endsIn) });
  const idleSoon = times.idleLeft <= IDLE_WARN_BEFORE;
  const endSoon = times.endsIn <= IDLE_WARN_BEFORE;
  if (endSoon) {
    showIdle(t('admin.session.endWarn', { time: sessionLeftText(times.endsIn) }), false);
  } else if (idleSoon) {
    showIdle(t('admin.session.idleWarn', { time: sessionLeftText(times.idleLeft) }), true);
  } else {
    hideIdle();
  }
}

function hideIdle() {
  idleEl.hidden = true;
  idleKind = '';
  idleAlertEl.textContent = '';
}

function showIdle(text, offerStay) {
  const wasHidden = idleEl.hidden;
  const textEl = qs('.idle__text', idleEl);
  if (textEl.textContent !== text) textEl.textContent = text;
  // Announced once when the warning appears (or changes kind), not on every
  // minute of the countdown, which only updates the visible text.
  const kind = offerStay ? 'idle' : 'end';
  if (kind !== idleKind) {
    idleKind = kind;
    idleAlertEl.textContent = offerStay ? t('admin.session.idleAlert') : t('admin.session.endAlert');
  }
  qs('#stay-signed-in', idleEl).hidden = !offerStay;
  idleEl.hidden = false;
  if (wasHidden && offerStay) qs('#stay-signed-in', idleEl).focus();
}

async function refreshMe() {
  me = await call('GET', '/api/admin/me');
  applyMe(me);
  return me;
}

qs('#stay-signed-in').addEventListener('click', async () => {
  try {
    await refreshMe();
    hideIdle();
  } catch (err) {
    if (err.error !== 'signed_out') showAdminError(noticeEl, err);
  }
});

onActivity(() => paintSession());

// ---------- Console ----------

let profileModule = null;

async function showProfile() {
  const root = qs('#profile-root');
  try {
    profileModule = profileModule || await import('./profile.js');
    await profileModule.showAdminProfile({
      root,
      refreshMe,
      onLoggedOutAll: () => {
        leaveConsole();
        showStatus(qs('#admin-signin-status'), 'ok', t('auth.signin.notice.loggedOutAll'));
      }
    });
  } catch {
    replaceChildren(root, h('div', { class: 'card' },
      h('h1', { id: 'profile-title', tabindex: '-1', i18n: 'admin.profile.title' }),
      h('p', { class: 'muted', i18n: 'admin.profile.openFailed' })));
  }
}

async function showView(name, param) {
  for (const link of qsa('[data-nav]')) {
    if (link.dataset.nav === name) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  if (!signedIn) return;
  clearStatus(noticeEl);
  if (name !== 'sender') sender.leave();
  if (name === 'users') await users.show();
  else if (name === 'sender') await sender.show(param);
  else if (name === 'audit') await audit.show();
  else if (name === 'analytics') await analytics.show();
  else if (name === 'support') support.show();
  else if (name === 'profile') await showProfile();
  const heading = qs('h1:not(.sr-only)', views[name]) || qs('h1', views[name]);
  if (heading && document.activeElement === document.body) heading.focus({ preventScroll: true });
}

async function enterConsole(info = {}) {
  try {
    await refreshMe();
  } catch (err) {
    if (err.error !== 'signed_out') signin.show(err);
    return;
  }
  signedIn = true;
  signin.hide();
  document.body.className = 'app admin-console';
  setTitle('title.admin');
  consoleEl.hidden = false;
  qs('#admin-name').textContent = me.email;

  clearStatus(noticeEl);
  if (info.usedRecovery) {
    showStatus(noticeEl, info.recoveryLeft <= 3 ? 'warn' : 'info', recoveryLeftText(info.recoveryLeft));
  } else if (info.passwordReset) {
    showStatus(noticeEl, 'ok', t('admin.passwordReset'));
  }

  if (!router) {
    router = createHashRouter({ views, defaultView: 'users', onChange: (name, param) => showView(name, param) });
  } else {
    router.refresh();
  }
  if (me.support && me.support.uid && !support.active()) await support.resume(me.support.uid);

  if (timer) clearInterval(timer);
  timer = setInterval(paintSession, 15 * 1000);
  paintSession();
}

qs('#logout').addEventListener('click', async () => {
  try {
    await call('POST', '/api/admin/logout', {});
  } catch (err) {
    if (err.error === 'signed_out') return;
    if (err.error !== 'offline') {
      showAdminError(noticeEl, err);
      return;
    }
  }
  leaveConsole();
  showStatus(qs('#admin-signin-status'), 'ok', t('admin.loggedOut'));
});

// ---------- Language ----------

/** Sets the tab title and keeps it bound for a language change. */
function setTitle(key) {
  const title = qs('title');
  if (title) title.setAttribute('data-i18n', key);
  document.title = t(key);
}

/** Views that are not drawn again on a language change. */
const LANG_KEEPS_VIEW = new Set(['support', 'sender', 'profile']);

onLangChange(() => {
  paintSession();
  // Lists and charts are built from data: draw the open view again. Support
  // mode keeps its editor as it is (unsaved positions are never redrawn).
  const current = router && router.current ? router.current() : null;
  // The email sender panel (on the sender view and on the profile) words
  // itself again and keeps a secret shown once; the profile words its
  // facts again itself.
  if (signedIn && current && !LANG_KEEPS_VIEW.has(current)) showView(current);
});

// The choice is stored in the admin record for the daily summary email
// (one write, only when it differs from what is stored).
onLangPicked((lang) => {
  if (!signedIn || !me || me.lang === lang) return;
  call('PATCH', '/api/admin/me', { lang }).then(() => {
    if (me) me.lang = lang;
  }, () => {});
});

// ---------- Start ----------

(async function boot() {
  try {
    me = await api('GET', '/api/admin/me');
  } catch (err) {
    leaveConsole(err.status === 401 ? null : err);
    return;
  }
  await enterConsole();
})();

