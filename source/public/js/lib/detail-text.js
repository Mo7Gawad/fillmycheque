/*
 * fillmycheque - stored audit and activity details shown in the page language
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { t } from './i18n.js';

// Fixed details written by the server (stored in English), and their keys.
const FIXED = {
  'Access request declined': 'detail.requestDeclined',
  'Access restored': 'detail.accessRestored',
  'Account and all its data deleted': 'detail.accountDeleted',
  'Account created; the invitation email could not be sent': 'detail.inviteNotSent',
  'Account deleted by its owner': 'detail.deletedByOwner',
  'Admin account set up with an authenticator app': 'detail.adminSetUp',
  'Authenticator app replaced': 'detail.totpReplaced',
  'Changed on the profile page': 'detail.changedOnProfile',
  'Cheque photo replaced': 'detail.photoReplaced',
  'Cheque photo viewed': 'detail.photoViewed',
  'Email address changed; back to the default sender': 'detail.senderOffEmailChanged',
  'Ended by starting support for another user': 'detail.supportSwitched',
  'Fresh authenticator code used': 'detail.freshCode',
  'Fresh authenticator code used; the approval email could not be sent': 'detail.freshCodeNoMail',
  'Invitation sent': 'detail.invitationSent',
  'New recovery codes; the old ones no longer work': 'detail.newRecoveryCodes',
  'No position changes': 'detail.noChanges',
  'Opened in support mode': 'detail.openedInSupport',
  'Own email sender turned on': 'detail.senderOn',
  'Own email sender turned on by the admin': 'detail.senderOnByAdmin',
  'Own email sender turned on by the user': 'detail.senderOnByUser',
  'Password + authenticator app': 'detail.passwordTotp',
  'Password + recovery code': 'detail.passwordRecovery',
  'Photo not loaded (not allowed)': 'detail.photoNotAllowed',
  'Reset with authenticator app and recovery code': 'detail.resetWithFactors',
  'Signed out everywhere': 'detail.signedOutEverywhere',
  'Signed out on every device': 'detail.signedOutAllDevices',
  'Support session ended': 'detail.supportEnded',
  'Switched back to the default sender': 'detail.senderOff',
  'Switched back to the default sender by the admin': 'detail.senderOffByAdmin',
  'Switched back to the default sender by the user': 'detail.senderOffByUser',
  'The admin finished helping with your templates': 'detail.supportEndedUser',
  'The admin opened your templates to help you': 'detail.supportStartedUser',
  'Used to replace the authenticator app': 'detail.recoveryForTotp',
  'Used to reset the password': 'detail.recoveryForReset',
  'Used to sign in': 'detail.recoveryForSignin'
};

// Field names used in position changes ("Date X 12 → 13").
const FIELDS = {
  'Amount in words line 2': 'detail.field.words2',
  'Amount in words': 'detail.field.words1',
  Amount: 'detail.field.figures',
  Beneficiary: 'detail.field.payee',
  Date: 'detail.field.date',
  'Whole print': 'detail.field.nudge'
};
const FIELD_RE = new RegExp('^(' + Object.keys(FIELDS).join('|') + ') (X|Y|size) (\\S+) → (\\S+)$');

// Details with values: pattern and the function that words them.
const PATTERNS = [
  [/^Previous address (.+); signed out everywhere$/, (m) => t('detail.previousAddress', { email: m[1] })],
  [/^Daily summary sent: (\d+) pending, (\d+) new$/, (m) => t('detail.digest', { count: m[1], newCount: m[2] })],
  [/^Daily clean-up: (\d+) pending requests, (\d+) kept versions, (\d+) code records, (\d+) audit events, (\d+) files of deleted accounts$/,
    (m) => t('detail.purge', { pending: m[1], prev: m[2], otp: m[3], audit: m[4], orphans: m[5] })],
  [/^Viewed template "(.*)"$/, (m) => t('detail.viewedTemplate', { name: m[1] })],
  [/^Viewed the cheque photo of "(.*)"$/, (m) => t('detail.viewedPhoto', { name: m[1] })],
  [/^Replaced the cheque photo of "(.*)"$/, (m) => t('detail.replacedPhoto', { name: m[1] })],
  [/^From "(.*?)": (.+)$/, (m) => withChanges('detail.fromTemplate', m[1], m[2])],
  [/^Added as a new template from "(.*?)": (.+)$/, (m) => withChanges('detail.addedFrom', m[1], m[2])]
];

function withChanges(key, name, rest) {
  const changes = changesText(rest);
  return changes === null ? null : t(key, { name, changes });
}

/**
 * Words a list of position changes ("Date X 12 → 13; Amount size auto → 10"),
 * or null when it is not in that form.
 * @param {string} text
 * @returns {string|null}
 */
function changesText(text) {
  if (Object.hasOwn(FIXED, text)) return t(FIXED[text]);
  const items = text.split('; ');
  const out = [];
  for (const item of items) {
    const m = FIELD_RE.exec(item);
    if (!m) return null;
    const value = (v) => (v === 'auto' ? t('detail.auto') : v);
    const what = m[2] === 'size' ? t('detail.size', { field: t(FIELDS[m[1]]) }) : t('detail.axis', { field: t(FIELDS[m[1]]), axis: m[2] });
    out.push(t('detail.change', { what, from: value(m[3]), to: value(m[4]) }));
  }
  return out.join(t('detail.separator'));
}

/**
 * A detail stored by the server, in the page language when its form is
 * known; anything else (or a shortened text) is shown as it was stored.
 * In English the result is the stored text itself.
 * @param {string|null|undefined} detail
 * @returns {string}
 */
export function localDetail(detail) {
  const text = String(detail || '');
  if (!text) return '';
  if (Object.hasOwn(FIXED, text)) return t(FIXED[text]);
  for (const [re, fn] of PATTERNS) {
    const m = re.exec(text);
    if (m) {
      const out = fn(m);
      if (out !== null) return out;
    }
  }
  const changes = changesText(text);
  return changes === null ? text : changes;
}
