/*
 * fillmycheque - main app page: wires the cheque engine, templates, photos, banners and views together
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { api, setApiHooks } from '../lib/api.js';
import { h, replaceChildren } from '../lib/dom.js';
import { bindText, getLang, onLangChange, onLangPicked, t, tNodes } from '../lib/i18n.js';
import { initPageLanguage } from '../lib/lang-switch.js';
import { createHashRouter } from '../lib/router-hash.js';
import { isRtl, toWesternDigits } from '../shared/langs.js';
import { clearFieldError, markFieldError, showError, showStatus } from '../lib/status.js';
import { createBanners } from './banners.js';
import { createCheque, figures } from './cheque.js';
import { LAST_INPUT_KEY, TOGGLES_KEY, forgetChequeDetails, userTag } from './device-data.js';
import { isWorkspace, paths } from './endpoints.js';
import { createOfflineWatch } from './offline.js';
import * as photoDb from './photo-db.js';
import { createPhotoCard } from './photos.js';
import { createPositions } from './positions.js';
import { createPrintHelp, isPrintShortcut } from './print-help.js';
import { createPrintReporter } from './print-report.js';
import { askToSaveRecord, createRecordPrompt } from './record-prompt.js';
import { createSetup } from './setup.js';
import { createTemplates, standardLayout } from './templates.js';
import { createWordsEditor, parseAmount } from './words.js';

await initPageLanguage();

const $ = (id) => document.getElementById(id);
const storage = window.localStorage;

const inputs = { date: $('date'), payee: $('payee'), amount: $('amount') };
const toggleBoxes = { date: $('printDate'), payee: $('printPayee'), amount: $('printAmount') };

// Positions being edited: the template in use, plus any unsaved changes,
// with its cheque (size and placement) and "printer ready" flag. Until a
// template is open it is the standard layout.
const model = standardLayout();

const flags = { signedOut: false, paused: false, allowanceUsed: false, booting: true };
let router = null;
let hlField = null;
let me = null;
// Scopes this account's drafts, template choice and photos on a shared browser.
let accountTag = 'x';

// ---------- Banners, connection state and API reactions ----------
const banners = createBanners($('banners'));
let templates = null;
// The cheque records page, loaded when first opened.
let chequesModule = null;

// The "Get your printer ready" card and the setup screens (created below).
let setup = null;

function writableChanged() {
  if (templates) templates.writableChanged();
  if (chequesModule) chequesModule.refreshCheques();
  if (setup) setup.refresh();
}

const offline = createOfflineWatch({
  onChange(isOff) {
    banners.offline(isOff, !!(templates && templates.activeItem()));
    writableChanged();
    if (!isOff && templates && !templates.isLoaded() && !flags.signedOut) templates.load();
  }
});

// A failed request can mean "offline" while the browser still says online:
// check now and then until the server answers again.
setInterval(async () => {
  if (!offline.isOffline() || navigator.onLine === false) return;
  try {
    await api('GET', '/api/health');
    offline.markOnline();
  } catch {
    // Still unreachable.
  }
}, 15000);

setApiHooks({
  onSignedOut() {
    if (flags.booting) {
      window.location.replace(paths.home);
      return;
    }
    markSignedOut();
  },
  onPaused() {
    flags.paused = true;
    banners.paused();
    writableChanged();
  },
  onAllowance(info) {
    // Near the end of the month's save allowance the page says so before a
    // save fails; once it is used up, saving waits until next month.
    const used = banners.allowance(info);
    if (used !== flags.allowanceUsed) {
      flags.allowanceUsed = used;
      writableChanged();
    }
  }
});

/** Shows the signed-out banner; what was typed stays on the page. */
function markSignedOut() {
  if (flags.signedOut) return;
  flags.signedOut = true;
  banners.signedOut(paths.home);
  writableChanged();
}

const canWrite = () => !offline.isOffline() && !flags.signedOut && !flags.paused && !flags.allowanceUsed;

// ---------- Cheque preview ----------
const cheque = createCheque({ sheetEl: $('sheet'), chequeEl: $('cheque') });

let words = null;
let positions = null;

