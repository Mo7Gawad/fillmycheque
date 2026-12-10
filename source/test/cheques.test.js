/*
 * fillmycheque - tests for cheque records (/api/cheques and /api/admin/workspace/cheques)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { LIMITS } from '../public/js/shared/limits.js';
import { newId } from '../server/crypto/ids.js';
import { accountWriteAllowance } from '../server/http/user-limit.js';
import * as adminAccount from '../server/repo/admin-account.js';
import * as chequeDue from '../server/repo/cheque-due.js';
import { chequesPath } from '../server/repo/cheques.js';
import { monthOf, usagePath } from '../server/storage/usage.js';
import { adminApi, setupAdminApp } from './helpers/admin.js';
import { addUser, api, signIn } from './helpers/auth.js';
import { CookieJar } from './helpers/http.js';
import { addSecondUser, setupUser } from './helpers/templates.js';

// T0 is 2026-12-07 08:00 UTC: 12:00 on 7 Dec in the UAE.
const BASE = '/api/cheques';
const WS = '/api/admin/workspace/cheques';

function recordBody(extra = {}) {
  return {
    chequeDate: '2026-12-24',
    beneficiary: 'Layla Noor',
    amount: '1,500.5',
    words: 'One Thousand Five Hundred Dirhams and Fifty Fils Only',
    wordsLang: 'en',
    templateName: 'Home – Epson',
    ...extra
  };
}

async function create(t, extra, jar = t.jar, base = BASE) {
  const res = await api(t.app, 'POST', base, recordBody(extra), jar);
  assert.equal(res.status, 201, res.text);
  return res.json.item;
}

function patch(t, item, body, jar = t.jar, base = BASE) {
  return api(t.app, 'PATCH', base + '/' + item.id, { rev: item.rev, ...body }, jar);
}

async function dueItems(t) {
  return (await chequeDue.read(t.ctx)).items;
}

function storedRecord(id, extra = {}) {
  const at = '2026-12-01T08:00:00.000Z';
  return {
    id, rev: 1, status: 'printed', prev: null, chequeDate: '2026-12-24', beneficiary: 'B', amount: '10.00', words: '',
    wordsLang: 'en', templateName: '', chequeNo: '', note: '', createdAt: at, updatedAt: at,
    statusAt: { printed: at, scheduled: null, cashed: null, cancelled: null }, ...extra
  };
}

describe('cheque records: create, list, change and delete', () => {
  it('creates a Printed record with normalised values and lists it', async () => {
    const t = await setupUser();
    const item = await create(t, { chequeNo: '000123', note: ' Rent  January ' });
    assert.match(item.id, /^[A-Za-z0-9_-]{22}$/);
    assert.equal(item.rev, 1);
    assert.equal(item.status, 'printed');
    assert.equal(item.prev, null);
    assert.equal(item.amount, '1500.50');
    assert.equal(item.beneficiary, 'Layla Noor');
    assert.equal(item.chequeNo, '000123');
    assert.equal(item.note, 'Rent January');
    assert.equal(item.templateName, 'Home – Epson');
    assert.equal(item.statusAt.printed, new Date(t.clock.now()).toISOString());
    assert.equal(item.statusAt.scheduled, null);

    const res = await api(t.app, 'GET', BASE, undefined, t.jar);
    assert.equal(res.status, 200);
    assert.deepEqual(res.json.items, [item]);
    assert.deepEqual(res.json.limits, { max: LIMITS.chequeRecordsMax, scheduledMax: LIMITS.chequeScheduledMax });
  });

  it('stores the records encrypted in one file per owner', async () => {
    const t = await setupUser();
    await create(t);
    const raw = (await t.store.read(chequesPath(t.user.id))).text;
    assert.doesNotMatch(raw, /Layla|1500/);
    assert.equal((await t.ctx.secureStore.getJson(chequesPath(t.user.id))).value.items.length, 1);
  });

  it('sorts by cheque date, then by creation', async () => {
    const t = await setupUser();
    const late = await create(t, { chequeDate: '2027-01-05' });
    t.clock.advance(1000);
    const early = await create(t, { chequeDate: '2026-12-10' });
    t.clock.advance(1000);
    const sameDay = await create(t, { chequeDate: '2026-12-10' });
    const res = await api(t.app, 'GET', BASE, undefined, t.jar);
    assert.deepEqual(res.json.items.map((i) => i.id), [early.id, sameDay.id, late.id]);
  });

  it('walks the statuses and steps back one at a time', async () => {
    const t = await setupUser();
    let item = await create(t);
    const step = async (status, expect = 200) => {
      const res = await patch(t, item, { status });
      assert.equal(res.status, expect, status + ' ' + res.text);
      if (expect === 200) item = res.json.item;
      return res;
    };
    await step('scheduled');
    assert.equal(item.rev, 2);
    assert.ok(item.statusAt.scheduled);
    await step('cashed');
    // Mis-click: back to Scheduled, then to Printed.
    await step('scheduled');
    await step('printed');
    assert.equal(item.status, 'printed');
    // Two steps at once are refused.
    const bad = await step('cashed', 400);
    assert.deepEqual(bad.json, { error: 'invalid_input', field: 'status' });
    // Cancel from Scheduled, then step back to Scheduled.
    await step('scheduled');
    await step('cancelled');
    assert.equal(item.prev, 'scheduled');
    assert.equal((await step('printed', 400)).json.field, 'status');
    await step('scheduled');
    assert.equal(item.prev, null);
    // The same status again writes nothing.
    const writes = t.store.writes;
    await step('scheduled');
    assert.equal(t.store.writes, writes);
  });

  it('edits only the number and the note; details cannot change', async () => {
    const t = await setupUser();
    const item = await create(t);
    let res = await patch(t, item, { chequeNo: 'AB-9', note: 'Deposit' });
    assert.equal(res.status, 200);
    assert.equal(res.json.item.chequeNo, 'AB-9');
    assert.equal(res.json.item.note, 'Deposit');
    const current = res.json.item;
    for (const field of ['amount', 'beneficiary', 'chequeDate', 'words', 'id']) {
      res = await patch(t, current, { [field]: 'x' });
      assert.equal(res.status, 400, field);
      assert.deepEqual(res.json, { error: 'invalid_input', field });
    }
    res = await patch(t, item, { rev: 2, note: '' });
    assert.equal(res.json.item.note, '');
  });

  it('answers 409 conflict with the current record for an old revision', async () => {
    const t = await setupUser();
    const item = await create(t);
    assert.equal((await patch(t, item, { status: 'scheduled' })).status, 200);
    const res = await patch(t, item, { status: 'cancelled' });
    assert.equal(res.status, 409);
    assert.equal(res.json.error, 'conflict');
    assert.equal(res.json.current.status, 'scheduled');
    assert.equal(res.json.current.rev, 2);
    assert.equal(res.json.current.beneficiary, 'Layla Noor');
  });

  it('deletes a record; unknown ids answer 404', async () => {
    const t = await setupUser();
    const item = await create(t);
    assert.deepEqual((await api(t.app, 'DELETE', BASE + '/' + item.id, undefined, t.jar)).json, { ok: true });
    assert.equal((await api(t.app, 'DELETE', BASE + '/' + item.id, undefined, t.jar)).status, 404);
    assert.equal((await patch(t, item, { status: 'scheduled' })).status, 404);
    assert.equal((await api(t.app, 'DELETE', BASE + '/not-an-id', undefined, t.jar)).status, 404);
    assert.deepEqual((await api(t.app, 'GET', BASE, undefined, t.jar)).json.items, []);
  });
});

describe('cheque records: input checks', () => {
  it('refuses bad values of every field and unknown fields', async () => {
    const t = await setupUser();
    const cases = [
      ['chequeDate', '24-12-2026'], ['chequeDate', '2026-02-30'], ['chequeDate', '2024-12-06'], ['chequeDate', '2031-12-08'],
      ['chequeDate', undefined],
      ['beneficiary', ''], ['beneficiary', 'x'.repeat(201)], ['beneficiary', 'Lay‮la'], ['beneficiary', 'a\nb\u0007'],
      ['beneficiary', 12],
      ['amount', '0'], ['amount', '-1'], ['amount', '1.234'], ['amount', '1000000000000'], ['amount', 1500], ['amount', undefined],
      ['words', 'x'.repeat(301)], ['words', 'a​b'],
      ['wordsLang', 'fr'],
      ['templateName', '⚠ Added'], ['templateName', 'x'.repeat(61)],
      ['chequeNo', 'no 1'], ['chequeNo', 'x'.repeat(21)],
      ['note', 'x'.repeat(141)], ['note', 'a‮b']
    ];
    for (const [field, value] of cases) {
      const res = await api(t.app, 'POST', BASE, recordBody({ [field]: value }), t.jar);
      assert.equal(res.status, 400, field + ' ' + JSON.stringify(value));
      assert.deepEqual(res.json, { error: 'invalid_input', field }, field + ' ' + JSON.stringify(value));
      t.clock.advance(4000);
    }
    const extra = await api(t.app, 'POST', BASE, { ...recordBody(), status: 'cashed' }, t.jar);
    assert.deepEqual(extra.json, { error: 'invalid_input', field: 'status' });
    assert.deepEqual((await api(t.app, 'GET', BASE, undefined, t.jar)).json.items, []);
  });

  it('accepts the oldest and the furthest dates, and optional fields left out', async () => {
    const t = await setupUser();
    await create(t, { chequeDate: '2024-12-07' });
    await create(t, { chequeDate: '2031-12-07', templateName: '', words: '' });
    const res = await api(t.app, 'POST', BASE, { chequeDate: '2026-12-24', beneficiary: 'شركة النور', amount: '20' }, t.jar);
    assert.equal(res.status, 201);
    assert.equal(res.json.item.wordsLang, 'en');
    assert.equal(res.json.item.chequeNo, '');
  });

  it('checks the patch body', async () => {
    const t = await setupUser();
    const item = await create(t);
    for (const [body, field] of [[{ rev: 0 }, 'rev'], [{ rev: '1' }, 'rev'], [{}, 'rev'], [{ rev: 1, status: 'void' }, 'status'],
      [{ rev: 1, chequeNo: 'x y' }, 'chequeNo'], [{ rev: 1, note: 'x'.repeat(141) }, 'note']]) {
      const res = await api(t.app, 'PATCH', BASE + '/' + item.id, body, t.jar);
      assert.deepEqual(res.json, { error: 'invalid_input', field }, JSON.stringify(body));
    }
  });

  it('needs a session and the page origin', async () => {
    const t = await setupUser();
    assert.equal((await api(t.app, 'GET', BASE, undefined, new CookieJar())).status, 401);
    assert.equal((await api(t.app, 'POST', BASE, recordBody(), new CookieJar())).status, 401);
    assert.equal((await api(t.app, 'POST', BASE, recordBody(), t.jar, { origin: 'https://evil.example' })).status, 403);
  });
});

describe('cheque records: owners are kept apart', () => {
  it('another user cannot see, change or delete a record', async () => {
    const t = await setupUser();
    const omar = await addSecondUser(t);
    const item = await create(t);
    assert.deepEqual((await api(t.app, 'GET', BASE, undefined, omar.jar)).json.items, []);
    assert.equal((await patch(t, item, { status: 'scheduled' }, omar.jar)).status, 404);
    assert.equal((await api(t.app, 'DELETE', BASE + '/' + item.id, undefined, omar.jar)).status, 404);
    assert.equal((await api(t.app, 'GET', BASE, undefined, t.jar)).json.items[0].status, 'printed');
  });

  it('the admin workspace has its own records, and neither side reaches the other', async () => {
    const t = await setupAdminApp();
    await addUser(t.ctx, { email: 'layla@example.net' });
    const userJar = await signIn(t, 'layla@example.net');
    const userItem = await create(t, {}, userJar);
    const wsItem = await create(t, { beneficiary: 'Admin payee' }, t.admin.jar, WS);
    const ws = (await adminApi(t, 'GET', WS)).json.items;
    assert.deepEqual(ws.map((i) => i.id), [wsItem.id]);
    assert.deepEqual((await api(t.app, 'GET', BASE, undefined, userJar)).json.items.map((i) => i.id), [userItem.id]);
    assert.equal((await patch(t, userItem, { status: 'scheduled' }, t.admin.jar, WS)).status, 404);
    assert.equal((await patch(t, wsItem, { status: 'scheduled' }, userJar)).status, 404);
    // A user cookie cannot use the workspace routes, nor the admin cookie the user routes.
    assert.equal((await api(t.app, 'GET', WS, undefined, userJar)).status, 401);
    assert.equal((await api(t.app, 'GET', BASE, undefined, t.admin.jar)).status, 401);
    const workspaceId = (await adminAccount.get(t.ctx)).account.workspaceId;
    assert.ok(t.store.dump().has(chequesPath(workspaceId)));
  });

  it('a workspace record scheduled goes into the index as the admin\'s', async () => {
    const t = await setupAdminApp();
    const item = await create(t, {}, t.admin.jar, WS);
    assert.equal((await patch(t, item, { status: 'scheduled' }, t.admin.jar, WS)).status, 200);
    const workspaceId = (await adminAccount.get(t.ctx)).account.workspaceId;
    assert.deepEqual(await dueItems(t), [{ o: workspaceId, k: 'w', r: item.id, d: '2026-12-24', s: null }]);
  });
});

describe('cheque records: limits', () => {
  it('refuses a record past the most an account keeps', async () => {
    const t = await setupUser();
    const items = Array.from({ length: LIMITS.chequeRecordsMax }, () => storedRecord(newId()));
    await t.ctx.secureStore.putJson(chequesPath(t.user.id), { v: 1, items });
    const res = await api(t.app, 'POST', BASE, recordBody(), t.jar);
    assert.equal(res.status, 409);
    assert.deepEqual(res.json, { error: 'record_limit', max: LIMITS.chequeRecordsMax });
  });

  it('refuses scheduling past the most Scheduled records', async () => {
    const t = await setupUser();
    const items = Array.from({ length: LIMITS.chequeScheduledMax }, () => storedRecord(newId(), { status: 'scheduled' }));
    const extra = storedRecord(newId());
    await t.ctx.secureStore.putJson(chequesPath(t.user.id), { v: 1, items: [...items, extra] });
    const res = await patch(t, extra, { status: 'scheduled' });
    assert.equal(res.status, 409);
    assert.deepEqual(res.json, { error: 'scheduled_limit', max: LIMITS.chequeScheduledMax });
    // Cancelling is still possible.
    assert.equal((await patch(t, extra, { status: 'cancelled' })).status, 200);
  });

  it('stops writes at the content share of the budget, keeping the list', async () => {
    const t = await setupUser();
    const item = await create(t);
    const month = monthOf(t.clock.now());
    await t.ctx.secureStore.putJson(usagePath(month), { v: 1, writes: LIMITS.blobWriteLimit * LIMITS.contentWriteBudgetShare });
    const writes = t.store.writes;
    for (const res of [await api(t.app, 'POST', BASE, recordBody(), t.jar), await patch(t, item, { status: 'scheduled' }),
      await api(t.app, 'DELETE', BASE + '/' + item.id, undefined, t.jar)]) {
      assert.equal(res.status, 503);
      assert.equal(res.json.error, 'service_paused');
    }
    assert.equal(t.store.writes, writes);
    assert.equal((await api(t.app, 'GET', BASE, undefined, t.jar)).status, 200);
  });

  it('stops one account at its monthly allowance and charges record writes to it', async () => {
    const t = await setupUser();
    const omar = await addSecondUser(t);
    const month = monthOf(t.clock.now());
    const before = await t.ctx.usage.getAccountWrites(month, 'u:' + t.user.id);
    await create(t);
    assert.equal(await t.ctx.usage.getAccountWrites(month, 'u:' + t.user.id), before + 1);
    await t.ctx.usage.flush();
    await t.ctx.secureStore.putJson(usagePath(month), { v: 1, writes: 100, accounts: { ['u:' + t.user.id]: accountWriteAllowance(t.config.maxUsers) } });
    const res = await api(t.app, 'POST', BASE, recordBody(), t.jar);
    assert.equal(res.status, 429);
    assert.equal(res.json.scope, 'month');
    assert.equal((await api(t.app, 'POST', BASE, recordBody(), omar.jar)).status, 201);
  });
});

describe('cheque records: the reminder index', () => {
  it('scheduling a future cheque adds one entry; scheduling again keeps it without a write', async () => {
    const t = await setupUser();
    let item = await create(t);
    let writes = t.store.writes;
    let res = await patch(t, item, { status: 'scheduled' });
    item = res.json.item;
    // The record and the index.
    assert.equal(t.store.writes - writes, 2);
    assert.deepEqual(await dueItems(t), [{ o: t.user.id, k: 'u', r: item.id, d: '2026-12-24', s: null }]);

    // Mark the 10-day reminder as handled, as the daily job does.
    await chequeDue.claim(t.ctx, [{ o: t.user.id, r: item.id, stage: 10 }], { today: '2026-12-14' });
    item = (await patch(t, item, { status: 'printed' })).json.item;
    writes = t.store.writes;
    res = await patch(t, item, { status: 'scheduled' });
    assert.equal(res.status, 200);
    assert.equal(t.store.writes - writes, 1, 'only the record');
    assert.deepEqual(await dueItems(t), [{ o: t.user.id, k: 'u', r: item.id, d: '2026-12-24', s: 10 }]);
  });

  it('cashing, cancelling and deleting leave the index alone', async () => {
    const t = await setupUser();
    let item = await create(t);
    item = (await patch(t, item, { status: 'scheduled' })).json.item;
    const writes = t.store.writes;
    item = (await patch(t, item, { status: 'cashed' })).json.item;
    assert.equal(t.store.writes - writes, 1);
    await api(t.app, 'DELETE', BASE + '/' + item.id, undefined, t.jar);
    assert.equal((await dueItems(t)).length, 1, 'removed lazily by the daily job');
  });

  it('a cheque dated today or earlier gets no entry', async () => {
    const t = await setupUser();
    for (const chequeDate of ['2026-12-07', '2026-11-30']) {
      const item = await create(t, { chequeDate });
      const writes = t.store.writes;
      assert.equal((await patch(t, item, { status: 'scheduled' })).status, 200);
      assert.equal(t.store.writes - writes, 1);
    }
    assert.deepEqual(await dueItems(t), []);
    // Tomorrow is still in time.
    const item = await create(t, { chequeDate: '2026-12-08' });
    await patch(t, item, { status: 'scheduled' });
    assert.equal((await dueItems(t)).length, 1);
  });

  it('drops passed entries and entries of deleted records of the same owner when it writes', async () => {
    const t = await setupUser();
    const gone = newId();
    const other = newId();
    await t.ctx.secureStore.putJson(chequeDue.DUE_PATH, { v: 1, items: [
      { o: t.user.id, k: 'u', r: gone, d: '2026-12-20', s: null },
      { o: other, k: 'u', r: newId(), d: '2026-12-20', s: 10 },
      { o: other, k: 'u', r: newId(), d: '2026-12-01', s: null }
    ] });
    const item = await create(t);
    await patch(t, item, { status: 'scheduled' });
    const items = await dueItems(t);
    assert.deepEqual(items.map((e) => e.o + ':' + e.d), [other + ':2026-12-20', t.user.id + ':2026-12-24']);
  });

  it('a failed index write still answers with the saved record and says reminders are not set', async () => {
    const t = await setupUser();
    const item = await create(t);
    const original = t.ctx.secureStore.updateJson;
    let tries = 0;
    t.ctx.secureStore.updateJson = async (pathname, ...rest) => {
      if (pathname === chequeDue.DUE_PATH) {
        tries += 1;
        throw new Error('store down');
      }
      return original(pathname, ...rest);
    };
    try {
      const res = await patch(t, item, { status: 'scheduled' });
      assert.equal(res.status, 200);
      assert.equal(res.json.item.status, 'scheduled');
      assert.equal(res.json.reminders, false);
    } finally {
      t.ctx.secureStore.updateJson = original;
    }
    assert.equal(tries, 2, 'tried twice');
    assert.ok(t.log.lines.some((l) => l.includes('cheque_due_failed')));
  });

  it('a first failed index write is tried again and reminders are set', async () => {
    const t = await setupUser();
    const item = await create(t);
    const original = t.ctx.secureStore.updateJson;
    let tries = 0;
    t.ctx.secureStore.updateJson = async (pathname, ...rest) => {
      if (pathname === chequeDue.DUE_PATH && tries++ === 0) throw new Error('conflict');
      return original(pathname, ...rest);
    };
    try {
      const res = await patch(t, item, { status: 'scheduled' });
      assert.equal(res.status, 200);
      assert.equal(res.json.reminders, undefined);
    } finally {
      t.ctx.secureStore.updateJson = original;
    }
    assert.equal((await chequeDue.read(t.ctx)).items.length, 1);
  });
});
