/*
 * fillmycheque - email template names and the data each one accepts
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { isPlainText } from '../validate.js';

/**
 * Allowed data keys per template. The relay builds the actual email text;
 * the server only chooses the template and passes these values.
 */
export const MAIL_TEMPLATES = Object.freeze({
  signin_code: Object.freeze(['code']),
  setup_code: Object.freeze(['code']),
  reset_code: Object.freeze(['code']),
  pwchange_code: Object.freeze(['code']),
  password_changed: Object.freeze([]),
  account_locked: Object.freeze([]),
  // No name: it was typed by the requester, and the email comes from the
  // owner's address (the name in "invited" is typed by the admin).
  approved: Object.freeze([]),
  invited: Object.freeze(['name']),
  support_change: Object.freeze(['templateName', 'note']),
  email_changed: Object.freeze([]),
  account_deleted: Object.freeze([]),
  admin_digest: Object.freeze(['count', 'newCount'])
});

/** Templates the relay still sends when the daily quota is nearly used up. */
export const PRIORITY_TEMPLATES = Object.freeze(new Set([
  'account_locked', 'password_changed', 'admin_digest', 'email_changed', 'account_deleted'
]));

/** Code template for each email code purpose. */
export const CODE_TEMPLATE_FOR = Object.freeze({
  signin: 'signin_code',
  setup: 'setup_code',
  reset: 'reset_code',
  pwchange: 'pwchange_code'
});

function text(max) {
  return (v) => typeof v === 'string' && [...v].length <= max && isPlainText(v);
}

const VALUE_RULES = {
  code: (v) => typeof v === 'string' && /^\d{6}$/.test(v),
  name: text(60),
  note: text(200),
  templateName: text(60),
  count: (v) => Number.isInteger(v) && v >= 0 && v <= 1000,
  newCount: (v) => Number.isInteger(v) && v >= 0 && v <= 1000
};

/**
 * Checks a template name and its data against the fixed list (the relay
 * performs the same checks). Returns false for unknown templates, unknown or
 * missing keys and invalid values.
 * @param {string} template
 * @param {Record<string, unknown>} data
 * @returns {boolean}
 */
export function isValidMail(template, data) {
  if (!Object.prototype.hasOwnProperty.call(MAIL_TEMPLATES, template)) return false;
  if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
  const allowed = MAIL_TEMPLATES[template];
  const keys = Object.keys(data);
  if (keys.some((k) => !allowed.includes(k))) return false;
  if (allowed.some((k) => !keys.includes(k))) return false;
  return keys.every((k) => VALUE_RULES[k](data[k]));
}