function renderWordsOut() {
  const out = $('wordsOut');
  const ua = parseAmount(inputs.amount.value);
  if (ua) {
    // The words are shown as they print: English left to right, or Arabic right to left.
    const wl = words.lang();
    replaceChildren(out, tNodes(words.isActive() ? 'app.main.wordsEdited' : 'app.main.words', {
      words: h('b', { lang: wl, dir: wl === 'ar' ? 'rtl' : 'ltr' }, words.words(ua)),
      figures: h('b', { dir: 'ltr' }, figures(ua))
    }));
  } else {
    out.textContent = t(inputs.amount.value ? 'app.main.badAmount' : 'app.main.wordsEmpty');
  }
}

// The amount in words follows the language: the line under the amount and
// the cheque are worded again after a language change.
onLangChange(() => {
  if (!words) return;
  words.langChanged();
  render();
});

/**
 * Wording of the test print's page, in the page language (positions stay physical).
 * @returns {{ lang: string, dir: string, feed: string, measure: string, zero: string, end: string,
 *   steps: string[], scaled: string }}
 */
function testPageText() {
  const lang = getLang();
  return {
    lang,
    dir: isRtl(lang) ? 'rtl' : 'ltr',
    feed: t('app.testPage.feed'),
    measure: t('app.testPage.measure'),
    zero: '0',
    end: t('app.testPage.end'),
    steps: [t('app.testPage.step1'), t('app.testPage.step2'), t('app.testPage.step3')],
    scaled: t('app.testPage.scaled')
  };
}

/**
 * Redraws the cheque; `sample` is the test print (sample values, crosses and
 * the test page with the 10 cm line).
 * @param {boolean} [sample]
 */
function render(sample) {
  if (!positions || !words) return;
  const used = cheque.render({
    sample: !!sample,
    fields: model.fields,
    nudge: model.nudge,
    cheque: model.cheque,
    testText: sample ? testPageText() : null,
    values: { date: inputs.date.value, payee: inputs.payee.value, amount: inputs.amount.value },
    toggles: { date: toggleBoxes.date.checked, payee: toggleBoxes.payee.checked, amount: toggleBoxes.amount.checked },
    editing: !positions.isLocked(),
    hlField,
    lang: words.lang(),
    wordsFor: (a) => words.words(a)
  });
  renderWordsOut();
  if (!sample) positions.showSizes(used);
}

// ---------- Amount in words ----------
words = createWordsEditor({
  amountInput: inputs.amount,
  tick: $('editWords'),
  box: $('wEditBox'),
  input: $('wordsEdit'),
  ok: $('wordsOk'),
  note: $('wNote'),
  onChange: () => render(),
  storage,
  getLang
});

// ---------- Text positions ----------
positions = createPositions({
  tableBody: $('posBody'),
  cards: $('pos-cards'),
  chips: $('pos-chips'),
  showAll: $('pos-showall'),
  unlock: $('posUnlock'),
  lockText: $('lockTxt'),
  reset: $('posReset'),
  nudgeX: $('nx'),
  nudgeY: $('ny'),
  nudgeAdmin: $('nudge-admin'),
  note: $('pos-note'),
  nudgeNote: $('nudge-note'),
  model,
  onChange: () => {
    render();
    if (templates) templates.edited();
  },
  onHighlight: (field) => {
    hlField = field;
    render();
  },
  onLockChange: () => render()
});

// ---------- Photo card ----------
const photos = createPhotoCard({
  fileInput: $('photo-file'),
  pickLabel: $('photo-pick'),
  status: $('photo-status'),
  removeBtn: $('photo-remove'),
  toggle: $('photo-online'),
  toggleState: $('photo-online-state'),
  toggleText: $('photo-online-text'),
  cheque,
  onItemChange: (id, patch) => {
    if (templates) templates.patchItem(id, patch);
  },
  canWrite
});

// ---------- Printing (same checks and behaviour as the offline tool) ----------
// Completed print dialogs are counted per day for the service statistics
// (numbers only; nothing typed on the cheque is sent).
const printReports = createPrintReporter({
  storage,
  send: (days) => api('POST', paths.prints, { days }, { keepalive: true, quiet: true })
});

// After a real print the page offers to keep a record of the cheque in the
// account. Nothing is sent unless the person chooses "Save record".
const recordPrompt = createRecordPrompt({
  canAsk: () => !!me && !flags.signedOut && !offline.isOffline(),
  ask: (snapshot) => askToSaveRecord(snapshot, {
    onSaved: () => showStatus($('tpl-msg'), 'ok', t('app.record.saved'))
  })
});

