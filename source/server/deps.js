/*
 * fillmycheque - production dependencies (Vercel Blob, real clock, mail relay)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { createClock } from './clock.js';
import { loadConfig } from './config.js';
import { log } from './log.js';
import { createRelayClient } from './mail/relay-client.js';
import { createBlobStore } from './storage/blob-store.js';

/**
 * Wires the production dependencies from process.env. With an invalid
 * configuration the app built from these answers 503 not_configured.
 * @param {Record<string, string|undefined>} [env]
 * @returns {{ config: object, store: object|null, clock: object, mail: object|null, userRelayFactory?: Function, log: object }}
 */
export function buildProductionDeps(env = process.env) {
  const config = loadConfig(env, { dev: false });
  const clock = createClock();
  if (config.error) return { config, store: null, clock, mail: null, log };
  return {
    config,
    store: createBlobStore({ token: env.BLOB_READ_WRITE_TOKEN || undefined }),
    clock,
    mail: createRelayClient({ url: config.mailRelayUrl, secret: config.mailRelaySecret, clock }),
    // Users' own senders: URLs typed by users, so redirects are checked (SPEC 10.5).
    userRelayFactory: (url, secret) => createRelayClient({ url, secret, clock, redirect: 'google' }),
    log
  };
}
