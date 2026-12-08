/*
 * fillmycheque - interface language: dictionary lookup, placeholders, plurals and page binding
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import en from '../i18n/en.js';
import { DEFAULT_LANG, bestMatch, isRtl, normaliseLang, pluralCategory } from '../shared/langs.js';

/** localStorage key of the chosen language. */
export const LANG_STORAGE_KEY = 'fmc.lang.v1';
/** Cookie that tells the server the language for emails (not security relevant). */
export const LANG_COOKIE = 'fmc_lang';
/** Event dispatched on window after the language changed and the page was translated. */
export const LANG_EVENT = 'fmc:langchange';

const PLACEHOLDER_RE = /\{([a-zA-Z0-9_]+)\}/g;
const COOKIE_MAX_AGE = 365 * 24 * 60 * 60;
// Live regions stay quiet this long after a language change.
const LIVE_QUIET_MS = 400;
// Only these attributes can be bound to text (never event handlers or styles).
const BINDABLE_ATTR = /^(aria-[a-z]+|title|placeholder|alt|label)$/;

let current = DEFAULT_LANG;
let active = en;
const loaded = { en };
const pickedHandlers = new Set();

const own = (obj, key) => (Object.prototype.hasOwnProperty.call(obj, key) ? obj[key] : undefined);
const hasDom = () => typeof document !== 'undefined' && !!document.documentElement;

/**
 * The language in use.
 * @returns {string}
 */
export function getLang() {
  return current;
}

/**
 * Formats a number with Western digits in every language ("1,234.5").
 * @param {number} n
 * @param {Intl.NumberFormatOptions} [options]
 * @returns {string}
 */
export function formatNumber(n, options) {
  const value = Number(n);
  if (!Number.isFinite(value)) return '';
  return new Intl.NumberFormat('en-US', options).format(value);
}

function rawText(key, params) {
  const count = params ? params.count : undefined;
  if (typeof count === 'number' && own(en, key + '#other') !== undefined) {
    const local = own(active, key + '#' + pluralCategory(current, count)) ?? own(active, key + '#other');
    if (local !== undefined) return local;
    return own(en, key + '#' + pluralCategory('en', count)) ?? own(en, key + '#other');
  }
  const local = own(active, key);
  if (local !== undefined) return local;
  const fallback = own(en, key);
  if (fallback !== undefined) return fallback;
  // Never show a raw key: an unknown key is an empty text (the static tests keep this unreachable).
  if (typeof console !== 'undefined') console.warn('i18n_missing', key);
  return '';
}

/**
 * Splits a dictionary text into literal text and placeholder names.
 * @param {string} text
 * @returns {Array<{ text: string }|{ name: string }>}
 */
export function splitTemplate(text) {
  const out = [];
  let last = 0;
  for (const m of String(text).matchAll(PLACEHOLDER_RE)) {
    if (m.index > last) out.push({ text: text.slice(last, m.index) });
    out.push({ name: m[1] });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}

/**
 * The plain text of a placeholder value. Values may be strings, numbers,
 * `{ strong: text }`, a DOM node, `{ key, args }` (another dictionary text)
 * or `{ num }` (a formatted number).
 * @param {unknown} value
 * @returns {string}
 */
function valueText(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'object') {
    if (typeof value.nodeType === 'number') return value.textContent || '';
    if ('strong' in value) return valueText(value.strong);
    if (typeof value.key === 'string') return t(value.key, value.args);
    if ('num' in value) return formatNumber(value.num);
  }
  return String(value);
}

/**
 * Translates a key into plain text. Placeholders `{name}` are filled with
 * the params as text (never parsed as HTML); `count` picks the plural form.
 * A key missing in the language falls back to English.
 * @param {string} key
 * @param {Record<string, unknown>} [params]
 * @returns {string}
 */
export function t(key, params) {
  const text = rawText(key, params);
  if (!params) return text;
  return splitTemplate(text).map((p) => ('text' in p ? p.text : valueText(params[p.name]))).join('');
}

/**
 * Translates a key into status message parts: strings, `{ strong: text }`
 * and nodes (see status.js). A param given as `{ strong: text }` or as a
 * node keeps that form.
 * @param {string} key
 * @param {Record<string, unknown>} [params]
 * @returns {Array<string|{ strong: string }|Node>}
 */
export function tParts(key, params) {
  const parts = [];
  const push = (text) => {
    if (!text) return;
    if (typeof parts[parts.length - 1] === 'string') parts[parts.length - 1] += text;
    else parts.push(text);
  };
  for (const p of splitTemplate(rawText(key, params))) {
    if ('text' in p) {
      push(p.text);
      continue;
    }
    const value = params ? params[p.name] : undefined;
    if (value && typeof value === 'object' && typeof value.nodeType === 'number') parts.push(value);
    else if (value && typeof value === 'object' && 'strong' in value) parts.push({ strong: valueText(value.strong) });
    else push(valueText(value));
  }
  return parts;
}

