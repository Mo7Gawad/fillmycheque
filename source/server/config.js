/*
 * fillmycheque - configuration from environment variables
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { randomBytes } from 'node:crypto';
import { decodeKey, generateKey, isKeyId, parsePreviousKey } from './crypto/keys.js';

export const KEY_VARS = Object.freeze(['DATA_KEY', 'SESSION_KEY', 'OTP_KEY', 'INDEX_KEY', 'PASSWORD_PEPPER']);
const DEFAULT_SCRYPT_N = 32768;
const MIN_PRODUCTION_SCRYPT_N = 16384;
const EMAIL_RE = /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[^\s@<>(),;:"]{2,}$/;
// Printable ASCII without spaces, so the relay hashes exactly the same bytes.
const RELAY_SECRET_RE = /^[!-~]{32,512}$/;

const PRODUCTION_COOKIES = Object.freeze({
  session: '__Host-fmc_s',
  flow: '__Host-fmc_f',
  admin: '__Host-fmc_a',
  adminStep: '__Host-fmc_a1'
});
const DEV_COOKIES = Object.freeze({
  session: 'fmc_s',
  flow: 'fmc_f',
  admin: 'fmc_a',
  adminStep: 'fmc_a1'
});

function str(env, name) {
  const value = env[name];
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}

function parseOrigin(text, allowHttp) {
  if (!text) return null;
  try {
    const url = new URL(text);
    const httpOk = allowHttp && url.protocol === 'http:';
    if (url.protocol !== 'https:' && !httpOk) return null;
    if (url.username || url.password || url.search || url.hash) return null;
    if (url.pathname !== '/' && url.pathname !== '') return null;
    return url.origin;
  } catch {
    return null;
  }
}

function positiveInt(text, fallback, max) {
  if (text === null) return fallback;
  if (!/^\d{1,6}$/.test(text)) return null;
  const n = Number(text);
  return n >= 1 && n <= max ? n : null;
}

function isPowerOfTwo(n) {
  return Number.isInteger(n) && n > 1 && (n & (n - 1)) === 0;
}

/**
 * The 32-byte values a secret could be another encoding of: standard
 * base64 (with or without padding), base64url and hex. Used to refuse a
 * relay or cron secret that is one of the keys written differently.
 * @param {string} text
 * @returns {string[]} hex of each 32-byte decoding
 */
function keyByteForms(text) {
  const forms = new Set();
  const add = (buf) => {
    if (buf && buf.length === 32) forms.add(buf.toString('hex'));
  };
  add(decodeKey(text));
  if (/^[A-Za-z0-9+/_-]{43}={0,1}$/.test(text)) {
    add(Buffer.from(text.replace(/=+$/, '').replace(/-/g, '+').replace(/_/g, '/'), 'base64'));
  }
  if (/^[0-9a-fA-F]{64}$/.test(text)) add(Buffer.from(text, 'hex'));
  return [...forms];
}

