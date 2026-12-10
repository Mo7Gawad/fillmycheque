/*
 * fillmycheque - tests for the cheque records page and the record question after a print (helpers without a page)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  FILTERS, STATUS_ICONS, cardActions, dayText, filterCounts, focusKeyOf, nextRunDay, reminderNote, restoreFocus, statusText,
  upcomingReminders, viewItems
} from '../public/js/app/cheques.js';
import { endpointsFor } from '../public/js/app/endpoints.js';
import { RECORD_TTL_MS, createRecordPrompt, errorMessage, recordBody, takeArmed } from '../public/js/app/record-prompt.js';
import { normaliseAmount } from '../public/js/shared/cheques.js';
import { validBeneficiary, validChequeDate, validChequeNo, validNote, validWords } from '../server/validate.js';
import { LIMITS } from '../public/js/shared/limits.js';

const APP_JS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'js', 'app');
const read = (name) => readFileSync(path.join(APP_JS, name), 'utf8');

function rec(id, status, chequeDate, extra = {}) {
  return { id, status, chequeDate, createdAt: '2026-12-01T00:00:00.000Z', prev: null, ...extra };
}

/** A window stand-in: afterprint listeners and timers run by hand. */
function fakeWindow() {
  const listeners = {};
  const timers = [];
  return {
    addEventListener: (name, fn) => {
      (listeners[name] = listeners[name] || []).push(fn);
    },
    fire: (name) => (listeners[name] || []).forEach((fn) => fn()),
    setTimeout: (fn) => timers.push(fn),
    runTimers: () => timers.splice(0).forEach((fn) => fn())
  };
}

