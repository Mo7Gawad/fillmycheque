/*
 * fillmycheque - tests for the admin audit log API (/api/admin/audit)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as audit from '../server/repo/audit.js';
import { MIN, adminApi, setupAdminApp } from './helpers/admin.js';
import { addUser, api } from './helpers/auth.js';

const DAY = 24 * 60 * MIN;

/** Admin app with two users and a known history of events, one per minute. */
async function setup() {
  const t = await setupAdminApp();
  const layla = await addUser(t.ctx, { email: 'layla@example.net' });
  const omar = await addUser(t.ctx, { email: 'omar@example.org', name: 'Omar' });
  // An old event, 40 days back, outside the default window.
  t.clock.advance(-40 * DAY);
  await audit.append(t.ctx, { action: 'user.approved', actor: 'admin', userId: omar.id, userEmail: omar.email, detail: 'Old' });
  t.clock.advance(40 * DAY);
  for (let i = 0; i < 25; i++) {
    t.clock.advance(MIN);
    const user = i % 2 ? omar : layla;
    await audit.append(t.ctx, {
      action: i % 5 === 0 ? 'support.saved_new' : 'support.viewed_template',
      actor: 'admin', userId: user.id, userEmail: user.email, templateName: 'Home', detail: 'Event ' + i, note: null
    });
  }
  return { ...t, layla, omar };
}

describe('admin audit log', () => {
  it('needs an admin session', async () => {
    const t = await setupAdminApp();
    const res = await api(t.app, 'GET', '/api/admin/audit');
    assert.equal(res.status, 401);
  });

  it('lists the newest events first, 20 per page, with a cursor', async () => {
    const t = await setup();
    const first = await adminApi(t, 'GET', '/api/admin/audit');
    assert.equal(first.status, 200);
    assert.equal(first.json.items.length, 20);
    assert.equal(first.json.items[0].detail, 'Event 24');
    const times = first.json.items.map((i) => Date.parse(i.at));
    assert.deepEqual(times, [...times].sort((a, b) => b - a));
    assert.deepEqual(Object.keys(first.json.items[0]).sort(),
      ['action', 'actor', 'at', 'detail', 'id', 'note', 'templateName', 'userEmail', 'userId']);
    assert.equal(first.json.items[0].userEmail, 'layla@example.net');
    assert.ok(first.json.cursor);

    const second = await adminApi(t, 'GET', '/api/admin/audit?cursor=' + encodeURIComponent(first.json.cursor));
    const details = second.json.items.map((i) => i.detail);
    // The rest of the window: events 4..0 and the admin setup event.
    assert.deepEqual(details.slice(0, 5), ['Event 4', 'Event 3', 'Event 2', 'Event 1', 'Event 0']);
    assert.ok(second.json.items.some((i) => i.action === 'admin.setup'));
    assert.ok(!details.includes('Old'));
    assert.equal(second.json.cursor, null);
  });

  it('filters by user, action and days', async () => {
    const t = await setup();
    let res = await adminApi(t, 'GET', '/api/admin/audit?user=' + t.omar.id);
    assert.ok(res.json.items.length > 0);
    assert.ok(res.json.items.every((i) => i.userId === t.omar.id));
    assert.ok(!res.json.items.some((i) => i.detail === 'Old'));

    res = await adminApi(t, 'GET', '/api/admin/audit?action=support.saved_new');
    assert.deepEqual(res.json.items.map((i) => i.detail), ['Event 20', 'Event 15', 'Event 10', 'Event 5', 'Event 0']);

    res = await adminApi(t, 'GET', '/api/admin/audit?user=' + t.omar.id + '&action=user.approved&days=60');
    assert.deepEqual(res.json.items.map((i) => i.detail), ['Old']);
    res = await adminApi(t, 'GET', '/api/admin/audit?user=' + t.omar.id + '&action=user.approved');
    assert.deepEqual(res.json.items, []);
  });

  it('refuses invalid filters', async () => {
    const t = await setupAdminApp();
    for (const [query, field] of [
      ['days=0', 'days'], ['days=366', 'days'], ['days=abc', 'days'], ['days=-1', 'days'],
      ['action=user.hacked', 'action'], ['action=constructor', 'action'], ['action=toString', 'action'],
      ['action=__proto__', 'action'], ['action=hasOwnProperty', 'action'],
      ['user=nobody', 'user'], ['cursor=%%%', 'cursor']
    ]) {
      const res = await adminApi(t, 'GET', '/api/admin/audit?' + query);
      assert.equal(res.status, 400, query);
      assert.equal(res.json.field, field, query);
    }
  });

  it('shows the events written by admin actions', async () => {
    const t = await setupAdminApp();
    const user = await addUser(t.ctx, { email: 'layla@example.net' });
    t.clock.advance(1000);
    await adminApi(t, 'POST', '/api/admin/users/' + user.id + '/block', {});
    t.clock.advance(1000);
    await adminApi(t, 'POST', '/api/admin/users/' + user.id + '/unblock', {});
    const res = await adminApi(t, 'GET', '/api/admin/audit?user=' + user.id);
    assert.deepEqual(res.json.items.map((i) => [i.action, i.actor, i.userEmail]), [
      ['user.unblocked', 'admin', 'layla@example.net'],
      ['user.blocked', 'admin', 'layla@example.net']
    ]);
  });
});