function httpsUrl(text) {
  try {
    return new URL(text).protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Reads and validates the configuration.
 *
 * On Vercel (VERCEL === '1') no key is ever created: any missing or invalid
 * variable is reported by name in `error` and the app answers 503 for every
 * route. In development (`dev: true`, never on Vercel) missing keys are
 * created at random and listed in `devSecrets` so the dev server can show
 * or keep them. Error lists contain variable names only, never values.
 *
 * @param {Record<string, string|undefined>} env usually process.env
 * @param {{ dev?: boolean, port?: number, scryptN?: number }} [options]
 * @returns {Readonly<object>} frozen configuration
 */
export function loadConfig(env, options = {}) {
  const isProduction = env.VERCEL === '1';
  const dev = Boolean(options.dev) && !isProduction;
  const port = options.port || 3000;
  const errors = [];
  const devSecrets = {};

  const keys = {};
  for (const name of KEY_VARS) {
    const raw = str(env, name);
    if (raw === null && dev) {
      const key = generateKey();
      keys[name] = key;
      devSecrets[name] = key.toString('base64');
      continue;
    }
    const key = decodeKey(raw);
    if (!key) errors.push(name);
    else keys[name] = key;
  }
  // The five keys must be independent: a duplicate would weaken every layer.
  const seen = new Set();
  for (const name of KEY_VARS) {
    if (!keys[name]) continue;
    const hex = keys[name].toString('hex');
    if (seen.has(hex)) errors.push(name);
    else seen.add(hex);
  }

  let dataKeyId = str(env, 'DATA_KEY_ID');
  if (dataKeyId === null && dev) {
    dataKeyId = 'dev1';
    devSecrets.DATA_KEY_ID = dataKeyId;
  }
  if (!isKeyId(dataKeyId)) errors.push('DATA_KEY_ID');

  let dataKeyPrevious = null;
  const prevRaw = str(env, 'DATA_KEY_PREVIOUS');
  if (prevRaw !== null) {
    dataKeyPrevious = parsePreviousKey(prevRaw);
    const clash = dataKeyPrevious && (dataKeyPrevious.id === dataKeyId ||
      (keys.DATA_KEY && dataKeyPrevious.key.equals(keys.DATA_KEY)));
    if (!dataKeyPrevious || clash) {
      errors.push('DATA_KEY_PREVIOUS');
      dataKeyPrevious = null;
    }
  }

  let appOrigin = str(env, 'APP_ORIGIN');
  if (appOrigin === null && dev) appOrigin = 'http://localhost:' + port;
  appOrigin = parseOrigin(appOrigin, !isProduction);
  if (!appOrigin) errors.push('APP_ORIGIN');

  let adminEmail = str(env, 'ADMIN_EMAIL');
  if (adminEmail === null && dev) adminEmail = 'admin@example.test';
  adminEmail = adminEmail ? adminEmail.normalize('NFC').toLowerCase() : null;
  if (!adminEmail || adminEmail.length > 254 || !EMAIL_RE.test(adminEmail)) errors.push('ADMIN_EMAIL');

  // A short setup token is treated as absent so setup stays closed.
  let adminSetupToken = str(env, 'ADMIN_SETUP_TOKEN');
  if (adminSetupToken !== null && adminSetupToken.length < 32) adminSetupToken = null;
  if (adminSetupToken === null && dev && str(env, 'ADMIN_SETUP_TOKEN') === null) {
    adminSetupToken = randomBytes(24).toString('base64url');
    devSecrets.ADMIN_SETUP_TOKEN = adminSetupToken;
  }

  let cronSecret = str(env, 'CRON_SECRET');
  if (cronSecret === null && dev) {
    cronSecret = randomBytes(24).toString('base64url');
    devSecrets.CRON_SECRET = cronSecret;
  }
  if (!cronSecret || cronSecret.length < 16) errors.push('CRON_SECRET');

  const mailRelayUrl = str(env, 'MAIL_RELAY_URL');
  const mailRelaySecret = str(env, 'MAIL_RELAY_SECRET');
  if (!dev) {
    if (!httpsUrl(mailRelayUrl)) errors.push('MAIL_RELAY_URL');
    if (!mailRelaySecret || !RELAY_SECRET_RE.test(mailRelaySecret)) errors.push('MAIL_RELAY_SECRET');
    if (!str(env, 'BLOB_READ_WRITE_TOKEN') && !str(env, 'BLOB_STORE_ID')) errors.push('BLOB_READ_WRITE_TOKEN');
  }

  // The relay and cron secrets live outside the function as well (Apps
  // Script properties, the cron request header), so neither may equal one
  // of the five keys or each other, as text or as decoded bytes in any of
  // the usual encodings (base64, base64url, hex).
  const outside = [['MAIL_RELAY_SECRET', mailRelaySecret], ['CRON_SECRET', cronSecret]];
  const keyValues = new Set();
  for (const name of KEY_VARS) {
    const raw = str(env, name);
    if (raw !== null) keyValues.add(raw);
    if (keys[name]) keyValues.add('hex:' + keys[name].toString('hex'));
  }
  for (const [name, value] of outside) {
    if (!value) continue;
    if (keyValues.has(value) || keyByteForms(value).some((hex) => keyValues.has('hex:' + hex))) errors.push(name);
  }
  if (mailRelaySecret && cronSecret) {
    const relayForms = new Set(keyByteForms(mailRelaySecret));
    if (mailRelaySecret === cronSecret || keyByteForms(cronSecret).some((hex) => relayForms.has(hex))) {
      errors.push('CRON_SECRET');
    }
  }

  // Production keys are for the production deployment only: a preview or
  // development deployment on Vercel refuses to start with them unless
  // ALLOW_NON_PRODUCTION=1 is set on purpose (for example with its own keys
  // and its own Blob store).
  const vercelEnv = str(env, 'VERCEL_ENV');
  if (isProduction && vercelEnv !== null && vercelEnv !== 'production' && str(env, 'ALLOW_NON_PRODUCTION') !== '1') {
    errors.push('VERCEL_ENV');
  }

  const maxUsers = positiveInt(str(env, 'MAX_USERS'), 50, 100000);
  if (maxUsers === null) errors.push('MAX_USERS');
  const gmailDailyLimit = positiveInt(str(env, 'GMAIL_DAILY_LIMIT'), 100, 100000);
  if (gmailDailyLimit === null) errors.push('GMAIL_DAILY_LIMIT');

  // A lower scrypt cost is allowed only off Vercel (tests); production keeps
  // the full cost and never goes below the documented minimum.
  let scryptN = DEFAULT_SCRYPT_N;
  if (!isProduction && options.scryptN !== undefined &&
      isPowerOfTwo(options.scryptN) && options.scryptN >= 1024) {
    scryptN = options.scryptN;
  }
  if (isProduction && scryptN < MIN_PRODUCTION_SCRYPT_N) scryptN = MIN_PRODUCTION_SCRYPT_N;

  const cookieSecure = !dev;
  const uniqueErrors = [...new Set(errors)];

  return Object.freeze({
    isProduction,
    dev,
    port,
    error: uniqueErrors.length ? Object.freeze(uniqueErrors) : null,
    appOrigin,
    adminEmail,
    adminSetupToken,
    cronSecret,
    mailRelayUrl,
    mailRelaySecret,
    maxUsers: maxUsers || 50,
    gmailDailyLimit: gmailDailyLimit || 100,
    scryptN,
    cookieSecure,
    cookieNames: cookieSecure ? PRODUCTION_COOKIES : DEV_COOKIES,
    keys: Object.freeze({
      dataKey: keys.DATA_KEY || null,
      dataKeyId,
      dataKeyPrevious,
      sessionKey: keys.SESSION_KEY || null,
      otpKey: keys.OTP_KEY || null,
      indexKey: keys.INDEX_KEY || null,
      passwordPepper: keys.PASSWORD_PEPPER || null
    }),
    devSecrets: Object.freeze(devSecrets)
  });
}