describe('cheque records page helpers', () => {
  it('counts records per filter', () => {
    const items = [rec('a', 'printed', '2026-12-24'), rec('b', 'scheduled', '2026-12-24'), rec('c', 'scheduled', '2026-12-30'),
      rec('d', 'cancelled', '2026-11-01', { prev: 'printed' })];
    assert.deepEqual(filterCounts(items), { all: 4, printed: 1, scheduled: 2, cashed: 0, cancelled: 1 });
    assert.deepEqual([...FILTERS], ['all', 'printed', 'scheduled', 'cashed', 'cancelled']);
  });

  it('shows upcoming cheques first by date, then past ones newest first', () => {
    const items = [rec('past-old', 'cashed', '2026-10-01'), rec('soon', 'scheduled', '2026-12-12'), rec('later', 'printed', '2027-01-05'),
      rec('past-new', 'cashed', '2026-12-01'), rec('today', 'printed', '2026-12-10')];
    assert.deepEqual(viewItems(items, 'all', '2026-12-10').map((i) => i.id), ['today', 'soon', 'later', 'past-new', 'past-old']);
    assert.deepEqual(viewItems(items, 'cashed', '2026-12-10').map((i) => i.id), ['past-new', 'past-old']);
    assert.deepEqual(viewItems(items, 'cancelled', '2026-12-10'), []);
  });

  it('offers the next step, cancelling and the step back of each status', () => {
    assert.deepEqual(cardActions({ status: 'printed' }), { next: 'scheduled', cancel: true, back: null });
    assert.deepEqual(cardActions({ status: 'scheduled' }), { next: 'cashed', cancel: true, back: 'printed' });
    assert.deepEqual(cardActions({ status: 'cashed' }), { next: null, cancel: false, back: 'scheduled' });
    assert.deepEqual(cardActions({ status: 'cancelled', prev: 'scheduled' }), { next: null, cancel: false, back: 'scheduled' });
  });

  it('lists the reminder days still to come as the daily job sends them, only for Scheduled records', () => {
    // 05:00 UTC is 09:00 in the UAE, when the daily job runs.
    const at = (d, hour, min = 0) => Date.UTC(2026, 11, d, hour, min);
    const sched = (d, hour, min, date = '2026-12-24') => rec('a', 'scheduled', date, { statusAt: { scheduled: new Date(at(d, hour, min)).toISOString() } });
    assert.equal(nextRunDay(at(10, 4, 59)), '2026-12-10');
    assert.equal(nextRunDay(at(10, 5)), '2026-12-11');
    assert.deepEqual(upcomingReminders(sched(9, 10, 0), at(10, 3)), ['2026-12-14', '2026-12-21', '2026-12-23']);
    // Scheduled inside the 10-day stage after the run: the nearest reminder goes on the next run.
    assert.deepEqual(upcomingReminders(sched(15, 5, 30), at(15, 6)), ['2026-12-16', '2026-12-21', '2026-12-23']);
    // That run is over: only the later stages are left.
    assert.deepEqual(upcomingReminders(sched(15, 5, 30), at(16, 6)), ['2026-12-21', '2026-12-23']);
    // On a stage day after the run, the email of the day has gone already.
    assert.deepEqual(upcomingReminders(sched(1, 6, 0), at(14, 6)), ['2026-12-21', '2026-12-23']);
    assert.deepEqual(upcomingReminders(sched(1, 6, 0), at(24, 3)), []);
    assert.equal(upcomingReminders(rec('a', 'printed', '2026-12-24'), at(10, 3)), null);
    assert.equal(upcomingReminders(rec('a', 'cashed', '2026-12-24'), at(10, 3)), null);
  });

  it('words the reminder line for today, passed dates and no reminder left', () => {
    const at = (d, hour) => Date.UTC(2026, 11, d, hour);
    const item = (date) => rec('a', 'scheduled', date, { statusAt: { scheduled: '2026-12-01T06:00:00.000Z' } });
    assert.equal(reminderNote(item('2026-12-24'), at(24, 3)).key, 'app.cheques.remindersToday');
    assert.equal(reminderNote(item('2026-12-20'), at(24, 3)).key, 'app.cheques.remindersNone');
    assert.equal(reminderNote(item('2026-12-25'), at(24, 6)).key, 'app.cheques.remindersDone');
    assert.deepEqual(reminderNote(item('2026-12-25'), at(24, 3)), { key: 'app.cheques.reminders', dates: ['2026-12-24'] });
    assert.equal(reminderNote(rec('a', 'printed', '2026-12-25'), at(24, 3)), null);
  });

  it('keeps keyboard focus on the record and action after the list is drawn again', () => {
    function el(attrs = {}, children = []) {
      const node = {
        attrs, children, parent: null, disabled: Boolean(attrs.disabled), focused: false,
        getAttribute: (n) => (Object.prototype.hasOwnProperty.call(attrs, n) ? attrs[n] : null),
        focus() {
          focusedEl = node;
        },
        closest(sel) {
          let n = node;
          while (n && !(sel === '[data-id]' && n.attrs['data-id'])) n = n.parent;
          return n || null;
        },
        contains(other) {
          let n = other;
          while (n) {
            if (n === node) return true;
            n = n.parent;
          }
          return false;
        },
        querySelectorAll(sel) {
          const out = [];
          const walk = (n) => n.children.forEach((c) => {
            if (sel === '[data-id]' ? c.attrs['data-id'] : c.attrs['data-action']) out.push(c);
            walk(c);
          });
          walk(node);
          return out;
        }
      };
      children.forEach((c) => {
        c.parent = node;
      });
      return node;
    }
    let focusedEl = null;
    const draw = (busy, actions = ['next', 'cancel', 'delete']) => {
      const buttons = actions.map((a) => el({ 'data-action': a, disabled: busy }));
      return el({}, [el({ 'data-id': 'r1' }, buttons), el({ 'data-id': 'r2' }, [el({ 'data-action': 'next' })])]);
    };
    const title = el({ id: 'cheques-title' });
    const before = draw(false);
    const clicked = before.children[0].children[0];
    const key = focusKeyOf(clicked, before);
    assert.deepEqual(key, { id: 'r1', action: 'next' });
    assert.equal(focusKeyOf(title, before), null);
    // While busy: the card holds focus and the action is kept.
    const busy = draw(true);
    assert.deepEqual(restoreFocus(key, busy, title), key);
    assert.equal(focusedEl, busy.children[0]);
    // Done: back on the same action.
    const done = draw(false);
    assert.equal(restoreFocus(key, done, title), null);
    assert.equal(focusedEl, done.children[0].children[0]);
    // The action is gone (cancelled): the record's first action.
    const cancelled = draw(false, ['back', 'delete']);
    restoreFocus({ id: 'r1', action: 'cancel' }, cancelled, title);
    assert.equal(focusedEl, cancelled.children[0].children[0]);
    // The record is gone (deleted or filtered out): the page title.
    restoreFocus({ id: 'gone', action: 'delete' }, done, title);
    assert.equal(focusedEl, title);
  });

  it('words each status, with an icon as well as words', () => {
    assert.equal(statusText('cashed'), 'Cashed by beneficiary');
    assert.equal(statusText('scheduled'), 'Scheduled');
    for (const s of ['printed', 'scheduled', 'cashed', 'cancelled']) assert.ok(STATUS_ICONS[s]);
    assert.equal(dayText('2026-12-24', new Date(2026, 11, 10).getTime()), '24 Dec');
    assert.equal(dayText('2027-01-02', new Date(2026, 11, 10).getTime()), '2 Jan 2027');
  });

  it('explains record errors', () => {
    const text = (err) => errorMessage(err).parts.map((p) => (typeof p === 'string' ? p : p.strong)).join('');
    assert.match(text({ error: 'record_limit', status: 409 }), /300/);
    assert.match(text({ error: 'scheduled_limit', status: 409 }), /100/);
    assert.match(text({ error: 'conflict', status: 409 }), /another window/);
    assert.match(text({ error: 'not_found', status: 404 }), /no longer exists/);
    assert.match(text({ error: 'offline', status: 0 }), /.+/);
  });

  it('builds the record API paths for users and the workspace', () => {
    assert.equal(endpointsFor('/app').cheques(), '/api/cheques');
    assert.equal(endpointsFor('/app').cheques('abc'), '/api/cheques/abc');
    assert.equal(endpointsFor('/admin/workspace').cheques('abc'), '/api/admin/workspace/cheques/abc');
  });
});

