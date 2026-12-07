/*
 * fillmycheque - documentation checks (variables documented, footers, no leaks)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO = path.resolve(ROOT, '..');

const COPYRIGHT = 'Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.';
const CONTACT = 'info@gawad.dev';

// Every variable read by server/config.js (plus the Blob token used by deps.js).
const PRODUCTION_VARS = [
  'APP_ORIGIN', 'ADMIN_EMAIL', 'ADMIN_SETUP_TOKEN', 'DATA_KEY', 'DATA_KEY_ID', 'DATA_KEY_PREVIOUS',
  'SESSION_KEY', 'OTP_KEY', 'INDEX_KEY', 'PASSWORD_PEPPER', 'BLOB_READ_WRITE_TOKEN', 'MAIL_RELAY_URL',
  'MAIL_RELAY_SECRET', 'CRON_SECRET', 'MAX_USERS', 'GMAIL_DAILY_LIMIT'
];

const DOCS = ['docs/SPEC.md', 'docs/PLAN.md', 'docs/DEPLOYMENT.md', 'docs/SECURITY.md'].map((f) => path.join(ROOT, f));
// The repository-root files exist in the full checkout only.
const ROOT_DOCS = ['README.md', 'LICENSE'].map((f) => path.join(REPO, f)).filter((f) => existsSync(f));

function read(file) {
  return readFileSync(file, 'utf8');
}

// Personal details that must never appear in the docs. Built from parts so
// this file does not match its own checks.
const FORBIDDEN = [
  new RegExp('m' + 'o7', 'i'),
  new RegExp('@' + 'gmail\\.com', 'i')
];

test('.env.example lists every production variable with placeholder values only', () => {
  const text = read(path.join(ROOT, '.env.example'));
  const assigned = new Map();
  for (const line of text.split(/\r?\n/)) {
    const m = /^([A-Z][A-Z0-9_]*)=(.*)$/.exec(line);
    if (m) assigned.set(m[1], m[2]);
  }
  for (const name of PRODUCTION_VARS) assert.ok(assigned.has(name), name + ' missing from .env.example');
  for (const [name, value] of assigned) {
    assert.ok(PRODUCTION_VARS.includes(name), 'unexpected variable ' + name);
    // A real 32-byte key is 44 base64 characters; placeholders are readable words.
    assert.doesNotMatch(value, /^[A-Za-z0-9+/]{43}=$/, name + ' looks like a real key');
  }
});

test('the configuration docs mention every production variable', () => {
  const deployment = read(path.join(ROOT, 'docs/DEPLOYMENT.md'));
  const spec = read(path.join(ROOT, 'docs/SPEC.md'));
  for (const name of PRODUCTION_VARS) {
    assert.ok(deployment.includes('`' + name + '`'), name + ' missing from DEPLOYMENT.md');
    assert.ok(spec.includes('`' + name + '`'), name + ' missing from SPEC.md');
  }
  const readme = ROOT_DOCS.find((f) => f.endsWith('README.md'));
  if (readme) {
    const text = read(readme);
    for (const name of PRODUCTION_VARS) assert.ok(text.includes('`' + name + '`'), name + ' missing from README.md');
  }
});

test('every document carries the copyright line and the contact address', () => {
  for (const file of [...DOCS, ...ROOT_DOCS]) {
    const text = read(file);
    assert.ok(text.includes(COPYRIGHT), path.basename(file) + ' lacks the copyright line');
    assert.ok(text.includes(CONTACT), path.basename(file) + ' lacks the contact address');
  }
  for (const file of DOCS.concat(ROOT_DOCS.filter((f) => f.endsWith('.md')))) {
    const tail = read(file).trimEnd().split(/\r?\n/).slice(-2).join('\n');
    assert.ok(tail.includes(COPYRIGHT) && tail.includes(CONTACT), path.basename(file) + ' must end with the footer');
  }
});

test('documents contain no forbidden words, personal addresses or real-looking keys', () => {
  for (const file of [...DOCS, ...ROOT_DOCS, path.join(ROOT, '.env.example')]) {
    const text = read(file);
    for (const re of FORBIDDEN) assert.doesNotMatch(text, re, path.basename(file) + ' matches ' + re);
    assert.doesNotMatch(text, /(?<![A-Za-z0-9+/])[A-Za-z0-9+/]{43}=(?![A-Za-z0-9+/=])/, path.basename(file) + ' contains a key-like value');
    const emails = text.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) || [];
    for (const email of emails) {
      assert.ok(email === CONTACT || /@example\.(com|net|org|test)$/.test(email) || email === '@vercel/blob',
        path.basename(file) + ' contains the address ' + email);
    }
  }
});

test('the documented CSP is the one in vercel.json, with Trusted Types', () => {
  const conf = JSON.parse(read(path.join(ROOT, 'vercel.json')));
  const csp = conf.headers.find((h) => h.source === '/(.*)').headers.find((h) => h.key === 'Content-Security-Policy').value;
  assert.ok(csp.includes("require-trusted-types-for 'script'"));
  assert.ok(read(path.join(ROOT, 'docs/SPEC.md')).includes(csp), 'SPEC.md 14.1');
  assert.ok(read(path.join(ROOT, 'docs/SECURITY.md')).includes(csp), 'SECURITY.md 5.1');
});

test('the repository ignores local configuration, manifests and token caches', { skip: !existsSync(path.join(REPO, '.gitignore')) }, () => {
  const lines = read(path.join(REPO, '.gitignore')).split(/\r?\n/).map((l) => l.trim());
  for (const rule of ['.env', '.env.*', 'secrets.*', 'credentials.*', 'config.json', 'config.yaml', 'config.yml', 'rollback_*.json', '*.token_cache.json']) {
    assert.ok(lines.includes(rule), rule);
  }
  // Source files named config.js must stay tracked.
  assert.ok(!lines.includes('config.*'));
});

test('DEPLOYMENT.md explains finishing the re-seal before removing the previous key', () => {
  const text = read(path.join(ROOT, 'docs/DEPLOYMENT.md'));
  assert.match(text, /Re-sealing after a `DATA_KEY` rotation/);
  assert.match(text, /remaining/);
});

test('the Firewall rule covers every API POST, including the direct /api/router path', () => {
  const text = read(path.join(ROOT, 'docs/DEPLOYMENT.md'));
  const start = text.indexOf('## 7. Add the Firewall rate-limit rule');
  const section = text.slice(start, text.indexOf('\n## 8.', start));
  assert.ok(start >= 0 && section.length > 0, 'DEPLOYMENT.md section 7 missing');
  assert.match(section, /Request Path \*\*Starts with\*\* `\/api\/`\n/);
  assert.match(section, /Method \*\*Equals\*\* `POST`/);
  assert.match(section, /\/api\/router\?__route=/);
  // A rule limited to named auth paths can be bypassed through /api/router.
  assert.doesNotMatch(section, /Starts with\*\* `\/api\/auth\//);
});

test('audit action codes are unique two-letter codes', async () => {
  const { ACTION_CODES } = await import('../server/repo/audit.js');
  const codes = Object.values(ACTION_CODES);
  assert.equal(new Set(codes).size, codes.length);
  for (const code of codes) {
    assert.match(code, /^[a-z]{2}$/);
  }
  assert.equal(ACTION_CODES['admin.signin'], 'an');
});
