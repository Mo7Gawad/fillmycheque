/*
 * fillmycheque - local development server (no Vercel CLI needed)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { promises as fs, readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../server/app.js';
import { createClock } from '../server/clock.js';
import { KEY_VARS, loadConfig } from '../server/config.js';
import { createLogger } from '../server/log.js';
import { createConsoleOwnRelays, createConsoleRelay } from '../server/mail/console-relay.js';
import { createFileStore } from '../server/storage/file-store.js';
import { createMemoryStore } from '../server/storage/memory-store.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC_DIR = path.join(ROOT, 'public');
const DATA_DIR = path.join(ROOT, '.data');
const DEV_KEYS_FILE = path.join(DATA_DIR, 'dev-keys.local.json');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json'
};

/**
 * Converts a vercel.json source pattern into a RegExp. Supports the forms
 * used by this project: literal paths, raw regex groups such as "(.*)" or
 * "((?!api/).*)", and named parameters ":name" and ":name*".
 * @param {string} source
 * @returns {RegExp}
 */
export function patternToRegExp(source) {
  let out = '';
  let i = 0;
  while (i < source.length) {
    const ch = source[i];
    if (ch === '(') {
      let depth = 0;
      let j = i;
      for (; j < source.length; j++) {
        if (source[j] === '\\') {
          j++;
          continue;
        }
        if (source[j] === '(') depth++;
        else if (source[j] === ')' && --depth === 0) break;
      }
      out += source.slice(i, j + 1);
      i = j + 1;
    } else if (ch === ':') {
      const m = /^:([A-Za-z_][A-Za-z0-9_]*)([*+?]?)/.exec(source.slice(i));
      const name = m[1];
      if (m[2] === '*') out += '(?<' + name + '>.*)';
      else out += '(?<' + name + '>[^/]+)';
      i += m[0].length;
    } else {
      out += ch.replace(/[.+?^${}|[\]\\/]/g, '\\$&');
      i++;
    }
  }
  return new RegExp('^' + out + '$');
}

function loadVercelJson() {
  const conf = JSON.parse(readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
  return {
    headers: (conf.headers || []).map((h) => ({ re: patternToRegExp(h.source), headers: h.headers })),
    rewrites: (conf.rewrites || []).map((r) => ({ re: patternToRegExp(r.source), destination: r.destination }))
  };
}

function applyHeaders(res, rules, pathname) {
  for (const rule of rules) {
    if (!rule.re.test(pathname)) continue;
    for (const h of rule.headers) {
      let value = h.value;
      // Plain http on localhost: asking the browser to upgrade requests to
      // https would break every asset, so this one directive is dropped.
      if (h.key.toLowerCase() === 'content-security-policy') {
        value = value.replace(/;\s*upgrade-insecure-requests/, '');
      }
      res.setHeader(h.key, value);
    }
  }
}

async function fileExists(file) {
  try {
    return (await fs.stat(file)).isFile();
  } catch {
    return false;
  }
}

function resolvePublic(relative) {
  const file = path.resolve(PUBLIC_DIR, '.' + relative);
  if (file !== PUBLIC_DIR && !file.startsWith(PUBLIC_DIR + path.sep)) return null;
  return file;
}

async function sendFile(req, res, file, status = 200) {
  const body = await fs.readFile(file);
  res.statusCode = status;
  res.setHeader('Content-Type', MIME[path.extname(file).toLowerCase()] || 'application/octet-stream');
  res.setHeader('Content-Length', body.length);
  res.end(req.method === 'HEAD' ? undefined : body);
}

async function sendNotFound(req, res) {
  const page = path.join(PUBLIC_DIR, '404.html');
  if (await fileExists(page)) return sendFile(req, res, page, 404);
  res.statusCode = 404;
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.end('Not found');
}

/**
 * True for a same-site redirect target: one leading slash, not followed by
 * another slash or a backslash (which browsers read as another host).
 * @param {string} location
 * @returns {boolean}
 */
export function isLocalTarget(location) {
  return /^\/(?![/\\])/.test(location) && !/[\\\0-\x1f]/.test(location);
}

/**
 * Tells whether a decoded static path is safe to look up and to redirect
 * to: it starts with a single slash and holds no backslash, colon (Windows
 * drive letters and alternate data streams) or doubled slash.
 * @param {string} pathname decoded path
 * @returns {boolean}
 */
export function isSafeStaticPath(pathname) {
  return pathname.startsWith('/') && !pathname.startsWith('//') && !/[\\:]/.test(pathname) && !pathname.includes('//');
}

function redirect(res, location) {
  // Never send the browser to another host, whatever the request path held.
  if (!isLocalTarget(location)) {
    res.statusCode = 404;
    return res.end();
  }
  res.statusCode = 308;
  res.setHeader('Location', location);
  res.end();
}

/**
 * Serves a static request like Vercel with cleanUrls and trailingSlash false.
 */
async function serveStatic(req, res, pathname, rewrites) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.statusCode = 405;
    res.setHeader('Allow', 'GET, HEAD');
    return res.end();
  }
  if (!isSafeStaticPath(pathname)) return sendNotFound(req, res);
  if (pathname.length > 1 && pathname.endsWith('/')) return redirect(res, pathname.replace(/\/+$/, '') || '/');
  if (pathname.endsWith('.html')) {
    const clean = pathname === '/index.html' ? '/' : pathname.slice(0, -5);
    return redirect(res, clean);
  }
  let target = pathname;
  for (const rule of rewrites) {
    if (!rule.destination.startsWith('/api/') && rule.re.test(pathname)) {
      target = rule.destination;
      break;
    }
  }
  const candidates = target === '/' ? ['/index.html'] : [target, target + '.html'];
  for (const candidate of candidates) {
    const file = resolvePublic(candidate);
    if (file && (await fileExists(file))) return sendFile(req, res, file);
  }
  return sendNotFound(req, res);
}

