/*
 * fillmycheque - test helper: finds user-visible English text left in page code and markup
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

/**
 * Lists the string literals of a JavaScript source with their line and the
 * code just before them. Comments, regular expressions and the code inside
 * template literal placeholders are understood well enough for the
 * project's own files.
 * @param {string} src
 * @returns {Array<{ value: string, line: number, before: string }>}
 */
export function stringLiterals(src) {
  const out = [];
  let i = 0;
  let line = 1;
  let lastToken = '';
  const n = src.length;
  // A slash starts a regular expression after these (or at the start).
  const regexAfter = /(^|[=(,:;!&|?{}[\]+\-*%<>~^]|\breturn|\btypeof|\bcase|\bin|\bof|\bnew|\bdelete|\bvoid)$/;

  function readString(quote) {
    const startLine = line;
    const start = i;
    let value = '';
    i++;
    while (i < n && src[i] !== quote) {
      if (src[i] === '\\') {
        const next = src[i + 1];
        value += next === 'n' ? '\n' : next === 't' ? '\t' : next;
        if (next === '\n') line++;
        i += 2;
        continue;
      }
      if (quote === '`' && src[i] === '$' && src[i + 1] === '{') {
        // Placeholder: skip balanced braces, strings inside are scanned too.
        value += '${}';
        i += 2;
        let depth = 1;
        while (i < n && depth > 0) {
          const c = src[i];
          if (c === '{') depth++;
          else if (c === '}') depth--;
          else if (c === '\n') line++;
          else if (c === "'" || c === '"' || c === '`') {
            readString(c);
            continue;
          }
          i++;
        }
        continue;
      }
      if (src[i] === '\n') line++;
      value += src[i];
      i++;
    }
    i++;
    out.push({ value, line: startLine, before: src.slice(Math.max(0, start - 60), start) });
  }

  while (i < n) {
    const c = src[i];
    if (c === '\n') {
      line++;
      i++;
      continue;
    }
    if (c === '/' && src[i + 1] === '/') {
      while (i < n && src[i] !== '\n') i++;
      continue;
    }
    if (c === '/' && src[i + 1] === '*') {
      const end = src.indexOf('*/', i + 2);
      const stop = end < 0 ? n : end + 2;
      for (let k = i; k < stop; k++) if (src[k] === '\n') line++;
      i = stop;
      continue;
    }
    if (c === "'" || c === '"' || c === '`') {
      readString(c);
      lastToken = 'x';
      continue;
    }
    if (c === '/' && regexAfter.test(lastToken)) {
      i++;
      let inClass = false;
      while (i < n && (src[i] !== '/' || inClass)) {
        if (src[i] === '\\') i++;
        else if (src[i] === '[') inClass = true;
        else if (src[i] === ']') inClass = false;
        i++;
      }
      i++;
      while (i < n && /[a-z]/i.test(src[i])) i++;
      lastToken = 'x';
      continue;
    }
    if (!/\s/.test(c)) {
      if (/[A-Za-z0-9_$]/.test(c)) {
        let word = '';
        while (i < n && /[A-Za-z0-9_$]/.test(src[i])) word += src[i++];
        lastToken = word;
        continue;
      }
      lastToken = c;
    }
    i++;
  }
  return out;
}

// Dictionary keys and key prefixes ("app.menu.print", "fmt.month.").
const KEY_RE = /^[a-z][a-zA-Z0-9]*(\.[a-zA-Z0-9_-]+)+(#[a-z]+)?$|^[a-z][a-zA-Z0-9]*(\.[a-zA-Z0-9_-]+)*\.$/;

/**
 * Whether a literal reads like English shown to people (a heuristic: a
 * capitalised word with other words, a capitalised single word, or words
 * with sentence punctuation or surrounding spaces). Selectors, paths,
 * dictionary keys and code identifiers are not text.
 * @param {string} value
 * @returns {boolean}
 */
export function looksLikeText(value) {
  const v = value.trim();
  if (!/[A-Za-z]{2,}/.test(v)) return false;
  if (KEY_RE.test(v)) return false;
  if (/^[#.[/]|^[a-z-]+:|[=<>{}]|^\$\{\}|^https?:|^\([a-z-]+:/.test(v)) return false;
  // Identifiers, CSS class lists, ids, MIME types and file names.
  if (/^[a-z0-9_-]+$/i.test(v) && !/^[A-Z][a-z]{2,}$/.test(v)) return false;
  if (/^[a-z0-9_-]+( [a-z0-9_-]+)*$/.test(v) && !/[a-z]{3,} [a-z]{3,} [a-z]{3,}/.test(v)) {
    // Lower-case words: text only when they start or end with a space (a sentence fragment).
    return /^\s|\s$/.test(value) && /\b[a-z]{3,}\b/.test(v) && !/-/.test(v);
  }
  if (/^[\w.-]+\/[\w.+-]+(;.*)?$/.test(v) || /^[\w-]+\.(js|txt|jpg|png|svg|css|html)$/.test(v)) return false;
  if (/[A-Z][a-z]+/.test(v) && (/\s/.test(v) || /^[A-Z][a-z]+$/.test(v))) return true;
  if (/^[A-Z][a-z]+[.:!?…]$/.test(v)) return true;
  if (/[a-z]{2,}[ ,.!?;:'’…)(]/.test(value) && /\s/.test(value)) return true;
  return false;
}

/**
 * Text nodes and text attributes of an HTML page that are not bound to the
 * dictionary. Elements with data-i18n are bound (their own text and that
 * of children marked data-slot without their own binding stays as written).
 * @param {string} html
 * @returns {Array<{ text: string, where: string }>}
 */
export function unboundHtmlText(html) {
  const found = [];
  const body = html.replace(/<!doctype[^>]*>/gi, '').replace(/<!--[\s\S]*?-->/g, '').replace(/<script\b[\s\S]*?<\/script>/gi, '');
  const re = /<(\/?)([a-zA-Z0-9]+)([^>]*)>|([^<]+)/g;
  const stack = [];
  let m;
  while ((m = re.exec(body))) {
    if (m[4] !== undefined) {
      const text = m[4].replace(/&[a-z]+;|&#\d+;/g, ' ').trim();
      if (!/[A-Za-z]{2,}/.test(text)) continue;
      if (stack.some((el) => el.bound)) continue;
      found.push({ text, where: stack.map((el) => el.tag).join('>') });
      continue;
    }
    const [, closing, tag, attrs] = m;
    const lower = tag.toLowerCase();
    if (closing) {
      for (let k = stack.length - 1; k >= 0; k--) {
        if (stack[k].tag === lower) {
          stack.length = k;
          break;
        }
      }
      continue;
    }
    const boundAttrs = (/data-i18n-attr="([^"]*)"/.exec(attrs) || [, ''])[1];
    for (const am of attrs.matchAll(/\s(aria-label|title|placeholder|alt)="([^"]*)"/g)) {
      if (/[A-Za-z]{2,}/.test(am[2]) && !boundAttrs.includes(am[1] + ':')) found.push({ text: am[2], where: lower + '@' + am[1] });
    }
    const voidTag = /^(meta|link|img|input|br|hr|source|col|area|base|wbr)$/.test(lower) || /\/$/.test(attrs);
    if (!voidTag) stack.push({ tag: lower, bound: /\sdata-i18n="/.test(attrs) });
  }
  return found;
}

/**
 * Whether the code just before a literal shows it is not text: a class
 * list, a keyboard key name, a programming error or an import.
 * @param {string} before up to 60 characters of code before the literal
 * @returns {boolean}
 */
export function isCodeContext(before) {
  return /\bclass(Name)?\s*[:=]\s*$|classList\.\w+\(\s*$/.test(before) ||
    /\b(key|code)\s*[!=]==?\s*$|\bcase\s*$/.test(before) ||
    /(console\.\w+|Error)\(\s*$|\bError\([^)]*\+\s*\w+\s*\+\s*$/.test(before) ||
    /\bimport\b[^;]*$|\bfrom\s*$/.test(before);
}
