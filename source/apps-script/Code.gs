/*
 * fillmycheque - Google Apps Script mail relay (signed requests, fixed templates)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 *
 * Deploy as a web app: Execute as "Me", Who has access "Anyone".
 * Script Properties:
 *   RELAY_SECRET  same value as MAIL_RELAY_SECRET on the server
 *   APP_URL       public origin of the site, e.g. https://fillmycheque.vercel.app
 *
 * The relay holds no user data. It checks the HMAC signature, the time
 * window and the nonce of every request, validates the data of a fixed
 * template list, keeps a reserve of the daily quota for security notices
 * and builds every email itself. Links come only from APP_URL.
 *
 * Add MailText.gs (generated, see scripts/build-mail-text.js) to the same
 * project for emails in Arabic; without it every email is in English.
 */

// Both null in the default relay. A user's own relay (the copy the app
// serves on its set-up page) fixes the only recipient and the site address
// here, so it can send only to that account's own email.
var FIXED_TO = null;
var FIXED_APP_URL = null;

var RELAY_VERSION = 1;
var MAX_BODY = 8192;
var MAX_SKEW_MS = 5 * 60 * 1000;
var NONCE_TTL_S = 600;
var QUOTA_RESERVE = 10;
var LOCK_WAIT_MS = 10000;
var FOOTER = 'fillmycheque \u00b7 Copyright (c) 2026 Mohamed Abdelgawwad';