function isolate(text) {
  const bdi = document.createElement('bdi');
  bdi.textContent = text;
  return bdi;
}

/**
 * Translates a key into a DOM fragment. Each filled placeholder is wrapped
 * in <bdi> so emails, names and numbers keep their order inside
 * right-to-left text; `{ strong: text }` becomes <strong>, nodes are
 * inserted as they are.
 * @param {string} key
 * @param {Record<string, unknown>} [params]
 * @returns {DocumentFragment}
 */
export function tNodes(key, params) {
  const frag = document.createDocumentFragment();
  for (const p of splitTemplate(rawText(key, params))) {
    if ('text' in p) {
      frag.appendChild(document.createTextNode(p.text));
      continue;
    }
    const value = params ? params[p.name] : undefined;
    if (value && typeof value === 'object' && typeof value.nodeType === 'number') {
      frag.appendChild(value);
    } else if (value && typeof value === 'object' && 'strong' in value) {
      const b = document.createElement('strong');
      b.appendChild(isolate(valueText(value.strong)));
      frag.appendChild(b);
    } else {
      const text = valueText(value);
      if (text) frag.appendChild(isolate(text));
    }
  }
  return frag;
}

function parseArgs(text) {
  if (!text) return undefined;
  try {
    const value = JSON.parse(text);
    return value && typeof value === 'object' ? value : undefined;
  } catch {
    return undefined;
  }
}

/** Translates the text of one bound element, keeping its slot children. */
function applyText(el) {
  const key = el.getAttribute('data-i18n');
  if (!key) return;
  const args = parseArgs(el.getAttribute('data-i18n-args'));
  const slots = {};
  for (const child of Array.from(el.children || [])) {
    const name = child.getAttribute('data-slot');
    if (name) slots[name] = child;
  }
  if (!Object.keys(slots).length && !args) {
    el.textContent = t(key);
    return;
  }
  const frag = document.createDocumentFragment();
  for (const p of splitTemplate(rawText(key, args))) {
    if ('text' in p) frag.appendChild(document.createTextNode(p.text));
    else if (slots[p.name]) frag.appendChild(slots[p.name]);
    else if (args && args[p.name] !== undefined) frag.appendChild(isolate(valueText(args[p.name])));
  }
  while (el.firstChild) el.removeChild(el.firstChild);
  el.appendChild(frag);
}

/** Translates the bound attributes of one element ("attr:key;attr:key"). */
function applyAttrs(el) {
  const spec = el.getAttribute('data-i18n-attr');
  if (!spec) return;
  const args = parseArgs(el.getAttribute('data-i18n-attr-args')) || {};
  for (const item of spec.split(';')) {
    const at = item.indexOf(':');
    if (at < 1) continue;
    const attr = item.slice(0, at).trim();
    const key = item.slice(at + 1).trim();
    if (key && BINDABLE_ATTR.test(attr)) el.setAttribute(attr, t(key, args[attr]));
  }
}

/**
 * Binds an element's text to a key and translates it now; applyI18n()
 * translates it again after a language change.
 * @param {Element} el
 * @param {string} key
 * @param {Record<string, unknown>} [params] plain JSON values (strings, numbers, `{ key, args }`, `{ num }`)
 * @returns {Element} el
 */
export function bindText(el, key, params) {
  el.setAttribute('data-i18n', key);
  if (params) el.setAttribute('data-i18n-args', JSON.stringify(params));
  else el.removeAttribute('data-i18n-args');
  applyText(el);
  return el;
}

/**
 * Binds one attribute of an element (aria-*, title, placeholder, alt,
 * label) to a key and sets it now. Any other attribute throws.
 * @param {Element} el
 * @param {string} attr
 * @param {string} key
 * @param {Record<string, unknown>} [params]
 * @returns {Element} el
 */
export function bindAttr(el, attr, key, params) {
  if (!BINDABLE_ATTR.test(attr)) throw new Error('i18n_attr_not_allowed');
  const items = (el.getAttribute('data-i18n-attr') || '').split(';').filter((x) => x && x.slice(0, x.indexOf(':')).trim() !== attr);
  items.push(attr + ':' + key);
  el.setAttribute('data-i18n-attr', items.join(';'));
  const args = parseArgs(el.getAttribute('data-i18n-attr-args')) || {};
  if (params) args[attr] = params;
  else delete args[attr];
  if (Object.keys(args).length) el.setAttribute('data-i18n-attr-args', JSON.stringify(args));
  else el.removeAttribute('data-i18n-attr-args');
  el.setAttribute(attr, t(key, params));
  return el;
}

/**
 * Translates every bound element under `root` and, for the whole document,
 * sets <html lang> and dir and marks the page ready to show.
 * @param {ParentNode} [root]
 */
