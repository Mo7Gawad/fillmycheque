/*
 * fillmycheque - "Email sender" panel: status, switch back, and the step-by-step set-up of an own Gmail sender
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { LIMITS } from '../shared/limits.js';
import { api } from './api.js';
import { confirmDialog } from './dialog.js';
import { h, replaceChildren } from './dom.js';
import { formatDate, waitWords } from './format.js';
import { onLangChange, t, tNodes } from './i18n.js';
import { createOtpInput } from './otp-input.js';
import { clearFieldError, clearStatus, markFieldError, showError, showStatus } from './status.js';

/** Number of steps of the set-up guide. */
export const WIZARD_STEPS = 6;

/** Where a new Apps Script project is created (opened in a new tab). */
export const SCRIPT_CREATE_URL = 'https://script.google.com/home/projects/create';

/** Reasons a test send can fail (SPEC 9.12); each has its own help text. */
export const FAIL_REASONS = Object.freeze([
  'auth', 'not_configured', 'bad_recipient', 'bad_reply', 'http', 'network', 'redirect', 'quota', 'refused'
]);

const STEP_TITLES = ['sender.s1.title', 'sender.s2.title', 'sender.s3.title', 'sender.s4.title', 'sender.s5.title', 'sender.s6.title'];

const URL_RE = /^https:\/\/script\.google\.com\/(?:macros\/s|a\/macros\/[a-z0-9.-]{1,253}\/s)\/[A-Za-z0-9_-]{20,200}\/exec$/;

/**
 * The guide step to show for the server's set-up state: 1 when nothing is
 * set up yet, 5 (deploy) once the secret exists, 6 once the URL is saved.
 * @param {{ setup?: { step?: string }|null }|null} state answer of GET .../mail-sender
 * @returns {number}
 */
export function resumeStep(state) {
  const step = state && state.setup ? state.setup.step : null;
  if (step === 'url') return 5;
  if (step === 'test' || step === 'verify') return 6;
  return 1;
}

/**
 * Dictionary key of the help text for a failed test send.
 * @param {unknown} reason
 * @returns {string}
 */
export function failureHelpKey(reason) {
  return 'sender.fail.' + (FAIL_REASONS.includes(reason) ? reason : 'refused');
}

/**
 * True when a typed URL has the form of an Apps Script web app URL (the
 * server checks it again).
 * @param {unknown} text
 * @returns {boolean}
 */
export function looksLikeRelayUrl(text) {
  const value = typeof text === 'string' ? text.trim() : '';
  return value.length <= LIMITS.senderUrlMax && URL_RE.test(value);
}

/**
 * The status line of the panel: which sender sends the emails.
 * @param {{ mode?: string, own?: { since?: string|null, by?: string }|null }|null} state
 * @param {number} [now]
 * @returns {{ key: string, params: object }}
 */
export function senderSummary(state, now = Date.now()) {
  if (state && state.mode === 'own' && state.own) {
    const since = state.own.since ? formatDate(state.own.since, now) : '';
    return { key: since ? 'sender.status.ownSince' : 'sender.status.own', params: { date: since } };
  }
  return { key: 'sender.status.default', params: {} };
}

/**
 * Words of an error of the set-up routes, or null when the shared wording
 * applies.
 * @param {{ error?: string, reason?: string, retryAfter?: number, triesLeft?: number }} err
 * @returns {{ kind: 'error'|'warn', parts: Array<string|{strong: string}> }|null}
 */
export function senderErrorParts(err) {
  const e = err || {};
  switch (e.error) {
    case 'sender_test_failed':
      return { kind: 'error', parts: [t('sender.err.testFailed') + ' ' + t(failureHelpKey(e.reason))] };
    case 'too_many_tests':
      return { kind: 'warn', parts: [t('sender.err.tooManyTests', { wait: waitWords(e.retryAfter || 3600) })] };
    case 'setup_incomplete':
      return { kind: 'warn', parts: [t('sender.err.setupIncomplete')] };
    case 'bad_code':
      return { kind: 'error', parts: [Number.isFinite(e.triesLeft)
        ? t('sender.err.badCodeTries', { count: e.triesLeft }) : t('sender.err.badCode')] };
    case 'code_cancelled':
      return { kind: 'error', parts: [t('sender.err.codeCancelled')] };
    case 'code_expired':
      return { kind: 'warn', parts: [t('sender.err.codeExpired')] };
    case 'invalid_state':
      return { kind: 'warn', parts: [t('sender.err.notActive')] };
    case 'bad_password':
      return { kind: 'error', parts: [t('sender.err.badPassword')] };
    default:
      return null;
  }
}

