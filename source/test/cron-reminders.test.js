/*
 * fillmycheque - tests for the reminder step of the daily job (cheques marked Scheduled)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { LIMITS } from '../public/js/shared/limits.js';
import { newId } from '../server/crypto/ids.js';
import { MailUnavailableError } from '../server/mail/relay-client.js';
import * as adminAccount from '../server/repo/admin-account.js';
import * as chequeDue from '../server/repo/cheque-due.js';
import * as cheques from '../server/repo/cheques.js';
import { updateUser, userPath } from '../server/repo/users.js';
import { pickReminders, runDaily } from '../server/routes/cron.js';
import { setupAdminApp } from './helpers/admin.js';
import { addUser, makeAuthApp } from './helpers/auth.js';

/** 05:00 UTC (09:00 in the UAE) on a day of December 2026, or of the given month. */
function at(day, month = 11) {
  return Date.UTC(2026, month, day, 5, 0, 0);
}

async function setup() {
  const t = makeAuthApp();
  const user = await addUser(t.ctx, { email: 'layla@example.net' });
  // Every write, by path, so a test can tell which files the job touched.
  t.written = [];
  const write = t.store.write;
  t.store.write = async (p, text, opts) => {
    t.written.push(p);
    return write(p, text, opts);
  };
  return { ...t, user };
}

/** Saves a record, marks it Scheduled and adds it to the due index, as the routes do. */
async function scheduled(t, owner, extra = {}, kind = 'u') {
  const item = await cheques.create(t.ctx, owner, {
    chequeDate: '2026-12-24', beneficiary: 'Layla Noor', amount: '1500.50', words: '', wordsLang: 'en',
    templateName: 'Home', chequeNo: '000123', note: '', ...extra
  });
  const out = await cheques.update(t.ctx, owner, item.id, { rev: 1, status: 'scheduled' });
  await chequeDue.upsert(t.ctx, { o: owner, k: kind, r: item.id, d: out.item.chequeDate },
    { today: '2026-12-01', liveIds: out.items.map((i) => i.id) });
  return out.item;
}

async function runOn(t, ms, options) {
  t.clock.set(ms);
  return runDaily(t.ctx, options);
}

function reminders(t) {
  return t.mail.captured.filter((m) => m.template.startsWith('cheque_due_'));
}

async function entries(t) {
  return (await chequeDue.read(t.ctx)).items;
}

