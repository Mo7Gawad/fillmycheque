/*
 * fillmycheque - development helper: create or approve local test accounts
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

// Works on the development file store (source/.data/blob) used by
// "DEV_STORE=file npm run dev", with the keys that server saved in
// source/.data/dev-keys.local.json. It never runs on Vercel.
//
//   node scripts/dev-seed.js approve <email>                 approve a pending request
//   node scripts/dev-seed.js user <email> [name]             approved account without a password (use /setup)
//   node scripts/dev-seed.js user <email> [name] --password  same, with a password read from DEV_SEED_PASSWORD
//   node scripts/dev-seed.js list                            list accounts (email, status, has password)

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../server/app.js';
import { createClock } from '../server/clock.js';
import { loadConfig } from '../server/config.js';
import { createLogger } from '../server/log.js';
import { createConsoleRelay } from '../server/mail/console-relay.js';
import * as directory from '../server/repo/directory.js';
import * as emailIndex from '../server/repo/email-index.js';
import { createUser, getUser, updateUser } from '../server/repo/users.js';
import { createFileStore } from '../server/storage/file-store.js';
import { validEmail, validName } from '../server/validate.js';
import { checkPassword } from '../public/js/shared/password-policy.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_DIR = path.join(ROOT, '.data');
const DEV_KEYS_FILE = path.join(DATA_DIR, 'dev-keys.local.json');

function fail(message) {
  process.stderr.write(message + '\n');
  process.exit(1);
}

/**
 * Builds the app context on the development file store.
 * @returns {object} ctx
 */
function devContext() {
  if (process.env.VERCEL === '1') fail('dev-seed must not run on Vercel.');
  // Refuse anything that looks like a real deployment, so the helper can
  // never be pointed at the production store by mistake.
  if (process.env.BLOB_READ_WRITE_TOKEN) fail('dev-seed refuses to run while BLOB_READ_WRITE_TOKEN is set.');
  if (process.env.NODE_ENV === 'production') fail('dev-seed refuses to run with NODE_ENV=production.');
  if (!existsSync(DEV_KEYS_FILE)) {
    fail('No development keys yet. Start the server once with DEV_STORE=file (npm run dev) and try again.');
  }
  const env = { ...process.env };
  const saved = JSON.parse(readFileSync(DEV_KEYS_FILE, 'utf8'));
  for (const [name, value] of Object.entries(saved)) {
    if (env[name] === undefined && typeof value === 'string') env[name] = value;
  }
  const config = loadConfig(env, { dev: true });
  if (config.error) fail('Invalid configuration: ' + config.error.join(', '));
  const clock = createClock();
  const app = createApp({
    config,
    store: createFileStore({ root: path.join(DATA_DIR, 'blob') }),
    clock,
    mail: createConsoleRelay({ silent: true }),
    log: createLogger({ silent: true })
  });
  return app.ctx;
}

async function findUser(ctx, email) {
  const id = await emailIndex.lookup(ctx, email);
  return id ? getUser(ctx, id) : null;
}

async function approve(ctx, email) {
  const found = await findUser(ctx, email);
  if (!found) fail('No account for that email.');
  if (found.user.status !== 'pending') fail('That account is not pending (status: ' + found.user.status + ').');
  const nowIso = new Date(ctx.clock.now()).toISOString();
  const out = await updateUser(ctx, found.user.id, (u) => ({ ...u, status: 'active', approvedAt: nowIso }), { from: found });
  await directory.upsertEntry(ctx, directory.entryFromUser(out.user));
  process.stdout.write('Approved. The account can now use /setup.\n');
}

async function addUser(ctx, email, name, withPassword) {
  if (await findUser(ctx, email)) fail('An account with that email already exists.');
  let hash = null;
  if (withPassword) {
    const password = process.env.DEV_SEED_PASSWORD || '';
    const policy = checkPassword(password, email);
    if (!policy.ok) fail('Set DEV_SEED_PASSWORD to a password that passes the policy.');
    hash = await ctx.passwords.hashPassword(password);
  }
  const { user } = await createUser(ctx, { email, name, status: 'active', invited: true });
  if (!(await emailIndex.claim(ctx, email, user.id))) fail('The email was claimed by another account.');
  let saved = user;
  if (hash) {
    const nowIso = new Date(ctx.clock.now()).toISOString();
    saved = (await updateUser(ctx, user.id, (u) => ({ ...u, passwordHash: hash, passwordChangedAt: nowIso }))).user;
  }
  await directory.upsertEntry(ctx, directory.entryFromUser(saved, { templates: 0 }));
  process.stdout.write('Created an active account' + (hash ? ' with a password.' : '; set its password at /setup.') + '\n');
}

async function list(ctx) {
  const dir = await directory.get(ctx);
  if (!dir.users.length) process.stdout.write('No accounts.\n');
  for (const entry of dir.users) {
    const found = await getUser(ctx, entry.id);
    const hasPassword = Boolean(found && found.user.passwordHash);
    process.stdout.write(entry.email + '  ' + entry.status + '  password: ' + (hasPassword ? 'yes' : 'no') + '\n');
  }
}

async function main() {
  const [command, rawEmail, ...rest] = process.argv.slice(2);
  const ctx = devContext();
  process.stderr.write('Note: dev-seed writes straight to the local store; it skips the audit log and emails.\n');
  if (command === 'list') return list(ctx);
  const email = validEmail(rawEmail);
  if (!email) fail('Usage: node scripts/dev-seed.js approve|user <email> [name] [--password] | list');
  if (command === 'approve') return approve(ctx, email);
  if (command === 'user') {
    const withPassword = rest.includes('--password');
    const name = validName(rest.filter((a) => a !== '--password').join(' ') || 'Test User');
    if (!name) fail('Invalid name.');
    return addUser(ctx, email, name, withPassword);
  }
  return fail('Unknown command. Use approve, user or list.');
}

main()
  .then(() => process.exit(0))
  .catch((err) => fail(String(err && err.message ? err.message : err)));
