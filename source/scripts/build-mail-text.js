/*
 * fillmycheque - builds apps-script/MailText.gs (email text per language) from the dictionaries
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

// Usage: node scripts/build-mail-text.js [--check]
// Copies the mail.* keys of every language except English (Code.gs holds
// the English text) into MailText.gs. With --check it only reports whether
// the file is up to date. Both refuse a text with a line break, a control or
// bidi character, or < >, so no translation can reach a mail header or HTML.

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { LANGS } from '../public/js/shared/langs.js';
import { CONTROL_RE } from '../server/validate.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'apps-script', 'MailText.gs');

/**
 * Throws when a mail text could break a header or the HTML body.
 * @param {string} code language
 * @param {string} key
 * @param {unknown} value
 */
export function assertMailValue(code, key, value) {
  if (typeof value !== 'string' || CONTROL_RE.test(value) || /[<>]/.test(value)) {
    throw new Error('Unsafe email text in ' + code + ' ' + key + ': no line breaks, control or bidi characters, or < >.');
  }
}

/**
 * Builds the text of MailText.gs.
 * @returns {Promise<string>}
 */
export async function buildMailText() {
  const lines = [
    '/*',
    ' * fillmycheque - email text per language for the mail relay (generated, do not edit)',
    ' * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.',
    ' *',
    ' * Built by scripts/build-mail-text.js from public/js/i18n/. English is in Code.gs.',
    ' */',
    '',
    'var MAIL_TEXT = {'
  ];
  const langs = LANGS.filter((code) => code !== 'en');
  for (const [i, code] of langs.entries()) {
    const url = pathToFileURL(path.join(ROOT, 'public', 'js', 'i18n', code + '.js')).href;
    const dict = (await import(url)).default;
    const keys = Object.keys(dict).filter((k) => k.startsWith('mail.')).sort();
    lines.push('  ' + JSON.stringify(code) + ': {');
    keys.forEach((k, j) => {
      assertMailValue(code, k, dict[k]);
      lines.push('    ' + JSON.stringify(k) + ': ' + JSON.stringify(dict[k]) + (j < keys.length - 1 ? ',' : ''));
    });
    lines.push('  }' + (i < langs.length - 1 ? ',' : ''));
  }
  lines.push('};');
  return lines.join('\n') + '\n';
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const text = await buildMailText();
  if (process.argv.includes('--check')) {
    let current = '';
    try {
      current = readFileSync(OUT, 'utf8');
    } catch {
      // Missing counts as out of date.
    }
    process.stdout.write(current === text ? 'MailText.gs is up to date.\n' : 'MailText.gs is out of date: run node scripts/build-mail-text.js\n');
    process.exit(current === text ? 0 : 1);
  }
  writeFileSync(OUT, text);
  process.stdout.write('Wrote apps-script/MailText.gs\n');
}