/** The details as printed, to fill in the record dialog. */
function recordSnapshot() {
  const ua = parseAmount(inputs.amount.value);
  const active = templates ? templates.activeItem() : null;
  return {
    date: inputs.date.value,
    payee: inputs.payee.value,
    amount: inputs.amount.value,
    words: ua ? words.words(ua) : '',
    wordsLang: words.lang(),
    templateName: active && typeof active.name === 'string' ? active.name : ''
  };
}

// Browser print settings: a card before the first print on this device and
// account, then a one-line reminder under the print buttons.
const printHelp = createPrintHelp({
  storage,
  tag: () => accountTag,
  reminder: $('print-reminder'),
  reminderBody: $('print-reminder-body')
});

// Called once the print window of a test print closed (the setup card then
// asks whether the text lines up). Only the latest test print counts.
let afterTest = null;
window.addEventListener('afterprint', () => {
  const done = afterTest;
  afterTest = null;
  if (done) done();
});

/**
 * Runs a test print (the print settings card comes first the first time).
 * @param {{ onDone?: () => void }} [opts] onDone runs after the print window closed
 * @returns {Promise<boolean>} true when the print window was opened
 */
function testPrint(opts = {}) {
  return printHelp.beforePrint(() => {
    // A test print never asks to save a record.
    recordPrompt.disarm();
    positions.setLocked(true);
    document.body.classList.add('guide');
    render(true);
    setTimeout(() => {
      printReports.arm('test');
      afterTest = typeof opts.onDone === 'function' ? opts.onDone : null;
      window.print();
      document.body.classList.remove('guide');
      render();
    }, 60);
  });
}

/**
 * Shows why printing did not start. On phones the print buttons are pinned
 * to the bottom of the screen, so the message is scrolled into view and
 * focus moves to the control that needs attention.
 * @param {string} text
 * @param {HTMLElement} control
 * @param {boolean} invalid mark the control invalid and link it to the message
 */
function printBlocked(text, control, invalid) {
  const msg = $('msg');
  msg.textContent = text;
  if (invalid) markFieldError(control, msg);
  control.focus({ preventScroll: true });
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  msg.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
}

function printCheque() {
  const pd = toggleBoxes.date.checked;
  const pp = toggleBoxes.payee.checked;
  const pa = toggleBoxes.amount.checked;
  for (const el of [inputs.date, inputs.payee, inputs.amount, $('wordsEdit')]) clearFieldError(el);
  if (!pd && !pp && !pa) {
    printBlocked(t('app.main.nothingTicked'), toggleBoxes.date, false);
    return;
  }
  const missing = [];
  const offending = [];
  if (pd && !inputs.date.value) {
    missing.push(t('app.main.missingDate'));
    offending.push(inputs.date);
  }
  if (pp && !inputs.payee.value.trim()) {
    missing.push(t('app.main.missingPayee'));
    offending.push(inputs.payee);
  }
  if (pa && !parseAmount(inputs.amount.value)) {
    missing.push(t('app.main.missingAmount'));
    offending.push(inputs.amount);
  }
  if (missing.length) {
    for (const el of offending.slice(1)) markFieldError(el, $('msg'));
    printBlocked(t('app.main.fillIn', { fields: missing.join(t('app.main.listSep')) }), offending[0], true);
    return;
  }
  if (pa && $('editWords').checked && words.isDirty()) {
    printBlocked(t('app.main.applyWords'), $('wordsEdit'), true);
    return;
  }
  printHelp.beforePrint(() => {
    hlField = null;
    afterTest = null;
    positions.setLocked(true);
    printReports.arm('real');
    recordPrompt.arm(recordSnapshot());
    window.print();
  });
}

// While the template is not ready, the setup card asks afterwards whether the text lines up.
$('guideBtn').addEventListener('click', () => (setup ? setup.testPrint() : testPrint()));
$('printBtn').addEventListener('click', printCheque);
// On a Mac the print shortcut is Cmd+Enter.
{
  const platform = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || '';
  if (/mac|iphone|ipad/i.test(platform)) bindText($('printShortcut'), 'app.print.shortcut', { keys: 'Cmd+Enter' });
}

// Ctrl+Enter (Cmd+Enter on a Mac) prints the cheque from the print view.
document.addEventListener('keydown', (event) => {
  const state = { view: router ? router.current() : 'main', dialogOpen: !!document.querySelector('dialog[open]') };
  if (!isPrintShortcut(event, state)) return;
  event.preventDefault();
  printCheque();
});

