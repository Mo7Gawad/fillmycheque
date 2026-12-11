/*
 * fillmycheque - tests for the templates API (/api/templates/*)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { newId } from '../server/crypto/ids.js';
import * as audit from '../server/repo/audit.js';
import * as directory from '../server/repo/directory.js';
import * as templates from '../server/repo/templates.js';
import { readActivity } from '../server/routes/me.js';
import { CookieJar } from './helpers/http.js';
import { api, signIn } from './helpers/auth.js';
import { addSecondUser, createViaApi, legacyFields, newTemplateBody, sampleFields, setupUser, standardCheque } from './helpers/templates.js';

const DAY = 24 * 60 * 60 * 1000;

function withField(key, value) {
  const fields = sampleFields();
  fields[key] = value;
  return { name: 'Test', fields, nudge: { x: 0, y: 0 } };
}

async function dirEntry(t, id) {
  return (await directory.get(t.ctx)).users.find((e) => e.id === id);
}

describe('templates: create, list, read, save, delete', () => {
  it('runs the full happy path', async () => {
    const t = await setupUser();
    let res = await api(t.app, 'GET', '/api/templates', undefined, t.jar);
    assert.equal(res.status, 200);
    assert.deepEqual(res.json, { items: [] });

    res = await api(t.app, 'POST', '/api/templates', newTemplateBody('Home – Epson'), t.jar);
    assert.equal(res.status, 201);
    const tpl = res.json.template;
    assert.equal(tpl.name, 'Home – Epson');
    assert.equal(tpl.rev, 1);
    assert.equal(tpl.updatedBy, 'user');
    assert.equal(tpl.origin, null);
    assert.equal(tpl.photoOnline, false);
    assert.deepEqual(tpl.fields, sampleFields());
    assert.equal(tpl.v, undefined);
    assert.equal((await dirEntry(t, t.user.id)).templates, 1);

    res = await api(t.app, 'GET', '/api/templates', undefined, t.jar);
    assert.equal(res.json.items.length, 1);
    assert.deepEqual(Object.keys(res.json.items[0]).sort(),
      ['createdAt', 'id', 'name', 'origin', 'photoOnline', 'prevUntil', 'rev', 'updatedAt', 'updatedBy']);

    res = await api(t.app, 'GET', '/api/templates/' + tpl.id, undefined, t.jar);
    assert.equal(res.status, 200);
    assert.deepEqual(res.json.template, tpl);

    const fields = sampleFields();
    fields.figures.x = 134.5;
    t.clock.advance(1000);
    res = await api(t.app, 'PUT', '/api/templates/' + tpl.id, { baseRev: 1, name: 'Home V2', fields, nudge: { x: 0.5, y: -0.25 } }, t.jar);
    assert.equal(res.status, 200);
    assert.equal(res.json.template.rev, 2);
    assert.equal(res.json.template.name, 'Home V2');
    assert.equal(res.json.template.fields.figures.x, 134.5);
    assert.deepEqual(res.json.template.nudge, { x: 0.5, y: -0.25 });
    assert.notEqual(res.json.template.updatedAt, tpl.updatedAt);
    const item = (await api(t.app, 'GET', '/api/templates', undefined, t.jar)).json.items[0];
    assert.equal(item.name, 'Home V2');
    assert.equal(item.rev, 2);

    // A save without name keeps the name.
    res = await api(t.app, 'PUT', '/api/templates/' + tpl.id, { baseRev: 2, fields, nudge: { x: 0, y: 0 } }, t.jar);
    assert.equal(res.json.template.name, 'Home V2');
    assert.equal(res.json.template.rev, 3);

    res = await api(t.app, 'DELETE', '/api/templates/' + tpl.id, undefined, t.jar);
    assert.deepEqual(res.json, { ok: true });
    assert.equal((await api(t.app, 'GET', '/api/templates/' + tpl.id, undefined, t.jar)).status, 404);
    assert.deepEqual((await api(t.app, 'GET', '/api/templates', undefined, t.jar)).json.items, []);
    assert.equal((await dirEntry(t, t.user.id)).templates, 0);
    assert.equal(t.store.dump().has(templates.templatePath(t.user.id, tpl.id)), false);
    assert.equal((await api(t.app, 'DELETE', '/api/templates/' + tpl.id, undefined, t.jar)).status, 404);
  });

  it('stores templates encrypted under random ids, never by name', async () => {
    const t = await setupUser();
    const tpl = await createViaApi(t, 'Office cheque book');
    const paths = [...t.store.dump().keys()].filter((p) => p.startsWith('templates/'));
    assert.deepEqual(paths.sort(), [templates.indexPath(t.user.id), templates.templatePath(t.user.id, tpl.id)].sort());
    for (const p of paths) {
      const text = t.store.dump().get(p).text;
      assert.ok(!text.includes('Office'));
      assert.ok(!text.includes('136.5'));
    }
  });

  it('needs a session and a same-origin request', async () => {
    const t = await setupUser();
    const tpl = await createViaApi(t);
    assert.equal((await api(t.app, 'GET', '/api/templates', undefined, new CookieJar())).status, 401);
    assert.equal((await api(t.app, 'GET', '/api/templates/' + tpl.id, undefined, new CookieJar())).status, 401);
    const res = await api(t.app, 'POST', '/api/templates', newTemplateBody('X'), t.jar, { origin: 'https://evil.example' });
    assert.equal(res.status, 403);
    assert.equal(res.json.error, 'bad_origin');
    const del = await api(t.app, 'DELETE', '/api/templates/' + tpl.id, undefined, t.jar, { origin: null });
    assert.equal(del.status, 403);
  });

  it('answers 404 for malformed and unknown ids', async () => {
    const t = await setupUser();
    assert.equal((await api(t.app, 'GET', '/api/templates/not-an-id', undefined, t.jar)).status, 404);
    assert.equal((await api(t.app, 'GET', '/api/templates/' + newId(), undefined, t.jar)).status, 404);
    const body = { baseRev: 1, fields: sampleFields(), nudge: { x: 0, y: 0 } };
    assert.equal((await api(t.app, 'PUT', '/api/templates/' + newId(), body, t.jar)).status, 404);
    assert.equal((await api(t.app, 'POST', '/api/templates/' + newId() + '/ack', {}, t.jar)).status, 404);
  });
});

describe('templates: validation', () => {
  async function create(t, body) {
    return api(t.app, 'POST', '/api/templates', body, t.jar);
  }

  it('accepts the x, y and nudge boundaries and rounds to 0.01 mm', async () => {
    const t = await setupUser();
    const fields = sampleFields();
    fields.date = { x: -20, y: -20, w: 5, pt: null };
    fields.payee = { x: 215, y: 125, w: 210, pt: null };
    fields.figures = { x: 136.456, y: 54.444, w: 36.996, pt: null };
    const res = await create(t, { name: 'Edges', fields, nudge: { x: -25, y: 25 } });
    assert.equal(res.status, 201);
    assert.deepEqual(res.json.template.fields.date, { x: -20, y: -20, w: 5, pt: null });
    assert.deepEqual(res.json.template.fields.payee, { x: 215, y: 125, w: 210, pt: null });
    assert.deepEqual(res.json.template.fields.figures, { x: 136.46, y: 54.44, w: 37, pt: null });
    assert.deepEqual(res.json.template.nudge, { x: -25, y: 25 });
    const nudge = await create(t, { name: 'Nudge', fields: sampleFields(), nudge: { x: 1.234, y: -0.005 } });
    assert.equal(nudge.status, 201);
    assert.equal(nudge.json.template.nudge.x, 1.23);
  });

  it('refuses positions outside the ranges', async () => {
    const t = await setupUser();
    const bad = [
      { x: -20.01, y: 0, pt: null }, { x: 215.01, y: 0, pt: null },
      { x: 0, y: -20.01, pt: null }, { x: 0, y: 125.01, pt: null },
      { x: '10', y: 0, pt: null }, { x: Number.NaN, y: 0, pt: null }, { x: 0, pt: null },
      { x: 0, y: 0, pt: null, w: 4.99 }, { x: 0, y: 0, pt: null, w: 210.01 }, { x: 0, y: 0, pt: null, w: '40' },
      { x: 0, y: 0, pt: null, size: 40 }, null, 'payee'
    ];
    for (const value of bad) {
      const res = await create(t, withField('payee', value));
      assert.equal(res.status, 400, JSON.stringify(value));
      assert.deepEqual(res.json, { error: 'invalid_input', field: 'fields' });
    }
    const missing = sampleFields();
    delete missing.words2;
    assert.equal((await create(t, { name: 'X', fields: missing, nudge: { x: 0, y: 0 } })).status, 400);
    const extra = { ...sampleFields(), memo: { x: 0, y: 0, pt: null } };
    assert.equal((await create(t, { name: 'X', fields: extra, nudge: { x: 0, y: 0 } })).status, 400);
  });

  it('checks text size: null or 6-16 pt rounded to 0.25, line 2 always follows line 1', async () => {
    const t = await setupUser();
    for (const pt of [5.99, 16.01, '10', 0]) {
      assert.equal((await create(t, withField('date', { x: 1, y: 1, pt }))).status, 400, String(pt));
    }
    const fields = sampleFields();
    fields.date.pt = 6;
    fields.payee.pt = 16;
    fields.words1.pt = 10.1;
    fields.words2.pt = 12;
    fields.figures.pt = 9.88;
    const res = await create(t, { name: 'Sizes', fields, nudge: { x: 0, y: 0 } });
    assert.equal(res.status, 201);
    const f = res.json.template.fields;
    assert.equal(f.date.pt, 6);
    assert.equal(f.payee.pt, 16);
    assert.equal(f.words1.pt, 10);
    assert.equal(f.words2.pt, null);
    assert.equal(f.figures.pt, 10);
    const omitted = sampleFields();
    delete omitted.date.pt;
    assert.equal((await create(t, { name: 'No pt', fields: omitted, nudge: { x: 0, y: 0 } })).json.template.fields.date.pt, null);
  });

  it('checks the nudge', async () => {
    const t = await setupUser();
    for (const nudge of [{ x: 25.01, y: 0 }, { x: 0, y: -25.01 }, { x: 0 }, { x: 0, y: 0, z: 0 }, [0, 0], null]) {
      const res = await create(t, { name: 'N', fields: sampleFields(), nudge });
      assert.equal(res.status, 400, JSON.stringify(nudge));
      assert.equal(res.json.field, 'nudge');
    }
  });

  it('checks the name and normalises whitespace', async () => {
    const t = await setupUser();
    for (const name of ['', '   ', 'a'.repeat(61), 'bad\u0007name', 'bi‮di', 'zero​width', 42, null]) {
      const res = await create(t, { ...newTemplateBody(), name });
      assert.equal(res.status, 400, JSON.stringify(name));
      assert.equal(res.json.field, 'name');
    }
    const res = await create(t, { ...newTemplateBody(), name: '  Home \t  Epson  ' });
    assert.equal(res.json.template.name, 'Home Epson');
    assert.equal((await create(t, { ...newTemplateBody(), name: 'b'.repeat(60) })).status, 201);
  });

  it('refuses duplicate names, case-insensitively, on create and rename', async () => {
    const t = await setupUser();
    await createViaApi(t, 'Home');
    let res = await api(t.app, 'POST', '/api/templates', newTemplateBody('HOME'), t.jar);
    assert.equal(res.status, 409);
    assert.deepEqual(res.json, { error: 'name_taken' });
    const office = await createViaApi(t, 'Office');
    res = await api(t.app, 'PUT', '/api/templates/' + office.id, { baseRev: 1, name: 'home', fields: sampleFields(), nudge: { x: 0, y: 0 } }, t.jar);
    assert.equal(res.status, 409);
    assert.equal(res.json.error, 'name_taken');
    // Changing only the case of its own name is fine.
    res = await api(t.app, 'PUT', '/api/templates/' + office.id, { baseRev: 1, name: 'OFFICE', fields: sampleFields(), nudge: { x: 0, y: 0 } }, t.jar);
    assert.equal(res.status, 200);
    assert.equal(res.json.template.name, 'OFFICE');
  });

  it('refuses the 21st template', async () => {
    const t = await setupUser();
    for (let i = 1; i <= 20; i++) {
      // Spread out so the per-account write limit is not reached.
      t.clock.advance(5000);
      await createViaApi(t, 'Book ' + i);
    }
    t.clock.advance(5000);
    const res = await api(t.app, 'POST', '/api/templates', newTemplateBody('Book 21'), t.jar);
    assert.equal(res.status, 409);
    assert.deepEqual(res.json, { error: 'template_limit' });
    assert.equal((await api(t.app, 'GET', '/api/templates', undefined, t.jar)).json.items.length, 20);
    assert.equal((await dirEntry(t, t.user.id)).templates, 20);
  });

  it('never accepts cheque content or other unknown fields', async () => {
    const t = await setupUser();
    let res = await api(t.app, 'POST', '/api/templates', { ...newTemplateBody(), payee: 'Ahmed Ali' }, t.jar);
    assert.equal(res.status, 400);
    assert.deepEqual(res.json, { error: 'invalid_input', field: 'payee' });
    res = await api(t.app, 'POST', '/api/templates', { ...newTemplateBody(), amount: '1500.00' }, t.jar);
    assert.equal(res.status, 400);
    const tpl = await createViaApi(t);
    res = await api(t.app, 'PUT', '/api/templates/' + tpl.id, { baseRev: 1, fields: sampleFields(), nudge: { x: 0, y: 0 }, date: '07-12-2026' }, t.jar);
    assert.equal(res.status, 400);
    assert.equal(res.json.field, 'date');
    res = await api(t.app, 'PUT', '/api/templates/' + tpl.id, { baseRev: 1, fields: sampleFields(), nudge: { x: 0, y: 0 }, rev: 9 }, t.jar);
    assert.equal(res.status, 400);
    res = await api(t.app, 'POST', '/api/templates/' + tpl.id + '/ack', { origin: null }, t.jar);
    assert.equal(res.status, 400);
    assert.ok(!JSON.stringify([...t.store.dump().values()]).includes('Ahmed'));
  });

  it('checks baseRev', async () => {
    const t = await setupUser();
    const tpl = await createViaApi(t);
    for (const baseRev of [0, -1, 1.5, '1', null, undefined]) {
      const res = await api(t.app, 'PUT', '/api/templates/' + tpl.id, { baseRev, fields: sampleFields(), nudge: { x: 0, y: 0 } }, t.jar);
      assert.equal(res.status, 400, String(baseRev));
      assert.equal(res.json.field, 'baseRev');
    }
  });
});

describe('templates: access between users', () => {
  it('gives 404 for every route on another user\'s template id', async () => {
    const t = await setupUser();
    const tpl = await createViaApi(t, 'Layla home');
    const omar = await addSecondUser(t);
    const base = '/api/templates/' + tpl.id;
    const body = { baseRev: 1, fields: sampleFields(), nudge: { x: 0, y: 0 } };
    const calls = [
      ['GET', base], ['PUT', base, body], ['DELETE', base], ['POST', base + '/revert', {}],
      ['POST', base + '/ack', {}], ['GET', base + '/photo'], ['DELETE', base + '/photo']
    ];
    for (const [method, path, b] of calls) {
      const res = await api(t.app, method, path, b, omar.jar);
      assert.equal(res.status, 404, method + ' ' + path);
    }
    assert.deepEqual((await api(t.app, 'GET', '/api/templates', undefined, omar.jar)).json.items, []);
    // Layla's template is untouched.
    const res = await api(t.app, 'GET', base, undefined, t.jar);
    assert.equal(res.json.template.rev, 1);
    assert.equal(res.json.template.name, 'Layla home');
  });

  it('keeps names unique per user only', async () => {
    const t = await setupUser();
    await createViaApi(t, 'Home');
    const omar = await addSecondUser(t);
    assert.equal((await api(t.app, 'POST', '/api/templates', newTemplateBody('Home'), omar.jar)).status, 201);
  });
});

describe('templates: optimistic concurrency', () => {
  it('answers 409 with the current rev, time and author to the second save on the same base', async () => {
    const t = await setupUser();
    const tpl = await createViaApi(t);
    const fields = sampleFields();
    fields.date.x = 121;
    const first = await api(t.app, 'PUT', '/api/templates/' + tpl.id, { baseRev: 1, fields, nudge: { x: 0, y: 0 } }, t.jar);
    assert.equal(first.status, 200);
    fields.date.x = 119;
    const second = await api(t.app, 'PUT', '/api/templates/' + tpl.id, { baseRev: 1, fields, nudge: { x: 0, y: 0 } }, t.jar);
    assert.equal(second.status, 409);
    assert.deepEqual(second.json, {
      error: 'conflict',
      current: { rev: 2, updatedAt: first.json.template.updatedAt, updatedBy: 'user' }
    });
    const now = await api(t.app, 'GET', '/api/templates/' + tpl.id, undefined, t.jar);
    assert.equal(now.json.template.fields.date.x, 121);
  });

  it('answers 409 when another save lands between the read and the write', async () => {
    const t = await setupUser();
    const tpl = await createViaApi(t);
    const path = templates.templatePath(t.user.id, tpl.id);
    const inner = t.store.write;
    let raced = false;
    t.store.write = async (p, text, opts) => {
      if (p === path && !raced && opts && opts.ifMatch) {
        raced = true;
        // Another device saves rev 2 first, through the repository.
        const fields = sampleFields();
        fields.payee.x = 30;
        await templates.saveTemplate(t.ctx, t.user.id, tpl.id, { baseRev: 1, fields, nudge: { x: 0, y: 0 }, updatedBy: 'user' });
      }
      return inner(p, text, opts);
    };
    const res = await api(t.app, 'PUT', '/api/templates/' + tpl.id, { baseRev: 1, fields: sampleFields(), nudge: { x: 1, y: 1 } }, t.jar);
    assert.ok(raced);
    assert.equal(res.status, 409);
    assert.equal(res.json.error, 'conflict');
    assert.equal(res.json.current.rev, 2);
    t.store.write = inner;
    const now = await api(t.app, 'GET', '/api/templates/' + tpl.id, undefined, t.jar);
    assert.equal(now.json.template.fields.payee.x, 30);
    assert.deepEqual(now.json.template.nudge, { x: 0, y: 0 });
  });

  it('retries when only a flag changed in between (same rev)', async () => {
    const t = await setupUser();
    const tpl = await createViaApi(t);
    const path = templates.templatePath(t.user.id, tpl.id);
    const inner = t.store.write;
    let raced = false;
    t.store.write = async (p, text, opts) => {
      if (p === path && !raced && opts && opts.ifMatch) {
        raced = true;
        await templates.setPhotoFlag(t.ctx, t.user.id, tpl.id, true);
      }
      return inner(p, text, opts);
    };
    const res = await api(t.app, 'PUT', '/api/templates/' + tpl.id, { baseRev: 1, fields: sampleFields(), nudge: { x: 1, y: 1 } }, t.jar);
    t.store.write = inner;
    assert.equal(res.status, 200);
    assert.equal(res.json.template.rev, 2);
    assert.equal(res.json.template.photoOnline, true);
  });
});

describe('templates: admin changes, revert and acknowledge', () => {
  async function adminOverwrite(t, tpl) {
    const found = await templates.getTemplate(t.ctx, t.user.id, tpl.id);
    const { index } = await templates.getIndex(t.ctx, t.user.id);
    const item = index.items.find((i) => i.id === tpl.id);
    const keptUntil = new Date(t.clock.now() + 30 * DAY).toISOString();
    await templates.keepPrevious(t.ctx, t.user.id, tpl.id, found.template, item, keptUntil);
    const fields = sampleFields();
    fields.figures.x = 134.5;
    const saved = await templates.saveTemplate(t.ctx, t.user.id, tpl.id, {
      baseRev: found.template.rev, fields, nudge: { x: 0, y: 0 }, updatedBy: 'admin',
      origin: { kind: 'edited', at: new Date(t.clock.now()).toISOString(), note: 'Amount moved 2 mm left', changed: ['figures'], ack: false },
      prevUntil: keptUntil
    });
    return { saved, keptUntil };
  }

  it('shows the admin badge, then the user reverts to the kept version', async () => {
    const t = await setupUser();
    const tpl = await createViaApi(t, 'Home');
    const { keptUntil } = await adminOverwrite(t, tpl);

    let item = (await api(t.app, 'GET', '/api/templates', undefined, t.jar)).json.items[0];
    assert.equal(item.updatedBy, 'admin');
    assert.equal(item.origin.kind, 'edited');
    assert.equal(item.origin.ack, false);
    assert.equal(item.prevUntil, keptUntil);
    let res = await api(t.app, 'GET', '/api/templates/' + tpl.id, undefined, t.jar);
    assert.equal(res.json.template.fields.figures.x, 134.5);

    t.clock.advance(DAY);
    res = await api(t.app, 'POST', '/api/templates/' + tpl.id + '/revert', {}, t.jar);
    assert.equal(res.status, 200);
    assert.equal(res.json.template.fields.figures.x, 136.5);
    assert.equal(res.json.template.rev, 3);
    assert.equal(res.json.template.origin, null);
    assert.equal(res.json.template.updatedBy, 'user');
    item = (await api(t.app, 'GET', '/api/templates', undefined, t.jar)).json.items[0];
    assert.equal(item.origin, null);
    assert.equal(item.prevUntil, null);
    assert.equal(item.rev, 3);
    assert.equal(t.store.dump().has(templates.prevPath(t.user.id, tpl.id)), false);

    const events = await audit.list(t.ctx, { action: 'user.reverted_admin_change' });
    assert.equal(events.items.length, 1);
    assert.equal(events.items[0].actor, 'user');
    assert.equal(events.items[0].userId, t.user.id);
    assert.equal(events.items[0].userEmail, null);
    assert.equal(events.items[0].templateId, tpl.id);
    assert.equal(events.items[0].detail, 'Amount X 13.8 cm → 14 cm');
    const activity = await readActivity(t.ctx, t.user.id);
    assert.equal(activity[0].action, 'user.reverted_admin_change');
    assert.equal(activity[0].revertable, false);
    // The user's own action does not count as unread.
    assert.equal((await api(t.app, 'GET', '/api/me', undefined, t.jar)).json.activityUnread, 0);

    res = await api(t.app, 'POST', '/api/templates/' + tpl.id + '/revert', {}, t.jar);
    assert.equal(res.status, 404);
    assert.deepEqual(res.json, { error: 'nothing_to_revert' });
  });

  it('answers 409 conflict when the page shows an older revision than the stored one', async () => {
    const t = await setupUser();
    const tpl = await createViaApi(t, 'Home');
    const { saved } = await adminOverwrite(t, tpl);
    // Tab 1 saves new positions after the admin change (rev 2 -> 3).
    const fields = sampleFields();
    fields.date.x = 120;
    const save = await api(t.app, 'PUT', '/api/templates/' + tpl.id, { baseRev: saved.rev, fields, nudge: { x: 0, y: 0 } }, t.jar);
    assert.equal(save.status, 200);
    // Tab 2 still shows rev 2 and asks to revert.
    let res = await api(t.app, 'POST', '/api/templates/' + tpl.id + '/revert', { baseRev: saved.rev }, t.jar);
    assert.equal(res.status, 409);
    assert.equal(res.json.error, 'conflict');
    assert.equal(res.json.current.rev, save.json.template.rev);
    res = await api(t.app, 'GET', '/api/templates/' + tpl.id, undefined, t.jar);
    assert.equal(res.json.template.fields.date.x, 120);
    // With the current revision the revert goes ahead.
    res = await api(t.app, 'POST', '/api/templates/' + tpl.id + '/revert', { baseRev: save.json.template.rev }, t.jar);
    assert.equal(res.status, 200);
    for (const bad of [0, 1.5, '3', null]) {
      const r = await api(t.app, 'POST', '/api/templates/' + tpl.id + '/revert', { baseRev: bad }, t.jar);
      assert.equal(r.status, 400, JSON.stringify(bad));
    }
  });

  it('refuses to revert after 30 days or without a kept version', async () => {
    const t = await setupUser();
    const tpl = await createViaApi(t, 'Home');
    let res = await api(t.app, 'POST', '/api/templates/' + tpl.id + '/revert', {}, t.jar);
    assert.equal(res.status, 404);
    assert.equal(res.json.error, 'nothing_to_revert');
    await adminOverwrite(t, tpl);
    t.clock.advance(30 * DAY);
    // Sessions last 7 days: sign in again.
    t.jar = await signIn(t, 'layla@example.net');
    res = await api(t.app, 'POST', '/api/templates/' + tpl.id + '/revert', {}, t.jar);
    assert.equal(res.status, 404);
    assert.equal(res.json.error, 'nothing_to_revert');
    res = await api(t.app, 'GET', '/api/templates/' + tpl.id, undefined, t.jar);
    assert.equal(res.json.template.fields.figures.x, 134.5);
  });

  it('acknowledging hides the banner flag in the template and the list', async () => {
    const t = await setupUser();
    const tpl = await createViaApi(t, 'Home');
    await adminOverwrite(t, tpl);
    let res = await api(t.app, 'POST', '/api/templates/' + tpl.id + '/ack', {}, t.jar);
    assert.deepEqual(res.json, { ok: true });
    const item = (await api(t.app, 'GET', '/api/templates', undefined, t.jar)).json.items[0];
    assert.equal(item.origin.ack, true);
    assert.equal(item.origin.kind, 'edited');
    res = await api(t.app, 'GET', '/api/templates/' + tpl.id, undefined, t.jar);
    assert.equal(res.json.template.origin.ack, true);
    assert.equal(res.json.template.rev, 2);
    // A second acknowledge writes nothing.
    const writes = t.store.writes;
    assert.equal((await api(t.app, 'POST', '/api/templates/' + tpl.id + '/ack', {}, t.jar)).status, 200);
    assert.equal(t.store.writes, writes);
  });

  it('keeps the badge on a save without changes and clears it on a real change', async () => {
    const t = await setupUser();
    const tpl = await createViaApi(t, 'Home');
    const { saved } = await adminOverwrite(t, tpl);
    let res = await api(t.app, 'PUT', '/api/templates/' + tpl.id, { baseRev: saved.rev, name: 'Home renamed', fields: saved.fields, nudge: saved.nudge }, t.jar);
    assert.equal(res.status, 200);
    assert.equal(res.json.template.origin.kind, 'edited');
    assert.equal(res.json.template.origin.ack, true);
    assert.equal(res.json.template.updatedBy, 'user');
    const fields = structuredClone(saved.fields);
    fields.date.y = 27;
    res = await api(t.app, 'PUT', '/api/templates/' + tpl.id, { baseRev: res.json.template.rev, fields, nudge: saved.nudge }, t.jar);
    assert.equal(res.json.template.origin, null);
    const item = (await api(t.app, 'GET', '/api/templates', undefined, t.jar)).json.items[0];
    assert.equal(item.origin, null);
  });

  it('deleting a template also deletes its kept version', async () => {
    const t = await setupUser();
    const tpl = await createViaApi(t, 'Home');
    await adminOverwrite(t, tpl);
    assert.ok(t.store.dump().has(templates.prevPath(t.user.id, tpl.id)));
    assert.equal((await api(t.app, 'DELETE', '/api/templates/' + tpl.id, undefined, t.jar)).status, 200);
    assert.equal(t.store.dump().has(templates.prevPath(t.user.id, tpl.id)), false);
  });
});

describe('templates: repository details', () => {
  it('describes changes for the audit log', () => {
    const a = { fields: sampleFields(), nudge: { x: 0, y: 0 } };
    const b = structuredClone(a);
    assert.equal(templates.describeChanges(a, b), null);
    b.fields.figures.x = 134.5;
    b.fields.date.pt = 10;
    b.nudge.y = 1;
    assert.deepEqual(templates.changedKeys(a, b), ['date', 'figures', 'nudge']);
    assert.equal(templates.describeChanges(a, b), 'Date size auto → 10; Amount X 14 cm → 13.8 cm; Whole print Y 0 cm → 0.1 cm');
  });

  it('keeps two decimal places in the audit detail', () => {
    const a = { fields: sampleFields(), nudge: { x: 0, y: 0 } };
    const b = structuredClone(a);
    a.fields.figures.x = 120;
    b.fields.figures.x = 96.55;
    assert.equal(templates.describeChanges(a, b), 'Amount X 12.35 cm → 10 cm');
  });

  it('removes the new file again when the index cannot be updated', async () => {
    const t = await setupUser();
    const inner = t.store.write;
    t.store.write = async (p, text, opts) => {
      if (p === templates.indexPath(t.user.id)) throw new Error('boom');
      return inner(p, text, opts);
    };
    const res = await api(t.app, 'POST', '/api/templates', newTemplateBody(), t.jar);
    t.store.write = inner;
    assert.equal(res.status, 503);
    assert.equal(res.json.error, 'store_unavailable');
    assert.deepEqual([...t.store.dump().keys()].filter((p) => p.startsWith('templates/')), []);
  });
});

// A template file as stored before cheque setup (version 1: no cheque, no
// widths, no ready flag), written straight into the store with its index item.
async function putLegacy(t, { nudge = { x: 0.5, y: -0.25 }, name = 'Old home', userId = t.user.id } = {}) {
  const id = newId();
  const at = new Date(t.clock.now()).toISOString();
  const record = {
    v: 1, id, name, fields: legacyFields(), nudge, rev: 4, createdAt: at, updatedAt: at,
    updatedBy: 'user', origin: null, photoOnline: false
  };
  await t.ctx.secureStore.putJson(templates.templatePath(userId, id), record);
  await t.ctx.secureStore.updateJson(templates.indexPath(userId), (current) => {
    const items = current && Array.isArray(current.items) ? current.items : [];
    items.push({ id, name, createdAt: at, updatedAt: at, updatedBy: 'user', rev: 4, origin: null, prevUntil: null, photoOnline: false });
    return { v: 1, items };
  });
  await t.ctx.usage.flush();
  return record;
}

async function rawTemplate(t, id) {
  return (await t.ctx.secureStore.getJson(templates.templatePath(t.user.id, id))).value;
}

const OTHER = { bank: 'other', w: 180, h: 85, place: 'right' };

describe('templates: cheque setup layout (version 2)', () => {
  it('creates with the standard cheque, widths and ready false by default', async () => {
    const t = await setupUser();
    const body = newTemplateBody('Plain');
    delete body.cheque;
    const fields = sampleFields();
    for (const k of Object.keys(fields)) delete fields[k].w;
    const res = await api(t.app, 'POST', '/api/templates', { ...body, fields }, t.jar);
    assert.equal(res.status, 201);
    const tpl = res.json.template;
    assert.deepEqual(tpl.cheque, standardCheque());
    assert.equal(tpl.ready, false);
    assert.deepEqual(tpl.fields, sampleFields());
    assert.deepEqual(tpl.nudge, { x: 0, y: 0 });
    assert.equal((await rawTemplate(t, tpl.id)).v, 2);

    const other = await api(t.app, 'POST', '/api/templates', { ...newTemplateBody('Other'), cheque: OTHER, ready: true }, t.jar);
    assert.equal(other.status, 201);
    assert.deepEqual(other.json.template.cheque, OTHER);
    assert.equal(other.json.template.ready, true);
  });

  it('validates the cheque and the ready flag', async () => {
    const t = await setupUser();
    const bad = [
      { ...OTHER, w: 99 }, { ...OTHER, w: 211 }, { ...OTHER, h: 49 }, { ...OTHER, h: 121 },
      { ...OTHER, bank: 'x' }, { ...OTHER, place: 'top' }, { ...OTHER, more: 1 }, null, 'enbd'
    ];
    for (const cheque of bad) {
      const res = await api(t.app, 'POST', '/api/templates', { ...newTemplateBody('C'), cheque }, t.jar);
      assert.equal(res.status, 400, JSON.stringify(cheque));
      assert.equal(res.json.field, 'cheque');
    }
    for (const ready of ['yes', 1, null]) {
      const res = await api(t.app, 'POST', '/api/templates', { ...newTemplateBody('R'), ready }, t.jar);
      assert.equal(res.status, 400, JSON.stringify(ready));
      assert.equal(res.json.field, 'ready');
    }
    const tpl = await createViaApi(t, 'Home');
    const res = await api(t.app, 'PUT', '/api/templates/' + tpl.id, { baseRev: 1, fields: sampleFields(), nudge: { x: 0, y: 0 }, cheque: { ...OTHER, h: 130 } }, t.jar);
    assert.equal(res.status, 400);
    assert.equal(res.json.field, 'cheque');
  });

  it('keeps the cheque when a save leaves it out; a cheque change clears ready, a position change keeps it', async () => {
    const t = await setupUser();
    const tpl = (await api(t.app, 'POST', '/api/templates', { ...newTemplateBody('Home'), ready: true }, t.jar)).json.template;
    assert.equal(tpl.ready, true);
    const fields = sampleFields();
    fields.payee.w = 120;
    let res = await api(t.app, 'PUT', '/api/templates/' + tpl.id, { baseRev: 1, fields, nudge: { x: 1, y: 0 } }, t.jar);
    assert.equal(res.status, 200);
    assert.deepEqual(res.json.template.cheque, standardCheque());
    assert.equal(res.json.template.fields.payee.w, 120);
    assert.equal(res.json.template.ready, true);

    res = await api(t.app, 'PUT', '/api/templates/' + tpl.id, { baseRev: 2, fields, nudge: { x: 1, y: 0 }, cheque: { ...standardCheque(), place: 'left' } }, t.jar);
    assert.equal(res.json.template.rev, 3);
    assert.equal(res.json.template.cheque.place, 'left');
    assert.equal(res.json.template.ready, false);

    // ready: true marks it ready in the same write, with or without a cheque change.
    res = await api(t.app, 'PUT', '/api/templates/' + tpl.id, { baseRev: 3, fields, nudge: { x: 1.5, y: 0 }, ready: true }, t.jar);
    assert.equal(res.json.template.ready, true);
    res = await api(t.app, 'PUT', '/api/templates/' + tpl.id, { baseRev: 4, fields, nudge: { x: 1.5, y: 0 }, cheque: OTHER, ready: true }, t.jar);
    assert.equal(res.json.template.ready, true);
    assert.deepEqual(res.json.template.cheque, OTHER);

    // The same body again writes nothing.
    const writes = t.store.writes;
    res = await api(t.app, 'PUT', '/api/templates/' + tpl.id, { baseRev: 5, fields, nudge: { x: 1.5, y: 0 }, cheque: OTHER }, t.jar);
    assert.equal(res.json.template.rev, 5);
    assert.equal(t.store.writes, writes);
  });

  it('marks a template ready with one write, then with none', async () => {
    const t = await setupUser();
    const tpl = await createViaApi(t, 'Home');
    await t.ctx.usage.flush();
    let writes = t.store.writes;
    let res = await api(t.app, 'POST', '/api/templates/' + tpl.id + '/ready', {}, t.jar);
    assert.equal(res.status, 200);
    assert.deepEqual(res.json, { ok: true });
    assert.equal(t.store.writes - writes, 1);
    res = await api(t.app, 'GET', '/api/templates/' + tpl.id, undefined, t.jar);
    assert.equal(res.json.template.ready, true);
    assert.equal(res.json.template.rev, 1);

    writes = t.store.writes;
    res = await api(t.app, 'POST', '/api/templates/' + tpl.id + '/ready', {}, t.jar);
    assert.equal(res.status, 200);
    assert.equal(t.store.writes, writes);

    assert.equal((await api(t.app, 'POST', '/api/templates/' + tpl.id + '/ready', { ready: true }, t.jar)).status, 400);
    assert.equal((await api(t.app, 'POST', '/api/templates/' + newId() + '/ready', {}, t.jar)).status, 404);
    const omar = await addSecondUser(t);
    assert.equal((await api(t.app, 'POST', '/api/templates/' + tpl.id + '/ready', {}, omar.jar)).status, 404);
  });

  it('asks pages loaded before the layout change to reload (409 reload_required)', async () => {
    const t = await setupUser();
    const tpl = await createViaApi(t, 'Home');
    const base = '/api/templates/' + tpl.id;
    const body = { baseRev: 1, fields: sampleFields(), nudge: { x: 0, y: 0 } };
    const calls = [
      ['GET', base], ['POST', '/api/templates', newTemplateBody('Stale')], ['PUT', base, body],
      ['POST', base + '/revert', {}], ['POST', base + '/ready', {}]
    ];
    for (const [method, path, b] of calls) {
      const res = await api(t.app, method, path, b, t.jar, { layout: false });
      assert.equal(res.status, 409, method + ' ' + path);
      assert.deepEqual(res.json, { error: 'reload_required' });
      const wrong = await api(t.app, method, path, b, t.jar, { layout: false, headers: { 'x-layout': '1' } });
      assert.equal(wrong.status, 409, method + ' ' + path + ' v1');
    }
    const list = await api(t.app, 'GET', '/api/templates', undefined, t.jar, { layout: false });
    assert.equal(list.status, 200);
    assert.equal(list.json.items.length, 1);
    const now = await api(t.app, 'GET', base, undefined, t.jar);
    assert.equal(now.json.template.rev, 1);
    assert.equal(now.json.template.ready, false);
  });
});

describe('templates: legacy (version 1) files', () => {
  it('reads a legacy file normalised, with zero writes', async () => {
    const t = await setupUser();
    const old = await putLegacy(t);
    const writes = t.store.writes;
    const list = await api(t.app, 'GET', '/api/templates', undefined, t.jar);
    assert.equal(list.json.items.length, 1);
    for (let i = 0; i < 2; i++) {
      const res = await api(t.app, 'GET', '/api/templates/' + old.id, undefined, t.jar);
      assert.equal(res.status, 200);
      const tpl = res.json.template;
      assert.deepEqual(tpl.cheque, standardCheque());
      assert.deepEqual(tpl.nudge, { x: 3.55, y: 0.1 });
      assert.deepEqual(tpl.fields, sampleFields());
      assert.equal(tpl.ready, true);
      assert.equal(tpl.rev, 4);
    }
    assert.equal(t.store.writes, writes);
    assert.equal((await rawTemplate(t, old.id)).v, 1);
  });

  it('writes version 2 on the first real save, nothing on a save without changes', async () => {
    const t = await setupUser();
    const old = await putLegacy(t);
    const tpl = (await api(t.app, 'GET', '/api/templates/' + old.id, undefined, t.jar)).json.template;
    let writes = t.store.writes;
    let res = await api(t.app, 'PUT', '/api/templates/' + old.id, { baseRev: 4, fields: tpl.fields, nudge: tpl.nudge }, t.jar);
    assert.equal(res.status, 200);
    assert.equal(res.json.template.rev, 4);
    assert.equal(t.store.writes, writes);
    assert.equal((await rawTemplate(t, old.id)).v, 1);

    const fields = structuredClone(tpl.fields);
    fields.date.x = 121;
    writes = t.store.writes;
    res = await api(t.app, 'PUT', '/api/templates/' + old.id, { baseRev: 4, fields, nudge: tpl.nudge }, t.jar);
    assert.equal(res.json.template.rev, 5);
    assert.equal(res.json.template.ready, true);
    const raw = await rawTemplate(t, old.id);
    assert.equal(raw.v, 2);
    assert.deepEqual(raw.cheque, standardCheque());
    assert.deepEqual(raw.nudge, { x: 3.55, y: 0.1 });
    assert.equal(raw.fields.payee.w, 144);
    // Read again: the shift is not added twice.
    res = await api(t.app, 'GET', '/api/templates/' + old.id, undefined, t.jar);
    assert.deepEqual(res.json.template.nudge, { x: 3.55, y: 0.1 });
  });

  it('accepts a legacy shift of 20 mm (23.05 after normalisation) and refuses 25.01', async () => {
    const t = await setupUser();
    const old = await putLegacy(t, { nudge: { x: 20, y: -20 } });
    let res = await api(t.app, 'GET', '/api/templates/' + old.id, undefined, t.jar);
    assert.deepEqual(res.json.template.nudge, { x: 23.05, y: -19.65 });
    const tpl = res.json.template;
    const fields = structuredClone(tpl.fields);
    fields.date.y = 124;
    res = await api(t.app, 'PUT', '/api/templates/' + old.id, { baseRev: 4, fields, nudge: tpl.nudge }, t.jar);
    assert.equal(res.status, 200);
    assert.deepEqual(res.json.template.nudge, { x: 23.05, y: -19.65 });
    assert.equal(res.json.template.fields.date.y, 124);
    res = await api(t.app, 'PUT', '/api/templates/' + old.id, { baseRev: 5, fields, nudge: { x: 25.01, y: 0 } }, t.jar);
    assert.equal(res.status, 400);
    assert.equal(res.json.field, 'nudge');
  });

  it('acknowledge and the photo flag store the normalised record in their own write', async () => {
    const t = await setupUser();
    const old = await putLegacy(t);
    await t.ctx.secureStore.updateJson(templates.templatePath(t.user.id, old.id), (v) => ({
      ...v, origin: { kind: 'edited', at: v.updatedAt, note: null, changed: ['date'], ack: false }
    }));
    assert.equal((await api(t.app, 'POST', '/api/templates/' + old.id + '/ack', {}, t.jar)).status, 200);
    let raw = await rawTemplate(t, old.id);
    assert.equal(raw.v, 2);
    assert.deepEqual(raw.nudge, { x: 3.55, y: 0.1 });
    assert.equal(raw.origin.ack, true);

    const other = await putLegacy(t, { name: 'Office' });
    assert.equal(await templates.setPhotoFlag(t.ctx, t.user.id, other.id, true), true);
    raw = await rawTemplate(t, other.id);
    assert.equal(raw.v, 2);
    assert.deepEqual(raw.cheque, standardCheque());
    assert.deepEqual(raw.nudge, { x: 3.55, y: 0.1 });
    assert.equal(raw.photoOnline, true);
  });

  it('counts a legacy template as ready: the ready route writes nothing', async () => {
    const t = await setupUser();
    const old = await putLegacy(t);
    const writes = t.store.writes;
    assert.equal((await api(t.app, 'POST', '/api/templates/' + old.id + '/ready', {}, t.jar)).status, 200);
    assert.equal(t.store.writes, writes);
  });

  it('refuses a version 2 file with a damaged cheque', async () => {
    const t = await setupUser();
    const tpl = await createViaApi(t, 'Home');
    await t.ctx.secureStore.updateJson(templates.templatePath(t.user.id, tpl.id), (v) => ({ ...v, cheque: { ...v.cheque, w: 5 } }));
    await assert.rejects(templates.getTemplate(t.ctx, t.user.id, tpl.id), /malformed/);
  });
});

describe('templates: revert restores the cheque and ready flag', () => {
  it('brings back the kept cheque and ready flag', async () => {
    const t = await setupUser();
    const tpl = (await api(t.app, 'POST', '/api/templates', { ...newTemplateBody('Home'), ready: true }, t.jar)).json.template;
    const found = await templates.getTemplate(t.ctx, t.user.id, tpl.id);
    const keptUntil = new Date(t.clock.now() + 30 * DAY).toISOString();
    await templates.keepPrevious(t.ctx, t.user.id, tpl.id, found.template, null, keptUntil);
    const saved = await templates.saveTemplate(t.ctx, t.user.id, tpl.id, {
      baseRev: 1, fields: sampleFields(), nudge: { x: 0, y: 0 }, cheque: OTHER, updatedBy: 'admin',
      origin: { kind: 'edited', at: new Date(t.clock.now()).toISOString(), note: null, changed: ['cheque'], ack: false },
      prevUntil: keptUntil
    });
    assert.deepEqual(saved.cheque, OTHER);
    assert.equal(saved.ready, false);
    assert.deepEqual(saved.origin.changed, ['cheque']);
    const res = await api(t.app, 'POST', '/api/templates/' + tpl.id + '/revert', { baseRev: 2 }, t.jar);
    assert.equal(res.status, 200);
    assert.deepEqual(res.json.template.cheque, standardCheque());
    assert.equal(res.json.template.ready, true);
  });
});

describe('templates: change details with widths and cheque', () => {
  it('writes lengths in cm, with 0.001 cm when two look the same', () => {
    assert.equal(templates.cmText(52), '5.2');
    assert.equal(templates.cmText(100), '10');
    assert.equal(templates.cmText(0), '0');
    assert.equal(templates.cmText(-0.004), '0');
    assert.equal(templates.cmText(-3.1), '-0.31');
    assert.equal(templates.cmText(123.95), '12.4');
    assert.equal(templates.cmPair(139.95, 137.95), '14 cm → 13.8 cm');
    assert.equal(templates.cmPair(139.95, 139.97), '13.995 cm → 13.997 cm');
    assert.equal(templates.cmPair(0, -0.05), '0 cm → -0.01 cm');
    assert.equal(templates.cmPair(0, -0.04), '0 cm → -0.004 cm');
    assert.equal(templates.chequeText({ bank: 'other', w: 182.5, h: 80, place: 'left' }), 'Other bank 18.25 × 8 cm, left');
  });

  it('lists and describes width and cheque changes', () => {
    const a = { fields: sampleFields(), nudge: { x: 0, y: 0 }, cheque: standardCheque() };
    const b = structuredClone(a);
    b.fields.date.w = 49;
    b.cheque = OTHER;
    assert.deepEqual(templates.changedKeys(a, b), ['date', 'cheque']);
    assert.equal(templates.describeChanges(a, b),
      'Date width 5.2 cm → 4.9 cm; Cheque Emirates NBD 19.5 × 9.5 cm, middle → Other bank 18 × 8.5 cm, right');
    // Without a cheque on one side, the cheque is not compared.
    assert.deepEqual(templates.changedKeys({ fields: a.fields, nudge: a.nudge }, b), ['date']);
  });
});
