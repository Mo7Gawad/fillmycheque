/*
 * fillmycheque - language switcher (a labelled select) and page start-up of the language
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { LANGS, NATIVE_NAMES, isRtl } from '../shared/langs.js';
import { bindText, getLang, initI18n, onLangChange, setLang } from './i18n.js';

let instances = 0;

/**
 * Builds a language switcher: a visually hidden label and a select whose
 * options are written in their own language (with their own lang and dir).
 * Changing it switches the page at once, without reloading.
 * @param {{ compact?: boolean }} [options] compact: the label stays visible
 * @returns {HTMLElement}
 */
export function createLangSwitch(options = {}) {
  const id = 'lang-select-' + ++instances;
  const wrap = document.createElement('div');
  wrap.className = 'lang-switch' + (options.compact ? ' lang-switch--labelled' : '');
  const label = document.createElement('label');
  label.className = options.compact ? 'label lang-switch__label' : 'sr-only';
  label.htmlFor = id;
  bindText(label, 'lang.label');
  const select = document.createElement('select');
  select.className = 'input lang-switch__select';
  select.id = id;
  for (const lang of LANGS) {
    const option = document.createElement('option');
    option.value = lang;
    option.lang = lang;
    option.dir = isRtl(lang) ? 'rtl' : 'ltr';
    option.textContent = NATIVE_NAMES[lang];
    select.appendChild(option);
  }
  select.value = getLang();
  // Arrow keys on a closed select fire change at every press. Browsing the
  // list with them must not switch the page each time, so a choice made by
  // arrow keys applies on Enter or when focus leaves; a pick from the open
  // list (mouse, touch, Enter) applies at once.
  let browsing = false;
  const apply = () => {
    browsing = false;
    if (select.value !== getLang()) setLang(select.value);
  };
  select.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      if (browsing) apply();
      return;
    }
    // Space, F4 and Alt+Arrow open the list: the pick made there applies at once.
    if (event.key === ' ' || event.key === 'F4' || event.altKey) browsing = false;
    else if (/^(Arrow(Up|Down|Left|Right)|Home|End|PageUp|PageDown)$/.test(event.key)) browsing = true;
    else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey) browsing = true;
  });
  select.addEventListener('pointerdown', () => { browsing = false; });
  select.addEventListener('change', () => {
    if (!browsing) apply();
  });
  select.addEventListener('blur', () => {
    if (browsing) apply();
  });
  // Several switchers on one page stay in step. A switcher that was on the
  // page and has been removed (a view drawn again) stops listening.
  let shown = false;
  const stop = onLangChange(() => {
    if (!select.isConnected) {
      if (shown) stop();
      return;
    }
    shown = true;
    if (select.value !== getLang()) select.value = getLang();
  });
  wrap.append(label, select);
  return wrap;
}

/**
 * Puts a switcher into every empty `[data-lang-switch]` mount point.
 * `data-lang-switch="labelled"` shows the label (settings pages).
 * @param {ParentNode} [root]
 */
export function mountLangSwitches(root = document) {
  for (const mount of Array.from(root.querySelectorAll('[data-lang-switch]'))) {
    if (mount.firstChild) continue;
    mount.appendChild(createLangSwitch({ compact: mount.getAttribute('data-lang-switch') === 'labelled' }));
  }
}

/**
 * Page start-up: chooses and applies the language, then adds the switchers.
 * Every page entry module awaits this before building its own text.
 * @returns {Promise<string>}
 */
export async function initPageLanguage() {
  const lang = await initI18n();
  mountLangSwitches();
  return lang;
}