// ---------- Cheque details: remembered on this device only ----------
function saveLast() {
  storage.setItem(LAST_INPUT_KEY, JSON.stringify({ date: inputs.date.value, payee: inputs.payee.value, amount: inputs.amount.value }));
}

function readToggles() {
  try {
    const saved = JSON.parse(storage.getItem(TOGGLES_KEY) || 'null');
    return saved && typeof saved === 'object' ? saved : {};
  } catch {
    return {};
  }
}

function todayIso() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

for (const key of Object.keys(inputs)) {
  inputs[key].addEventListener('input', () => {
    // Digits typed on an Arabic keyboard become Western digits.
    if (key === 'amount') {
      const western = toWesternDigits(inputs.amount.value);
      if (western !== inputs.amount.value) inputs.amount.value = western;
    }
    $('msg').textContent = '';
    saveLast();
    render();
    if (key === 'amount') words.amountChanged();
  });
}

const savedToggles = readToggles();
for (const [key, box] of Object.entries(toggleBoxes)) {
  box.checked = savedToggles[key] !== false;
  inputs[key].disabled = !box.checked;
  box.addEventListener('change', () => {
    const next = readToggles();
    next[key] = box.checked;
    storage.setItem(TOGGLES_KEY, JSON.stringify(next));
    inputs[key].disabled = !box.checked;
    $('msg').textContent = '';
    render();
  });
}

try {
  const last = JSON.parse(storage.getItem(LAST_INPUT_KEY) || 'null');
  if (last) {
    inputs.payee.value = typeof last.payee === 'string' ? last.payee : '';
    inputs.amount.value = typeof last.amount === 'string' ? last.amount : '';
  }
} catch {
  // Ignore a damaged entry.
}
// The date starts at today on every page load (the remembered date is not restored).
inputs.date.value = todayIso();

// ---------- Templates ----------
templates = createTemplates({
  els: {
    loading: $('tpl-loading'),
    empty: $('tpl-empty'),
    emptyBtn: $('tpl-start'),
    error: $('tpl-error'),
    errorMsg: $('tpl-error-msg'),
    retry: $('tpl-retry'),
    main: $('tpl-main'),
    select: $('tpl-select'),
    badge: $('tpl-badge'),
    saved: $('tpl-saved'),
    msg: $('tpl-msg'),
    saveBtn: $('tpl-save'),
    copyBtn: $('tpl-copy'),
    list: $('tpl-list'),
    listEmpty: $('tpl-list-empty'),
    listMsg: $('tpl-list-msg'),
    listNew: $('tpl-new')
  },
  model,
  positions,
  photos,
  banners,
  canWrite,
  isOffline: () => offline.isOffline(),
  onNetworkError: () => offline.markOffline(),
  onApplied: () => {
    // The cheque's placement and size decide where it sits on the page.
    cheque.setGeometry(model.cheque);
    render();
    fitPreview();
    if (setup) setup.refresh();
  },
  onView: () => {
    if (setup) setup.refresh();
  },
  onStart: () => setup.focusStart(),
  chooseBank: () => setup.chooseBank(),
  onMeasureNew: () => setup.startMeasure({ asNew: true }),
  testPrint,
  userTag: () => accountTag,
  // The router is created below; templates only use it after start-up.
  router: { go: (name) => router && router.go(name), current: () => (router ? router.current() : 'main') },
  storage
});

// ---------- Get your printer ready: card, measure wizard, adjust screen ----------
setup = createSetup({
  card: $('setup-card'),
  root: $('setup-root'),
  model,
  templates: () => templates,
  canWrite,
  testPrint,
  router: { go: (name, param) => router && router.go(name, param), current: () => (router ? router.current() : 'main') },
  onNudge: () => {
    positions.fill();
    render();
    templates.edited();
  },
  unlockPositions: () => {
    positions.setLocked(false);
    render();
    const box = $('posBox');
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    box.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' });
    $('pos-title').setAttribute('tabindex', '-1');
    $('pos-title').focus({ preventScroll: true });
  },
  wordsLang: () => words.lang(),
  isBooting: () => flags.booting
});

// ---------- Phone preview: scale the cheque to the screen ----------
function fitPreview() {
  const fit = $('sheet-fit');
  const preview = $('preview');
  const sheet = $('sheet');
  const style = getComputedStyle(preview);
  const room = preview.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
  const width = sheet.offsetWidth;
  const scale = width > 0 && room > 0 ? Math.min(1, room / width) : 1;
  fit.style.setProperty('--s', String(scale));
}
window.addEventListener('resize', fitPreview);

