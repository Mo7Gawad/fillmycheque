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
 */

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

var PAYLOAD_KEYS = { v: true, ts: true, nonce: true, action: true, template: true, to: true, data: true };

var CODE_IGNORE = 'If you did not ask for this code, you can ignore this email; someone may have typed your email by mistake.';

/**
 * Fixed email templates. `keys` lists the data each template needs (all
 * required, nothing else allowed); `priority` templates are still sent when
 * the daily quota is down to the reserve. `build` returns the subject and
 * the content blocks; subjects never contain request data.
 */
var TEMPLATES = {
  signin_code: {
    keys: ['code'],
    priority: false,
    build: function (d) {
      return {
        subject: 'Your fillmycheque sign-in code',
        blocks: [
          { text: 'Your sign-in code is:' },
          { code: d.code },
          { text: 'It expires in 5 minutes.' },
          { muted: 'If you did not try to sign in, you can ignore this email; someone may have typed your email by mistake.' }
        ]
      };
    }
  },
  setup_code: {
    keys: ['code'],
    priority: false,
    build: function (d) {
      return {
        subject: 'Your fillmycheque set-up code',
        blocks: [
          { text: 'Use this code to set up your password:' },
          { code: d.code },
          { text: 'It expires in 5 minutes.' },
          { muted: CODE_IGNORE }
        ]
      };
    }
  },
  reset_code: {
    keys: ['code'],
    priority: false,
    build: function (d) {
      return {
        subject: 'Your fillmycheque password reset code',
        blocks: [
          { text: 'Use this code to reset your password:' },
          { code: d.code },
          { text: 'It expires in 5 minutes.' },
          { muted: CODE_IGNORE }
        ]
      };
    }
  },
  pwchange_code: {
    keys: ['code'],
    priority: false,
    build: function (d) {
      return {
        subject: 'Confirm your fillmycheque password change',
        blocks: [
          { text: 'Use this code to confirm your new password:' },
          { code: d.code },
          { text: 'It expires in 5 minutes.' },
          { muted: 'If you did not ask to change your password, do not share this code. Change your password and reply to this email to let the admin know.' }
        ]
      };
    }
  },
  password_changed: {
    keys: [],
    priority: true,
    build: function () {
      return {
        subject: 'Your fillmycheque password was changed',
        blocks: [
          { text: 'The password of your fillmycheque account was just changed.' },
          { text: 'If this was you, there is nothing else to do.' },
          { muted: 'If this wasn\'t you, contact the admin by replying to this email.' }
        ]
      };
    }
  },
  account_locked: {
    keys: [],
    priority: true,
    build: function () {
      return {
        subject: 'Sign-in to your fillmycheque account was paused',
        blocks: [
          { text: 'There were several wrong password attempts on your fillmycheque account, so signing in is paused for a while.' },
          { text: 'If this was you, wait a little and try again.' },
          { muted: 'If this wasn\'t you, change your password once you can sign in again, and reply to this email to let the admin know.' }
        ]
      };
    }
  },
  approved: {
    // No name: it would be text chosen by whoever asked for access.
    keys: [],
    priority: false,
    build: function (d, appUrl) {
      return {
        subject: 'Your fillmycheque access was approved',
        blocks: [
          { text: greeting('') },
          { text: 'Your request to use fillmycheque was approved. Set up your password to start:' },
          { link: { label: 'Set up my password', url: appUrl + '/setup' } }
        ]
      };
    }
  },
  invited: {
    keys: ['name'],
    priority: false,
    build: function (d, appUrl) {
      return {
        subject: 'You are invited to fillmycheque',
        blocks: [
          { text: greeting(d.name) },
          { text: 'You are invited to use fillmycheque to fill in your own cheques. Set up your password to start:' },
          { link: { label: 'Set up my password', url: appUrl + '/setup' } }
        ]
      };
    }
  },
  support_change: {
    keys: ['templateName', 'note'],
    priority: false,
    build: function (d, appUrl) {
      var blocks = [
        { text: 'The admin changed or added a cheque template in your account: "' + d.templateName + '".' }
      ];
      if (d.note) blocks.push({ text: 'Note from the admin: ' + d.note });
      blocks.push({ text: 'Please test it on plain paper first before printing on a real cheque. You can undo the change from the template list for 30 days.' });
      blocks.push({ link: { label: 'Open fillmycheque', url: appUrl + '/app' } });
      return { subject: 'A template in your fillmycheque account was updated', blocks: blocks };
    }
  },
  email_changed: {
    keys: [],
    priority: true,
    build: function () {
      return {
        subject: 'Your fillmycheque email address was changed',
        blocks: [
          { text: 'The email address of your fillmycheque account was changed. Sign in with the new address from now on.' },
          { muted: 'If you did not expect this, reply to this email to contact the admin.' }
        ]
      };
    }
  },
  account_deleted: {
    keys: [],
    priority: true,
    build: function () {
      return {
        subject: 'Your fillmycheque account was deleted',
        blocks: [
          { text: 'Your fillmycheque account and everything stored in it were deleted.' },
          { text: 'Cheque photos kept only on your devices stay there until you clear them in your browser.' }
        ]
      };
    }
  },
  admin_digest: {
    keys: ['count', 'newCount'],
    priority: true,
    build: function (d, appUrl) {
      var waiting = d.count === 1 ? '1 access request is waiting' : d.count + ' access requests are waiting';
      return {
        subject: 'fillmycheque: access requests waiting',
        blocks: [
          { text: waiting + ' for your review (' + d.newCount + ' new since the last summary).' },
          { link: { label: 'Open the admin page', url: appUrl + '/admin' } }
        ]
      };
    }
  }
};

function greeting(name) {
  return name ? 'Hello ' + name + ',' : 'Hello,';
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
  newCount: isCount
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
 * @returns {{ subject: string, body: string, htmlBody: string }}
 */
function buildEmail(template, data, appUrl) {
  var content = TEMPLATES[template].build(data, appUrl);
  var text = [];
  var html = [];
  var p = 'margin:0 0 14px;font-size:15px;line-height:1.5;color:#1d2430;';
  for (var i = 0; i < content.blocks.length; i++) {
    var block = content.blocks[i];
    if (block.code !== undefined) {
      text.push(block.code);
      html.push('<p style="margin:0 0 14px;font-size:28px;font-weight:bold;letter-spacing:6px;color:#0b5cad;">'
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
  var htmlBody = '<div style="font-family:Segoe UI,Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;'
    + 'background:#ffffff;border:1px solid #d8dce2;border-radius:10px;">'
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
  var url = props.getProperty('APP_URL');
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
    if (!validateData(payload.template, payload.data)) return { ok: false, error: 'bad_data' };
    appUrl = readAppUrl(props);
    if (!appUrl) return { ok: false, error: 'not_configured' };
  } else if (payload.template !== undefined || payload.to !== undefined || payload.data !== undefined) {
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
    var mail = buildEmail(payload.template, payload.data, appUrl);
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