describe('the record question after a print', () => {
  it('is armed for 30 minutes after a real print', () => {
    const now = 1_000_000;
    assert.equal(takeArmed(null, now), null);
    assert.deepEqual(takeArmed({ snapshot: { payee: 'A' }, at: now }, now + RECORD_TTL_MS), { payee: 'A' });
    assert.equal(takeArmed({ snapshot: { payee: 'A' }, at: now }, now + RECORD_TTL_MS + 1), null);
    assert.equal(takeArmed({ snapshot: { payee: 'A' }, at: now }, now - 1), null);
  });

  it('asks once after the armed print, never without arming, and only when allowed', () => {
    const win = fakeWindow();
    let now = 0;
    let allowed = true;
    const asked = [];
    const prompt = createRecordPrompt({ win, now: () => now, canAsk: () => allowed, ask: (s) => asked.push(s) });
    // A print from the browser menu (nothing armed).
    win.fire('afterprint');
    win.runTimers();
    assert.deepEqual(asked, []);
    prompt.arm({ payee: 'Layla' });
    win.fire('afterprint');
    win.runTimers();
    assert.deepEqual(asked, [{ payee: 'Layla' }]);
    // Only once per arming.
    win.fire('afterprint');
    win.runTimers();
    assert.equal(asked.length, 1);
    // Expired.
    prompt.arm({ payee: 'Omar' });
    now += RECORD_TTL_MS + 1;
    win.fire('afterprint');
    win.runTimers();
    assert.equal(asked.length, 1);
    // Disarmed by a test print.
    prompt.arm({ payee: 'Sara' });
    prompt.disarm();
    win.fire('afterprint');
    win.runTimers();
    assert.equal(asked.length, 1);
    // Signed out or offline.
    allowed = false;
    prompt.arm({ payee: 'Nadia' });
    win.fire('afterprint');
    win.runTimers();
    assert.equal(asked.length, 1);
  });

  it('builds a record the server accepts, with the printed words', () => {
    const snapshot = { amount: '1500.5', words: 'Custom Wording Only', wordsLang: 'en', templateName: 'Home' };
    const { body } = recordBody({ date: '2026-12-24', payee: ' Layla  Noor ', amount: '1,500.50', chequeNo: ' 12 ', note: ' rent ' }, snapshot);
    assert.deepEqual(body, {
      chequeDate: '2026-12-24', beneficiary: 'Layla Noor', amount: '1500.50', words: 'Custom Wording Only', wordsLang: 'en',
      templateName: 'Home', chequeNo: '12', note: 'rent'
    });
    const today = '2026-12-10';
    assert.equal(validChequeDate(body.chequeDate, today), body.chequeDate);
    assert.equal(validBeneficiary(body.beneficiary), body.beneficiary);
    assert.equal(normaliseAmount(body.amount), body.amount);
    assert.equal(validWords(body.words), body.words);
    assert.equal(validChequeNo(body.chequeNo), body.chequeNo);
    assert.equal(validNote(body.note, LIMITS.chequeNoteMax), body.note);
  });

  it('words a corrected amount again in the printed language', () => {
    const en = recordBody({ date: '2026-12-24', payee: 'A', amount: '20' }, { amount: '1500', words: 'Old', wordsLang: 'en' });
    assert.equal(en.body.words, 'Twenty Dirhams Only');
    const ar = recordBody({ date: '2026-12-24', payee: 'A', amount: '20' }, { amount: '', wordsLang: 'ar' });
    assert.equal(ar.body.wordsLang, 'ar');
    assert.match(ar.body.words, /عشرون/);
  });

  it('names the first field to correct', () => {
    const ok = { date: '2026-12-24', payee: 'A', amount: '20' };
    assert.equal(recordBody({ ...ok, date: '' }).error, 'date');
    assert.equal(recordBody({ ...ok, payee: '  ' }).error, 'payee');
    assert.equal(recordBody({ ...ok, payee: 'x'.repeat(201) }).error, 'payee');
    assert.equal(recordBody({ ...ok, amount: '0' }).error, 'amount');
    assert.equal(recordBody({ ...ok, chequeNo: 'no 1' }).error, 'no');
    assert.equal(recordBody({ ...ok, note: 'x'.repeat(141) }).error, 'note');
  });
});

describe('the page code', () => {
  it('arms the record question only for a real print, never for a test print', () => {
    const main = read('main.js');
    const fn = (name) => {
      const start = main.indexOf('function ' + name + '(');
      return main.slice(start, main.indexOf('\n}\n', start));
    };
    assert.match(fn('printCheque'), /recordPrompt\.arm\(recordSnapshot\(\)\)/);
    assert.doesNotMatch(fn('testPrint'), /recordPrompt\.arm/);
    assert.match(fn('testPrint'), /recordPrompt\.disarm\(\)/);
  });

  it('loads the records page on demand', () => {
    const main = read('main.js');
    assert.match(main, /await import\('\.\/cheques\.js'\)/);
    assert.doesNotMatch(main, /from '\.\/cheques\.js'/);
  });

  it('builds the DOM without HTML strings', () => {
    for (const name of ['cheques.js', 'record-prompt.js']) {
      assert.doesNotMatch(read(name), /innerHTML|outerHTML|insertAdjacentHTML|document\.write/, name);
    }
  });
});