// ---------- Menu ----------
const menuButton = $('menu-button');
const menuList = $('menu-list');

function setMenu(open) {
  menuList.hidden = !open;
  menuButton.setAttribute('aria-expanded', open ? 'true' : 'false');
  if (open) {
    const first = menuList.querySelector('.menu__item');
    if (first) first.focus();
  }
}
menuButton.addEventListener('click', () => setMenu(menuList.hidden));
document.addEventListener('click', (event) => {
  if (!menuList.hidden && !menuList.contains(event.target) && !menuButton.contains(event.target)) setMenu(false);
});
menuList.addEventListener('keydown', (event) => {
  const items = Array.from(menuList.querySelectorAll('.menu__item'));
  const index = items.indexOf(document.activeElement);
  if (event.key === 'Escape') {
    setMenu(false);
    menuButton.focus();
  } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    const next = (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
    items[next].focus();
  }
});
for (const link of menuList.querySelectorAll('a.menu__item')) link.addEventListener('click', () => setMenu(false));

/** Empties the cheque details on screen (the date goes back to today). */
function clearForm() {
  inputs.payee.value = '';
  inputs.amount.value = '';
  inputs.date.value = todayIso();
  $('msg').textContent = '';
  words.clear();
  words.sync();
  render();
}

/**
 * Logs out: the cheque details and edited wording are removed from this
 * device, even when the server cannot be reached to end the session.
 */
async function logout() {
  setMenu(false);
  // Unsent print counts go first, while the session still works.
  await printReports.flush();
  try {
    await api('POST', paths.logout);
  } catch (err) {
    if (err.error === 'offline') {
      offline.markOffline();
      forgetChequeDetails(storage);
      clearForm();
      showStatus($('tpl-msg'), 'warn', t('app.main.logoutOffline'));
      return;
    }
    // Any other answer (already signed out included) ends the session here too.
  }
  forgetChequeDetails(storage);
  window.location.replace(paths.home);
}
$('menu-logout').addEventListener('click', logout);

// ---------- Views ----------
/**
 * Shows the number of unread admin activity items in the menu.
 * @param {number} n
 */
function setActivityBadge(n) {
  const unread = Number(n) || 0;
  const badge = $('menu-activity-badge');
  // The admin's workspace page removes the Activity item, badge included.
  if (!badge) return;
  bindText(badge, 'app.act.new', { n: unread });
  badge.hidden = unread <= 0;
}

let profileModule = null;
let guideModule = null;

async function showGuideView(focus = !flags.booting) {
  const root = $('guide-root');
  try {
    guideModule = guideModule || await import('./guide.js');
    guideModule.showGuide({ root, focus, cheque: model.cheque });
  } catch {
    replaceChildren(root, h('div', { class: 'card' },
      h('h1', { id: 'guide-title', tabindex: '-1', i18n: 'app.guide.title' }),
      h('p', { class: 'muted', i18n: 'app.guide.failed' }),
      h('p', null, h('a', { href: '#main' }, h('span', { class: 'icon-dir', 'aria-hidden': 'true' }, '← '), h('span', { i18n: 'app.main.backToPrinting' })))));
  }
}

async function showChequesView() {
  const root = $('cheques-root');
  try {
    chequesModule = chequesModule || await import('./cheques.js');
    await chequesModule.showCheques({
      root,
      focus: !flags.booting,
      canWrite,
      onNetworkError: () => offline.markOffline()
    });
  } catch {
    replaceChildren(root, h('div', { class: 'card' },
      h('h1', { id: 'cheques-title', tabindex: '-1', i18n: 'app.cheques.title' }),
      h('p', { class: 'muted', i18n: 'app.cheques.failed' }),
      h('p', null, h('a', { href: '#main' }, h('span', { class: 'icon-dir', 'aria-hidden': 'true' }, '← '), h('span', { i18n: 'app.main.backToPrinting' })))));
  }
}