function loadDevKeys(env) {
  if (!existsSync(DEV_KEYS_FILE)) return;
  const saved = JSON.parse(readFileSync(DEV_KEYS_FILE, 'utf8'));
  for (const [name, value] of Object.entries(saved)) {
    if (env[name] === undefined && typeof value === 'string') env[name] = value;
  }
}

function saveDevKeys(config) {
  const keep = {};
  for (const name of [...KEY_VARS, 'DATA_KEY_ID', 'CRON_SECRET', 'ADMIN_SETUP_TOKEN']) {
    if (config.devSecrets[name]) keep[name] = config.devSecrets[name];
  }
  if (!Object.keys(keep).length) return;
  mkdirSync(DATA_DIR, { recursive: true });
  let existing = {};
  if (existsSync(DEV_KEYS_FILE)) existing = JSON.parse(readFileSync(DEV_KEYS_FILE, 'utf8'));
  writeFileSync(DEV_KEYS_FILE, JSON.stringify({ ...existing, ...keep }, null, 2), { mode: 0o600 });
}

/**
 * Starts the development server.
 * @param {{ port?: number, env?: Record<string, string|undefined>, quiet?: boolean }} [options]
 * @returns {Promise<{ server: http.Server, config: object, url: string }>}
 */
export async function startDevServer(options = {}) {
  const env = { ...(options.env || process.env) };
  if (env.VERCEL === '1') throw new Error('The development server must not run on Vercel.');
  const port = Number(options.port || env.PORT || 3000);
  const useFileStore = env.DEV_STORE === 'file';
  if (useFileStore) loadDevKeys(env);

  const config = loadConfig(env, { dev: true, port });
  if (config.error) throw new Error('Invalid configuration: ' + config.error.join(', '));
  if (useFileStore) saveDevKeys(config);

  const clock = createClock();
  const log = createLogger({ silent: Boolean(options.quiet) });
  const store = useFileStore ? createFileStore({ root: path.join(DATA_DIR, 'blob') }) : createMemoryStore({ clock });
  const mail = createConsoleRelay({ silent: Boolean(options.quiet) });
  // Users' own email senders are not called either: their emails are
  // printed as [dev mail own] lines.
  const ownMail = createConsoleOwnRelays({ silent: Boolean(options.quiet) });
  const app = createApp({ config, store, clock, mail, log, userRelayFactory: ownMail.factory });
  const vercel = loadVercelJson();

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', 'http://localhost');
      // Security headers first, so every answer (400s included) carries them.
      applyHeaders(res, vercel.headers, url.pathname);
      let pathname;
      try {
        pathname = decodeURIComponent(url.pathname);
      } catch {
        res.statusCode = 400;
        return res.end();
      }
      if (pathname.includes('\0')) {
        res.statusCode = 400;
        return res.end();
      }
      if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
        const route = url.pathname.replace(/^\/api\/?/, '') + url.search;
        return await app(req, res, route);
      }
      return await serveStatic(req, res, pathname, vercel.rewrites);
    } catch {
      if (!res.headersSent) {
        res.statusCode = 500;
        res.end();
      }
    }
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });
  const url = 'http://localhost:' + port;
  if (!options.quiet) {
    const lines = [
      '',
      'fillmycheque development server',
      '  URL:               ' + url,
      '  Storage:           ' + (useFileStore ? 'files under source/.data/blob' : 'memory (data is lost on restart)'),
      '  Admin email:       ' + config.adminEmail,
      '  Admin setup token: ' + (config.adminSetupToken || '(not set)') + '   (open ' + url + '/admin/setup)',
      '  Cron:              GET ' + url + '/api/cron/daily with header "Authorization: Bearer ' + config.cronSecret + '"',
      '  Emails are printed here as [dev mail] lines.',
      ''
    ];
    process.stdout.write(lines.join('\n') + '\n');
  }
  return { server, config, url };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  startDevServer().catch((err) => {
    process.stderr.write(String(err && err.message ? err.message : err) + '\n');
    process.exit(1);
  });
}
