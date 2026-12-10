/*
 * fillmycheque - application assembly: context, route registry and handler
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { registerAdminGuard } from './auth/admin-guard.js';
import { createSessionHelpers } from './auth/sessions.js';
import { DEFAULT_AUTH_FLOOR_MS } from './auth/timing.js';
import { registerUserGuard } from './auth/user-guard.js';
import { createEnvelope } from './crypto/envelope.js';
import { createKeyring } from './crypto/keys.js';
import { createPasswordHasher } from './crypto/password.js';
import { createSealer } from './crypto/seal.js';
import { createIpLimiter } from './http/ip-limit.js';
import { sendError } from './http/respond.js';
import { createRouter } from './http/router-core.js';
import { createUserLimiter } from './http/user-limit.js';
import * as adminAnalyticsRoutes from './routes/admin-analytics.js';
import * as adminAuditRoutes from './routes/admin-audit.js';
import * as adminAuthRoutes from './routes/admin-auth.js';
import * as adminProfileRoutes from './routes/admin-profile.js';
import * as adminSupportRoutes from './routes/admin-support.js';
import * as adminUserRoutes from './routes/admin-users.js';
import * as adminWorkspaceRoutes from './routes/admin-workspace.js';
import * as authRoutes from './routes/auth.js';
import * as chequeRoutes from './routes/cheques.js';
import * as cronRoutes from './routes/cron.js';
import * as healthRoutes from './routes/health.js';
import * as mailSenderRoutes from './routes/mail-sender.js';
import * as meRoutes from './routes/me.js';
import * as printRoutes from './routes/prints.js';
import * as templateRoutes from './routes/templates.js';
import { createSecureStore } from './storage/secure-store.js';
import { createUsageTracker } from './storage/usage.js';
import { createRelayClient } from './mail/relay-client.js';
import { LIMITS } from '../public/js/shared/limits.js';

/**
 * Route modules, in registration order. Each exports
 * `registerRoutes(router, ctx)`; later modules add their files here.
 */
export const ROUTE_MODULES = [
  healthRoutes, authRoutes, meRoutes, templateRoutes, adminAuthRoutes, adminProfileRoutes,
  adminUserRoutes, adminSupportRoutes, adminWorkspaceRoutes, adminAuditRoutes, adminAnalyticsRoutes,
  printRoutes, chequeRoutes, mailSenderRoutes, cronRoutes
];

/**
 * Wraps the mail relay so every email the relay accepts is counted for the
 * analytics (emails per day and the relay's remaining quota). Nothing else
 * changes: errors are passed on and the relay object is not modified.
 * @param {object} mail
 * @param {{ recordMail(remaining: number|null): void }} usage
 * @returns {object}
 */
export function countingMail(mail, usage) {
  return {
    // Arguments: template, to, data, lang and optional { timeoutMs }.
    async send(...args) {
      const out = await mail.send(...args);
      try {
        usage.recordMail(out && Number.isFinite(out.remaining) ? out.remaining : null);
      } catch {
        // The meter is best effort.
      }
      return out;
    },
    quota: (...args) => mail.quota(...args)
  };
}

/**
 * Builds the application.
 * @param {{ config: object, store: import('./storage/store.js').Store, clock: { now(): number }, mail: object, log: object, authFloorMs?: number,
 *   userRelayFactory?: (url: string, secret: string) => object }} deps
 *   authFloorMs: minimum time of neutral auth answers (tests use 0);
 *   userRelayFactory: client of a user's own email sender (default: the
 *   relay client with checked redirects; tests and the dev server pass a fake)
 * @returns {((req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse, route: string) => Promise<void>) & { ctx: object|null }}
 */
export function createApp(deps) {
  const { config, store, clock, mail, log } = deps;

  if (config.error) {
    // Fail closed: name the missing variables in the log, never their values.
    log.error('not_configured', { count: config.error.length, error: config.error.join(',') });
    const closed = async (req, res) => {
      sendError(res, 503, 'not_configured');
    };
    closed.ctx = null;
    return closed;
  }

  const envelope = createEnvelope(createKeyring({
    dataKey: config.keys.dataKey,
    dataKeyId: config.keys.dataKeyId,
    dataKeyPrevious: config.keys.dataKeyPrevious
  }));
  // The usage meter writes through a store that does not count its own writes.
  const usage = createUsageTracker({ secureStore: createSecureStore(store, envelope), clock, log });
  const secureStore = createSecureStore(store, envelope, {
    onWrite: () => usage.recordWrite(),
    onRead: () => usage.recordRead()
  });
  const sealer = createSealer(config.keys.sessionKey);
  const passwords = createPasswordHasher({ pepper: config.keys.passwordPepper, scryptN: config.scryptN });
  const sessions = createSessionHelpers({ config, sealer });
  const ipLimiter = createIpLimiter({
    clock,
    limits: { auth: LIMITS.ipAuthPerMinute, default: LIMITS.ipDefaultPerMinute }
  });
  const userLimiter = createUserLimiter({ clock });
  const router = createRouter({ config, log, clock, ipLimiter, userLimiter });

  const ctx = {
    config, store, secureStore, envelope, sealer, passwords, sessions,
    mail: countingMail(mail, usage), log, clock, usage, ipLimiter, userLimiter, router,
    // Own senders are called directly, so they are not counted as default-relay emails.
    userRelayFactory: typeof deps.userRelayFactory === 'function'
      ? deps.userRelayFactory
      : (url, secret) => createRelayClient({ url, secret, clock, redirect: 'google' }),
    authFloorMs: Number.isFinite(deps.authFloorMs) ? deps.authFloorMs : DEFAULT_AUTH_FLOOR_MS
  };
  registerUserGuard(router);
  registerAdminGuard(router);
  for (const mod of ROUTE_MODULES) mod.registerRoutes(router, ctx);

  const app = async (req, res, route) => {
    try {
      await router.handle(req, res, route, ctx);
    } catch (err) {
      log.error('unexpected_error', {}, err);
      sendError(res, 500, 'server_error');
    }
    try {
      await usage.afterRequest();
    } catch {
      // The meter is best effort.
    }
  };
  app.ctx = ctx;
  return app;
}