describe('reminder step', () => {
  it('reads the index only and writes nothing on a day with nothing due', async () => {
    const t = await setup();
    await scheduled(t, t.user.id, { chequeDate: '2027-01-30' });
    t.written.length = 0;
    const out = await runOn(t, at(14));
    assert.deepEqual(out.reminders, { sent: 0, failed: 0, carried: 0, dropped: 0, skipped: 0 });
    assert.equal(t.written.includes(chequeDue.DUE_PATH), false);
    assert.equal(reminders(t).length, 0);
    // No index at all: nothing happens either.
    const empty = await setup();
    const res = await runOn(empty, at(14));
    assert.equal(res.ok, true);
    assert.equal(empty.written.includes(chequeDue.DUE_PATH), false);
  });

  it('sends each stage once: 10 days, 3 days and the day before, then drops the entry', async () => {
    const t = await setup();
    await scheduled(t, t.user.id);
    const sentOn = {};
    for (let day = 12; day <= 25; day++) {
      const before = reminders(t).length;
      await runOn(t, at(day));
      // A second run the same day sends nothing more.
      await runOn(t, at(day) + 3 * 60 * 60 * 1000);
      const got = reminders(t).slice(before);
      if (got.length) sentOn[day] = got;
    }
    assert.deepEqual(Object.keys(sentOn).map(Number), [14, 21, 23]);
    const [first] = sentOn[14];
    assert.equal(first.template, 'cheque_due_soon');
    assert.equal(first.to, 'layla@example.net');
    assert.deepEqual(first.data, {
      days: 10, chequeDate: '24-12-2026', beneficiary: 'Layla Noor', amount: '1,500.50', chequeNo: '000123', place: 'app'
    });
    assert.equal(sentOn[21][0].data.days, 3);
    assert.equal(sentOn[23][0].template, 'cheque_due_tomorrow');
    assert.equal('days' in sentOn[23][0].data, false);
    assert.deepEqual(await entries(t), [], 'dropped once the date has come');
  });

  it('a cheque scheduled late gets only the nearest reminder, never a burst', async () => {
    const t = await setup();
    await scheduled(t, t.user.id);
    // Scheduled 5 days before: one email "in 5 days".
    let out = await runOn(t, at(19));
    assert.equal(out.reminders.sent, 1);
    assert.equal(reminders(t)[0].data.days, 5);
    out = await runOn(t, at(20));
    assert.equal(out.reminders.sent, 0);
    // The 3-day stage still comes, then the day before.
    await runOn(t, at(22));
    await runOn(t, at(23));
    assert.deepEqual(reminders(t).map((m) => m.data.days || 1), [5, 2, 1]);
  });

  it('a missed stage is sent on the next run only while it still applies', async () => {
    const t = await setup();
    await scheduled(t, t.user.id);
    // No run on 14-20 December; 21 December is the 3-day stage.
    await runOn(t, at(21));
    assert.deepEqual(reminders(t).map((m) => m.data.days), [3]);
  });

  it('marks the stage of a cheque moved back to Printed as handled without an email, and goes on once it is scheduled again', async () => {
    const t = await setup();
    const item = await scheduled(t, t.user.id);
    await cheques.update(t.ctx, t.user.id, item.id, { rev: item.rev, status: 'printed' });
    const out = await runOn(t, at(14));
    assert.equal(out.reminders.sent, 0);
    assert.equal(out.reminders.skipped, 1);
    assert.equal(reminders(t).length, 0);
    assert.equal((await entries(t))[0].s, 10, 'no longer picked every day');
    t.written.length = 0;
    const quiet = await runOn(t, at(15));
    assert.equal(quiet.reminders.skipped, 0);
    assert.equal(t.written.includes(chequeDue.DUE_PATH), false);
    await cheques.update(t.ctx, t.user.id, item.id, { rev: item.rev + 1, status: 'scheduled' });
    await runOn(t, at(16));
    assert.equal(reminders(t).length, 0, 'the 10-day stage was handled');
    await runOn(t, at(21));
    assert.deepEqual(reminders(t).map((m) => m.data.days), [3]);
    // Cashed: no more reminders, and the entry goes when its date passes.
    await cheques.update(t.ctx, t.user.id, item.id, { rev: item.rev + 2, status: 'cashed' });
    await runOn(t, at(23));
    assert.equal(reminders(t).length, 1);
    const last = await runOn(t, at(24));
    assert.equal(last.reminders.dropped, 1);
    assert.deepEqual(await entries(t), []);
  });

  it('stale entries with older dates do not take the places of scheduled cheques', async () => {
    const t = await setup();
    const total = LIMITS.remindersPerRun;
    for (let i = 0; i < total; i++) {
      const item = await scheduled(t, t.user.id, { chequeDate: '2026-12-22', amount: String(i + 1) });
      await cheques.update(t.ctx, t.user.id, item.id, { rev: item.rev, status: 'cancelled' });
    }
    await scheduled(t, t.user.id, { chequeDate: '2026-12-24' });
    let out = await runOn(t, at(14));
    assert.equal(out.reminders.skipped, total);
    assert.equal(out.reminders.sent, 0, 'the scheduled cheque waits one run');
    out = await runOn(t, at(15));
    assert.equal(out.reminders.sent, 1);
    assert.equal(reminders(t)[0].data.chequeDate, '24-12-2026');
  });

  it('takes the places of a run in turns across accounts', async () => {
    const t = await setup();
    for (let i = 0; i < LIMITS.remindersPerRun + 5; i++) {
      await scheduled(t, t.user.id, { chequeDate: '2026-12-23', amount: String(i + 1) });
    }
    const omar = await addUser(t.ctx, { email: 'omar@example.org', name: 'Omar' });
    await scheduled(t, omar.id);
    const out = await runOn(t, at(14));
    assert.equal(out.reminders.sent, LIMITS.remindersPerRun);
    assert.ok(t.mail.captured.some((m) => m.to === 'omar@example.org' && m.template === 'cheque_due_soon'));
  });

  it('pickReminders alternates owners and keeps date order', () => {
    const due = [
      { e: { o: 'a', d: '2026-12-20' }, stage: 10 },
      { e: { o: 'a', d: '2026-12-21' }, stage: 10 },
      { e: { o: 'a', d: '2026-12-22' }, stage: 10 },
      { e: { o: 'b', d: '2026-12-23' }, stage: 10 }
    ];
    assert.deepEqual(pickReminders(due, 2).map((p) => p.e.o + p.e.d.slice(-2)), ['a20', 'b23']);
    assert.equal(pickReminders(due, 10).length, 4);
    assert.deepEqual(pickReminders([], 5), []);
  });

  it('drops entries of deleted records and deleted accounts, and skips blocked users', async () => {
    const t = await setup();
    const gone = await scheduled(t, t.user.id);
    const kept = await scheduled(t, t.user.id, { chequeDate: '2026-12-25' });
    await cheques.remove(t.ctx, t.user.id, gone.id);
    const omar = await addUser(t.ctx, { email: 'omar@example.org', name: 'Omar' });
    await scheduled(t, omar.id);
    await scheduled(t, omar.id, { chequeDate: '2027-02-01' });
    await t.store.delete(userPath(omar.id));
    const sara = await addUser(t.ctx, { email: 'sara@example.com', name: 'Sara' });
    await scheduled(t, sara.id);
    await updateUser(t.ctx, sara.id, (u) => ({ ...u, status: 'blocked' }));

    const out = await runOn(t, at(14));
    assert.equal(out.reminders.sent, 0, 'the kept cheque is 11 days away');
    assert.equal(out.reminders.dropped, 3, 'deleted record, and both of the deleted account');
    assert.equal(out.reminders.carried, 1, 'blocked user');
    const left = await entries(t);
    assert.deepEqual(left.map((e) => e.r).sort(), [kept.id, (await cheques.list(t.ctx, sara.id))[0].id].sort());
    assert.equal(left.find((e) => e.o === sara.id).s, null);
    assert.ok(!left.some((e) => e.o === omar.id));
  });

  it('gives a failed send back and retries it on the next run', async () => {
    const t = await setup();
    await scheduled(t, t.user.id);
    t.mail.fail = true;
    const out = await runOn(t, at(14));
    assert.deepEqual(out.reminders, { sent: 0, failed: 1, carried: 0, dropped: 0, skipped: 0 });
    assert.equal((await entries(t))[0].s, null, 'released');
    t.mail.fail = false;
    const next = await runOn(t, at(15));
    assert.equal(next.reminders.sent, 1);
    assert.equal(reminders(t)[0].data.days, 9);
    assert.equal((await entries(t))[0].s, 10);
  });

  it('stops default sends for the run once the relay says its quota is used', async () => {
    const t = await setup();
    for (let i = 0; i < 7; i++) await scheduled(t, t.user.id);
    // One email left above the reserve kept for security notices.
    t.mail.remaining = LIMITS.gmailReserve + 1;
    const out = await runOn(t, at(14));
    assert.equal(out.reminders.sent, 1);
    assert.equal(out.reminders.failed, 4);
    assert.equal(out.reminders.carried, 2, 'the second batch is not tried');
    assert.equal((await entries(t)).filter((e) => e.s === 10).length, 1);
    t.mail.remaining = 100;
    const next = await runOn(t, at(15));
    assert.equal(next.reminders.sent, 6);
  });

  it('sends at most remindersPerRun emails per run, oldest cheque date first', async () => {
    const t = await setup();
    const total = LIMITS.remindersPerRun + 2;
    for (let i = 0; i < total; i++) await scheduled(t, t.user.id, { chequeDate: i < 2 ? '2026-12-23' : '2026-12-24', amount: String(i + 1) });
    const out = await runOn(t, at(14));
    assert.equal(out.reminders.sent, LIMITS.remindersPerRun);
    assert.equal(out.reminders.carried, 2);
    assert.deepEqual(reminders(t).slice(0, 2).map((m) => m.data.chequeDate), ['23-12-2026', '23-12-2026']);
    const next = await runOn(t, at(15));
    assert.equal(next.reminders.sent, 2);
  });

  it('starts no new batch after the step\'s share of the run time', async () => {
    const t = await setup();
    for (let i = 0; i < 8; i++) await scheduled(t, t.user.id);
    const out = await runOn(t, at(14), {
      elapsedMs: () => (reminders(t).length >= LIMITS.reminderBatch ? LIMITS.reminderStepBudgetMs + 1 : 0)
    });
    assert.equal(out.reminders.sent, LIMITS.reminderBatch);
    assert.equal(out.reminders.carried, 8 - LIMITS.reminderBatch);
    assert.equal((await entries(t)).filter((e) => e.s === null).length, 8 - LIMITS.reminderBatch, 'given back');
  });

  it('passes a short relay timeout to every reminder send', async () => {
    const t = await setup();
    await scheduled(t, t.user.id);
    const seen = [];
    const send = t.mail.send;
    t.mail.send = async (...args) => {
      seen.push(args[4]);
      return send(...args);
    };
    await runOn(t, at(14));
    assert.deepEqual(seen, [{ timeoutMs: LIMITS.reminderSendTimeoutMs }]);
  });

  it('writes the email in the account\'s language', async () => {
    const t = await setup();
    await updateUser(t.ctx, t.user.id, (u) => ({ ...u, lang: 'ar' }));
    await scheduled(t, t.user.id);
    await runOn(t, at(23));
    assert.equal(reminders(t)[0].template, 'cheque_due_tomorrow');
    assert.equal(reminders(t)[0].lang, 'ar');
  });

  it('a workspace cheque goes to the admin address with a workspace link', async () => {
    const t = await setupAdminApp();
    const { workspaceId } = await adminAccount.ensureWorkspaceId(t.ctx, await adminAccount.get(t.ctx));
    await scheduled(t, workspaceId, {}, 'w');
    t.clock.set(at(14));
    const out = await runDaily(t.ctx);
    assert.equal(out.reminders.sent, 1);
    const mail = reminders(t)[0];
    assert.equal(mail.to, 'admin@example.test');
    assert.equal(mail.data.place, 'ws');
  });

  it('drops workspace entries that are not the admin\'s workspace', async () => {
    const t = await setupAdminApp();
    const stray = newId();
    await scheduled(t, stray, {}, 'w');
    t.clock.set(at(14));
    const out = await runDaily(t.ctx);
    assert.equal(out.reminders.dropped, 1);
    assert.equal(reminders(t).length, 0);
  });

  it('an older relay without the templates counts as a failed send and is retried', async () => {
    const t = await setup();
    await scheduled(t, t.user.id);
    const send = t.mail.send;
    t.mail.send = async (template, ...rest) => {
      if (template.startsWith('cheque_')) throw new MailUnavailableError('bad_template');
      return send(template, ...rest);
    };
    const out = await runOn(t, at(14));
    assert.equal(out.reminders.failed, 1);
    assert.equal((await entries(t))[0].s, null);
  });
});

