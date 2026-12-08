/*
 * fillmycheque - password field with Show/Hide, live rules and strength
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { LIMITS } from '../shared/limits.js';
import { checkPassword } from '../shared/password-policy.js';
import { h } from './dom.js';
import { onLangChange, t } from './i18n.js';

const RULE_KEYS = ['length', 'notCommon', 'noEmailName'];

/**
 * Words for each password rule, as shown in the checklist.
 * @param {string} key one of length, notCommon, noEmailName
 * @param {boolean|null} met null before anything is typed
 * @param {number} length characters typed
 * @returns {string}
 */
export function ruleText(key, met, length) {
  if (key === 'length') return t('auth.password.ruleLength', { min: LIMITS.passwordMin, n: length });
  if (key === 'notCommon') return t('auth.password.ruleNotCommon');
  return met === false ? t('auth.password.ruleEmailName') : t('auth.password.ruleNoEmailName');
}

/**
 * Live state of a new password for the checklist and the strength bar.
 * @param {string} password
 * @param {string} [email]
 * @returns {{ empty: boolean, ok: boolean, length: number, rules: Record<string, boolean>, strength: number, label: string }}
 */
export function passwordState(password, email) {
  const text = typeof password === 'string' ? password : '';
  const result = checkPassword(text, email);
  return { empty: text.length === 0, length: [...text.normalize('NFC')].length, ...result };
}

/**
 * Creates a labelled password input with a real Show/Hide button
 * (aria-pressed, aria-controls). With `withRules` it also shows the live
 * rule checklist and a strength bar with a text label. With `matchWith` it
 * says whether it matches another password field (confirmation).
 * `label` is the dictionary key of the field's label.
 * @param {{ id: string, label: string, autocomplete: string, withRules?: boolean, emailGetter?: () => string,
 *   matchWith?: { value: () => string }, labelExtra?: Node, onInput?: () => void }} options
 * @returns {{ element: HTMLElement, input: HTMLInputElement, value: () => string, state: () => object, matches: () => boolean,
 *   refresh: () => void, focus: () => void, reset: () => void, setInvalid: (on: boolean) => void, showServerRules: (rules: object) => void }}
 */
