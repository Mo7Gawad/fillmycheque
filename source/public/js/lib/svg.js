/*
 * fillmycheque - safe SVG building helpers for pictures (text is never parsed as markup)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Creates an SVG element with attributes. `style` and inline handlers are
 * refused (the Content Security Policy forbids them; looks come from CSS
 * classes). Children may be nodes or arrays of nodes; null, undefined and
 * false are skipped.
 * @param {string} tag
 * @param {Record<string, string|number|null|undefined>} [attrs]
 * @param {...unknown} children
 * @returns {SVGElement}
 */
export function svg(tag, attrs = {}, ...children) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attrs || {})) {
    if (value === null || value === undefined || value === false) continue;
    if (name === 'style' || /^on/i.test(name)) throw new TypeError('Attribute not allowed: ' + name);
    el.setAttribute(name, String(value));
  }
  const add = (list) => {
    for (const child of list) {
      if (child === null || child === undefined || child === false) continue;
      if (Array.isArray(child)) add(child);
      else el.appendChild(child);
    }
  };
  add(children);
  return el;
}

/**
 * An SVG <text> element whose text is set as plain text.
 * @param {Record<string, string|number|null|undefined>} attrs
 * @param {string} text
 * @returns {SVGTextElement}
 */
export function svgText(attrs, text) {
  const el = svg('text', attrs);
  el.textContent = String(text ?? '');
  return el;
}
