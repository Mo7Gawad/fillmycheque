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
  admin_digest: Object.freeze(['count', 'newCount']),
  // Reminders of a cheque marked Scheduled in the records (SPEC 9.11).
  cheque_due_soon: Object.freeze(['days', 'chequeDate', 'beneficiary', 'amount', 'chequeNo', 'place']),
  cheque_due_tomorrow: Object.freeze(['chequeDate', 'beneficiary', 'amount', 'chequeNo', 'place']),
  // Test code of a user's own email sender (SPEC 9.12), sent only by that sender.
  sender_test: Object.freeze(['code']),
  // Notice that an own email sender was turned on; always sent by the default sender.
  sender_changed: Object.freeze([])
});

/** Templates the relay still sends when the daily quota is nearly used up. */
export const PRIORITY_TEMPLATES = Object.freeze(new Set([
  'account_locked', 'password_changed', 'admin_digest', 'email_changed', 'account_deleted', 'sender_changed'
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
  newCount: (v) => Number.isInteger(v) && v >= 0 && v <= 1000,
  days: (v) => Number.isInteger(v) && v >= 2 && v <= 10,
  // DD-MM-YYYY, as printed on the cheque.
  chequeDate: (v) => typeof v === 'string' && /^\d{2}-\d{2}-\d{4}$/.test(v),
  beneficiary: text(200),
  // Grouped with commas, two decimals: "1,500.50".
  amount: (v) => typeof v === 'string' && /^\d{1,3}(,\d{3}){0,3}\.\d{2}$/.test(v),
  chequeNo: (v) => typeof v === 'string' && /^[A-Za-z0-9-]{0,20}$/.test(v),
  // Which page the link opens: the user's app or the admin's workspace.
  place: (v) => v === 'app' || v === 'ws'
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