export function createPasswordField(options) {
  const { id, label, autocomplete, withRules = false, matchWith = null } = options;
  const emailGetter = options.emailGetter || (() => '');
  const describedBy = [];

  const input = h('input', {
    class: 'input',
    id,
    name: id,
    type: 'password',
    autocomplete,
    autocapitalize: 'none',
    spellcheck: 'false',
    maxlength: String(LIMITS.passwordMax * 2),
    required: true
  });

  const toggleWord = h('span', { i18n: 'auth.password.show' });
  const toggle = h('button', {
    class: 'pw-toggle',
    type: 'button',
    'aria-pressed': 'false',
    'aria-controls': id
  }, toggleWord, ' ', h('span', { class: 'sr-only', i18n: 'auth.password.toggleSuffix' }));
  toggle.addEventListener('click', () => {
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    toggle.setAttribute('aria-pressed', show ? 'true' : 'false');
    toggleWord.setAttribute('data-i18n', show ? 'auth.password.hide' : 'auth.password.show');
    toggleWord.textContent = t(show ? 'auth.password.hide' : 'auth.password.show');
  });

  const labelEl = h('label', { class: 'label', for: id, i18n: label });
  const head = options.labelExtra ? h('div', { class: 'label-row' }, labelEl, options.labelExtra) : labelEl;
  const element = h('div', { class: 'field' }, head, h('div', { class: 'pw' }, input, toggle));

  let bars = [];
  let strengthLabel = null;
  let ruleItems = {};
  if (withRules) {
    // The bars are decoration; the label next to them carries the words.
    bars = [0, 1, 2, 3].map(() => h('span', { class: 'strength__bar', 'aria-hidden': 'true' }));
    strengthLabel = h('span', { class: 'strength__label', id: id + '-strength' }, t('auth.password.strengthNone'));
    const strength = h('div', { class: 'strength' }, bars, strengthLabel);
    const list = h('ul', { class: 'rules', id: id + '-rules' });
    for (const key of RULE_KEYS) {
      const icon = h('span', { class: 'rules__icon', 'aria-hidden': 'true' }, '○');
      const text = h('span', null, ruleText(key, null, 0));
      const sr = h('span', { class: 'sr-only' }, '');
      ruleItems[key] = { li: h('li', null, icon, text, sr), icon, text, sr };
      list.appendChild(ruleItems[key].li);
    }
    element.append(strength, list);
    describedBy.push(id + '-rules', id + '-strength');
  }

  let matchEl = null;
  if (matchWith) {
    // Linked by aria-describedby only: a live region would repeat
    // "don't match yet" on every keystroke while the person types.
    matchEl = h('p', { class: 'match', id: id + '-match' });
    element.appendChild(matchEl);
    describedBy.push(id + '-match');
  }
  if (describedBy.length) input.setAttribute('aria-describedby', describedBy.join(' '));

  function paintRules(serverRules) {
    if (!withRules) return;
    const st = passwordState(input.value, emailGetter());
    const rules = serverRules || st.rules;
    for (const key of RULE_KEYS) {
      const item = ruleItems[key];
      const met = st.empty && !serverRules ? null : Boolean(rules[key]);
      item.li.className = met === null ? '' : met ? 'is-met' : 'is-unmet';
      item.icon.textContent = met === null ? '○' : met ? '✓' : '✕';
      item.text.textContent = ruleText(key, met, st.length);
      item.sr.textContent = met === null ? '' : ' ' + t(met ? 'auth.password.met' : 'auth.password.notMet');
    }
    const on = st.empty ? 0 : Math.max(1, st.strength);
    bars.forEach((bar, i) => {
      bar.classList.toggle('is-on', i < on && st.strength > 1);
      bar.classList.toggle('is-low', i < on && st.strength <= 1);
    });
    strengthLabel.textContent = st.empty ? t('auth.password.strengthNone')
      : t('auth.password.strength', { level: t('auth.password.level.' + st.strength) });
    strengthLabel.classList.toggle('is-low', !st.empty && st.strength <= 1);
    strengthLabel.classList.toggle('is-good', !st.empty && st.strength >= 3);
  }

  function paintMatch() {
    if (!matchEl) return;
    const other = matchWith.value();
    if (!input.value) {
      matchEl.textContent = '';
      matchEl.className = 'match';
      return;
    }
    const same = input.value === other;
    matchEl.className = 'match ' + (same ? 'is-met' : 'is-unmet');
    matchEl.textContent = (same ? '✓ ' : '✕ ') + t(same ? 'auth.password.match' : 'auth.password.noMatch');
  }

  function refresh() {
    paintRules();
    paintMatch();
  }

  input.addEventListener('input', () => {
    input.removeAttribute('aria-invalid');
    refresh();
    if (options.onInput) options.onInput();
  });
  refresh();
  onLangChange(refresh);

  return {
    element,
    input,
    value: () => input.value,
    state: () => passwordState(input.value, emailGetter()),
    matches: () => (matchWith ? input.value === matchWith.value() : true),
    refresh,
    focus: () => input.focus(),
    reset() {
      input.value = '';
      input.type = 'password';
      toggle.setAttribute('aria-pressed', 'false');
      toggleWord.setAttribute('data-i18n', 'auth.password.show');
      toggleWord.textContent = t('auth.password.show');
      input.removeAttribute('aria-invalid');
      refresh();
    },
    setInvalid(on) {
      if (on) input.setAttribute('aria-invalid', 'true');
      else input.removeAttribute('aria-invalid');
    },
    showServerRules(rules) {
      paintRules(rules);
    }
  };
}