async function showProfile(param) {
  const root = $('profile-root');
  try {
    profileModule = profileModule || await import('./profile.js');
    await profileModule.showProfile({
      root,
      param,
      me,
      router,
      templates,
      canWrite,
      storage,
      focus: !flags.booting,
      setUnread: setActivityBadge,
      onMe: (fresh) => {
        me = fresh;
      }
    });
  } catch {
    replaceChildren(root, h('div', { class: 'card' },
      h('h1', { id: 'profile-title', tabindex: '-1', i18n: 'app.profile.title' }),
      h('p', { class: 'muted', i18n: 'app.main.profileFailed' }),
      h('p', null, h('a', { href: '#main' }, h('span', { class: 'icon-dir', 'aria-hidden': 'true' }, '← '), h('span', { i18n: 'app.main.backToPrinting' })))));
  }
}

// The admin's own workspace has no user profile (the admin's is in the console).
const views = { main: $('view-main'), templates: $('view-templates'), cheques: $('view-cheques'), setup: $('view-setup'), guide: $('view-guide') };
if (!isWorkspace) views.profile = $('view-profile');

let lastView = null;
router = createHashRouter({
  views,
  defaultView: 'main',
  onChange(name, param) {
    setMenu(false);
    const left = lastView;
    lastView = name;
    // Leaving the measure wizard with measures typed asks first.
    if (left === 'setup' && name !== 'setup' && setup.isMeasuring()) {
      setup.confirmLeave().then((ok) => {
        if (!ok) router.go('setup', 'measure');
      });
    }
    if (name !== 'profile' && profileModule) profileModule.leaveProfile();
    if (name !== 'cheques' && chequesModule) chequesModule.leaveCheques();
    if (name === 'templates') {
      templates.renderList();
      const title = $('templates-title');
      if (title && !flags.booting) title.focus();
    } else if (name === 'profile') {
      showProfile(param);
    } else if (name === 'cheques') {
      showChequesView();
    } else if (name === 'setup') {
      setup.show(param);
    } else if (name === 'guide') {
      showGuideView();
    } else {
      fitPreview();
    }
  }
});

// The guide's pictures carry measures in the page language: drawn again.
onLangChange(() => {
  if (router && router.current() === 'guide') showGuideView(false);
});

// The choice is stored in the account for the emails sent to it: one
// write, only when it differs from what is stored (never on the admin's
// workspace, whose emails follow the admin console).
onLangPicked((lang) => {
  if (!me || isWorkspace || me.lang === lang) return;
  api('PATCH', paths.me, { lang }).then(() => {
    if (me) me.lang = lang;
  }, () => {});
});

// ---------- Start ----------
async function boot() {
  try {
    me = await api('GET', paths.me);
  } catch (err) {
    if (err.status === 401) {
      window.location.replace(paths.home);
      return;
    }
    if (err.error === 'offline') offline.markOffline();
    else showError($('tpl-msg'), err);
  }
  flags.booting = false;
  if (me) {
    accountTag = userTag(me.id);
    photoDb.setOwner(accountTag);
    printReports.setTag(accountTag);
    $('me-email').textContent = me.email;
    $('me-email-narrow').textContent = me.email;
    setActivityBadge(me.activityUnread);
    if (me.saveAllowance) {
      flags.allowanceUsed = banners.allowance(me.saveAllowance);
    }
    if (isWorkspace) {
      // Loaded only on the admin's workspace page.
      try {
        const workspace = await import('./workspace.js');
        workspace.startWorkspace({ me, onExpired: markSignedOut });
      } catch {
        // Without the module the page still says whose templates these are.
        const main = $('main');
        main.insertBefore(h('div', { class: 'workspace-banner', role: 'region', i18nAttr: { 'aria-label': 'app.ws.region' } },
          h('p', { class: 'workspace-banner__text' }, h('strong', { i18n: 'app.ws.title' }),
            ' · ', h('span', { i18n: 'app.ws.note' }), ' ', h('a', { href: '/admin', i18n: 'app.ws.back' }))), main.firstChild);
        showError($('tpl-msg'), { error: 'offline' });
      }
    }
  }
  document.body.classList.remove('is-booting');
  printHelp.refresh();
  positions.setLocked(true);
  words.sync();
  render();
  fitPreview();
  if (!offline.isOffline()) await templates.load();
  else {
    templates.showUnavailable();
    templates.writableChanged();
  }
}

// The admin's workspace page never shows the user's profile or activity
// items, not even while it starts.
if (isWorkspace) {
  document.body.classList.add('is-workspace');
  for (const id of ['menu-profile', 'menu-activity']) {
    const el = $(id);
    if (el) el.remove();
  }
}

positions.fill();
boot();
