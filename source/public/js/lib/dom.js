/*
 * fillmycheque - safe DOM building helpers (never uses innerHTML)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { bindAttr, bindText } from './i18n.js';

// Properties set directly on the element rather than as attributes.
const BOOLEAN_PROPS = new Set(['hidden', 'disabled', 'required', 'checked', 'readOnly', 'multiple', 'selected', 'autofocus']);
const DIRECT_PROPS = new Set(['value', 'htmlFor', 'tabIndex']);
const ATTR_ALIASES = { className: 'class', for: 'for', readonly: 'readOnly' };
// Translation bindings handled after the children are added (see i18n.js).
const I18N_ATTRS = new Set(['i18n', 'i18nArgs', 'i18nAttr']);

/**
 * Appends children to an element. Strings and numbers become text nodes,
 * nodes are appended as they are, arrays are flattened, and null,
 * undefined and false are skipped.
 * @param {Node} parent
 * @param {...unknown} children
 * @returns {Node} parent
 */
export function append(parent, ...children) {
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    if (Array.isArray(child)) append(parent, ...child);
    else if (typeof child === 'object' && typeof child.nodeType === 'number') parent.appendChild(child);
    else parent.appendChild(document.createTextNode(String(child)));
  }
  return parent;
}

function setAttr(el, rawName, value) {
  const name = ATTR_ALIASES[rawName] || rawName;
  if (value === null || value === undefined || value === false && !name.startsWith('aria-')) return;
  if (/^on[A-Z]/.test(name)) {
    if (typeof value !== 'function') throw new TypeError('Event handler for ' + name + ' must be a function');
    el.addEventListener(name.slice(2).toLowerCase(), value);
    return;
  }
  if (/^on/i.test(name) || name === 'style' || name === 'innerHTML' || name === 'outerHTML') {
    // Inline handlers and styles would break the Content Security Policy.
    throw new TypeError('Attribute not allowed: ' + name);
  }
  if (name === 'class') {
    el.className = Array.isArray(value) ? value.filter(Boolean).join(' ') : String(value);
  } else if (name === 'for') {
    el.htmlFor = String(value);
  } else if (name === 'dataset' && typeof value === 'object') {
    for (const [key, v] of Object.entries(value)) el.dataset[key] = String(v);
  } else if (BOOLEAN_PROPS.has(name)) {
    el[name] = Boolean(value);
  } else if (DIRECT_PROPS.has(name)) {
    el[name] = value;
  } else {
    el.setAttribute(name, value === true ? '' : String(value));
  }
}

/**
 * Creates an element. Attributes: `class` (string or array), `id`, `for`,
 * `type`, `aria-*`, `data-*`, `role`, boolean properties such as `hidden` and
 * `disabled`, `value`, and event handlers written `onClick`, `onInput` and
 * so on (added with addEventListener). Text children are added as text,
 * never parsed as HTML. `style` and inline `on...` strings are refused.
 * `i18n` binds the text to a dictionary key (with `i18nArgs` as its
 * params) and `i18nAttr` binds attributes, `{ 'aria-label': key }` or
 * `{ title: [key, params] }`, so they follow a language change; children
 * marked `data-slot` are placed at their placeholder.
 * @param {string} tag
 * @param {Record<string, unknown>|null} [attrs]
 * @param {...unknown} children
 * @returns {HTMLElement}
 */
export function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [name, value] of Object.entries(attrs)) {
      if (!I18N_ATTRS.has(name)) setAttr(el, name, value);
    }
  }
  append(el, ...children);
  if (attrs && attrs.i18n) bindText(el, attrs.i18n, attrs.i18nArgs);
  if (attrs && attrs.i18nAttr) {
    for (const [attr, spec] of Object.entries(attrs.i18nAttr)) {
      if (Array.isArray(spec)) bindAttr(el, attr, spec[0], spec[1]);
      else if (spec) bindAttr(el, attr, spec);
    }
  }
  return el;
}

/**
 * Removes every child of an element.
 * @param {Element} el
 * @returns {Element} el
 */
export function clear(el) {
  while (el.firstChild) el.removeChild(el.firstChild);
  return el;
}

/**
 * Replaces the children of an element.
 * @param {Element} el
 * @param {...unknown} children
 * @returns {Element} el
 */
export function replaceChildren(el, ...children) {
  clear(el);
  append(el, ...children);
  return el;
}

/**
 * querySelector with an optional root.
 * @param {string} selector
 * @param {ParentNode} [root]
 * @returns {Element|null}
 */
export function qs(selector, root = document) {
  return root.querySelector(selector);
}

/**
 * querySelectorAll as an array.
 * @param {string} selector
 * @param {ParentNode} [root]
 * @returns {Element[]}
 */
export function qsa(selector, root = document) {
  return Array.from(root.querySelectorAll(selector));
}

/**
 * Shows one element and hides the others (by the hidden property).
 * @param {Element} visible
 * @param {Element[]} all
 */
export function showOnly(visible, all) {
  for (const el of all) el.hidden = el !== visible;
}
