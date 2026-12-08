/*
 * fillmycheque - syntax check of every JavaScript file (node --check)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIRS = ['api', 'server', 'public/js', 'scripts', 'test'];

function collect(dir, out) {
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return;
  }
  for (const name of entries) {
    if (name === 'node_modules' || name.startsWith('.')) continue;
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) collect(full, out);
    else if (/\.(m?js)$/.test(name)) out.push(full);
  }
}

const files = [];
for (const dir of DIRS) collect(path.join(ROOT, dir), files);

let failed = 0;
for (const file of files) {
  const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (result.status !== 0) {
    failed++;
    process.stderr.write('Syntax error in ' + path.relative(ROOT, file) + '\n' + (result.stderr || '') + '\n');
  }
}

// The Apps Script relay is plain script (not a module): compile it without running it.
const scripts = [path.join(ROOT, 'apps-script', 'Code.gs'), path.join(ROOT, 'apps-script', 'MailText.gs')];
for (const file of scripts) {
  try {
    new vm.Script(readFileSync(file, 'utf8'), { filename: file });
  } catch (err) {
    failed++;
    process.stderr.write('Syntax error in ' + path.relative(ROOT, file) + ': ' + String(err && err.message) + '\n');
  }
}

process.stdout.write('Checked ' + (files.length + scripts.length) + ' files, ' + failed + ' failed.\n');
process.exit(failed ? 1 : 0);