var NONCE_RE = /^[A-Za-z0-9_-]{16,64}$/;
var PAYLOAD_RE = /^[A-Za-z0-9_-]+={0,2}$/;
var SIGNATURE_RE = /^[0-9a-f]{64}$/;
var RELAY_SECRET_RE = /^[!-~]{32,512}$/;
var EMAIL_RE = /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[^\s@<>(),;:"]{2,}$/;
var APP_URL_RE = /^(https:\/\/[A-Za-z0-9.-]+|http:\/\/localhost)(:\d{1,5})?$/;
// Same character class as CONTROL_RE in server/validate.js: controls,
// bidi and zero-width characters, and characters that show as a blank.
var CONTROL_RE = /[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u2028-\u202e\u2060-\u2064\u2066-\u2069\u2800\u3164\ufe00-\ufe0f\ufeff\uffa0\u{1d173}-\u{1d17a}\u{e0000}-\u{e007f}\u{e0100}-\u{e01ef}]/u;
// Same as server/validate.js: a lone surrogate half, and long runs of combining marks.
var LONE_SURROGATE_RE = /[\ud800-\udbff](?![\udc00-\udfff])|(?:^|[^\ud800-\udbff])[\udc00-\udfff]/;
var MARK_RUN_RE = /\p{M}{4,}/u;

var PAYLOAD_KEYS = { v: true, ts: true, nonce: true, action: true, template: true, to: true, data: true, lang: true };

// English email text: the fallback for every key. The other languages come
// from MailText.gs (built by scripts/build-mail-text.js from the dictionaries
// in public/js/i18n/); a missing text there falls back to this table.
var MAIL_EN = {
  'mail.hello': 'Hello,',
  'mail.helloName': 'Hello {name},',
  'mail.expires': 'It expires in 5 minutes.',
  'mail.codeIgnore': 'If you did not ask for this code, you can ignore this email; someone may have typed your email by mistake.',
  'mail.setupLink': 'Set up my password',
  'mail.openApp': 'Open fillmycheque',
  'mail.signin.subject': 'Your fillmycheque sign-in code',
  'mail.signin.intro': 'Your sign-in code is:',
  'mail.signin.ignore': 'If you did not try to sign in, you can ignore this email; someone may have typed your email by mistake.',
  'mail.setup.subject': 'Your fillmycheque set-up code',
  'mail.setup.intro': 'Use this code to set up your password:',
  'mail.reset.subject': 'Your fillmycheque password reset code',
  'mail.reset.intro': 'Use this code to reset your password:',
  'mail.pwchange.subject': 'Confirm your fillmycheque password change',
  'mail.pwchange.intro': 'Use this code to confirm your new password:',
  'mail.pwchange.ignore': 'If you did not ask to change your password, do not share this code. Change your password and reply to this email to let the admin know.',
  'mail.pwChanged.subject': 'Your fillmycheque password was changed',
  'mail.pwChanged.text': 'The password of your fillmycheque account was just changed.',
  'mail.pwChanged.ok': 'If this was you, there is nothing else to do.',
  'mail.pwChanged.notYou': 'If this wasn\'t you, contact the admin by replying to this email.',
  'mail.locked.subject': 'Sign-in to your fillmycheque account was paused',
  'mail.locked.text': 'There were several wrong password attempts on your fillmycheque account, so signing in is paused for a while.',
  'mail.locked.ok': 'If this was you, wait a little and try again.',
  'mail.locked.notYou': 'If this wasn\'t you, change your password once you can sign in again, and reply to this email to let the admin know.',
  'mail.approved.subject': 'Your fillmycheque access was approved',
  'mail.approved.text': 'Your request to use fillmycheque was approved. Set up your password to start:',
  'mail.invited.subject': 'You are invited to fillmycheque',
  'mail.invited.text': 'You are invited to use fillmycheque to fill in your own cheques. Set up your password to start:',
  'mail.support.subject': 'A template in your fillmycheque account was updated',
  'mail.support.text': 'The admin changed or added a cheque template in your account: "{templateName}".',
  'mail.support.note': 'Note from the admin: {note}',
  'mail.support.test': 'Please test it on plain paper first before printing on a real cheque. You can undo the change from the template list for 30 days.',
  'mail.emailChanged.subject': 'Your fillmycheque email address was changed',
  'mail.emailChanged.text': 'The email address of your fillmycheque account was changed. Sign in with the new address from now on.',
  'mail.emailChanged.notYou': 'If you did not expect this, reply to this email to contact the admin.',
  'mail.deleted.subject': 'Your fillmycheque account was deleted',
  'mail.deleted.text': 'Your fillmycheque account and everything stored in it were deleted.',
  'mail.deleted.photos': 'Cheque photos kept only on your devices stay there until you clear them in your browser.',
  'mail.digest.subject': 'fillmycheque: access requests waiting',
  'mail.digest.text#one': '{count} access request is waiting for your review ({newCount} new since the last summary).',
  'mail.digest.text#other': '{count} access requests are waiting for your review ({newCount} new since the last summary).',
  'mail.digest.link': 'Open the admin page',
  'mail.chequeSoon.subject': 'Reminder: a cheque you issued is due soon',
  'mail.chequeSoon.text#one': 'This is a reminder that the cheque below is dated {chequeDate}, {count} day from today.',
  'mail.chequeSoon.text#other': 'This is a reminder that the cheque below is dated {chequeDate}, {count} days from today.',
  'mail.chequeTomorrow.subject': 'Reminder: your cheque is due tomorrow',
  'mail.chequeTomorrow.text': 'The cheque below is dated tomorrow, {chequeDate}, and may be presented for payment from tomorrow. Please make sure the funds are available in your account today.',
  'mail.cheque.beneficiary': 'Beneficiary: {beneficiary}',
  'mail.cheque.amount': 'Amount: AED {amount}',
  'mail.cheque.number': 'Cheque number: {chequeNo}',
  'mail.cheque.funds': 'Please make sure sufficient funds are available in your account by the cheque date so that the cheque is not returned.',
  'mail.cheque.why': 'You receive this reminder because the cheque is marked as Scheduled in your fillmycheque cheque records. Once the beneficiary has cashed it, mark it as Cashed by beneficiary to stop further reminders.',
  'mail.cheque.whyLast': 'You receive this reminder because the cheque is marked as Scheduled in your fillmycheque cheque records. This is the last reminder for this cheque.',
  'mail.cheque.open': 'Open my cheque records',
  'mail.senderTest.subject': 'Your fillmycheque email sender test code',
  'mail.senderTest.intro': 'Your own email sender for fillmycheque is working. Enter this code on the set-up page to turn it on:',
  'mail.senderTest.expires': 'It expires in 10 minutes.',
  'mail.senderTest.ignore': 'If you did not set up your own email sender for fillmycheque, you can ignore this email; nothing changes until the code is entered.',
  'mail.senderChanged.subject': 'Your fillmycheque emails now come from your own sender',
  'mail.senderChanged.text': 'Sign-in codes and notifications of your fillmycheque account are now sent through your own email sender (a Google Apps Script web app) instead of the default sender.',
  'mail.senderChanged.ok': 'If you set this up, there is nothing else to do.',
  'mail.senderChanged.notYou': 'If this wasn\'t you, reply to this email straight away to let the admin know. The admin can switch your account back to the default sender.'
};

// Languages the relay accepts besides English (the server leaves `lang` out
// for English). Any other code is refused with bad_request, and the server
// then sends the email again in English.
var MAIL_LANGS = { ar: true };

/**
 * Fixed email templates. `keys` lists the data each template needs (all
 * required, nothing else allowed); `priority` templates are still sent when
 * the daily quota is down to the reserve. `build` returns the subject and
 * the content blocks; subjects never contain request data. `L(key, params)`
 * gives the text in the recipient's language.
 */
var TEMPLATES = {
  signin_code: {
    keys: ['code'],
    priority: false,
    build: function (d, appUrl, L) {
      return {
        subject: L('mail.signin.subject'),
        blocks: [
          { text: L('mail.signin.intro') },
          { code: d.code },
          { text: L('mail.expires') },
          { muted: L('mail.signin.ignore') }
        ]
      };
    }
  },
  setup_code: {
    keys: ['code'],
    priority: false,
    build: function (d, appUrl, L) {
      return {
        subject: L('mail.setup.subject'),
        blocks: [
          { text: L('mail.setup.intro') },
          { code: d.code },
          { text: L('mail.expires') },
          { muted: L('mail.codeIgnore') }
        ]
      };
    }
  },
  reset_code: {
    keys: ['code'],
    priority: false,
    build: function (d, appUrl, L) {
      return {
        subject: L('mail.reset.subject'),
        blocks: [
          { text: L('mail.reset.intro') },
          { code: d.code },
          { text: L('mail.expires') },
          { muted: L('mail.codeIgnore') }
        ]
      };
    }
  },
  pwchange_code: {
    keys: ['code'],
    priority: false,
    build: function (d, appUrl, L) {
      return {
        subject: L('mail.pwchange.subject'),
        blocks: [
          { text: L('mail.pwchange.intro') },
          { code: d.code },
          { text: L('mail.expires') },
          { muted: L('mail.pwchange.ignore') }
        ]
      };
    }
  },
  password_changed: {
    keys: [],
    priority: true,
    build: function (d, appUrl, L) {
      return {
        subject: L('mail.pwChanged.subject'),
        blocks: [
          { text: L('mail.pwChanged.text') },
          { text: L('mail.pwChanged.ok') },
          { muted: L('mail.pwChanged.notYou') }
        ]
      };
    }
  },
  account_locked: {
    keys: [],
    priority: true,
    build: function (d, appUrl, L) {
      return {
        subject: L('mail.locked.subject'),
        blocks: [
          { text: L('mail.locked.text') },
          { text: L('mail.locked.ok') },
          { muted: L('mail.locked.notYou') }
        ]
      };
    }
  },
  approved: {
    // No name: it would be text chosen by whoever asked for access.
    keys: [],
    priority: false,
    build: function (d, appUrl, L) {
      return {
        subject: L('mail.approved.subject'),
        blocks: [
          { text: L('mail.hello') },
          { text: L('mail.approved.text') },
          { link: { label: L('mail.setupLink'), url: appUrl + '/setup' } }
        ]
      };
    }
  },
  invited: {
    keys: ['name'],
    priority: false,
    build: function (d, appUrl, L) {
      return {
        subject: L('mail.invited.subject'),
        blocks: [
          { text: d.name ? L('mail.helloName', { name: d.name }) : L('mail.hello') },
          { text: L('mail.invited.text') },
          { link: { label: L('mail.setupLink'), url: appUrl + '/setup' } }
        ]
      };
    }
  },
  support_change: {
    keys: ['templateName', 'note'],
    priority: false,
    build: function (d, appUrl, L) {
      var blocks = [{ text: L('mail.support.text', { templateName: d.templateName }) }];
      if (d.note) blocks.push({ text: L('mail.support.note', { note: d.note }) });
      blocks.push({ text: L('mail.support.test') });
      blocks.push({ link: { label: L('mail.openApp'), url: appUrl + '/app' } });
      return { subject: L('mail.support.subject'), blocks: blocks };
    }
  },
  email_changed: {
    keys: [],
    priority: true,
    build: function (d, appUrl, L) {
      return {
        subject: L('mail.emailChanged.subject'),
        blocks: [
          { text: L('mail.emailChanged.text') },
          { muted: L('mail.emailChanged.notYou') }
        ]
      };
    }
  },
  account_deleted: {
    keys: [],
    priority: true,
    build: function (d, appUrl, L) {
      return {
        subject: L('mail.deleted.subject'),
        blocks: [
          { text: L('mail.deleted.text') },
          { text: L('mail.deleted.photos') }
        ]
      };
    }
  },
  admin_digest: {
    keys: ['count', 'newCount'],
    priority: true,
    build: function (d, appUrl, L) {
      return {
        subject: L('mail.digest.subject'),
        blocks: [
          { text: L('mail.digest.text', { count: d.count, newCount: d.newCount }) },
          { link: { label: L('mail.digest.link'), url: appUrl + '/admin' } }
        ]
      };
    }
  },
  cheque_due_soon: {
    keys: ['days', 'chequeDate', 'beneficiary', 'amount', 'chequeNo', 'place'],
    priority: false,
    build: function (d, appUrl, L) {
      return {
        subject: L('mail.chequeSoon.subject'),
        blocks: chequeBlocks(d, appUrl, L, L('mail.chequeSoon.text', { count: d.days, chequeDate: d.chequeDate }), false)
      };
    }
  },
  cheque_due_tomorrow: {
    keys: ['chequeDate', 'beneficiary', 'amount', 'chequeNo', 'place'],
    priority: false,
    build: function (d, appUrl, L) {
      return {
        subject: L('mail.chequeTomorrow.subject'),
        blocks: chequeBlocks(d, appUrl, L, L('mail.chequeTomorrow.text', { chequeDate: d.chequeDate }), true)
      };
    }
  },
  sender_test: {
    // Sent while a user sets up their own email sender (SPEC 10.5).
    keys: ['code'],
    priority: false,
    build: function (d, appUrl, L) {
      return {
        subject: L('mail.senderTest.subject'),
        blocks: [
          { text: L('mail.senderTest.intro') },
          { code: d.code },
          { text: L('mail.senderTest.expires') },
          { muted: L('mail.senderTest.ignore') }
        ]
      };
    }
  },
  sender_changed: {
    // Sent by the default relay when an own email sender is turned on
    // (SPEC 9.12), so the change cannot go unnoticed.
    keys: [],
    priority: true,
    build: function (d, appUrl, L) {
      return {
        subject: L('mail.senderChanged.subject'),
        blocks: [
          { text: L('mail.senderChanged.text') },
          { text: L('mail.senderChanged.ok') },
          { muted: L('mail.senderChanged.notYou') }
        ]
      };
    }
  }
};

/**
 * The blocks of a cheque reminder: the lead text, the cheque's details, the
 * funds reminder, the link to the records and why the email was sent. The
 * link goes to the user's app or to the admin's workspace, from APP_URL only.
 * The last reminder (`last`) already asks for the funds in its lead text and
 * says it is the last one.
 */
function chequeBlocks(d, appUrl, L, lead, last) {
  var blocks = [{ text: L('mail.hello') }, { text: lead },
    { text: L('mail.cheque.beneficiary', { beneficiary: d.beneficiary }) },
    { text: L('mail.cheque.amount', { amount: d.amount }) }];
  if (d.chequeNo) blocks.push({ text: L('mail.cheque.number', { chequeNo: d.chequeNo }) });
  if (!last) blocks.push({ text: L('mail.cheque.funds') });
  blocks.push({ link: { label: L('mail.cheque.open'), url: appUrl + (d.place === 'ws' ? '/admin/workspace#cheques' : '/app#cheques') } });
  blocks.push({ muted: L(last ? 'mail.cheque.whyLast' : 'mail.cheque.why') });
  return blocks;
}

/**
 * Plural form of a count: English one/other, Arabic the six CLDR forms.
 * @param {string} lang
 * @param {number} n
 * @returns {string}
 */
function pluralOf(lang, n) {
  if (lang.indexOf('ar') !== 0) return n === 1 ? 'one' : 'other';
  if (n === 0) return 'zero';
  if (n === 1) return 'one';
  if (n === 2) return 'two';
  var m = n % 100;
  if (m >= 3 && m <= 10) return 'few';
  if (m >= 11 && m <= 99) return 'many';
  return 'other';
}

/**
 * Returns the text lookup for a language. Placeholders `{name}` are filled
 * with the given values as plain text in one pass (a value is never read as
 * a placeholder); `count` picks the plural form. Missing text falls back to
 * English.
 * @param {string} lang
 * @returns {(key: string, params?: object) => string}
 */
function mailText(lang) {
  var table = lang !== 'en' && typeof MAIL_TEXT !== 'undefined' && hasOwn(MAIL_TEXT, lang) ? MAIL_TEXT[lang] : {};
  function pick(tbl, key, params, tblLang) {
    if (params && typeof params.count === 'number' && hasOwn(MAIL_EN, key + '#other')) {
      var form = key + '#' + pluralOf(tblLang, params.count);
      if (hasOwn(tbl, form) && typeof tbl[form] === 'string') return tbl[form];
      if (hasOwn(tbl, key + '#other') && typeof tbl[key + '#other'] === 'string') return tbl[key + '#other'];
      return null;
    }
    return hasOwn(tbl, key) && typeof tbl[key] === 'string' ? tbl[key] : null;
  }
  return function (key, params) {
    var raw = pick(table, key, params, lang);
    if (raw === null) raw = pick(MAIL_EN, key, params, 'en');
    if (raw === null) raw = '';
    return raw.replace(/\{([A-Za-z]+)\}/g, function (all, name) {
      return params && hasOwn(params, name) ? String(params[name]) : all;
    });
  };
}

function hasOwn(obj, key) {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

/**
 * Escapes text for HTML element content and attribute values.
 * @param {*} value
 * @returns {string}
 */
function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Compares two strings in constant time for strings of the expected length:
 * every character is visited and differences are accumulated.
 * @param {string} expected
 * @param {string} given
 * @returns {boolean}
 */
function constantTimeEqual(expected, given) {
  if (typeof expected !== 'string' || typeof given !== 'string') return false;
  var diff = expected.length ^ given.length;
  for (var i = 0; i < expected.length; i++) {
    var g = i < given.length ? given.charCodeAt(i) : 0;
    diff |= expected.charCodeAt(i) ^ g;
  }
  return diff === 0;
}

/**
 * Converts Apps Script bytes (signed, -128..127) to lower-case hex.
 * @param {number[]} bytes
 * @returns {string}
 */
function bytesToHex(bytes) {
  var out = '';
  for (var i = 0; i < bytes.length; i++) {
    var b = bytes[i] & 0xff;
    out += (b < 16 ? '0' : '') + b.toString(16);
  }
  return out;
}

function isPlainText(value, max) {
  return typeof value === 'string' && Array.from(value).length <= max && !CONTROL_RE.test(value) &&
    !LONE_SURROGATE_RE.test(value) && !MARK_RUN_RE.test(value);
}

function isCount(value) {
  return typeof value === 'number' && Math.floor(value) === value && value >= 0 && value <= 1000;
}

var VALUE_RULES = {
  code: function (v) { return typeof v === 'string' && /^\d{6}$/.test(v); },
  name: function (v) { return isPlainText(v, 60); },
  note: function (v) { return isPlainText(v, 200); },
  templateName: function (v) { return isPlainText(v, 60); },
  count: isCount,
  newCount: isCount,
  days: function (v) { return typeof v === 'number' && Math.floor(v) === v && v >= 2 && v <= 10; },
  chequeDate: function (v) { return typeof v === 'string' && /^\d{2}-\d{2}-\d{4}$/.test(v); },
  beneficiary: function (v) { return isPlainText(v, 200); },
  amount: function (v) { return typeof v === 'string' && /^\d{1,3}(,\d{3}){0,3}\.\d{2}$/.test(v); },
  chequeNo: function (v) { return typeof v === 'string' && /^[A-Za-z0-9-]{0,20}$/.test(v); },
  place: function (v) { return v === 'app' || v === 'ws'; }
};

/**
 * Checks the data of a template: exactly the allowed keys, each value valid.
 * @param {string} template
 * @param {*} data
 * @returns {boolean}
 */
function validateData(template, data) {
  if (typeof template !== 'string' || !hasOwn(TEMPLATES, template)) return false;
  if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
  var allowed = TEMPLATES[template].keys;
  var keys = Object.keys(data);
  if (keys.length !== allowed.length) return false;
  for (var i = 0; i < keys.length; i++) {
    if (allowed.indexOf(keys[i]) === -1) return false;
    if (!VALUE_RULES[keys[i]](data[keys[i]])) return false;
  }
  return true;
}

/**
 * Builds the email of a template. Every value from the request is
 * HTML-escaped in the HTML part; links come only from `appUrl`.
 * @param {string} template
 * @param {object} data validated data
 * @param {string} appUrl origin without a trailing slash
 * @param {string} [lang] recipient's language (default English)
 * @returns {{ subject: string, body: string, htmlBody: string }}
 */
function buildEmail(template, data, appUrl, lang) {
  var language = typeof lang === 'string' && hasOwn(MAIL_LANGS, lang) ? lang : 'en';
  // Arabic reads right to left; codes and links stay left to right.
  var rtl = language.indexOf('ar') === 0;
  var content = TEMPLATES[template].build(data, appUrl, mailText(language));
  var text = [];
  var html = [];
  var p = 'margin:0 0 14px;font-size:15px;line-height:1.5;color:#1d2430;';
  for (var i = 0; i < content.blocks.length; i++) {
    var block = content.blocks[i];
    if (block.code !== undefined) {
      text.push(block.code);
      html.push('<p' + (rtl ? ' dir="ltr"' : '') + ' style="margin:0 0 14px;font-size:28px;font-weight:bold;letter-spacing:6px;color:#0b5cad;">'
        + escapeHtml(block.code) + '</p>');
    } else if (block.link) {
      text.push(block.link.label + ': ' + block.link.url);
      html.push('<p style="' + p + '"><a href="' + escapeHtml(block.link.url)
        + '" style="display:inline-block;padding:10px 18px;background:#0b5cad;color:#ffffff;text-decoration:none;border-radius:8px;">'
        + escapeHtml(block.link.label) + '</a></p>');
    } else if (block.muted !== undefined) {
      text.push(block.muted);
      html.push('<p style="margin:0 0 14px;font-size:13px;line-height:1.5;color:#5b6472;">' + escapeHtml(block.muted) + '</p>');
    } else {
      text.push(block.text);
      html.push('<p style="' + p + '">' + escapeHtml(block.text) + '</p>');
    }
  }
  text.push('--');
  text.push(FOOTER);
  var htmlBody = '<div' + (rtl ? ' dir="rtl" lang="' + language + '"' : '')
    + ' style="font-family:Segoe UI,Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;'
    + 'background:#ffffff;border:1px solid #d8dce2;border-radius:10px;' + (rtl ? 'text-align:right;' : '') + '">'
    + html.join('')
    + '<p style="margin:24px 0 0;padding-top:12px;border-top:1px solid #d8dce2;font-size:12px;color:#5b6472;">'
    + escapeHtml(FOOTER) + '</p></div>';
  return { subject: content.subject, body: text.join('\n\n'), htmlBody: htmlBody };
}

function decodePayload(p) {
  var padded = p;
  while (padded.length % 4 !== 0) padded += '=';
  var bytes = Utilities.base64DecodeWebSafe(padded);
  return JSON.parse(Utilities.newBlob(bytes).getDataAsString('UTF-8'));
}

function readAppUrl(props) {
  var url = FIXED_APP_URL !== null ? FIXED_APP_URL : props.getProperty('APP_URL');
  if (typeof url !== 'string') return null;
  url = url.replace(/\/+$/, '');
  return APP_URL_RE.test(url) ? url : null;
}

/**
 * Checks and serves one relay request. Never echoes any part of the input.
 * @param {string} contents raw request body
 * @returns {object} reply object
 */
function handleRequest(contents) {
  var props = PropertiesService.getScriptProperties();
  var secret = props.getProperty('RELAY_SECRET');
  // Same rule as the server: 32 to 512 printable ASCII characters, so both
  // sides hash the same bytes and a short value is never accepted.
  if (typeof secret !== 'string' || !RELAY_SECRET_RE.test(secret)) return { ok: false, error: 'not_configured' };
  if (typeof contents !== 'string' || contents.length === 0 || contents.length > MAX_BODY) {
    return { ok: false, error: 'bad_request' };
  }
  var outer = JSON.parse(contents);
  if (!outer || typeof outer !== 'object' || typeof outer.p !== 'string' || typeof outer.s !== 'string') {
    return { ok: false, error: 'bad_request' };
  }
  if (!PAYLOAD_RE.test(outer.p) || !SIGNATURE_RE.test(outer.s)) return { ok: false, error: 'auth' };

  // 1. Signature, compared over every character.
  var expected = bytesToHex(Utilities.computeHmacSha256Signature(outer.p, secret));
  if (!constantTimeEqual(expected, outer.s)) return { ok: false, error: 'auth' };

  var payload = decodePayload(outer.p);
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return { ok: false, error: 'bad_request' };
  var keys = Object.keys(payload);
  for (var i = 0; i < keys.length; i++) {
    if (!hasOwn(PAYLOAD_KEYS, keys[i])) return { ok: false, error: 'bad_request' };
  }
  if (payload.v !== RELAY_VERSION) return { ok: false, error: 'bad_request' };

  // 2. Time window.
  if (typeof payload.ts !== 'number' || !isFinite(payload.ts) || Math.abs(Date.now() - payload.ts) > MAX_SKEW_MS) {
    return { ok: false, error: 'expired' };
  }
  if (typeof payload.nonce !== 'string' || !NONCE_RE.test(payload.nonce)) return { ok: false, error: 'bad_request' };
  if (payload.action !== 'send' && payload.action !== 'quota') return { ok: false, error: 'bad_request' };

  var appUrl = null;
  if (payload.action === 'send') {
    // 4 and 5. Fixed template, single recipient, strict data.
    if (typeof payload.template !== 'string' || !hasOwn(TEMPLATES, payload.template)) {
      return { ok: false, error: 'bad_template' };
    }
    if (typeof payload.to !== 'string' || payload.to.length > 254 || !EMAIL_RE.test(payload.to)) {
      return { ok: false, error: 'bad_recipient' };
    }
    // A user's own relay sends only to its account's address.
    if (FIXED_TO !== null && payload.to.toLowerCase() !== String(FIXED_TO).toLowerCase()) {
      return { ok: false, error: 'bad_recipient' };
    }
    if (!validateData(payload.template, payload.data)) return { ok: false, error: 'bad_data' };
    if (payload.lang !== undefined && (typeof payload.lang !== 'string' || !hasOwn(MAIL_LANGS, payload.lang))) {
      return { ok: false, error: 'bad_request' };
    }
    appUrl = readAppUrl(props);
    if (!appUrl) return { ok: false, error: 'not_configured' };
  } else if (payload.template !== undefined || payload.to !== undefined || payload.data !== undefined ||
    payload.lang !== undefined) {
    return { ok: false, error: 'bad_request' };
  }

  // The lock makes the nonce check, the quota check and the send atomic.
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(LOCK_WAIT_MS)) return { ok: false, error: 'busy' };
  try {
    // 3. Replay protection.
    var cache = CacheService.getScriptCache();
    var nonceKey = 'n:' + payload.nonce;
    if (cache.get(nonceKey) !== null) return { ok: false, error: 'replay' };
    cache.put(nonceKey, '1', NONCE_TTL_S);

    var remaining = MailApp.getRemainingDailyQuota();
    if (payload.action === 'quota') return { ok: true, remaining: remaining };

    // 6. Keep a reserve for security notices and the admin digest.
    var def = TEMPLATES[payload.template];
    if (remaining <= 0 || (!def.priority && remaining <= QUOTA_RESERVE)) return { ok: false, error: 'quota' };

    // 7. Send the fixed email.
    var mail = buildEmail(payload.template, payload.data, appUrl, payload.lang);
    MailApp.sendEmail({
      to: payload.to,
      subject: mail.subject,
      body: mail.body,
      htmlBody: mail.htmlBody,
      name: 'fillmycheque'
    });
    return { ok: true, remaining: remaining - 1 };
  } finally {
    lock.releaseLock();
  }
}

function jsonOutput(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/**
 * Web app entry point for the server's signed requests.
 * @param {{ postData?: { contents?: string } }} e
 */
function doPost(e) {
  try {
    var contents = e && e.postData ? e.postData.contents : '';
    return jsonOutput(handleRequest(contents));
  } catch (err) {
    // Never echo the input or the error text.
    return jsonOutput({ ok: false, error: 'bad_request' });
  }
}

/** GET requests reveal nothing. */
function doGet() {
  return jsonOutput({ ok: false });
}
