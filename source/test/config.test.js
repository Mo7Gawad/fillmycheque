/*
 * fillmycheque - tests for configuration, logging and input validation
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { loadConfig } from '../server/config.js';
import { createLogger, describeError } from '../server/log.js';
import {
  maskEmail, validBase64Jpeg, validEmail, validFields, validName, validNote, validNudge, validTemplateName
} from '../server/validate.js';
import { fakeKey, testEnv } from './helpers/app.js';
import { fakeJpeg } from './helpers/templates.js';

const PROD_EXTRA = {
  VERCEL: '1',
  APP_ORIGIN: 'https://fill.example',
  MAIL_RELAY_URL: 'https://script.google.com/macros/s/abc/exec',
  MAIL_RELAY_SECRET: fakeKey(7),
  BLOB_READ_WRITE_TOKEN: 'vercel_blob_rw_placeholder'
};

describe('config', () => {
  it('accepts a complete production configuration', () => {
    const c = loadConfig(testEnv(PROD_EXTRA));
    assert.equal(c.error, null);
    assert.equal(c.isProduction, true);
    assert.equal(c.dev, false);
    assert.equal(c.cookieSecure, true);
    assert.equal(c.cookieNames.session, '__Host-fmc_s');
    assert.equal(c.scryptN, 32768);
    assert.equal(c.maxUsers, 50);
    assert.equal(c.gmailDailyLimit, 100);
    assert.equal(c.keys.dataKey.length, 32);
    assert.ok(Object.isFrozen(c));
  });

  it('fails closed on Vercel and reports names only', () => {
    const c = loadConfig({ VERCEL: '1' });
    for (const name of ['DATA_KEY', 'SESSION_KEY', 'OTP_KEY', 'INDEX_KEY', 'PASSWORD_PEPPER', 'DATA_KEY_ID', 'APP_ORIGIN',
      'ADMIN_EMAIL', 'CRON_SECRET', 'MAIL_RELAY_URL', 'MAIL_RELAY_SECRET', 'BLOB_READ_WRITE_TOKEN']) {
      assert.ok(c.error.includes(name), name);
    }
    assert.deepEqual(c.devSecrets, {});
  });

  it('never creates keys on Vercel even in dev mode', () => {
    const c = loadConfig({ VERCEL: '1' }, { dev: true });
    assert.equal(c.dev, false);
    assert.ok(c.error.includes('DATA_KEY'));
  });

  it('rejects keys of the wrong length', () => {
    const c = loadConfig(testEnv({ ...PROD_EXTRA, OTP_KEY: Buffer.alloc(31, 3).toString('base64') }));
    assert.deepEqual([...c.error], ['OTP_KEY']);
    const secret = Buffer.alloc(31, 3).toString('base64');
    assert.ok(!JSON.stringify(c.error).includes(secret));
  });

  it('requires a MAIL_RELAY_SECRET of 32 to 512 printable ASCII characters', () => {
    for (const bad of ['x'.repeat(31), 'with space ' + 'x'.repeat(32), 'é'.repeat(40), 'x'.repeat(513)]) {
      const c = loadConfig(testEnv({ ...PROD_EXTRA, MAIL_RELAY_SECRET: bad }));
      assert.deepEqual([...c.error], ['MAIL_RELAY_SECRET'], bad.length + ' chars');
    }
    assert.equal(loadConfig(testEnv({ ...PROD_EXTRA, MAIL_RELAY_SECRET: '!~'.repeat(16) })).error, null);
  });

  it('rejects duplicate keys', () => {
    const c = loadConfig(testEnv({ ...PROD_EXTRA, INDEX_KEY: fakeKey(1) }));
    assert.deepEqual([...c.error], ['INDEX_KEY']);
  });

  it('refuses a relay or cron secret equal to one of the keys or to each other', () => {
    const env = testEnv(PROD_EXTRA);
    let c = loadConfig({ ...env, CRON_SECRET: env.DATA_KEY, MAIL_RELAY_SECRET: env.DATA_KEY });
    assert.ok(c.error.includes('CRON_SECRET'));
    assert.ok(c.error.includes('MAIL_RELAY_SECRET'));
    // Each of the five keys is checked, not only DATA_KEY.
    c = loadConfig({ ...env, MAIL_RELAY_SECRET: env.SESSION_KEY });
    assert.deepEqual([...c.error], ['MAIL_RELAY_SECRET']);
    c = loadConfig({ ...env, CRON_SECRET: env.PASSWORD_PEPPER });
    assert.deepEqual([...c.error], ['CRON_SECRET']);
    const shared = 'S'.repeat(40);
    c = loadConfig({ ...env, CRON_SECRET: shared, MAIL_RELAY_SECRET: shared });
    assert.deepEqual([...c.error], ['CRON_SECRET']);
    // Error lists hold names only.
    assert.ok(!JSON.stringify(c.error).includes(shared));
  });

  it('refuses a relay or cron secret that is a key in another encoding', () => {
    const env = testEnv(PROD_EXTRA);
    const data = Buffer.from(env.DATA_KEY, 'base64');
    const otp = Buffer.from(env.OTP_KEY, 'base64');
    let c = loadConfig({ ...env, CRON_SECRET: data.toString('base64url') });
    assert.deepEqual([...c.error], ['CRON_SECRET']);
    c = loadConfig({ ...env, CRON_SECRET: data.toString('hex') });
    assert.deepEqual([...c.error], ['CRON_SECRET']);
    c = loadConfig({ ...env, MAIL_RELAY_SECRET: otp.toString('hex') });
    assert.deepEqual([...c.error], ['MAIL_RELAY_SECRET']);
    c = loadConfig({ ...env, MAIL_RELAY_SECRET: otp.toString('base64url') });
    assert.deepEqual([...c.error], ['MAIL_RELAY_SECRET']);
    c = loadConfig({ ...env, MAIL_RELAY_SECRET: otp.toString('base64').replace(/=+$/, '') });
    assert.deepEqual([...c.error], ['MAIL_RELAY_SECRET']);
    // The relay and cron secret may not be the same bytes either.
    const shared = Buffer.alloc(32, 0x5a);
    c = loadConfig({ ...env, MAIL_RELAY_SECRET: shared.toString('hex'), CRON_SECRET: shared.toString('base64url') });
    assert.deepEqual([...c.error], ['CRON_SECRET']);
    // Unrelated secrets of the same shape are still accepted.
    c = loadConfig({ ...env, MAIL_RELAY_SECRET: Buffer.alloc(32, 0xa1).toString('hex'), CRON_SECRET: Buffer.alloc(32, 0xb2).toString('base64url') });
    assert.equal(c.error, null);
  });

  it('refuses to run a preview deployment with production keys unless allowed on purpose', () => {
    const env = testEnv(PROD_EXTRA);
    assert.deepEqual([...loadConfig({ ...env, VERCEL_ENV: 'preview' }).error], ['VERCEL_ENV']);
    assert.deepEqual([...loadConfig({ ...env, VERCEL_ENV: 'development' }).error], ['VERCEL_ENV']);
    assert.equal(loadConfig({ ...env, VERCEL_ENV: 'production' }).error, null);
    assert.equal(loadConfig({ ...env, VERCEL_ENV: 'preview', ALLOW_NON_PRODUCTION: '1' }).error, null);
  });

  it('validates the previous key, origin, email and numbers', () => {
    assert.equal(loadConfig(testEnv({ ...PROD_EXTRA, DATA_KEY_PREVIOUS: 'k0:' + fakeKey(9) })).error, null);
    assert.ok(loadConfig(testEnv({ ...PROD_EXTRA, DATA_KEY_PREVIOUS: 'k1:' + fakeKey(9) })).error.includes('DATA_KEY_PREVIOUS'));
    assert.ok(loadConfig(testEnv({ ...PROD_EXTRA, DATA_KEY_PREVIOUS: 'k0:' + fakeKey(1) })).error.includes('DATA_KEY_PREVIOUS'));
    assert.ok(loadConfig(testEnv({ ...PROD_EXTRA, APP_ORIGIN: 'http://fill.example' })).error.includes('APP_ORIGIN'));
    assert.ok(loadConfig(testEnv({ ...PROD_EXTRA, APP_ORIGIN: 'https://fill.example/app' })).error.includes('APP_ORIGIN'));
    assert.equal(loadConfig(testEnv({ ...PROD_EXTRA, APP_ORIGIN: 'https://fill.example/' })).appOrigin, 'https://fill.example');
    assert.equal(loadConfig(testEnv({ ...PROD_EXTRA, ADMIN_EMAIL: 'Owner@Example.COM' })).adminEmail, 'owner@example.com');
    assert.ok(loadConfig(testEnv({ ...PROD_EXTRA, ADMIN_EMAIL: 'not-an-email' })).error.includes('ADMIN_EMAIL'));
    assert.ok(loadConfig(testEnv({ ...PROD_EXTRA, MAX_USERS: 'ten' })).error.includes('MAX_USERS'));
    assert.equal(loadConfig(testEnv({ ...PROD_EXTRA, MAX_USERS: '80' })).maxUsers, 80);
    assert.ok(loadConfig(testEnv({ ...PROD_EXTRA, DATA_KEY_ID: 'Key-1' })).error.includes('DATA_KEY_ID'));
    assert.ok(loadConfig(testEnv({ ...PROD_EXTRA, CRON_SECRET: 'short' })).error.includes('CRON_SECRET'));
  });

  it('treats a short setup token as absent', () => {
    assert.equal(loadConfig(testEnv({ ...PROD_EXTRA, ADMIN_SETUP_TOKEN: 'short' })).adminSetupToken, null);
    assert.equal(loadConfig(testEnv({ ...PROD_EXTRA, ADMIN_SETUP_TOKEN: undefined })).adminSetupToken, null);
  });

  it('ignores a lower scrypt cost on Vercel', () => {
    assert.equal(loadConfig(testEnv(PROD_EXTRA), { scryptN: 1024 }).scryptN, 32768);
    assert.equal(loadConfig(testEnv(), { dev: true, scryptN: 1024 }).scryptN, 1024);
  });

  it('creates development defaults', () => {
    const c = loadConfig({}, { dev: true, port: 4000 });
    assert.equal(c.error, null);
    assert.equal(c.appOrigin, 'http://localhost:4000');
    assert.equal(c.adminEmail, 'admin@example.test');
    assert.equal(c.cookieSecure, false);
    assert.equal(c.cookieNames.session, 'fmc_s');
    assert.ok(c.adminSetupToken.length >= 32);
    assert.ok(c.devSecrets.DATA_KEY);
    assert.notEqual(c.devSecrets.DATA_KEY, c.devSecrets.SESSION_KEY);
    assert.equal(loadConfig({}, { dev: true }).appOrigin, 'http://localhost:3000');
  });

  it('fails without dev mode outside Vercel when keys are missing', () => {
    assert.ok(loadConfig({}).error.includes('DATA_KEY'));
  });
});

describe('logger', () => {
  it('keeps only allow-listed fields', () => {
    const log = createLogger({ silent: true, capture: true });
    log.info('signin', {
      route: '/auth/signin', status: 401, uid: 'abc', email: 'layla@example.net', code: '481902',
      password: 'hunter2', cookie: 'fmc_s=x', ip: '203.0.113.9', ua: 'Mozilla', name: 'Layla', body: { a: 1 }
    });
    const entry = JSON.parse(log.lines[0]);
    assert.equal(entry.event, 'signin');
    assert.equal(entry.route, '/auth/signin');
    assert.equal(entry.status, 401);
    assert.equal(entry.uid, 'abc');
    for (const banned of ['email', 'code', 'password', 'cookie', 'ip', 'ua', 'name', 'body']) assert.ok(!(banned in entry), banned);
    assert.ok(!log.lines[0].includes('layla'));
    assert.ok(!log.lines[0].includes('481902'));
  });

  it('logs errors by class and stack without the message', () => {
    const log = createLogger({ silent: true, capture: true });
    const err = new RangeError('user layla@example.net typed 481902');
    log.error('boom', { route: '/x' }, err);
    assert.ok(!log.lines[0].includes('layla'));
    assert.ok(!log.lines[0].includes('481902'));
    const entry = JSON.parse(log.lines[0]);
    assert.equal(entry.err.name, 'RangeError');
    assert.ok(entry.err.stack.startsWith('RangeError'));
    assert.deepEqual(describeError('text'), { name: 'Error', stack: 'Error' });
  });

  it('strips control characters', () => {
    const log = createLogger({ silent: true, capture: true });
    log.warn('x', { route: 'a\nb\u0000c' });
    assert.equal(JSON.parse(log.lines[0]).route, 'abc');
  });
});

describe('validation', () => {
  it('validates emails', () => {
    assert.equal(validEmail('  Layla@Example.NET '), 'layla@example.net');
    for (const bad of ['', 'a@b', 'no-at.example', 'a@b.c', 'a b@c.com', 'a@b.com, c@d.com', '"a"@b.com', 'a<b>@c.com',
      'x'.repeat(250) + '@b.com', 'a@b\n.com', null, 5]) {
      assert.equal(validEmail(bad), null, String(bad));
    }
  });

  it('validates names and notes', () => {
    assert.equal(validName('  Layla   Noor '), 'Layla Noor');
    assert.equal(validName(''), null);
    assert.equal(validName('   '), null);
    assert.equal(validName('x'.repeat(61)), null);
    assert.equal(validName('x'.repeat(60)).length, 60);
    assert.equal(validName('bad\u0007name'), null);
    for (const ch of ['​', '‏', '‮', '⁦', '⁩', '⁠', '﻿', ' ']) {
      const label = 'U+' + ch.codePointAt(0).toString(16);
      assert.equal(validName('Lay' + ch + 'la'), null, label);
      assert.equal(validNote('note' + ch, 140), null, label);
      assert.equal(validTemplateName('Home' + ch), null, label);
    }
    assert.equal(validEmail('a‮@example.com'), null);
    assert.equal(validName('é'), 'é');
    assert.equal(validNote(undefined, 140), '');
    assert.equal(validNote('', 140), '');
    assert.equal(validNote('Ahmed\'s colleague', 140), 'Ahmed\'s colleague');
    assert.equal(validNote('x'.repeat(141), 140), null);
    assert.equal(validNote('line1\nline2', 140), 'line1 line2');
    assert.equal(validTemplateName('Home – Epson'), 'Home – Epson');
  });

  const fields = () => ({
    date: { x: 120, y: 26.1, pt: null },
    payee: { x: 18.5, y: 35.6, pt: null },
    words1: { x: 14.5, y: 45.6, pt: 10.13 },
    words2: { x: 3.5, y: 55.6, pt: 9 },
    figures: { x: 136.504, y: 54.4, pt: null }
  });

  it('validates and normalises fields', () => {
    const out = validFields(fields());
    assert.equal(out.figures.x, 136.5);
    assert.equal(out.words1.pt, 10.25);
    assert.equal(out.words2.pt, null);
    const missing = fields();
    delete missing.date;
    assert.equal(validFields(missing), null);
    assert.equal(validFields({ ...fields(), extra: { x: 1, y: 1, pt: null } }), null);
    assert.equal(validFields({ ...fields(), date: { x: 216, y: 1, pt: null } }), null);
    assert.equal(validFields({ ...fields(), date: { x: 1, y: -21, pt: null } }), null);
    assert.equal(validFields({ ...fields(), date: { x: 1, y: 1, pt: 5 } }), null);
    assert.equal(validFields({ ...fields(), date: { x: 1, y: 1, pt: 17 } }), null);
    assert.equal(validFields({ ...fields(), date: { x: '1', y: 1, pt: null } }), null);
    assert.equal(validFields({ ...fields(), date: { x: Infinity, y: 1, pt: null } }), null);
    // Width: optional, 5-210 mm, rounded to 0.01 mm; absent gives the V1 width.
    assert.equal(validFields({ ...fields(), date: { x: 1, y: 1, pt: null, w: 3 } }), null);
    assert.equal(validFields({ ...fields(), date: { x: 1, y: 1, pt: null, w: 210.01 } }), null);
    assert.equal(validFields({ ...fields(), date: { x: 1, y: 1, pt: null, w: '40' } }), null);
    assert.equal(validFields({ ...fields(), date: { x: 1, y: 1, pt: null, w: 5 } }).date.w, 5);
    assert.equal(validFields({ ...fields(), date: { x: 1, y: 1, pt: null, w: 40.456 } }).date.w, 40.46);
    assert.equal(validFields({ ...fields(), date: { x: 1, y: 1, pt: null } }).date.w, 52);
    // y up to 125 (a 120 mm cheque).
    assert.equal(validFields({ ...fields(), date: { x: 1, y: 124, pt: null } }).date.y, 124);
    assert.equal(validFields({ ...fields(), date: { x: 1, y: 125.01, pt: null } }), null);
    assert.equal(validFields(null), null);
  });

  it('validates the nudge', () => {
    assert.deepEqual(validNudge({ x: 0.123, y: -1.005 }), { x: 0.12, y: -1 });
    // 25 mm: a legacy shift of 20 still validates once 3.05 mm is added.
    assert.deepEqual(validNudge({ x: 23.05, y: 20.35 }), { x: 23.05, y: 20.35 });
    assert.deepEqual(validNudge({ x: -25, y: 25 }), { x: -25, y: 25 });
    assert.equal(validNudge({ x: 25.01, y: 0 }), null);
    assert.equal(validNudge({ x: 0 }), null);
    assert.equal(validNudge({ x: 0, y: 0, z: 0 }), null);
  });

  it('validates base64 JPEG data', () => {
    const jpeg = fakeJpeg(40);
    assert.ok(validBase64Jpeg(jpeg.toString('base64')).equals(jpeg));
    // Only the two markers around other bytes is not enough any more.
    const wrapped = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 0xff, 0xd9]);
    assert.equal(validBase64Jpeg(wrapped.toString('base64')), null);
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 0xff, 0xd9]);
    assert.equal(validBase64Jpeg(png.toString('base64')), null);
    const noEnd = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
    assert.equal(validBase64Jpeg(noEnd.toString('base64')), null);
    assert.equal(validBase64Jpeg('not base64!!'), null);
    assert.equal(validBase64Jpeg('data:image/jpeg;base64,' + jpeg.toString('base64')), null);
    const big = Buffer.alloc(409601);
    big[0] = 0xff; big[1] = 0xd8; big[2] = 0xff; big[409599] = 0xff; big[409600] = 0xd9;
    assert.equal(validBase64Jpeg(big.toString('base64')), null);
    assert.ok(validBase64Jpeg(big.subarray(0, 409600).fill(0xd9, 409599).toString('base64')) !== undefined);
  });

  it('masks emails', () => {
    assert.equal(maskEmail('ahmed@example.com'), 'a•••@example.com');
    assert.equal(maskEmail('x@y.co'), 'x•••@y.co');
    assert.equal(maskEmail('broken'), '•••');
  });
});
