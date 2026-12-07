/*
 * fillmycheque - tests for template photos (/api/templates/:id/photo)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { LIMITS } from '../public/js/shared/limits.js';
import * as templates from '../server/repo/templates.js';
import { CookieJar } from './helpers/http.js';
import { api } from './helpers/auth.js';
import { addSecondUser, createViaApi, fakeJpeg, setupUser } from './helpers/templates.js';

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, 0x49, 0x48, 0x44, 0x52, 0xff, 0xd9]);

async function flags(t, id) {
  const item = (await api(t.app, 'GET', '/api/templates', undefined, t.jar)).json.items.find((i) => i.id === id);
  const tpl = (await api(t.app, 'GET', '/api/templates/' + id, undefined, t.jar)).json.template;
  return { item: item.photoOnline, template: tpl.photoOnline, rev: tpl.rev };
}

describe('template photos', () => {
  it('stores a small JPEG in its own encrypted file and keeps photoOnline in sync', async () => {
    const t = await setupUser();
    const tpl = await createViaApi(t, 'Home');
    const path = '/api/templates/' + tpl.id + '/photo';
    assert.equal((await api(t.app, 'GET', path, undefined, t.jar)).status, 404);

    const data = fakeJpeg(2048).toString('base64');
    let res = await api(t.app, 'PUT', path, { data }, t.jar);
    assert.equal(res.status, 200);
    assert.deepEqual(res.json, { ok: true, bytes: 2048 });
    assert.deepEqual(await flags(t, tpl.id), { item: true, template: true, rev: 1 });

    const stored = t.store.dump().get(templates.photoPath(t.user.id, tpl.id));
    assert.ok(stored);
    assert.ok(!stored.text.includes(data.slice(0, 40)));
    // The photo never sits inside the template or the index.
    assert.ok(t.store.dump().get(templates.templatePath(t.user.id, tpl.id)).text.length < 2000);

    res = await api(t.app, 'GET', path, undefined, t.jar);
    assert.equal(res.status, 200);
    assert.deepEqual(res.json, { mime: 'image/jpeg', data });

    // Replacing works the same way.
    const other = fakeJpeg(100).toString('base64');
    assert.equal((await api(t.app, 'PUT', path, { data: other }, t.jar)).json.bytes, 100);
    assert.equal((await api(t.app, 'GET', path, undefined, t.jar)).json.data, other);

    res = await api(t.app, 'DELETE', path, undefined, t.jar);
    assert.deepEqual(res.json, { ok: true });
    assert.equal((await api(t.app, 'GET', path, undefined, t.jar)).status, 404);
    assert.deepEqual(await flags(t, tpl.id), { item: false, template: false, rev: 1 });
    // The template itself stays.
    assert.equal((await api(t.app, 'GET', '/api/templates/' + tpl.id, undefined, t.jar)).status, 200);
  });

  it('refuses anything that is not a JPEG', async () => {
    const t = await setupUser();
    const tpl = await createViaApi(t);
    const path = '/api/templates/' + tpl.id + '/photo';
    const bad = [
      PNG.toString('base64'),
      Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]).toString('base64'),
      'not base64!',
      fakeJpeg(64).toString('base64').slice(0, -2),
      '',
      12345,
      null
    ];
    for (const data of bad) {
      const res = await api(t.app, 'PUT', path, { data }, t.jar);
      assert.equal(res.status, 400, String(data).slice(0, 20));
      assert.deepEqual(res.json, { error: 'invalid_photo' });
    }
    assert.equal((await api(t.app, 'PUT', path, {}, t.jar)).status, 400);
    assert.equal((await api(t.app, 'PUT', path, { data: fakeJpeg().toString('base64'), name: 'x' }, t.jar)).status, 400);
    assert.deepEqual(await flags(t, tpl.id), { item: false, template: false, rev: 1 });
  });

  it('accepts exactly 409,600 bytes and refuses one byte more', async () => {
    const t = await setupUser();
    const tpl = await createViaApi(t);
    const path = '/api/templates/' + tpl.id + '/photo';
    let res = await api(t.app, 'PUT', path, { data: fakeJpeg(LIMITS.photoMaxBytes).toString('base64') }, t.jar);
    assert.equal(res.status, 200);
    assert.equal(res.json.bytes, 409600);
    res = await api(t.app, 'PUT', path, { data: fakeJpeg(LIMITS.photoMaxBytes + 1).toString('base64') }, t.jar);
    assert.equal(res.status, 413);
    assert.equal(res.json.error, 'too_large');
    // A body over 600 KB is refused before it is parsed.
    res = await api(t.app, 'PUT', path, { data: 'A'.repeat(LIMITS.photoBodyLimit) }, t.jar);
    assert.equal(res.status, 413);
  });

  it('keeps other routes at the 64 KB body limit', async () => {
    const t = await setupUser();
    const res = await api(t.app, 'POST', '/api/templates', { name: 'x'.repeat(70 * 1024) }, t.jar);
    assert.equal(res.status, 413);
  });

  it('gives 404 for another user\'s template and for unknown templates', async () => {
    const t = await setupUser();
    const tpl = await createViaApi(t);
    const path = '/api/templates/' + tpl.id + '/photo';
    const data = fakeJpeg().toString('base64');
    await api(t.app, 'PUT', path, { data }, t.jar);
    const omar = await addSecondUser(t);
    assert.equal((await api(t.app, 'GET', path, undefined, omar.jar)).status, 404);
    assert.equal((await api(t.app, 'PUT', path, { data }, omar.jar)).status, 404);
    assert.equal((await api(t.app, 'DELETE', path, undefined, omar.jar)).status, 404);
    assert.equal((await api(t.app, 'GET', path, undefined, t.jar)).json.data, data);
    assert.equal([...t.store.dump().keys()].some((p) => p.startsWith('photos/' + omar.user.id)), false);
    assert.equal((await api(t.app, 'GET', path, undefined, new CookieJar())).status, 401);
  });

  it('deleting the template deletes its photo', async () => {
    const t = await setupUser();
    const tpl = await createViaApi(t);
    await api(t.app, 'PUT', '/api/templates/' + tpl.id + '/photo', { data: fakeJpeg().toString('base64') }, t.jar);
    assert.ok(t.store.dump().has(templates.photoPath(t.user.id, tpl.id)));
    await api(t.app, 'DELETE', '/api/templates/' + tpl.id, undefined, t.jar);
    assert.equal(t.store.dump().has(templates.photoPath(t.user.id, tpl.id)), false);
  });
});
