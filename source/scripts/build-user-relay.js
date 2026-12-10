/*
 * fillmycheque - builds server/mail/user-relay-source.js (the script a user copies for their own email sender)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

// Usage: node scripts/build-user-relay.js [--check]
// Joins a short header, apps-script/Code.gs (with FIXED_TO and FIXED_APP_URL
// turned into the placeholders __FIXED_TO__ and __FIXED_APP_URL__) and
// apps-script/MailText.gs into one script, and writes it as a JavaScript
// module so the server bundles it (no file reads at run time). The server
// fills the placeholders for each account. With --check it only reports
// whether the module is up to date.

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'server', 'mail', 'user-relay-source.js');

/** Placeholders the server replaces with the account's address and the site address. */
export const PLACEHOLDERS = Object.freeze({ to: '__FIXED_TO__', appUrl: '__FIXED_APP_URL__' });

const HEADER = [
  '/*',
  ' * fillmycheque - your own email sender (Google Apps Script web app)',
  ' * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.',
  ' *',
  ' * Paste this whole file into Code.gs of a new Apps Script project in your',
  ' * own Google account, replacing everything in it.',
  ' * Script Property: RELAY_SECRET = the secret shown once on the set-up page.',
  ' * Deploy as a web app: Execute as "Me", Who has access "Anyone".',
  ' *',
  ' * It sends only the fixed fillmycheque emails, only to the address below',
  ' * (FIXED_TO), and only for requests signed with your secret.',
  ' */',
  ''
].join('\n');

function replaceOnce(text, from, to) {
  const first = text.indexOf(from);
  if (first === -1 || text.indexOf(from, first + 1) !== -1) {
    throw new Error('Expected exactly one "' + from + '" in Code.gs');
  }
  return text.slice(0, first) + to + text.slice(first + from.length);
}

/**
 * Builds the user relay script text (with placeholders) from the two
 * Apps Script files.
 * @param {string} codeGs
 * @param {string} mailTextGs
 * @returns {string}
 */
export function buildUserRelayScript(codeGs, mailTextGs) {
  // The first comment block of Code.gs describes the default relay; the
  // header above replaces it.
  // Line endings are normalised so every checkout builds the same text.
  codeGs = codeGs.replace(/\r\n/g, '\n');
  mailTextGs = mailTextGs.replace(/\r\n/g, '\n');
  const end = codeGs.indexOf('*/');
  if (!codeGs.startsWith('/*') || end === -1) throw new Error('Code.gs must start with its header comment');
  let body = codeGs.slice(end + 2).replace(/^\s+/, '');
  body = replaceOnce(body, 'var FIXED_TO = null;', 'var FIXED_TO = ' + PLACEHOLDERS.to + ';');
  body = replaceOnce(body, 'var FIXED_APP_URL = null;', 'var FIXED_APP_URL = ' + PLACEHOLDERS.appUrl + ';');
  const mailText = mailTextGs.slice(mailTextGs.indexOf('var MAIL_TEXT'));
  if (!mailText.startsWith('var MAIL_TEXT')) throw new Error('MailText.gs must define MAIL_TEXT');
  return HEADER + '\n' + body.replace(/\s+$/, '') + '\n\n' + mailText.replace(/\s+$/, '') + '\n';
}

/**
 * Builds the text of server/mail/user-relay-source.js.
 * @returns {string}
 */
export function buildUserRelayModule() {
  const codeGs = readFileSync(path.join(ROOT, 'apps-script', 'Code.gs'), 'utf8');
  const mailTextGs = readFileSync(path.join(ROOT, 'apps-script', 'MailText.gs'), 'utf8');
  const script = buildUserRelayScript(codeGs, mailTextGs);
  return [
    '/*',
    ' * fillmycheque - the script of a user\'s own email sender (generated, do not edit)',
    ' * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.',
    ' *',
    ' * Built by scripts/build-user-relay.js from apps-script/Code.gs and MailText.gs.',
    ' * The server replaces ' + PLACEHOLDERS.to + ' and ' + PLACEHOLDERS.appUrl + ' for each account.',
    ' */',
    '',
    '/** Placeholder for the account\'s own address (a JSON string). */',
    'export const FIXED_TO_PLACEHOLDER = ' + JSON.stringify(PLACEHOLDERS.to) + ';',
    '/** Placeholder for the site address (a JSON string). */',
    'export const FIXED_APP_URL_PLACEHOLDER = ' + JSON.stringify(PLACEHOLDERS.appUrl) + ';',
    '',
    '/** The user relay script with both placeholders. */',
    'export const USER_RELAY_SOURCE = ' + JSON.stringify(script) + ';',
    ''
  ].join('\n');
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const text = buildUserRelayModule();
  if (process.argv.includes('--check')) {
    let current = '';
    try {
      current = readFileSync(OUT, 'utf8');
    } catch {
      // Missing counts as out of date.
    }
    process.stdout.write(current === text ? 'user-relay-source.js is up to date.\n'
      : 'user-relay-source.js is out of date: run node scripts/build-user-relay.js\n');
    process.exit(current === text ? 0 : 1);
  }
  writeFileSync(OUT, text);
  process.stdout.write('Wrote server/mail/user-relay-source.js\n');
}