function emailSpan(email) {
  return h('bdi', { dir: 'ltr', class: 'sender__email' }, email || '');
}

/**
 * Creates the panel inside `root` and loads the state from `base`
 * (`/api/me/mail-sender`, `/api/admin/users/<id>/mail-sender` or
 * `/api/admin/me/mail-sender`). The guide resumes where the server says the
 * set-up stands. The secret is shown once, right after it is created, and
 * is kept only in this page's memory until the panel is closed.
 * @param {{ root: HTMLElement, base: string, owner?: 'self'|'admin', askPassword?: boolean, onChange?: (state: object) => void,
 *   request?: (method: string, path: string, body?: unknown) => Promise<any>,
 *   showErr?: (container: Element, err: unknown) => void,
 *   guard?: (fn: () => Promise<any>) => Promise<any> }} options
 *   owner 'admin' when the admin sets up a user's sender (wording only);
 *   askPassword: the secret needs the current password (the user's own
 *   account; the admin routes need a fresh authenticator code instead);
 *   request, showErr and guard default to the app's api(), showError() and a
 *   plain call (the admin console passes its own, with step-up)
 * @returns {{ reload: () => Promise<void>, destroy: () => void }}
 */
export function createMailSenderPanel(options) {
  const { root, base } = options;
  const forUser = options.owner === 'admin';
  const askPassword = options.askPassword === true;
  const uid = Math.random().toString(36).slice(2, 8);
  const request = options.request || api;
  const showErr = options.showErr || showError;
  const guard = options.guard || ((fn) => fn());
  const ui = {
    state: null,
    open: false,
    step: 1,
    secret: '',
    script: '',
    url: '',
    testSent: false,
    busy: false,
    loadError: null
  };
  const status = h('div', { class: 'status-region', id: 'sender-status-' + uid });
  const body = h('div', { class: 'sender__body' });
  replaceChildren(root, h('div', { class: 'sender' }, status, body));

  function say(kind, text) {
    showStatus(status, kind, text);
  }

  /** A status region next to the controls of a step (found again after a redraw by its id). */
  function stepStatus(name) {
    return h('div', { class: 'status-region sender__step-status', id: 'sender-' + name + '-status-' + uid });
  }

  /** Shows a message in a step's region after a redraw, or in the panel's region. */
  function sayAt(name, kind, text) {
    const region = body.querySelector('#sender-' + name + '-status-' + uid);
    return showStatus(region || status, kind, text);
  }

  function fail(err, where = status) {
    if (err && err.error === 'stepup_cancelled') return;
    const own = senderErrorParts(err);
    if (own) showStatus(where, own.kind, own.parts);
    else showErr(where, err);
  }

  async function run(fn, where) {
    if (ui.busy) return undefined;
    ui.busy = true;
    try {
      return await guard(fn);
    } catch (err) {
      fail(err, where);
      return undefined;
    } finally {
      ui.busy = false;
    }
  }

  async function load() {
    try {
      ui.state = await request('GET', base);
      ui.loadError = null;
    } catch (err) {
      ui.loadError = err;
    }
  }

  async function reload() {
    await load();
    if (ui.state && ui.state.setup && !ui.open) {
      ui.open = true;
      ui.step = resumeStep(ui.state);
      ui.testSent = ui.state.setup.step === 'verify';
    }
    render();
  }

  function changed() {
    if (options.onChange && ui.state) options.onChange(ui.state);
  }

  // ---------- Status ----------

  function statusBlock() {
    const s = ui.state;
    const summary = senderSummary(s);
    const own = s && s.mode === 'own';
    const lines = [
      h('p', { class: 'sender__summary' },
        h('span', { class: 'sender__icon', 'aria-hidden': 'true' }, own ? '✉' : 'ℹ'), ' ',
        t(summary.key, summary.params)),
      h('p', { class: 'muted small' }, tNodes(forUser ? 'sender.status.toUser' : 'sender.status.to', { email: emailSpan(s && s.email) }))
    ];
    if (own) {
      lines.push(h('p', { class: 'muted small', i18n: forUser ? 'sender.status.noFallbackUser' : 'sender.status.noFallback' }));
      if (s.own.by === 'admin' && !forUser) lines.push(h('p', { class: 'muted small', i18n: 'sender.status.byAdmin' }));
      if (s.own.failedAt) {
        lines.push(h('div', { class: 'status status--warn sender__failed', role: 'status' },
          h('span', { class: 'status__icon', 'aria-hidden': 'true' }, '⚠'),
          h('span', { class: 'status__text' },
            t('sender.status.failed', { date: formatDate(s.own.failedAt) }) + ' ' + t(failureHelpKey(s.own.failReason)))));
      }
      lines.push(h('div', { class: 'pf-actions' },
        h('button', { class: 'btn btn-secondary', type: 'button', onClick: switchBack, i18n: 'sender.switchBack' })));
    }
    if (!ui.open) {
      lines.push(h('div', { class: 'pf-actions' },
        h('button', { class: 'btn' + (own ? '' : ' btn-primary'), type: 'button', onClick: () => openWizard(1),
          i18n: own ? 'sender.setupAgain' : forUser ? 'sender.setupUser' : 'sender.setup' })));
    }
    return h('div', { class: 'sender__status' }, lines);
  }

  async function switchBack() {
    const ok = await confirmDialog({
      title: t('sender.switchBackTitle'),
      body: t(forUser ? 'sender.switchBackTextUser' : 'sender.switchBackText'),
      confirmLabel: t('sender.switchBack')
    });
    if (!ok) return;
    const out = await run(() => request('POST', base + '/reset', { scope: 'all' }));
    if (!out) return;
    ui.open = false;
    ui.secret = '';
    await load();
    render();
    say('ok', t('sender.switchedBack'));
    changed();
  }

  // ---------- Guide ----------

  function openWizard(step) {
    ui.open = true;
    ui.step = step;
    clearStatus(status);
    render();
    focusStep();
  }

  function focusStep() {
    const title = body.querySelector('.sender__step-title');
    if (title) title.focus();
  }

  function go(step) {
    ui.step = Math.max(1, Math.min(WIZARD_STEPS, step));
    clearStatus(status);
    render();
    focusStep();
  }

  async function cancelSetup() {
    if (ui.state && ui.state.setup) {
      const ok = await confirmDialog({ title: t('sender.cancelTitle'), body: t('sender.cancelText'), confirmLabel: t('sender.cancel') });
      if (!ok) return;
      const out = await run(() => request('POST', base + '/reset', { scope: 'setup' }));
      if (!out) return;
      await load();
    }
    ui.open = false;
    ui.secret = '';
    ui.testSent = false;
    render();
  }

  function nav(next, nextLabel = 'sender.next', nextEnabled = true) {
    const back = ui.step > 1
      ? h('button', { class: 'btn btn-secondary', type: 'button', onClick: () => go(ui.step - 1) },
        h('span', { class: 'icon-dir', 'aria-hidden': 'true' }, '‹ '), h('span', { i18n: 'sender.back' }))
      : null;
    const forward = next
      ? h('button', { class: 'btn btn-primary', type: 'button', disabled: !nextEnabled, onClick: next },
        h('span', { i18n: nextLabel }), h('span', { class: 'icon-dir', 'aria-hidden': 'true' }, ' ›'))
      : null;
    return h('div', { class: 'pf-actions sender__nav' }, back, forward,
      h('button', { class: 'btn btn-link sender__cancel', type: 'button', onClick: cancelSetup, i18n: 'sender.cancel' }));
  }

  function para(key, params) {
    return params ? h('p', null, tNodes(key, params)) : h('p', { i18n: key });
  }

  function list(keys) {
    return h('ol', { class: 'setup-steps' }, keys.map((k) => (Array.isArray(k) ? h('li', null, tNodes(k[0], k[1])) : h('li', { i18n: k }))));
  }

  function step1() {
    return [
      para(forUser ? 'sender.s1.leadUser' : 'sender.s1.lead'),
      h('ul', { class: 'sender__facts' },
        h('li', null, tNodes('sender.s1.from', { email: emailSpan(ui.state && ui.state.email) })),
        h('li', { i18n: 'sender.s1.noFallback' }),
        h('li', { i18n: 'sender.s1.limit' }),
        h('li', { i18n: 'sender.s1.needs' })),
      forUser ? para('sender.s1.admin') : null,
      nav(() => go(2), 'sender.start')
    ];
  }

  function step2() {
    return [
      para('sender.s2.lead'),
      h('p', null, h('a', { class: 'btn btn-secondary', href: SCRIPT_CREATE_URL, target: '_blank', rel: 'noopener noreferrer' },
        h('span', { i18n: 'sender.s2.open' }), h('span', { class: 'sr-only', i18n: 'sender.newTab' }))),
      list(['sender.s2.a', 'sender.s2.b']),
      nav(() => go(3))
    ];
  }

  async function fetchScript() {
    if (ui.script) return ui.script;
    const out = await run(() => request('GET', base + '/script'));
    if (out && typeof out.code === 'string') ui.script = out.code;
    return ui.script;
  }

  function step3() {
    const area = h('textarea', { class: 'input sender__code', readOnly: true, rows: 6, dir: 'ltr', spellcheck: 'false',
      i18nAttr: { 'aria-label': 'sender.s3.codeLabel' }, value: ui.script });
    area.hidden = !ui.script;
    const copy = h('button', { class: 'btn btn-primary', type: 'button', onClick: async () => {
      const code = await fetchScript();
      if (!code) return;
      area.value = code;
      area.hidden = false;
      try {
        await navigator.clipboard.writeText(code);
        say('ok', t('sender.s3.copied'));
      } catch {
        area.focus();
        area.select();
        say('info', t('sender.s3.copyByHand'));
      }
    }, i18n: 'sender.s3.copy' });
    const show = h('button', { class: 'btn btn-secondary', type: 'button', onClick: async () => {
      const code = await fetchScript();
      if (!code) return;
      area.value = code;
      area.hidden = false;
      area.focus();
    }, i18n: 'sender.s3.show' });
    return [
      para('sender.s3.lead'),
      h('div', { class: 'pf-actions' }, copy, show),
      area,
      list(['sender.s3.a', 'sender.s3.b', 'sender.s3.c']),
      para('sender.s3.note'),
      nav(() => go(4))
    ];
  }

  async function createSecret(where, pwInput) {
    clearStatus(where);
    let payload = {};
    if (askPassword && pwInput) {
      clearFieldError(pwInput);
      if (!pwInput.value) {
        const msg = showStatus(where, 'error', t('sender.s4.passwordMissing'));
        markFieldError(pwInput, msg);
        pwInput.focus();
        return;
      }
      payload = { password: pwInput.value };
    }
    const had = ui.state && ui.state.setup && ui.state.setup.secretAt;
    if (had) {
      const ok = await confirmDialog({ title: t('sender.s4.replaceTitle'), body: t('sender.s4.replaceText'), confirmLabel: t('sender.s4.replace') });
      if (!ok) return;
    }
    const out = await run(() => request('POST', base + '/secret', payload), where);
    if (pwInput) pwInput.value = '';
    if (!out || typeof out.secret !== 'string') {
      const msg = where.querySelector('.status');
      if (pwInput && msg) {
        markFieldError(pwInput, msg);
        pwInput.focus();
      }
      return;
    }
    ui.secret = out.secret;
    ui.testSent = false;
    await load();
    render();
    const field = body.querySelector('.sender__secret');
    if (field) field.focus();
  }

  function step4() {
    const parts = [para('sender.s4.lead')];
    const secretStatus = stepStatus('secret');
    let pwInput = null;
    if (askPassword) {
      pwInput = h('input', { class: 'input', id: 'sender-pw-' + uid, type: 'password', autocomplete: 'current-password',
        maxlength: '1024', 'aria-describedby': 'sender-pw-hint-' + uid });
    }
    if (ui.secret) {
      const field = h('input', { class: 'input sender__secret', type: 'text', readOnly: true, dir: 'ltr', spellcheck: 'false',
        autocomplete: 'off', value: ui.secret, i18nAttr: { 'aria-label': 'sender.s4.secretLabel' } });
      parts.push(h('div', { class: 'field' },
        h('div', { class: 'sender__secret-row' }, field,
          h('button', { class: 'btn btn-secondary', type: 'button', onClick: async () => {
            try {
              await navigator.clipboard.writeText(ui.secret);
              say('ok', t('sender.s4.copied'));
            } catch {
              field.focus();
              field.select();
              say('info', t('sender.s3.copyByHand'));
            }
          }, i18n: 'sender.s4.copy' })),
        h('p', { class: 'hint sender__once', i18n: 'sender.s4.once' })));
    } else if (ui.state && ui.state.setup && ui.state.setup.secretAt) {
      parts.push(h('p', { class: 'muted' }, t('sender.s4.made', { date: formatDate(ui.state.setup.secretAt) })));
    }
    if (pwInput) {
      parts.push(h('div', { class: 'field' },
        h('label', { class: 'label', for: pwInput.id, i18n: 'sender.s4.passwordLabel' }), pwInput,
        h('p', { class: 'hint', id: 'sender-pw-hint-' + uid, i18n: 'sender.s4.passwordHint' })));
    }
    parts.push(h('div', { class: 'pf-actions' },
      h('button', { class: ui.secret ? 'btn btn-secondary' : 'btn btn-primary', type: 'button', onClick: () => createSecret(secretStatus, pwInput),
        i18n: ui.state && ui.state.setup && ui.state.setup.secretAt ? 'sender.s4.createNew' : 'sender.s4.create' })));
    parts.push(secretStatus);
    parts.push(list([['sender.s4.a', { gear: { strong: t('sender.s4.settings') } }],
      ['sender.s4.b', { name: h('code', { dir: 'ltr' }, 'RELAY_SECRET') }], 'sender.s4.c']));
    parts.push(nav(() => go(5), 'sender.next', Boolean(ui.state && ui.state.setup && ui.state.setup.secretAt)));
    return parts;
  }

  function step5() {
    return [
      para('sender.s5.lead'),
      list([
        'sender.s5.a',
        ['sender.s5.b', { type: { strong: t('sender.s5.webApp') } }],
        ['sender.s5.c', { me: { strong: t('sender.s5.me') } }],
        ['sender.s5.d', { anyone: { strong: t('sender.s5.anyone') } }],
        'sender.s5.e',
        'sender.s5.f',
        'sender.s5.g'
      ]),
      h('p', { class: 'muted small', i18n: 'sender.s5.unverified' }),
      nav(() => go(6))
    ];
  }

  async function saveUrl(input, where) {
    clearFieldError(input);
    clearStatus(where);
    const url = input.value.trim();
    if (!looksLikeRelayUrl(url)) {
      const msg = showStatus(where, 'error', t('sender.s6.badUrl'));
      markFieldError(input, msg);
      input.focus();
      return;
    }
    const out = await run(() => request('POST', base + '/url', { url }), where);
    if (!out) {
      const msg = where.querySelector('.status');
      if (msg) markFieldError(input, msg);
      return;
    }
    ui.url = url;
    ui.testSent = false;
    await load();
    render();
    sayAt('url', 'ok', t('sender.s6.urlSaved'));
    const next = body.querySelector('.sender__send');
    if (next) next.focus();
  }

  async function sendTest(where) {
    clearStatus(where);
    const out = await run(() => request('POST', base + '/test', {}), where);
    if (!out) return;
    ui.testSent = true;
    await load();
    render();
    sayAt('test', 'ok', t(forUser ? 'sender.s6.sentUser' : 'sender.s6.sent', { email: (ui.state && ui.state.email) || '' }));
    const box = body.querySelector('.otp__box');
    if (box) box.focus();
  }

  async function verify(otp, where) {
    const code = otp.value();
    if (!/^\d{6}$/.test(code)) {
      otp.setError(true);
      otp.focus();
      return;
    }
    const out = await run(() => request('POST', base + '/verify', { code }), where);
    if (!out) {
      otp.reset();
      otp.setError(true);
      await load();
      if (!(ui.state && ui.state.setup && ui.state.setup.step === 'verify')) ui.testSent = false;
      return;
    }
    ui.open = false;
    ui.secret = '';
    ui.testSent = false;
    await load();
    render();
    say('ok', t(forUser ? 'sender.activatedUser' : 'sender.activated'));
    changed();
  }

  function step6() {
    const setup = ui.state && ui.state.setup;
    const stepNow = setup ? setup.step : null;
    const urlStatus = stepStatus('url');
    const input = h('input', { class: 'input', id: 'sender-url-' + uid, type: 'url', dir: 'ltr',
      inputMode: 'url', autocomplete: 'off', spellcheck: 'false', maxlength: String(LIMITS.senderUrlMax), value: ui.url,
      placeholder: 'https://script.google.com/macros/s/…/exec' });
    const parts = [
      para('sender.s6.lead'),
      h('div', { class: 'field' },
        h('label', { class: 'label', for: input.id, i18n: 'sender.s6.urlLabel' }),
        h('div', { class: 'sender__secret-row' }, input,
          h('button', { class: 'btn btn-secondary', type: 'button', onClick: () => saveUrl(input, urlStatus), i18n: 'common.save' })),
        setup && setup.urlHint ? h('p', { class: 'hint' }, t('sender.s6.urlSavedHint', { hint: setup.urlHint })) : h('p', { class: 'hint', i18n: 'sender.s6.urlHint' }),
        urlStatus)
    ];
    if (stepNow === 'test' || stepNow === 'verify') {
      const left = Number.isFinite(setup.testsLeft) ? setup.testsLeft : LIMITS.senderTestsPerDay;
      const testStatus = stepStatus('test');
      parts.push(h('div', { class: 'pf-actions' },
        h('button', { class: 'btn ' + (ui.testSent ? 'btn-secondary' : 'btn-primary') + ' sender__send', type: 'button',
          onClick: () => sendTest(testStatus), disabled: left <= 0, i18n: ui.testSent ? 'sender.s6.sendAgain' : 'sender.s6.send' }),
        h('span', { class: 'muted small' }, t('sender.s6.testsLeft', { count: left }))), testStatus);
    }
    if (stepNow === 'verify' || ui.testSent) {
      const codeStatus = h('div', { class: 'status-region' });
      const otp = createOtpInput({ label: 'sender.s6.codeLabel', onComplete: () => verify(otp, codeStatus) });
      parts.push(h('div', { class: 'sender__verify' }, otp.element, codeStatus,
        h('div', { class: 'pf-actions' },
          h('button', { class: 'btn btn-success', type: 'button', onClick: () => verify(otp, codeStatus), i18n: 'sender.s6.activate' }))));
    }
    parts.push(h('p', { class: 'muted small', i18n: 'sender.s6.where' }));
    parts.push(nav(null));
    return parts;
  }

  const STEPS = [step1, step2, step3, step4, step5, step6];

  function wizard() {
    const progress = t('sender.progress', { n: ui.step, total: WIZARD_STEPS });
    return h('section', { class: 'sender__wizard', 'aria-label': t('sender.wizardLabel') },
      h('p', { class: 'muted small sender__progress' }, progress),
      h('progress', { class: 'sender__bar', max: String(WIZARD_STEPS), value: String(ui.step), 'aria-hidden': 'true' }),
      h('h3', { class: 'sender__step-title', tabindex: '-1', i18n: STEP_TITLES[ui.step - 1] }),
      STEPS[ui.step - 1]());
  }

  function render() {
    if (ui.loadError && !ui.state) {
      replaceChildren(body, h('button', { class: 'btn btn-sm', type: 'button', onClick: () => reload(), i18n: 'common.tryAgain' }));
      fail(ui.loadError);
      return;
    }
    if (!ui.state) {
      replaceChildren(body, h('p', { class: 'muted', role: 'status', i18n: 'common.loading' }));
      return;
    }
    replaceChildren(body, statusBlock(), ui.open ? wizard() : null);
  }

  const stopLang = onLangChange(() => {
    if (root.isConnected) render();
  });

  render();
  reload();

  return {
    reload,
    destroy() {
      ui.secret = '';
      if (typeof stopLang === 'function') stopLang();
    }
  };
}