describe('due index', () => {
  it('claims a stage only while it is still due, and releases only what it claimed', async () => {
    const t = await setup();
    const item = await scheduled(t, t.user.id);
    const pick = { o: t.user.id, r: item.id, stage: 10 };
    const first = await chequeDue.claim(t.ctx, [pick], { today: '2026-12-14' });
    assert.deepEqual(first, [{ o: t.user.id, r: item.id, stage: 10, prevS: null }]);
    assert.deepEqual(await chequeDue.claim(t.ctx, [pick], { today: '2026-12-14' }), [], 'a second run claims nothing');
    await chequeDue.claim(t.ctx, [{ ...pick, stage: 3 }], { today: '2026-12-21' });
    // Releasing the old claim does not undo the newer stage.
    assert.equal(await chequeDue.release(t.ctx, first), false);
    assert.equal((await entries(t))[0].s, 3);
  });

  it('removes an owner\'s entries with one write, and none without entries', async () => {
    const t = await setup();
    await scheduled(t, t.user.id);
    const other = newId();
    await chequeDue.upsert(t.ctx, { o: other, k: 'u', r: newId(), d: '2026-12-30' }, { today: '2026-12-01' });
    t.written.length = 0;
    assert.equal(await chequeDue.removeOwner(t.ctx, t.user.id), true);
    assert.equal(await chequeDue.removeOwner(t.ctx, t.user.id), false);
    assert.deepEqual(t.written, [chequeDue.DUE_PATH]);
    assert.deepEqual((await entries(t)).map((e) => e.o), [other]);
  });

  it('keeps no cheque details, only ids and dates', async () => {
    const t = await setup();
    await scheduled(t, t.user.id);
    const value = (await t.ctx.secureStore.getJson(chequeDue.DUE_PATH)).value;
    assert.deepEqual(Object.keys(value.items[0]).sort(), ['d', 'k', 'o', 'r', 's']);
    assert.doesNotMatch(JSON.stringify(value), /Layla|1500/);
  });
});

describe('records of deleted accounts', () => {
  it('the daily job removes a records file without an account and keeps the workspace records', async () => {
    const t = await setupAdminApp();
    const { workspaceId } = await adminAccount.ensureWorkspaceId(t.ctx, await adminAccount.get(t.ctx));
    await scheduled(t, workspaceId, {}, 'w');
    const user = await addUser(t.ctx, { email: 'layla@example.net' });
    await scheduled(t, user.id);
    const stray = newId();
    await scheduled(t, stray);
    const out = await runDaily(t.ctx);
    assert.ok(out.purged.orphans >= 1);
    const keys = [...t.store.dump().keys()];
    assert.equal(keys.includes(cheques.chequesPath(stray)), false);
    assert.equal(keys.includes(cheques.chequesPath(workspaceId)), true);
    assert.equal(keys.includes(cheques.chequesPath(user.id)), true);
  });
});
