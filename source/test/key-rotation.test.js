/*
 * fillmycheque - tests for DATA_KEY rotation: re-sealing stored objects with the current key
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { envelopeKeyId } from '../server/crypto/envelope.js';
import { DUE_PATH } from '../server/repo/cheque-due.js';
import { RESEAL_PER_RUN, STORED_PREFIXES, runDaily } from '../server/routes/cron.js';
import { createMemoryStore } from '../server/storage/memory-store.js';
import { fakeKey, makeApp } from './helpers/app.js';
import { addUser, api, signIn } from './helpers/auth.js';
import { createViaApi } from './helpers/templates.js';

const K1 = fakeKey(1);
const K2 = fakeKey(8);
const K3 = fakeKey(9);

function appWith(store, env) {
  return makeApp({ store, env });
}

function kidsOf(store) {
  const out = {};
  for (const [, entry] of store.dump()) {
    const kid = envelopeKeyId(typeof entry === 'string' ? entry : entry.text);
    out[kid] = (out[kid] || 0) + 1;
  }
  return out;
}

describe('DATA_KEY rotation', () => {
  it('re-seals every object so a second rotation keeps sign-in working', async () => {
    const store = createMemoryStore();
    const first = appWith(store, { DATA_KEY: K1, DATA_KEY_ID: 'k1' });
    await addUser(first.ctx, { email: 'layla@example.net' });
    const jar = await signIn(first, 'layla@example.net');
    await createViaApi({ ...first, jar }, 'Home');
    const rec = await api(first.app, 'POST', '/api/cheques', { chequeDate: '2026-12-24', beneficiary: 'Layla Noor', amount: '20' }, jar);
    assert.equal(rec.status, 201);
    await api(first.app, 'PATCH', '/api/cheques/' + rec.json.item.id, { rev: 1, status: 'scheduled' }, jar);
    assert.ok(store.dump().has(DUE_PATH));

    // Rotate to k2 with k1 kept for reading; the daily job re-seals.
    const second = appWith(store, { DATA_KEY: K2, DATA_KEY_ID: 'k2', DATA_KEY_PREVIOUS: 'k1:' + K1 });
    second.clock.advance(60 * 1000);
    let out = await runDaily(second.ctx);
    assert.ok(out.reseal, 'reseal reported while a previous key is set');
    assert.equal(out.reseal.remaining, 0);
    assert.ok(out.reseal.resealed > 0);
    assert.equal(out.reseal.keys.k1 || 0, 0);
    assert.deepEqual(Object.keys(kidsOf(store)), ['k2']);
    assert.ok(STORED_PREFIXES.includes('cheques/'));
    assert.equal((await second.ctx.secureStore.getJson(DUE_PATH)).value.items.length, 1);
    out = await runDaily(second.ctx);
    assert.equal(out.reseal.resealed, 0);

    // Second rotation: k3 current, only k2 kept. Sign-in still works.
    const third = appWith(store, { DATA_KEY: K3, DATA_KEY_ID: 'k3', DATA_KEY_PREVIOUS: 'k2:' + K2 });
    third.clock.advance(2 * 60 * 1000);
    await signIn(third, 'layla@example.net');
  });

  it('re-seals at most a fixed number of objects per run and reports what is left', async () => {
    const store = createMemoryStore();
    const first = appWith(store, { DATA_KEY: K1, DATA_KEY_ID: 'k1' });
    for (let i = 0; i < RESEAL_PER_RUN + 5; i++) {
      await first.ctx.secureStore.putJson('audit/' + String(i).padStart(13, '0') + '_x_-_abcdef.enc', { v: 1 });
    }
    const second = appWith(store, { DATA_KEY: K2, DATA_KEY_ID: 'k2', DATA_KEY_PREVIOUS: 'k1:' + K1 });
    const out = await runDaily(second.ctx);
    assert.equal(out.reseal.resealed, RESEAL_PER_RUN);
    assert.ok(out.reseal.remaining >= 5);
    const next = await runDaily(second.ctx);
    assert.equal(next.reseal.remaining, 0);
  });

  it('does nothing (and lists nothing extra) without a previous key', async () => {
    const t = makeApp();
    const out = await runDaily(t.ctx);
    assert.equal(out.reseal, undefined);
  });
});
