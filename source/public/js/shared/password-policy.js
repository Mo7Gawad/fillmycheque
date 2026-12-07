/*
 * fillmycheque - password policy shared by the pages and the server
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { COMMON_PASSWORDS } from './common-passwords.js';
import { LIMITS } from './limits.js';

const LABELS = ['Weak', 'Weak', 'Fair', 'Good', 'Strong'];

// The email's name part: its letters joined ("layla.noor" gives "laylanoor"),
// plus each run of letters on its own ("layla", "noor"). Parts shorter than
// 3 letters are ignored.
function emailNames(email) {
  if (typeof email !== 'string') return [];
  const local = (email.split('@')[0] || '').toLowerCase();
  const joined = local.replace(/[^\p{L}]/gu, '');
  const runs = local.match(/\p{L}+/gu) || [];
  return [...new Set([joined, ...runs])].filter((part) => part.length >= 3);
}

function variety(password) {
  let classes = 0;
  if (/\p{Ll}/u.test(password)) classes++;
  if (/\p{Lu}/u.test(password)) classes++;
  if (/\p{N}/u.test(password)) classes++;
  if (/[^\p{L}\p{N}]/u.test(password)) classes++;
  return classes;
}

/**
 * Checks a password against the policy. The pages use it for live feedback;
 * the server always re-checks.
 *
 * Rules: length 10-128 characters; not a common password (also after removing
 * trailing digits and symbols); does not contain the email's name part when
 * that part (or a run of letters in it) has 3 or more letters.
 *
 * @param {string} password
 * @param {string} [email]
 * @returns {{ ok: boolean, rules: { length: boolean, notCommon: boolean, noEmailName: boolean }, strength: number, label: string }}
 */
export function checkPassword(password, email) {
  const text = typeof password === 'string' ? password.normalize('NFC') : '';
  const length = [...text].length;
  const lower = text.toLowerCase();
  const stripped = lower.replace(/[\p{N}\p{P}\p{S}\s]+$/u, '');
  const names = emailNames(email);

  const rules = {
    length: length >= LIMITS.passwordMin && length <= LIMITS.passwordMax,
    notCommon: !COMMON_PASSWORDS.has(lower) && !(stripped && COMMON_PASSWORDS.has(stripped)),
    noEmailName: !names.some((part) => lower.includes(part))
  };
  const ok = rules.length && rules.notCommon && rules.noEmailName;

  let strength = 0;
  if (length >= LIMITS.passwordMin) {
    strength = 1;
    if (length >= 12) strength++;
    if (length >= 16) strength++;
    const classes = variety(text);
    if (classes >= 3) strength++;
    if (classes >= 4) strength++;
    strength = Math.min(4, strength);
  }
  if (!ok) strength = Math.min(strength, 1);

  return { ok, rules, strength, label: LABELS[strength] };
}
