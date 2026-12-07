/*
 * fillmycheque - tests for save limit messages: rate limits, paused saving and the monthly allowance
 * Copyright (c) 2026 Mohamed Abdelgawwad
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { adminAllowanceNotice, adminErrorText } from '../public/js/admin/messages.js';
import { parseAllowance } from '../public/js/lib/api.js';
import { waitWords } from '../public/js/lib/format.js';
import { allowanceNotice, errorText } from '../public/js/lib/status.js';
import { LIMITS } from '../public/js/shared/limits.js';
import { accountWriteAllowance } from '../server/http/user-limit.js';
import { monthOf, usagePath } from '../server/storage/usage.js';
import { api } from './helpers/auth.js';
import { createViaApi, newTemplateBody, setupUser } from './helpers/templates.js';

const DAY = 24 * 60 * 60;
const PUBLIC_ADMIN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'js', 'admin');

describe('wait times in plain words', () => {
  it('uses minutes, hours or days', () => {
    assert.equal(waitWords(30), 'less than a minute');
    assert.equal(waitWords(120), '2 minutes');
    assert.equal(waitWords(3 * 3600), '3 hours');
    assert.equal(waitWords(DAY), '1 day');
    assert.equal(waitWords(9 * DAY + 5), '10 days');
  });
});

describe('save limit messages on the app page', () => {
  it('words a short rate limit with the wait and keeps the edits', () => {
    assert.equal(errorText({ error: 'rate_limited', retryAfter: 120 }),
      'Too many requests in a short time. Please wait 2 minutes and try again.');
    assert.equal(errorText({ error: 'rate_limited', retryAfter: 120 }, { flow: 'save' }),
      'Too many requests in a short time. Please wait 2 minutes and try again. Your changes are still here and kept on this device.');
  });

  it('words a used-up monthly allowance in days, not hours', () => {
    const text = errorText({ error: 'rate_limited', scope: 'month', retryAfter: 12 * DAY - 60 }, { flow: 'save' });
    assert.match(text, /this month's save allowance/);
    assert.match(text, /in 12 days/);
    assert.match(text, /Your changes are still here/);
    assert.doesNotMatch(text, / h /);
  });

  it('says saving is paused and that changes are kept', () => {
    assert.match(errorText({ error: 'service_paused' }), /Saving is paused until next month.*kept on this device/);
  });

  it('warns near the allowance and says when it is used up', () => {
    assert.equal(allowanceNotice({ used: 10, limit: 280 }), null);
    assert.equal(allowanceNotice(null), null);
    const near = allowanceNotice({ used: Math.ceil(280 * LIMITS.allowanceWarnAt), limit: 280 });
    assert.equal(near.kind, 'info');
    assert.match(near.parts.map((p) => (typeof p === 'string' ? p : p.strong)).join(''), /8\d %.*save allowance/);
    const used = allowanceNotice({ used: 280, limit: 280, retryAfter: 3 * DAY });
    assert.equal(used.kind, 'warn');
    assert.match(used.parts.map((p) => (typeof p === 'string' ? p : p.strong)).join(''), /in 3 days/);
  });

  it('reads the allowance header strictly', () => {
    assert.deepEqual(parseAllowance('250/280'), { used: 250, limit: 280 });
    assert.deepEqual(parseAllowance('300/280'), { used: 280, limit: 280 });
    assert.equal(parseAllowance('abc'), null);
    assert.equal(parseAllowance('5/0'), null);
    assert.equal(parseAllowance(null), null);
  });
});

describe('save limit messages in the admin console', () => {
  it('keeps the support edits and names the admin share', () => {
    assert.match(adminErrorText({ error: 'service_paused' }), /Saving is paused until next month.*still in the editor/);
    assert.match(adminErrorText({ error: 'rate_limited', retryAfter: 90 }), /Please wait 2 minutes and try again\. What you entered is still here\./);
    assert.match(adminErrorText({ error: 'rate_limited', scope: 'month', retryAfter: 5 * DAY }),
      /admin's save allowance for this month.*in 5 days.*still in the editor/);
    assert.equal(adminAllowanceNotice({ used: 1, limit: 560 }), null);
    assert.match(adminAllowanceNotice({ used: 500, limit: 560 }).parts.join(''), /Users' own saves are not affected/);
  });
});

describe('rate limit messages on views that failed to load', () => {
  it('speaks of requests and does not mention typed input on a list load', () => {
    const text = adminErrorText({ error: 'rate_limited', retryAfter: 45 }, { flow: 'load' });
    assert.match(text, /^Too many requests in a short time\. Please wait less than a minute and try again\.$/);
  });

  it('passes the load context from the users list, audit log and meters', () => {
    for (const file of ['users.js', 'audit.js', 'meters.js']) {
      const src = readFileSync(path.join(PUBLIC_ADMIN, file), 'utf8');
      assert.match(src, /showAdminError\([^)]*\{ flow: 'load' \}\)/, file);
    }
  });
});

describe('the server tells the page how much of the allowance is used', () => {
  it('sends X-Write-Allowance on saves and saveAllowance on GET /me', async () => {
    const t = await setupUser();
    const allowance = accountWriteAllowance(t.config.maxUsers);
    const res = await api(t.app, 'POST', '/api/templates', newTemplateBody('Office'), t.jar);
    assert.equal(res.status, 201, res.text);
    const header = parseAllowance(res.headers['x-write-allowance']);
    assert.ok(header, 'header missing');
    assert.equal(header.limit, allowance);
    assert.ok(header.used >= 2);
    const me = await api(t.app, 'GET', '/api/me', undefined, t.jar);
    assert.equal(me.json.saveAllowance.limit, allowance);
    assert.ok(me.json.saveAllowance.used >= header.used);
    assert.ok(me.json.saveAllowance.retryAfter > 0);
  });

  it('marks the monthly 429 with scope month, unlike the per-minute one', async () => {
    const t = await setupUser();
    await createViaApi(t, 'Home');
    const month = monthOf(t.clock.now());
    await t.ctx.usage.flush();
    const allowance = accountWriteAllowance(t.config.maxUsers);
    await t.ctx.secureStore.putJson(usagePath(month), { v: 1, writes: 100, accounts: { ['u:' + t.user.id]: allowance } });
    const res = await api(t.app, 'POST', '/api/templates', newTemplateBody('Office'), t.jar);
    assert.equal(res.status, 429);
    assert.equal(res.json.scope, 'month');
    const me = await api(t.app, 'GET', '/api/me', undefined, t.jar);
    assert.equal(me.json.saveAllowance.used, allowance);
  });
});
