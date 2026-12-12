/*
 * fillmycheque - the workspace page boots without the Activity menu item
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const main = readFileSync(new URL('../public/js/app/main.js', import.meta.url), 'utf8');

test('setActivityBadge tolerates the badge removed on the admin workspace page', () => {
  const fn = main.slice(main.indexOf('function setActivityBadge'), main.indexOf('\n}\n', main.indexOf('function setActivityBadge')));
  assert.match(fn, /if \(!badge\) return;/);
  assert.ok(fn.indexOf('if (!badge) return;') < fn.indexOf('bindText('), 'guard comes before the badge is used');
});