export function applyI18n(root) {
  if (!hasDom()) return;
  const scope = root || document;
  const html = document.documentElement;
  if (scope === document) {
    html.setAttribute('lang', current);
    html.setAttribute('dir', isRtl(current) ? 'rtl' : 'ltr');
  }
  const pick = (sel) => {
    const list = Array.from(scope.querySelectorAll(sel));
    if (scope.nodeType === 1 && scope.matches(sel)) list.unshift(scope);
    return list;
  };
  for (const el of pick('[data-i18n]')) applyText(el);
  for (const el of pick('[data-i18n-attr]')) applyAttrs(el);
  if (scope === document) html.setAttribute('data-i18n-ready', '');
}

function storage() {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

/**
 * The saved language choice, or null.
 * @returns {string|null}
 */
export function savedLang() {
  try {
    const value = storage() && storage().getItem(LANG_STORAGE_KEY);
    // A choice saved by an earlier version (ar-AE, ar-EG) reads as ar.
    return normaliseLang(value);
  } catch {
    return null;
  }
}

function writeCookie(lang) {
  if (!hasDom()) return;
  try {
    const secure = typeof location !== 'undefined' && location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = LANG_COOKIE + '=' + lang + '; Path=/; Max-Age=' + COOKIE_MAX_AGE + '; SameSite=Strict' + secure;
  } catch {
    // Cookies blocked: emails stay in the stored language.
  }
}

async function loadDictionary(lang) {
  if (loaded[lang]) return loaded[lang];
  try {
    const mod = await import('../i18n/' + lang + '.js');
    loaded[lang] = mod.default;
  } catch {
    // The file could not be loaded: English is shown instead.
    loaded[lang] = en;
  }
  return loaded[lang];
}

/**
 * Switches the active dictionary without touching the page (tests and
 * code that renders text itself).
 * @param {string} lang
 * @param {Record<string, string>} [dictionary] use this dictionary instead of loading one
 * @returns {Promise<string>} the language now in use
 */
export async function useLang(lang, dictionary) {
  const next = normaliseLang(lang) || DEFAULT_LANG;
  if (dictionary) loaded[next] = dictionary;
  active = await loadDictionary(next);
  current = next;
  return current;
}

/**
 * Chooses the language at page start: the saved choice, else the best
 * match for the browser's languages, else English. Loads one dictionary,
 * translates the page and tells the server through the language cookie.
 * @returns {Promise<string>}
 */
export async function initI18n() {
  const nav = typeof navigator !== 'undefined' ? navigator.languages || [navigator.language] : [];
  const lang = savedLang() || bestMatch(nav);
  await useLang(lang);
  writeCookie(current);
  applyI18n();
  return current;
}

/**
 * Registers a function called when the person picks a language (not at
 * page start), for example to store the choice in the signed-in account.
 * @param {(lang: string) => void} fn
 * @returns {() => void} removes it again
 */
export function onLangPicked(fn) {
  pickedHandlers.add(fn);
  return () => pickedHandlers.delete(fn);
}

/**
 * Changes the language of the page without reloading it: saves the choice,
 * loads the dictionary, translates every bound element and tells the
 * modules with LANG_EVENT so they can redraw what they built themselves.
 * Live regions are quiet meanwhile so the change is not read out in full.
 * @param {string} lang
 * @returns {Promise<string>}
 */
export async function setLang(lang) {
  lang = normaliseLang(lang);
  if (!lang) return current;
  try {
    const s = storage();
    if (s) s.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    // Storage blocked: the choice lasts for this page only.
  }
  writeCookie(lang);
  await useLang(lang);
  if (hasDom()) {
    // Status and alert roles are live without the attribute, so they are muted too.
    const live = Array.from(document.querySelectorAll('[aria-live]:not([aria-live="off"]), [role="status"], [role="alert"]'))
      .filter((el) => el.getAttribute('aria-live') !== 'off');
    const before = live.map((el) => el.getAttribute('aria-live'));
    for (const el of live) el.setAttribute('aria-live', 'off');
    applyI18n();
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(LANG_EVENT, { detail: { lang: current } }));
    // Screen readers handle changes a little later: unmute after they have seen them.
    setTimeout(() => live.forEach((el, i) => {
      if (before[i] === null) el.removeAttribute('aria-live');
      else el.setAttribute('aria-live', before[i]);
    }), LIVE_QUIET_MS);
  }
  for (const fn of pickedHandlers) {
    try {
      fn(current);
    } catch {
      // A failed sync never blocks the change on this device.
    }
  }
  return current;
}

/**
 * Runs `fn` after every language change (for text a module built itself).
 * @param {() => void} fn
 * @returns {() => void} removes the listener
 */
export function onLangChange(fn) {
  if (typeof window === 'undefined') return () => {};
  const handler = () => fn();
  window.addEventListener(LANG_EVENT, handler);
  return () => window.removeEventListener(LANG_EVENT, handler);
}
