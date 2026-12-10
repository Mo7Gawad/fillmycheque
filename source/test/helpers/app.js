/*
 * fillmycheque - test helper: builds an app with fixed keys and fakes
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { createApp } from '../../server/app.js';
import { createClock } from '../../server/clock.js';
import { loadConfig } from '../../server/config.js';
import { createLogger } from '../../server/log.js';
import { createConsoleOwnRelays, createConsoleRelay } from '../../server/mail/console-relay.js';
import { createMemoryStore } from '../../server/storage/memory-store.js';

/** Fixed start time used by tests: 2026-12-07T08:00:00Z. */
export const T0 = Date.UTC(2026, 11, 7, 8, 0, 0);

/**
 * Builds a fake 32-byte key filled with one byte value (tests only).
 * @param {number} n
 * @returns {string} base64
 */
export function fakeKey(n) {
  return Buffer.alloc(32, n).toString('base64');
}

/**
 * The environment used by tests: fixed fake keys, no real secrets.
 * @param {Record<string, string>} [overrides]
 * @returns {Record<string, string>}
 */
export function testEnv(overrides = {}) {
  return {
    APP_ORIGIN: 'http://localhost:3000',
    ADMIN_EMAIL: 'admin@example.test',
    ADMIN_SETUP_TOKEN: 'test-setup-token-0123456789abcdefghijkl',
    DATA_KEY: fakeKey(1),
    DATA_KEY_ID: 'k1',
    SESSION_KEY: fakeKey(2),
    OTP_KEY: fakeKey(3),
    INDEX_KEY: fakeKey(4),
    PASSWORD_PEPPER: fakeKey(5),
    CRON_SECRET: 'test-cron-secret-0123456789',
    ...overrides
  };
}

/**
 * Builds the test configuration (development mode, low scrypt cost).
 * @param {Record<string, string>} [overrides]
 * @returns {object}
 */
export function testConfig(overrides = {}) {
  return loadConfig(testEnv(overrides), { dev: true, scryptN: 1024 });
}

/**
 * Builds an app for tests.
 * @param {{ now?: number, store?: object, env?: Record<string, string>, config?: object, authFloorMs?: number }} [options]
 * @returns {{ app: Function, ctx: object, store: object, mail: object, ownMail: object, clock: object, config: object, log: object }}
 */
export function makeApp(options = {}) {
  const clock = createClock(options.now === undefined ? T0 : options.now);
  const config = options.config || testConfig(options.env);
  const store = options.store || createMemoryStore({ clock });
  const mail = createConsoleRelay({ silent: true });
  // Users' own email senders: never a network call in tests.
  const ownMail = createConsoleOwnRelays({ silent: true });
  const log = createLogger({ silent: true, capture: true });
  // No minimum answer time in tests; timing is covered separately.
  const app = createApp({
    config, store, clock, mail, log, userRelayFactory: ownMail.factory,
    authFloorMs: options.authFloorMs === undefined ? 0 : options.authFloorMs
  });
  return { app, ctx: app.ctx, store, mail, ownMail, clock, config, log };
}
